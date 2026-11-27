import { Queue } from "bullmq";
import IORedis from "ioredis";
import { prisma } from "@/lib/prisma";
import { ingestSource } from "@/lib/services/source-ingestor";
import {
  generateContentFromSource,
  runAutomationRule,
  processDueScheduledContent,
} from "@/lib/services/pipeline";
import { publishContentToChannels } from "@/lib/services/publisher";
import type { ApprovalMode, ContentType, ImprovisationStyle } from "@/lib/types";

export const QUEUE_NAME = "marketing-automation";

export type JobType =
  | "INGEST_SOURCE"
  | "GENERATE_CONTENT"
  | "PUBLISH_CONTENT"
  | "RUN_AUTOMATION"
  | "CHECK_SCHEDULED";

export interface JobPayloadMap {
  INGEST_SOURCE: { sourceId: string };
  GENERATE_CONTENT: {
    sourceId: string;
    contentType: ContentType;
    style: ImprovisationStyle;
    approvalMode?: ApprovalMode;
    targetChannelIds?: string[];
    customInstruction?: string;
    forceResync?: boolean;
    scheduledFor?: string | null;
  };
  PUBLISH_CONTENT: {
    contentItemId: string;
    targetChannelIds?: string[];
  };
  RUN_AUTOMATION: {
    ruleId: string;
  };
  CHECK_SCHEDULED: Record<string, never>;
}

const globalQueue = globalThis as unknown as {
  bullQueue?: Queue;
  redisConnection?: IORedis;
};

export function isRedisEnabled(): boolean {
  return Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim().length > 0);
}

export function getRedisConnection(): IORedis | null {
  if (!isRedisEnabled()) return null;
  if (!globalQueue.redisConnection) {
    globalQueue.redisConnection = new IORedis(process.env.REDIS_URL!.trim(), {
      maxRetriesPerRequest: null,
    });
  }
  return globalQueue.redisConnection;
}

export function getBullQueue(): Queue | null {
  const connection = getRedisConnection();
  if (!connection) return null;
  if (!globalQueue.bullQueue) {
    globalQueue.bullQueue = new Queue(QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return globalQueue.bullQueue;
}

export async function executeJobLogic<T extends JobType>(
  jobType: T,
  payload: JobPayloadMap[T]
): Promise<unknown> {
  if (jobType === "INGEST_SOURCE") {
    const p = payload as JobPayloadMap["INGEST_SOURCE"];
    return ingestSource(p.sourceId);
  }

  if (jobType === "GENERATE_CONTENT") {
    const p = payload as JobPayloadMap["GENERATE_CONTENT"];
    return generateContentFromSource({
      sourceId: p.sourceId,
      contentType: p.contentType,
      style: p.style,
      approvalMode: p.approvalMode,
      targetChannelIds: p.targetChannelIds,
      customInstruction: p.customInstruction,
      forceResync: p.forceResync,
      scheduledFor: p.scheduledFor ? new Date(p.scheduledFor) : null,
    });
  }

  if (jobType === "PUBLISH_CONTENT") {
    const p = payload as JobPayloadMap["PUBLISH_CONTENT"];
    return publishContentToChannels(p.contentItemId, p.targetChannelIds);
  }

  if (jobType === "RUN_AUTOMATION") {
    const p = payload as JobPayloadMap["RUN_AUTOMATION"];
    return runAutomationRule(p.ruleId);
  }

  if (jobType === "CHECK_SCHEDULED") {
    return processDueScheduledContent();
  }

  throw new Error(`Unsupported job type: ${jobType}`);
}

export async function runLoggedJob<T extends JobType>(
  jobLogId: string,
  jobType: T,
  payload: JobPayloadMap[T]
) {
  await prisma.jobLog.update({
    where: { id: jobLogId },
    data: {
      status: "PROCESSING",
      startedAt: new Date(),
      attempts: { increment: 1 },
      errorMessage: null,
    },
  });

  try {
    const result = await executeJobLogic(jobType, payload);
    await prisma.jobLog.update({
      where: { id: jobLogId },
      data: {
        status: "COMPLETED",
        resultJson: JSON.stringify(result ?? {}),
        completedAt: new Date(),
      },
    });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.jobLog.update({
      where: { id: jobLogId },
      data: {
        status: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    throw error;
  }
}

export async function enqueueJob<T extends JobType>(
  jobType: T,
  payload: JobPayloadMap[T],
  options?: { awaitLocal?: boolean }
) {
  const queueMode = isRedisEnabled() ? "BULLMQ" : "LOCAL_DB";

  const jobLog = await prisma.jobLog.create({
    data: {
      jobType,
      queueMode,
      status: "PENDING",
      payloadJson: JSON.stringify(payload),
    },
  });

  if (queueMode === "BULLMQ") {
    const bullQueue = getBullQueue();
    if (bullQueue) {
      await bullQueue.add(jobType, { jobLogId: jobLog.id, payload });
      return { jobLog, result: null };
    }
  }

  if (options?.awaitLocal) {
    const result = await runLoggedJob(jobLog.id, jobType, payload);
    return { jobLog, result };
  }

  setImmediate(() => {
    runLoggedJob(jobLog.id, jobType, payload).catch((err) => {
      console.error(`Local background job ${jobLog.id} failed:`, err);
    });
  });

  return { jobLog, result: null };
}
