import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/lib/queue";

const generateSchema = z.object({
  sourceId: z.string().min(1),
  contentType: z.enum(["POSTER", "SHORT_VIDEO"]),
  style: z.enum([
    "VIRAL_HOOK",
    "EDUCATIONAL",
    "PROMO_URGENCY",
    "STORYTELLING",
    "PROBLEM_SOLUTION",
  ]),
  approvalMode: z.enum(["REQUIRE_APPROVAL", "AUTO_PUBLISH"]).default("REQUIRE_APPROVAL"),
  targetChannelIds: z.array(z.string()).optional().default([]),
  customInstruction: z.string().max(500).optional(),
  scheduledFor: z.string().optional().nullable(),
});

export async function GET() {
  const contents = await prisma.contentItem.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      source: { select: { id: true, name: true, type: true } },
      deliveryLogs: {
        orderBy: { sentAt: "desc" },
        include: { channel: { select: { name: true, platform: true } } },
      },
    },
  });
  return NextResponse.json(contents);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = generateSchema.parse(body);

    const { jobLog, result } = await enqueueJob(
      "GENERATE_CONTENT",
      {
        sourceId: parsed.sourceId,
        contentType: parsed.contentType,
        style: parsed.style,
        approvalMode: parsed.approvalMode,
        targetChannelIds: parsed.targetChannelIds,
        customInstruction: parsed.customInstruction,
        scheduledFor: parsed.scheduledFor || null,
      },
      { awaitLocal: true }
    );

    return NextResponse.json({ jobLog, content: result }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
