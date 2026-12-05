import type { Metadata } from "next";
import {
  Instrument_Serif,
  Geist,
  Geist_Mono,
  Caveat,
} from "next/font/google";
import { AudioPreviewProvider } from "@/components/AudioPreviewContext";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
});

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

const caveatHand = Caveat({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-hand",
});

const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  title: "Music Wrapped 2026 — Universal Year in Sound",
  description:
    "Combine Apple Music, YouTube Music, Spotify, Last.fm, and ListenBrainz into one sleek, shareable 2026 Wrapped.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${instrumentSerif.variable} ${geistSans.variable} ${geistMono.variable} ${caveatHand.variable}`}
    >
      <body className="min-h-screen bg-[#07070A] text-[#F5F5F7] font-sans antialiased selection:bg-[#FA2D48]/30 selection:text-white overflow-x-hidden">
        <AudioPreviewProvider>{children}</AudioPreviewProvider>
      </body>
    </html>
  );
}
