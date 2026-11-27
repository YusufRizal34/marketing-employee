import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isRedisEnabled } from "@/lib/queue";

export async function GET() {
  const [jobs, deliveries] = await Promise.all([
    prisma.jobLog.findMany({
      take: 30,
      orderBy: { createdAt: "desc" },
    }),
    prisma.deliveryLog.findMany({
      take: 30,
      orderBy: { sentAt: "desc" },
      include: {
        channel: { select: { name: true, platform: true } },
        contentItem: { select: { title: true, contentType: true } },
      },
    }),
  ]);

  return NextResponse.json({
    queueMode: isRedisEnabled() ? "BULLMQ" : "LOCAL_DB",
    jobs,
    deliveries,
  });
}
