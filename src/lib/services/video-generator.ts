import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import type { BrandKit } from "@prisma/client";
import type { ImprovisedContent, StoryboardScene } from "@/lib/types";

const execFileAsync = promisify(execFile);

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 4) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(0, maxCharsPerLine - 3))}...`;
  }

  return lines;
}

function buildSceneSvg(
  scene: StoryboardScene,
  sceneIndex: number,
  totalScenes: number,
  brandKit: BrandKit
): string {
  const width = 1080;
  const height = 1920;
  const primary = brandKit.primaryColor || "#6366F1";
  const accent = brandKit.accentColor || "#F59E0B";
  const bg = brandKit.backgroundColor || "#0F172A";

  const headlineLines = wrapText(scene.headline, 18, 4);
  const bodyLines = wrapText(scene.body, 32, 4);

  const headlineStartY = 660;
  const headlineLineHeight = 96;
  const bodyStartY = headlineStartY + headlineLines.length * headlineLineHeight + 54;

  const progressBars = Array.from({ length: totalScenes })
    .map((_, idx) => {
      const gap = 16;
      const totalWidth = width - 160;
      const barWidth = (totalWidth - gap * (totalScenes - 1)) / totalScenes;
      const x = 80 + idx * (barWidth + gap);
      const fill = idx <= sceneIndex ? accent : "rgba(255,255,255,0.22)";
      return `<rect x="${x}" y="90" width="${barWidth}" height="10" rx="5" fill="${fill}" />`;
    })
    .join("");

  const headlineSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="90" y="${headlineStartY + idx * headlineLineHeight}" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="78" font-weight="900" letter-spacing="-1">${escapeXml(line)}</text>`
    )
    .join("");

  const bodySvg = bodyLines
    .map(
      (line, idx) =>
        `<text x="90" y="${bodyStartY + idx * 54}" fill="#E2E8F0" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="500">${escapeXml(line)}</text>`
    )
    .join("");

  const isLast = sceneIndex === totalScenes - 1;
  const cx = sceneIndex % 2 === 0 ? "82%" : "18%";
  const cy = sceneIndex % 2 === 0 ? "22%" : "78%";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="vbg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bg}" />
        <stop offset="50%" stop-color="#1E1B4B" />
        <stop offset="100%" stop-color="#020617" />
      </linearGradient>
      <radialGradient id="vglow" cx="${cx}" cy="${cy}" r="55%">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.65" />
        <stop offset="100%" stop-color="${primary}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="vpill" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${primary}" />
        <stop offset="100%" stop-color="${accent}" />
      </linearGradient>
    </defs>

    <rect width="${width}" height="${height}" fill="url(#vbg)" />
    <rect width="${width}" height="${height}" fill="url(#vglow)" />

    ${progressBars}

    <rect x="90" y="150" width="360" height="60" rx="30" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
    <circle cx="126" cy="180" r="12" fill="${accent}" />
    <text x="154" y="190" fill="#F8FAFC" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(brandKit.name.slice(0, 22))}</text>

    <text x="990" y="190" text-anchor="end" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">0${sceneIndex + 1} / 0${totalScenes}</text>

    <rect x="90" y="490" width="340" height="58" rx="14" fill="rgba(245,158,11,0.18)" stroke="${accent}" stroke-width="2" />
    <text x="118" y="528" fill="${accent}" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="800">${escapeXml((scene.accentTag || scene.label).slice(0, 22))}</text>

    ${headlineSvg}
    ${bodySvg}

    ${
      isLast
        ? `<rect x="90" y="1520" width="900" height="116" rx="28" fill="url(#vpill)" />
           <text x="540" y="1592" text-anchor="middle" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="800">${escapeXml(brandKit.defaultCta.slice(0, 36))}</text>`
        : `<rect x="90" y="1560" width="900" height="4" rx="2" fill="rgba(255,255,255,0.16)" />
           <rect x="90" y="1560" width="${Math.round(((sceneIndex + 1) / totalScenes) * 900)}" height="4" rx="2" fill="${accent}" />`
    }

    <text x="90" y="1770" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="600">${escapeXml(brandKit.tagline.slice(0, 48))}</text>
  </svg>`;
}

function resolveFfmpegBinary(): string {
  if (process.env.FFMPEG_PATH && process.env.FFMPEG_PATH.trim()) {
    return process.env.FFMPEG_PATH.trim();
  }
  if (typeof ffmpegPath === "string" && ffmpegPath.length > 0) {
    return ffmpegPath;
  }
  return "ffmpeg";
}

export async function generateShortVideoAsset(
  contentId: string,
  content: ImprovisedContent,
  brandKit: BrandKit
): Promise<{ assetUrl: string; thumbnailUrl: string }> {
  const videoDir = path.join(process.cwd(), "public", "generated", "videos");
  const thumbDir = path.join(process.cwd(), "public", "generated", "posters");
  await fs.mkdir(videoDir, { recursive: true });
  await fs.mkdir(thumbDir, { recursive: true });

  const scenes =
    content.storyboard && content.storyboard.length > 0
      ? content.storyboard.slice(0, 5)
      : [
          {
            sceneNumber: 1,
            label: "HOOK",
            headline: content.headline,
            body: content.subheadline,
            durationSec: 3,
            accentTag: "HIGHLIGHT",
          },
          {
            sceneNumber: 2,
            label: "CTA",
            headline: content.cta,
            body: brandKit.tagline,
            durationSec: 3,
            accentTag: "ACTION",
          },
        ];

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "mkt-video-"));
  const stamp = Date.now();
  const videoFileName = `video-${contentId}-${stamp}.mp4`;
  const thumbFileName = `thumb-${contentId}-${stamp}.png`;
  const outputVideoPath = path.join(videoDir, videoFileName);
  const outputThumbPath = path.join(thumbDir, thumbFileName);

  try {
    const framePaths: string[] = [];

    for (let i = 0; i < scenes.length; i++) {
      const svgBuffer = Buffer.from(buildSceneSvg(scenes[i], i, scenes.length, brandKit));
      const framePath = path.join(tempDir, `scene-${i}.png`);
      await sharp(svgBuffer).png({ quality: 90 }).toFile(framePath);
      framePaths.push(framePath);

      if (i === 0) {
        await fs.copyFile(framePath, outputThumbPath);
      }
    }

    const ffmpeg = resolveFfmpegBinary();
    const args: string[] = ["-y"];

    for (let i = 0; i < scenes.length; i++) {
      const duration = Math.max(2, Math.min(5, Number(scenes[i].durationSec) || 3));
      args.push("-loop", "1", "-t", String(duration), "-i", framePaths[i]);
    }

    if (scenes.length === 1) {
      args.push(
        "-vf",
        "fps=30,format=yuv420p",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-movflags",
        "+faststart",
        outputVideoPath
      );
    } else {
      const transitionDur = 0.45;
      const filterParts: string[] = [];

      for (let i = 0; i < scenes.length; i++) {
        filterParts.push(`[${i}:v]fps=30,format=yuv420p,setsar=1[v${i}]`);
      }

      let currentLabel = "v0";
      let offset = Math.max(1, (Number(scenes[0].durationSec) || 3) - transitionDur);

      for (let i = 1; i < scenes.length; i++) {
        const nextLabel = i === scenes.length - 1 ? "vout" : `vx${i}`;
        filterParts.push(
          `[${currentLabel}][v${i}]xfade=transition=fade:duration=${transitionDur}:offset=${offset.toFixed(2)}[${nextLabel}]`
        );
        currentLabel = nextLabel;
        offset += Math.max(1, (Number(scenes[i].durationSec) || 3) - transitionDur);
      }

      args.push(
        "-filter_complex",
        filterParts.join(";"),
        "-map",
        "[vout]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        outputVideoPath
      );
    }

    await execFileAsync(ffmpeg, args, { timeout: 90000 });

    return {
      assetUrl: `/generated/videos/${videoFileName}`,
      thumbnailUrl: `/generated/posters/${thumbFileName}`,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
