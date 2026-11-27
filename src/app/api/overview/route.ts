import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isRedisEnabled } from "@/lib/queue";
import { ensureSchedulerStarted } from "@/lib/scheduler";
import { getOrCreateBrandKit } from "@/lib/services/pipeline";

export async function GET() {
  ensureSchedulerStarted();

  const [
    brandKit,
    sourcesCount,
    channelsCount,
    activeRulesCount,
    totalContents,
    pendingApprovalCount,
    publishedCount,
    posterCount,
    videoCount,
    recentContents,
    recentJobs,
    recentDeliveries,
  ] = await Promise.all([
    getOrCreateBrandKit(),
    prisma.source.count(),
    prisma.channel.count({ where: { isActive: true } }),
    prisma.automationRule.count({ where: { isActive: true } }),
    prisma.contentItem.count(),
    prisma.contentItem.count({ where: { status: "PENDING_APPROVAL" } }),
    prisma.contentItem.count({ where: { status: "PUBLISHED" } }),
    prisma.contentItem.count({ where: { contentType: "POSTER" } }),
    prisma.contentItem.count({ where: { contentType: "SHORT_VIDEO" } }),
    prisma.contentItem.findMany({
      take: 6,
      orderBy: { createdAt: "desc" },
      include: { source: { select: { name: true, type: true } } },
    }),
    prisma.jobLog.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
    }),
    prisma.deliveryLog.findMany({
      take: 10,
      orderBy: { sentAt: "desc" },
      include: {
        channel: { select: { name: true, platform: true } },
        contentItem: { select: { title: true, contentType: true } },
      },
    }),
  ]);

  return NextResponse.json({
    system: {
      queueMode: isRedisEnabled() ? "BULLMQ" : "LOCAL_DB",
      aiMode: process.env.GEMINI_API_KEY?.trim() ? "GEMINI_API" : "LOCAL_TEMPLATE",
      schedulerActive: process.env.ENABLE_LOCAL_SCHEDULER !== "false",
    },
    brandKit,
    stats: {
      sourcesCount,
      channelsCount,
      activeRulesCount,
      totalContents,
      pendingApprovalCount,
      publishedCount,
      posterCount,
      videoCount,
    },
    recentContents,
    recentJobs,
    recentDeliveries,
  });
}
