import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { BrandKit } from "@prisma/client";
import type { ImprovisedContent } from "@/lib/types";
import { generateAiBackgroundBuffer } from "@/lib/services/ai-improviser";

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

function buildPosterSvg(content: ImprovisedContent, brandKit: BrandKit, hasPhotoBg: boolean): string {
  const width = 1080;
  const height = 1350;
  const primary = brandKit.primaryColor || "#6366F1";
  const accent = brandKit.accentColor || "#F59E0B";
  const bg = brandKit.backgroundColor || "#0F172A";

  const headlineLines = wrapText(content.headline, 22, 3);
  const subLines = wrapText(content.subheadline, 44, 2);
  const points = content.keyPoints.slice(0, 3);

  const headlineStartY = 330;
  const headlineLineHeight = 84;
  const subStartY = headlineStartY + headlineLines.length * headlineLineHeight + 28;
  const cardsStartY = Math.max(660, subStartY + subLines.length * 42 + 48);

  const headlineSvg = headlineLines
    .map(
      (line, idx) =>
        `<text x="84" y="${headlineStartY + idx * headlineLineHeight}" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="70" font-weight="800" letter-spacing="-1">${escapeXml(line)}</text>`
    )
    .join("");

  const subSvg = subLines
    .map(
      (line, idx) =>
        `<text x="84" y="${subStartY + idx * 42}" fill="#CBD5E1" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="500">${escapeXml(line)}</text>`
    )
    .join("");

  const pointsSvg = points
    .map((point, idx) => {
      const y = cardsStartY + idx * 116;
      const wrapped = wrapText(point, 44, 2);
      return `
        <rect x="84" y="${y}" width="912" height="96" rx="20" fill="rgba(15, 23, 42, 0.72)" stroke="rgba(255,255,255,0.14)" stroke-width="2" />
        <circle cx="136" cy="${y + 48}" r="22" fill="${accent}" />
        <text x="136" y="${y + 57}" text-anchor="middle" fill="#0F172A" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="800">${idx + 1}</text>
        ${wrapped
          .map(
            (line, lineIdx) =>
              `<text x="180" y="${y + (wrapped.length === 1 ? 56 : 42 + lineIdx * 32)}" fill="#F8FAFC" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="600">${escapeXml(line)}</text>`
          )
          .join("")}
      `;
    })
    .join("");

  const ctaY = 1110;
  const hookShort = escapeXml(wrapText(content.hook, 54, 1)[0] || brandKit.tagline);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bg}" stop-opacity="${hasPhotoBg ? "0.86" : "1"}" />
        <stop offset="55%" stop-color="#1E1B4B" stop-opacity="${hasPhotoBg ? "0.78" : "1"}" />
        <stop offset="100%" stop-color="${bg}" stop-opacity="${hasPhotoBg ? "0.94" : "1"}" />
      </linearGradient>
      <radialGradient id="glow1" cx="85%" cy="15%" r="48%">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.55" />
        <stop offset="100%" stop-color="${primary}" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="glow2" cx="15%" cy="88%" r="42%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.35" />
        <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="ctaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${primary}" />
        <stop offset="100%" stop-color="${accent}" />
      </linearGradient>
    </defs>

    <rect width="${width}" height="${height}" fill="url(#bgGrad)" />
    <rect width="${width}" height="${height}" fill="url(#glow1)" />
    <rect width="${width}" height="${height}" fill="url(#glow2)" />

    <rect x="44" y="44" width="${width - 88}" height="${height - 88}" rx="36" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />

    <rect x="84" y="96" width="380" height="54" rx="27" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" />
    <circle cx="116" cy="123" r="10" fill="${accent}" />
    <text x="142" y="132" fill="#F8FAFC" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(brandKit.name.slice(0, 24))}</text>

    <rect x="84" y="190" width="912" height="56" rx="14" fill="rgba(245, 158, 11, 0.16)" stroke="${accent}" stroke-width="1.5" />
    <text x="110" y="227" fill="${accent}" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700">${hookShort}</text>

    ${headlineSvg}
    ${subSvg}
    ${pointsSvg}

    <rect x="84" y="${ctaY}" width="912" height="92" rx="24" fill="url(#ctaGrad)" />
    <text x="540" y="${ctaY + 57}" text-anchor="middle" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800">${escapeXml(content.cta.slice(0, 40))}</text>

    <text x="84" y="1264" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600">${escapeXml(brandKit.tagline.slice(0, 52))}</text>
    <text x="996" y="1264" text-anchor="end" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600">${escapeXml(content.hashtags.split(" ").slice(0, 2).join(" "))}</text>
  </svg>`;
}

export async function generatePosterAsset(
  contentId: string,
  content: ImprovisedContent,
  brandKit: BrandKit
): Promise<{ assetUrl: string; thumbnailUrl: string }> {
  const outputDir = path.join(process.cwd(), "public", "generated", "posters");
  await fs.mkdir(outputDir, { recursive: true });

  const fileName = `poster-${contentId}-${Date.now()}.png`;
  const outputPath = path.join(outputDir, fileName);

  const aiBgBuffer = await generateAiBackgroundBuffer(content.visualPrompt);
  const svgOverlay = Buffer.from(buildPosterSvg(content, brandKit, Boolean(aiBgBuffer)));

  if (aiBgBuffer) {
    await sharp(aiBgBuffer)
      .resize(1080, 1350, { fit: "cover" })
      .composite([{ input: svgOverlay, top: 0, left: 0 }])
      .png({ quality: 92 })
      .toFile(outputPath);
  } else {
    await sharp(svgOverlay).png({ quality: 92 }).toFile(outputPath);
  }

  const publicUrl = `/generated/posters/${fileName}`;
  return {
    assetUrl: publicUrl,
    thumbnailUrl: publicUrl,
  };
}
