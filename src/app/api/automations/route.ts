import { NextResponse } from "next/server";
import { z } from "zod";
import cron from "node-cron";
import { prisma } from "@/lib/prisma";
import { refreshAutomationSchedules } from "@/lib/scheduler";

const createRuleSchema = z.object({
  name: z.string().min(2).max(120),
  sourceId: z.string().min(1),
  contentType: z.enum(["POSTER", "SHORT_VIDEO", "BOTH"]),
  style: z.enum([
    "VIRAL_HOOK",
    "EDUCATIONAL",
    "PROMO_URGENCY",
    "STORYTELLING",
    "PROBLEM_SOLUTION",
  ]),
  cronExpression: z.string().min(5),
  approvalMode: z.enum(["REQUIRE_APPROVAL", "AUTO_PUBLISH"]),
  targetChannelIds: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const rules = await prisma.automationRule.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      source: { select: { id: true, name: true, type: true } },
      _count: { select: { contents: true } },
    },
  });
  return NextResponse.json(rules);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createRuleSchema.parse(body);

    if (!cron.validate(parsed.cronExpression)) {
      return NextResponse.json(
        { error: "Format cron expression tidak valid (contoh: 0 9 * * *)" },
        { status: 400 }
      );
    }

    const created = await prisma.automationRule.create({
      data: {
        name: parsed.name,
        sourceId: parsed.sourceId,
        contentType: parsed.contentType,
        style: parsed.style,
        cronExpression: parsed.cronExpression,
        approvalMode: parsed.approvalMode,
        targetChannelIds: JSON.stringify(parsed.targetChannelIds),
        isActive: parsed.isActive,
      },
      include: {
        source: { select: { id: true, name: true, type: true } },
        _count: { select: { contents: true } },
      },
    });

    await refreshAutomationSchedules();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
