# Veloce — Marketing Content Automation Studio

Full-production marketing automation web application untuk mengambil *source* (URL, RSS, atau brief produk), mengimprovisasi konten dengan AI, menghasilkan **Poster (1080x1350 PNG)** dan **Video Pendek 9:16 (1080x1920 MP4)**, lalu menjadwalkan & mengirimnya ke berbagai channel secara otomatis.

## Arsitektur Dual-Mode (Lokal Zero-Config & Production Docker)

- **Eksekusi Lokal:** Langsung jalan dengan `SQLite` + `Local DB Queue` + `node-cron` + `ffmpeg-static` + `Sharp` tanpa perlu install Redis/PostgreSQL/FFmpeg manual.
- **Deploy Server (Production):** Dilengkapi `Dockerfile`, `docker-compose.yml`, `prisma/schema.postgresql.prisma`, dan standalone `BullMQ + Redis` worker (`src/worker.ts`).

## Cara Menjalankan di Lokal

1. Pastikan `.env` sudah ada (opsional: isi `GEMINI_API_KEY` untuk improvisasi AI Gemini asli; jika kosong otomatis memakai Local Template Engine).
2. Jalankan migrasi & seed database:
   ```bash
   npx prisma db push
   npm run db:seed
   ```
3. Jalankan server lokal:
   ```bash
   npm run dev
   ```
4. Buka `http://localhost:3000`.

## Cara Deploy ke Server (Production Docker)

```bash
docker compose up -d --build
```

Stack production yang aktif:
- **PostgreSQL 16** (Database utama)
- **Redis 7 + BullMQ Worker** (Background queue untuk render video & auto-publish dengan retry)
- **Next.js Standalone App** (Dashboard & REST API)
- **FFmpeg + Sharp** (Terpasang otomatis di dalam container)
