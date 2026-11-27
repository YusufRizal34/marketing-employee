import fs from "node:fs/promises";
import path from "node:path";
import type { Channel, ContentItem } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function parseConfig(configJson: string): Record<string, string> {
  try {
    return JSON.parse(configJson) as Record<string, string>;
  } catch {
    return {};
  }
}

function getAbsoluteAssetUrl(relativePath: string | null): string | null {
  if (!relativePath) return null;
  if (relativePath.startsWith("http://") || relativePath.startsWith("https://")) {
    return relativePath;
  }
  const base = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${relativePath.startsWith("/") ? "" : "/"}${relativePath}`;
}

async function sendToTelegram(
  channel: Channel,
  content: ContentItem,
  config: Record<string, string>
): Promise<Record<string, unknown>> {
  const botToken = config.botToken?.trim();
  const chatId = config.chatId?.trim();
  if (!botToken || !chatId) {
    throw new Error("Telegram channel membutuhkan botToken dan chatId");
  }

  const caption = `${content.caption}\n\n${content.hashtags}`.slice(0, 1020);
  const endpoint = content.contentType === "SHORT_VIDEO" ? "sendVideo" : "sendPhoto";
  const fieldName = content.contentType === "SHORT_VIDEO" ? "video" : "photo";

  if (content.assetUrl && content.assetUrl.startsWith("/")) {
    const localPath = path.join(process.cwd(), "public", content.assetUrl);
    const fileBytes = await fs.readFile(localPath);
    const formData = new FormData();
    formData.append("chat_id", chatId);
    formData.append("caption", caption);
    const mime = content.contentType === "SHORT_VIDEO" ? "video/mp4" : "image/png";
    const filename = path.basename(localPath);
    formData.append(fieldName, new Blob([fileBytes], { type: mime }), filename);

    const res = await fetch(`https://api.telegram.org/bot${botToken}/${endpoint}`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(30000),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok || data.ok === false) {
      throw new Error(`Telegram API error: ${JSON.stringify(data)}`);
    }
    return data;
  }

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: caption }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || data.ok === false) {
    throw new Error(`Telegram API error: ${JSON.stringify(data)}`);
  }
  return data;
}

async function sendToInstagram(
  content: ContentItem,
  config: Record<string, string>
): Promise<Record<string, unknown>> {
  const igUserId = config.igUserId?.trim();
  const accessToken = config.accessToken?.trim();
  if (!igUserId || !accessToken) {
    throw new Error("Instagram channel membutuhkan igUserId dan accessToken (Meta Graph API)");
  }

  const mediaUrl = getAbsoluteAssetUrl(content.assetUrl);
  if (!mediaUrl || mediaUrl.includes("localhost") || mediaUrl.includes("127.0.0.1")) {
    throw new Error(
      "Meta Graph API membutuhkan public HTTPS URL (set APP_BASE_URL ke domain/ngrok publik atau aktifkan Dry Run untuk simulasi lokal)"
    );
  }

  const caption = `${content.caption}\n\n${content.hashtags}`;
  const isVideo = content.contentType === "SHORT_VIDEO";
  const createPayload = isVideo
    ? {
        media_type: "REELS",
        video_url: mediaUrl,
        caption,
        access_token: accessToken,
      }
    : {
        image_url: mediaUrl,
        caption,
        access_token: accessToken,
      };

  const createRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(createPayload),
    signal: AbortSignal.timeout(30000),
  });
  const createData = (await createRes.json()) as Record<string, unknown>;
  if (!createRes.ok || !createData.id) {
    throw new Error(`Instagram container error: ${JSON.stringify(createData)}`);
  }

  const publishRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      creation_id: createData.id,
      access_token: accessToken,
    }),
    signal: AbortSignal.timeout(30000),
  });
  const publishData = (await publishRes.json()) as Record<string, unknown>;
  if (!publishRes.ok) {
    throw new Error(`Instagram publish error: ${JSON.stringify(publishData)}`);
  }

  return { container: createData, published: publishData };
}

async function sendToWhatsApp(
  content: ContentItem,
  config: Record<string, string>
): Promise<Record<string, unknown>> {
  const phoneNumberId = config.phoneNumberId?.trim();
  const accessToken = config.accessToken?.trim();
  const recipient = config.recipientPhone?.trim();
  if (!phoneNumberId || !accessToken || !recipient) {
    throw new Error("WhatsApp channel membutuhkan phoneNumberId, accessToken, dan recipientPhone");
  }

  const mediaUrl = getAbsoluteAssetUrl(content.assetUrl);
  const caption = `${content.caption}\n\n${content.hashtags}`;
  const isVideo = content.contentType === "SHORT_VIDEO";

  const body =
    mediaUrl && !mediaUrl.includes("localhost")
      ? {
          messaging_product: "whatsapp",
          to: recipient,
          type: isVideo ? "video" : "image",
          [isVideo ? "video" : "image"]: {
            link: mediaUrl,
            caption,
          },
        }
      : {
          messaging_product: "whatsapp",
          to: recipient,
          type: "text",
          text: { body: caption },
        };

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(`WhatsApp Cloud API error: ${JSON.stringify(data)}`);
  }
  return data;
}

