import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createChannelSchema = z.object({
  name: z.string().min(2).max(120),
  platform: z.enum([
    "INSTAGRAM",
    "TIKTOK",
    "YOUTUBE_SHORTS",
    "TELEGRAM",
    "WHATSAPP",
    "WEBHOOK",
  ]),
  config: z.record(z.string()).default({}),
  isActive: z.boolean().default(true),
  dryRun: z.boolean().default(true),
});

export async function GET() {
  const channels = await prisma.channel.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { deliveryLogs: true } },
    },
  });
  return NextResponse.json(channels);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createChannelSchema.parse(body);

    const created = await prisma.channel.create({
      data: {
        name: parsed.name,
        platform: parsed.platform,
        configJson: JSON.stringify(parsed.config),
        isActive: parsed.isActive,
        dryRun: parsed.dryRun,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
