import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isRedisEnabled } from "@/lib/queue";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      database: "connected",
      queueMode: isRedisEnabled() ? "BULLMQ" : "LOCAL_DB",
      aiMode: process.env.GEMINI_API_KEY?.trim() ? "GEMINI_API" : "LOCAL_TEMPLATE",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