async function sendToWebhook(
  content: ContentItem,
  config: Record<string, string>
): Promise<Record<string, unknown>> {
  const webhookUrl = config.webhookUrl?.trim();
  if (!webhookUrl) {
    throw new Error("Webhook channel membutuhkan webhookUrl");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.secretHeader?.trim()) {
    headers["X-Webhook-Secret"] = config.secretHeader.trim();
  }

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      event: "marketing.content.publish",
      contentId: content.id,
      contentType: content.contentType,
      title: content.title,
      hook: content.hook,
      headline: content.headline,
      caption: content.caption,
      hashtags: content.hashtags,
      cta: content.cta,
      assetUrl: getAbsoluteAssetUrl(content.assetUrl),
      thumbnailUrl: getAbsoluteAssetUrl(content.thumbnailUrl),
      sentAt: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(20000),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Webhook HTTP ${res.status}: ${text.slice(0, 300)}`);
  }

  return { status: res.status, body: text.slice(0, 500) };
}

export async function publishContentToChannels(
  contentItemId: string,
  explicitChannelIds?: string[]
): Promise<{
  contentItemId: string;
  delivered: number;
  failed: number;
  logs: Array<{ channelId: string; platform: string; status: string; error?: string }>;
}> {
  const content = await prisma.contentItem.findUnique({
    where: { id: contentItemId },
  });
  if (!content) {
    throw new Error(`Content item not found: ${contentItemId}`);
  }

  let targetIds = explicitChannelIds;
  if (!targetIds || targetIds.length === 0) {
    try {
      targetIds = JSON.parse(content.targetChannelIds) as string[];
    } catch {
      targetIds = [];
    }
  }

  const channels =
    targetIds && targetIds.length > 0
      ? await prisma.channel.findMany({
          where: { id: { in: targetIds }, isActive: true },
        })
      : await prisma.channel.findMany({
          where: { isActive: true },
        });

  if (channels.length === 0) {
    throw new Error("Tidak ada channel aktif yang dipilih untuk pengiriman");
  }

  let delivered = 0;
  let failed = 0;
  const logs: Array<{ channelId: string; platform: string; status: string; error?: string }> = [];

  for (const channel of channels) {
    const config = parseConfig(channel.configJson);

    if (channel.dryRun) {
      const simulatedResponse = {
        mode: "DRY_RUN",
        channelName: channel.name,
        platform: channel.platform,
        contentType: content.contentType,
        assetUrl: getAbsoluteAssetUrl(content.assetUrl),
        message: "Simulasi pengiriman berhasil (Dry Run aktif)",
        timestamp: new Date().toISOString(),
      };

      await prisma.deliveryLog.create({
        data: {
          contentItemId: content.id,
          channelId: channel.id,
          platform: channel.platform,
          status: "DRY_RUN",
          responseJson: JSON.stringify(simulatedResponse),
        },
      });

      await prisma.channel.update({
        where: { id: channel.id },
        data: { lastSentAt: new Date() },
      });

      delivered += 1;
      logs.push({ channelId: channel.id, platform: channel.platform, status: "DRY_RUN" });
      continue;
    }

    try {
      let response: Record<string, unknown>;

      if (channel.platform === "TELEGRAM") {
        response = await sendToTelegram(channel, content, config);
      } else if (channel.platform === "INSTAGRAM") {
        response = await sendToInstagram(content, config);
      } else if (channel.platform === "WHATSAPP") {
        response = await sendToWhatsApp(content, config);
      } else if (channel.platform === "WEBHOOK") {
        response = await sendToWebhook(content, config);
      } else {
        if (config.webhookUrl?.trim()) {
          response = await sendToWebhook(content, config);
        } else {
          throw new Error(
            `Platform ${channel.platform} membutuhkan webhookUrl integrator atau aktifkan mode Dry Run`
          );
        }
      }

      await prisma.deliveryLog.create({
        data: {
          contentItemId: content.id,
          channelId: channel.id,
          platform: channel.platform,
          status: "SUCCESS",
          responseJson: JSON.stringify(response),
        },
      });

      await prisma.channel.update({
        where: { id: channel.id },
        data: { lastSentAt: new Date() },
      });

      delivered += 1;
      logs.push({ channelId: channel.id, platform: channel.platform, status: "SUCCESS" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await prisma.deliveryLog.create({
        data: {
          contentItemId: content.id,
          channelId: channel.id,
          platform: channel.platform,
          status: "FAILED",
          errorMessage: message,
        },
      });

      failed += 1;
      logs.push({
        channelId: channel.id,
        platform: channel.platform,
        status: "FAILED",
        error: message,
      });
    }
  }

  await prisma.contentItem.update({
    where: { id: content.id },
    data: {
      status: delivered > 0 ? "PUBLISHED" : "FAILED",
      publishedAt: delivered > 0 ? new Date() : content.publishedAt,
      errorMessage:
        failed > 0
          ? logs
              .filter((l) => l.status === "FAILED")
              .map((l) => `${l.platform}: ${l.error}`)
              .join(" | ")
          : null,
    },
  });

  return {
    contentItemId: content.id,
    delivered,
    failed,
    logs,
  };
}
