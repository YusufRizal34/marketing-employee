import { GoogleGenAI } from "@google/genai";
import type { BrandKit } from "@prisma/client";
import type { ContentType, ImprovisationStyle, ImprovisedContent, StoryboardScene } from "@/lib/types";
import { STYLE_LABELS } from "@/lib/types";

interface ImproviseInput {
  sourceTitle: string;
  sourceBody: string;
  contentType: ContentType;
  style: ImprovisationStyle;
  brandKit: BrandKit;
  customInstruction?: string;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
}

function buildLocalImprovisation(input: ImproviseInput): ImprovisedContent {
  const sentences = splitSentences(input.sourceBody);
  const coreTopic = input.sourceTitle || sentences[0] || input.brandKit.name;
  const shortTopic = coreTopic.length > 64 ? `${coreTopic.slice(0, 61)}...` : coreTopic;

  const hookByStyle: Record<ImprovisationStyle, string> = {
    VIRAL_HOOK: `STOP SCROLL! Ini alasan kenapa ${shortTopic} wajib kamu tahu hari ini`,
    EDUCATIONAL: `3 Fakta Penting soal ${shortTopic} yang sering terlewat`,
    PROMO_URGENCY: `TERBATAS! Jangan lewatkan kesempatan dari ${shortTopic}`,
    STORYTELLING: `Awalnya ragu, tapi setelah tahu ${shortTopic} hasilnya bikin kaget`,
    PROBLEM_SOLUTION: `Masih pusing cari solusi? ${shortTopic} bisa jadi jawabannya`,
  };

  const headlineByStyle: Record<ImprovisationStyle, string> = {
    VIRAL_HOOK: shortTopic.toUpperCase(),
    EDUCATIONAL: `Panduan Cepat: ${shortTopic}`,
    PROMO_URGENCY: `PROMO SPESIAL: ${shortTopic}`,
    STORYTELLING: `Cerita di Balik ${shortTopic}`,
    PROBLEM_SOLUTION: `Solusi Cerdas: ${shortTopic}`,
  };

  const keyPoints = [
    sentences[0] ? sentences[0].slice(0, 88) : `Kualitas unggulan langsung dari ${input.brandKit.name}`,
    sentences[1] ? sentences[1].slice(0, 88) : "Praktis, cepat diterapkan, dan relevan untuk kebutuhan harian",
    sentences[2] ? sentences[2].slice(0, 88) : "Dirancang khusus untuk hasil maksimal dan efisien",
  ];

  const hook = hookByStyle[input.style];
  const headline = headlineByStyle[input.style];
  const subheadline = sentences[0]
    ? sentences[0].slice(0, 120)
    : `${input.brandKit.tagline} — solusi tepat untuk ${input.brandKit.targetAudience}`;

  const cta = input.brandKit.defaultCta || "Klik Link di Bio Sekarang!";
  const hashtags = input.brandKit.defaultHashtags || "#marketing #kontenkreatif #bisnis";

  const caption = [
    hook,
    "",
    ...keyPoints.map((p) => `• ${p}`),
    "",
    `👉 ${cta}`,
    "",
    hashtags,
  ].join("\n");

  const storyboard: StoryboardScene[] = [
    {
      sceneNumber: 1,
      label: "HOOK",
      headline: hook,
      body: input.brandKit.tagline,
      durationSec: 3,
      accentTag: STYLE_LABELS[input.style].toUpperCase(),
    },
    {
      sceneNumber: 2,
      label: "VALUE 01",
      headline: "Kenapa Ini Penting?",
      body: keyPoints[0],
      durationSec: 3,
      accentTag: "HIGHLIGHT",
    },
    {
      sceneNumber: 3,
      label: "VALUE 02",
      headline: "Keunggulan Utama",
      body: keyPoints[1],
      durationSec: 3,
      accentTag: "BENEFIT",
    },
    {
      sceneNumber: 4,
      label: "CALL TO ACTION",
      headline: cta,
      body: `${input.brandKit.name} • ${keyPoints[2]}`,
      durationSec: 3,
      accentTag: "ACTION NOW",
    },
  ];

  return {
    title: `${input.contentType === "POSTER" ? "Poster" : "Short Video"}: ${shortTopic}`,
    hook,
    headline,
    subheadline,
    keyPoints,
    cta,
    caption,
    hashtags,
    visualPrompt: `Modern high-converting commercial marketing visual for ${shortTopic}, clean studio lighting, bold editorial composition, palette ${input.brandKit.primaryColor} and ${input.brandKit.accentColor}, no text`,
    storyboard,
    aiProvider: "LOCAL_TEMPLATE",
  };
}

