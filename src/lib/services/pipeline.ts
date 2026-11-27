import { prisma } from "@/lib/prisma";
import type { ApprovalMode, ContentType, ImprovisationStyle } from "@/lib/types";
import { ingestSource } from "@/lib/services/source-ingestor";
import { improviseContent } from "@/lib/services/ai-improviser";
import { generatePosterAsset } from "@/lib/services/poster-generator";
import { generateShortVideoAsset } from "@/lib/services/video-generator";
import { publishContentToChannels } from "@/lib/services/publisher";

export interface GenerateFromSourceOptions {
  sourceId: string;
  contentType: ContentType;
  style: ImprovisationStyle;
  approvalMode?: ApprovalMode;
  targetChannelIds?: string[];
  ruleId?: string;
  customInstruction?: string;
  forceResync?: boolean;
  scheduledFor?: Date | null;
}

export async function getOrCreateBrandKit() {
  return prisma.brandKit.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
}

export async function generateContentFromSource(options: GenerateFromSourceOptions) {
  const source = await prisma.source.findUnique({ where: { id: options.sourceId } });
  if (!source) {
    throw new Error(`Source not found: ${options.sourceId}`);
  }

  let sourceTitle = source.lastExtractedTitle || source.name;
  let sourceBody = source.lastExtractedBody || source.rawContent || "";

  if (options.forceResync || !sourceBody) {
    const extracted = await ingestSource(source.id);
    sourceTitle = extracted.title;
    sourceBody = extracted.body;
  }

  const brandKit = await getOrCreateBrandKit();
  const improvised = await improviseContent({
    sourceTitle,
    sourceBody,
    contentType: options.contentType,
    style: options.style,
    brandKit,
    customInstruction: options.customInstruction,
  });

  const initialStatus =
    options.scheduledFor
      ? "SCHEDULED"
      : options.approvalMode === "AUTO_PUBLISH"
        ? "APPROVED"
        : "PENDING_APPROVAL";

  const created = await prisma.contentItem.create({
    data: {
      sourceId: source.id,
      ruleId: options.ruleId || null,
      contentType: options.contentType,
      style: options.style,
      status: initialStatus,
      title: improvised.title,
      hook: improvised.hook,
      headline: improvised.headline,
      subheadline: improvised.subheadline,
      keyPointsJson: JSON.stringify(improvised.keyPoints),
      cta: improvised.cta,
      caption: improvised.caption,
      hashtags: improvised.hashtags,
      visualPrompt: improvised.visualPrompt,
      storyboardJson: JSON.stringify(improvised.storyboard),
      targetChannelIds: JSON.stringify(options.targetChannelIds || []),
      scheduledFor: options.scheduledFor || null,
      aiProvider: improvised.aiProvider,
    },
  });

  const media =
    options.contentType === "POSTER"
      ? await generatePosterAsset(created.id, improvised, brandKit)
      : await generateShortVideoAsset(created.id, improvised, brandKit);

  const updated = await prisma.contentItem.update({
    where: { id: created.id },
    data: {
      assetUrl: media.assetUrl,
      thumbnailUrl: media.thumbnailUrl,
    },
  });

  if (options.approvalMode === "AUTO_PUBLISH" && !options.scheduledFor) {
    await publishContentToChannels(updated.id, options.targetChannelIds);
    return prisma.contentItem.findUnique({ where: { id: updated.id } });
  }

  return updated;
}

export async function runAutomationRule(ruleId: string) {
  const rule = await prisma.automationRule.findUnique({
    where: { id: ruleId },
    include: { source: true },
  });

  if (!rule) {
    throw new Error(`Automation rule not found: ${ruleId}`);
  }

  let channelIds: string[] = [];
  try {
    channelIds = JSON.parse(rule.targetChannelIds) as string[];
  } catch {
    channelIds = [];
  }

  const formats: ContentType[] =
    rule.contentType === "BOTH"
      ? ["POSTER", "SHORT_VIDEO"]
      : [rule.contentType as ContentType];

  const createdIds: string[] = [];

  for (const format of formats) {
    const item = await generateContentFromSource({
      sourceId: rule.sourceId,
      contentType: format,
      style: rule.style as ImprovisationStyle,
      approvalMode: rule.approvalMode as ApprovalMode,
      targetChannelIds: channelIds,
      ruleId: rule.id,
      forceResync: true,
    });
    if (item) {
      createdIds.push(item.id);
    }
  }

  await prisma.automationRule.update({
    where: { id: rule.id },
    data: { lastRunAt: new Date() },
  });

  return { ruleId: rule.id, createdIds };
}

export async function processDueScheduledContent() {
  const dueItems = await prisma.contentItem.findMany({
    where: {
      status: "SCHEDULED",
      scheduledFor: {
        lte: new Date(),
      },
    },
  });

  const results = [];
  for (const item of dueItems) {
    try {
      const res = await publishContentToChannels(item.id);
      results.push({ id: item.id, ok: true, delivered: res.delivered });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await prisma.contentItem.update({
        where: { id: item.id },
        data: { status: "FAILED", errorMessage: message },
      });
      results.push({ id: item.id, ok: false, error: message });
    }
  }

  return results;
}
