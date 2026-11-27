import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.brandKit.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      name: "Veloce Marketing",
      tagline: "Automate Smarter. Grow Faster.",
      primaryColor: "#6366F1",
      accentColor: "#F59E0B",
      backgroundColor: "#0F172A",
      toneOfVoice: "Energik, persuasif, modern, fokus pada hasil nyata",
      targetAudience: "Pemilik bisnis, UMKM modern, dan tim marketing digital",
      defaultCta: "Mulai Gratis Hari Ini",
      defaultHashtags: "#marketingautomation #kontenviral #bisnisdigital #growfast",
      language: "Indonesian",
    },
  });

  const existingSources = await prisma.source.count();
  if (existingSources === 0) {
    const source = await prisma.source.create({
      data: {
        name: "Brief Produk: Paket Kopi Cold Brew Premium",
        type: "MANUAL_TEXT",
        rawContent:
          "Kopi Cold Brew Arabika Gayo 100% tanpa gula tambahan, diseduh dingin selama 18 jam untuk rasa halus dan rendah asam. Cocok untuk pekerja kreatif yang butuh fokus seharian tanpa sakit lambung. Promo launching diskon 30% minggu ini, gratis ongkir area Jabodetabek.",
        lastExtractedTitle: "Kopi Cold Brew Arabika Gayo 18 Jam - Diskon Launching 30%",
        lastExtractedBody:
          "Kopi Cold Brew Arabika Gayo 100% tanpa gula tambahan, diseduh dingin selama 18 jam untuk rasa halus dan rendah asam. Cocok untuk pekerja kreatif yang butuh fokus seharian tanpa sakit lambung. Promo launching diskon 30% minggu ini, gratis ongkir area Jabodetabek.",
        lastSyncedAt: new Date(),
      },
    });

    const channelWebhook = await prisma.channel.create({
      data: {
        name: "Instagram Reels & Feed (Simulasi)",
        platform: "INSTAGRAM",
        configJson: JSON.stringify({
          igUserId: "",
          accessToken: "",
        }),
        isActive: true,
        dryRun: true,
      },
    });

    const channelTelegram = await prisma.channel.create({
      data: {
        name: "Telegram Channel Marketing (Simulasi)",
        platform: "TELEGRAM",
        configJson: JSON.stringify({
          botToken: "",
          chatId: "",
        }),
        isActive: true,
        dryRun: true,
      },
    });

    await prisma.automationRule.create({
      data: {
        name: "Harian Promo Cold Brew (Poster + Video)",
        sourceId: source.id,
        contentType: "BOTH",
        style: "VIRAL_HOOK",
        cronExpression: "0 9 * * *",
        approvalMode: "REQUIRE_APPROVAL",
        targetChannelIds: JSON.stringify([channelWebhook.id, channelTelegram.id]),
        isActive: true,
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
