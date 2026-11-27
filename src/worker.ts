import { Worker } from "bullmq";
import {
  QUEUE_NAME,
  getRedisConnection,
  isRedisEnabled,
  runLoggedJob,
  type JobType,
  type JobPayloadMap,
} from "./lib/queue";
import { ensureSchedulerStarted } from "./lib/scheduler";

async function startWorker() {
  ensureSchedulerStarted();

  if (!isRedisEnabled()) {
    console.log("REDIS_URL not set. Running scheduler in local database mode.");
    return;
  }

  const connection = getRedisConnection();
  if (!connection) {
    throw new Error("Unable to initialize Redis connection");
  }

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { jobLogId, payload } = job.data as {
        jobLogId: string;
        payload: JobPayloadMap[JobType];
      };
      return runLoggedJob(jobLogId, job.name as JobType, payload);
    },
    {
      connection,
      concurrency: 2,
    }
  );

  worker.on("completed", (job) => {
    console.log(`Worker completed job ${job.id} (${job.name})`);
  });

  worker.on("failed", (job, error) => {
    console.error(`Worker failed job ${job?.id} (${job?.name}):`, error.message);
  });

  console.log(`BullMQ worker listening on queue "${QUEUE_NAME}"`);
}

startWorker().catch((error) => {
  console.error("Worker startup failed:", error);
  process.exit(1);
});
