import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const updateContentSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  caption: z.string().optional(),
  hashtags: z.string().optional(),
  cta: z.string().optional(),
  status: z
    .enum([
      "DRAFT",
      "PENDING_APPROVAL",
      "APPROVED",
      "SCHEDULED",
      "PUBLISHED",
      "FAILED",
      "REJECTED",
    ])
    .optional(),
  scheduledFor: z.string().nullable().optional(),
  targetChannelIds: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateContentSchema.parse(body);

    const updated = await prisma.contentItem.update({
      where: { id },
      data: {
        ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        ...(parsed.caption !== undefined ? { caption: parsed.caption } : {}),
        ...(parsed.hashtags !== undefined ? { hashtags: parsed.hashtags } : {}),
        ...(parsed.cta !== undefined ? { cta: parsed.cta } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.scheduledFor !== undefined
          ? { scheduledFor: parsed.scheduledFor ? new Date(parsed.scheduledFor) : null }
          : {}),
        ...(parsed.targetChannelIds !== undefined
          ? { targetChannelIds: JSON.stringify(parsed.targetChannelIds) }
          : {}),
      },
      include: {
        source: { select: { id: true, name: true, type: true } },
        deliveryLogs: {
          orderBy: { sentAt: "desc" },
          include: { channel: { select: { name: true, platform: true } } },
        },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.contentItem.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