function parseJsonSafely(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

export async function improviseContent(input: ImproviseInput): Promise<ImprovisedContent> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildLocalImprovisation(input);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-2.5-flash";

    const prompt = `Kamu adalah Senior Creative Director & Performance Marketer.
Ubah materi mentah berikut menjadi konten marketing ${input.contentType === "POSTER" ? "POSTER (1080x1350)" : "VIDEO PENDEK VERTIKAL 9:16 (12 detik, 4 scene)"} dengan improvisasi kreatif yang kuat, persuasif, dan siap tayang.

BRAND KIT:
- Nama Brand: ${input.brandKit.name}
- Tagline: ${input.brandKit.tagline}
- Tone of Voice: ${input.brandKit.toneOfVoice}
- Target Audience: ${input.brandKit.targetAudience}
- Default CTA: ${input.brandKit.defaultCta}
- Bahasa: ${input.brandKit.language}

GAYA IMPROVISASI: ${STYLE_LABELS[input.style]}
${input.customInstruction ? `INSTRUKSI TAMBAHAN: ${input.customInstruction}` : ""}

SOURCE TITLE:
${input.sourceTitle}

SOURCE CONTENT:
${input.sourceBody.slice(0, 2500)}

Kembalikan HANYA JSON valid dengan struktur tepat berikut:
{
  "title": "Judul internal campaign singkat",
  "hook": "Kalimat pembuka scroll-stopper maksimal 90 karakter",
  "headline": "Headline utama tajam maksimal 55 karakter",
  "subheadline": "Subheadline pendukung maksimal 110 karakter",
  "keyPoints": ["Poin manfaat 1 max 75 karakter", "Poin manfaat 2 max 75 karakter", "Poin manfaat 3 max 75 karakter"],
  "cta": "Call to action singkat max 40 karakter",
  "caption": "Caption sosmed lengkap dengan emoji & paragraf rapi",
  "hashtags": "#tag1 #tag2 #tag3 #tag4 #tag5",
  "visualPrompt": "English prompt for a clean background photography/illustration without any text",
  "storyboard": [
    { "sceneNumber": 1, "label": "HOOK", "headline": "Teks besar scene 1", "body": "Teks pendukung scene 1", "durationSec": 3, "accentTag": "PERHATIAN" },
    { "sceneNumber": 2, "label": "INSIGHT", "headline": "Teks besar scene 2", "body": "Teks pendukung scene 2", "durationSec": 3, "accentTag": "FAKTA" },
    { "sceneNumber": 3, "label": "SOLUSI", "headline": "Teks besar scene 3", "body": "Teks pendukung scene 3", "durationSec": 3, "accentTag": "KEUNGGULAN" },
    { "sceneNumber": 4, "label": "CTA", "headline": "Teks besar scene 4", "body": "Teks pendukung scene 4", "durationSec": 3, "accentTag": "SEKARANG" }
  ]
}`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.85,
      },
    });

    const text = response.text || "";
    const parsed = parseJsonSafely(text);
    if (!parsed) {
      return buildLocalImprovisation(input);
    }

    const fallback = buildLocalImprovisation(input);
    const keyPoints = Array.isArray(parsed.keyPoints)
      ? parsed.keyPoints.map((v) => String(v)).slice(0, 3)
      : fallback.keyPoints;

    const storyboard = Array.isArray(parsed.storyboard) && parsed.storyboard.length >= 2
      ? (parsed.storyboard as Record<string, unknown>[]).slice(0, 5).map((scene, idx) => ({
          sceneNumber: idx + 1,
          label: String(scene.label || `SCENE ${idx + 1}`),
          headline: String(scene.headline || fallback.headline),
          body: String(scene.body || fallback.subheadline),
          durationSec: Math.min(5, Math.max(2, Number(scene.durationSec) || 3)),
          accentTag: String(scene.accentTag || "HIGHLIGHT"),
        }))
      : fallback.storyboard;

    return {
      title: String(parsed.title || fallback.title),
      hook: String(parsed.hook || fallback.hook),
      headline: String(parsed.headline || fallback.headline),
      subheadline: String(parsed.subheadline || fallback.subheadline),
      keyPoints: keyPoints.length > 0 ? keyPoints : fallback.keyPoints,
      cta: String(parsed.cta || fallback.cta),
      caption: String(parsed.caption || fallback.caption),
      hashtags: String(parsed.hashtags || fallback.hashtags),
      visualPrompt: String(parsed.visualPrompt || fallback.visualPrompt),
      storyboard,
      aiProvider: "GEMINI_API",
    };
  } catch (error) {
    console.error("Gemini improvisation failed, falling back to local template:", error);
    return buildLocalImprovisation(input);
  }
}

export async function generateAiBackgroundBuffer(visualPrompt: string): Promise<Buffer | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "imagen-3.0-generate-002";
    const result = await ai.models.generateImages({
      model,
      prompt: `${visualPrompt}, clean dark negative space for marketing typography, no text, no letters, no watermark`,
      config: {
        numberOfImages: 1,
        aspectRatio: "3:4",
      },
    });

    const imageBytes = result.generatedImages?.[0]?.image?.imageBytes;
    if (!imageBytes) return null;
    return Buffer.from(imageBytes, "base64");
  } catch {
    return null;
  }
}
