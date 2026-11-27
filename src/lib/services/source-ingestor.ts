import * as cheerio from "cheerio";
import Parser from "rss-parser";
import { prisma } from "@/lib/prisma";

const rssParser = new Parser({
  timeout: 15000,
});

function cleanText(input: string): string {
  return input.replace(/\s+/g, " ").trim().slice(0, 4000);
}

export async function extractFromUrl(url: string): Promise<{ title: string; body: string }> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "MarketingAutomationStudio/1.0 (+https://localhost)",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch URL (${response.status} ${response.statusText})`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  $("script, style, noscript, iframe, nav, footer, header, aside").remove();

  const title =
    $('meta[property="og:title"]').attr("content") ||
    $("title").text() ||
    $("h1").first().text() ||
    url;

  const metaDescription =
    $('meta[property="og:description"]').attr("content") ||
    $('meta[name="description"]').attr("content") ||
    "";

  const mainText =
    $("article").text() ||
    $("main").text() ||
    $("body").text() ||
    "";

  const combinedBody = [metaDescription, mainText].filter(Boolean).join("\n\n");

  return {
    title: cleanText(title).slice(0, 200),
    body: cleanText(combinedBody),
  };
}

export async function extractFromRss(url: string): Promise<{ title: string; body: string }> {
  const feed = await rssParser.parseURL(url);
  const latest = feed.items?.[0];

  if (!latest) {
    throw new Error("RSS feed returned no items");
  }

  const title = latest.title || feed.title || url;
  const snippet = latest.contentSnippet || latest.content || latest.summary || "";
  const extraItems = (feed.items || [])
    .slice(1, 3)
    .map((item) => item.title)
    .filter(Boolean)
    .join(" | ");

  const body = extraItems
    ? `${snippet}\n\nTopik terkait di feed: ${extraItems}`
    : snippet;

  return {
    title: cleanText(title).slice(0, 200),
    body: cleanText(body),
  };
}

export async function ingestSource(sourceId: string): Promise<{ title: string; body: string }> {
  const source = await prisma.source.findUnique({ where: { id: sourceId } });
  if (!source) {
    throw new Error(`Source not found: ${sourceId}`);
  }

  let extracted: { title: string; body: string };

  if (source.type === "URL") {
    if (!source.url) {
      throw new Error("URL source requires a valid URL");
    }
    extracted = await extractFromUrl(source.url);
  } else if (source.type === "RSS") {
    if (!source.url) {
      throw new Error("RSS source requires a valid feed URL");
    }
    extracted = await extractFromRss(source.url);
  } else {
    const raw = (source.rawContent || "").trim();
    if (!raw) {
      throw new Error("Manual text source has empty content");
    }
    const firstSentence = raw.split(/[.!?\n]/)[0] || source.name;
    extracted = {
      title: cleanText(firstSentence).slice(0, 140) || source.name,
      body: cleanText(raw),
    };
  }

  await prisma.source.update({
    where: { id: source.id },
    data: {
      lastExtractedTitle: extracted.title,
      lastExtractedBody: extracted.body,
      lastSyncedAt: new Date(),
    },
  });

  return extracted;
}
