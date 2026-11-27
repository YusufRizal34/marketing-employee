import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["sharp", "ffmpeg-static", "bullmq", "ioredis"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
