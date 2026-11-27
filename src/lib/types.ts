export type ContentType = "POSTER" | "SHORT_VIDEO";
export type RuleContentType = "POSTER" | "SHORT_VIDEO" | "BOTH";
export type SourceType = "URL" | "RSS" | "MANUAL_TEXT";
export type ImprovisationStyle =
  | "VIRAL_HOOK"
  | "EDUCATIONAL"
  | "PROMO_URGENCY"
  | "STORYTELLING"
  | "PROBLEM_SOLUTION";

export type ChannelPlatform =
  | "INSTAGRAM"
  | "TIKTOK"
  | "YOUTUBE_SHORTS"
  | "TELEGRAM"
  | "WHATSAPP"
  | "WEBHOOK";

export type ApprovalMode = "REQUIRE_APPROVAL" | "AUTO_PUBLISH";

export interface StoryboardScene {
  sceneNumber: number;
  label: string;
  headline: string;
  body: string;
  durationSec: number;
  accentTag?: string;
}

export interface ImprovisedContent {
  title: string;
  hook: string;
  headline: string;
  subheadline: string;
  keyPoints: string[];
  cta: string;
  caption: string;
  hashtags: string;
  visualPrompt: string;
  storyboard: StoryboardScene[];
  aiProvider: "GEMINI_API" | "LOCAL_TEMPLATE";
}

export const STYLE_LABELS: Record<ImprovisationStyle, string> = {
  VIRAL_HOOK: "Viral Hook & Scroll-Stopper",
  EDUCATIONAL: "Edukasi & Tips Praktis",
  PROMO_URGENCY: "Promo & Urgency (FOMO)",
  STORYTELLING: "Storytelling Emosional",
  PROBLEM_SOLUTION: "Problem → Solution",
};

export const PLATFORM_LABELS: Record<ChannelPlatform, string> = {
  INSTAGRAM: "Instagram (Reels / Feed)",
  TIKTOK: "TikTok",
  YOUTUBE_SHORTS: "YouTube Shorts",
  TELEGRAM: "Telegram Channel / Group",
  WHATSAPP: "WhatsApp Business",
  WEBHOOK: "Custom Webhook (n8n / Make / API)",
};
