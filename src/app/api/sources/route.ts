import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ingestSource } from "@/lib/services/source-ingestor";

const createSourceSchema = z.object({
  name: z.string().min(2).max(120),
  type: z.enum(["URL", "RSS", "MANUAL_TEXT"]),
  url: z.string().url().optional().or(z.literal("")),
  rawContent: z.string().optional(),
  syncNow: z.boolean().optional().default(true),
});

export async function GET() {
  const sources = await prisma.source.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { contents: true, rules: true },
      },
    },
  });
  return NextResponse.json(sources);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createSourceSchema.parse(body);

    if ((parsed.type === "URL" || parsed.type === "RSS") && !parsed.url) {
      return NextResponse.json(
        { error: "URL wajib diisi untuk tipe URL atau RSS" },
        { status: 400 }
      );
    }

    if (parsed.type === "MANUAL_TEXT" && !parsed.rawContent?.trim()) {
      return NextResponse.json(
        { error: "Konten teks wajib diisi untuk tipe Manual Brief" },
        { status: 400 }
      );
    }

    const created = await prisma.source.create({
      data: {
        name: parsed.name,
        type: parsed.type,
        url: parsed.url || null,
        rawContent: parsed.rawContent || null,
      },
    });

    let syncError: string | null = null;
    if (parsed.syncNow) {
      try {
        await ingestSource(created.id);
      } catch (err) {
        syncError = err instanceof Error ? err.message : String(err);
      }
    }

    const fresh = await prisma.source.findUnique({
      where: { id: created.id },
      include: { _count: { select: { contents: true, rules: true } } },
    });

    return NextResponse.json({ source: fresh, syncError }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid source payload" },
      { status: 400 }
    );
  }
}
