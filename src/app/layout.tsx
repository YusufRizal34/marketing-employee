import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Veloce — Marketing Content Automation Studio",
  description:
    "Full-production marketing automation platform for AI-improvised posters and short videos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
