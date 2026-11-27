import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/lib/queue";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let channelIds: string[] | undefined;

    try {
      const body = (await request.json()) as { targetChannelIds?: string[] };
      if (Array.isArray(body.targetChannelIds) && body.targetChannelIds.length > 0) {
        channelIds = body.targetChannelIds;
      }
    } catch {
      channelIds = undefined;
    }

    const { jobLog, result } = await enqueueJob(
      "PUBLISH_CONTENT",
      {
        contentItemId: id,
        targetChannelIds: channelIds,
      },
      { awaitLocal: true }
    );

    const updated = await prisma.contentItem.findUnique({
      where: { id },
      include: {
        source: { select: { id: true, name: true, type: true } },
        deliveryLogs: {
          orderBy: { sentAt: "desc" },
          include: { channel: { select: { name: true, platform: true } } },
        },
      },
    });

    return NextResponse.json({ jobLog, result, content: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
