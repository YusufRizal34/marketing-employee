import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrCreateBrandKit } from "@/lib/services/pipeline";

const brandSchema = z.object({
  name: z.string().min(1).max(80),
  tagline: z.string().max(140),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  toneOfVoice: z.string().max(300),
  targetAudience: z.string().max(300),
  defaultCta: z.string().max(100),
  defaultHashtags: z.string().max(300),
  language: z.string().max(40),
});

export async function GET() {
  const brand = await getOrCreateBrandKit();
  return NextResponse.json(brand);
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const data = brandSchema.parse(body);

    const updated = await prisma.brandKit.upsert({
      where: { id: "default" },
      update: data,
      create: { id: "default", ...data },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid payload" },
      { status: 400 }
    );
  }
}
