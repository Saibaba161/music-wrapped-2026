import { MotionProvider } from "@/components/MotionProvider";
import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono } from "next/font/google";
import { AudioPreviewProvider } from "@/components/AudioPreviewContext";
import { InAppNotice } from "@/components/InAppNotice";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  style: ["normal", "italic"],
  variable: "--font-display",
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

const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  title: "Wrapped ’26 — your year in music, from every app",
  description:
    "One Wrapped for Apple Music, YouTube Music, Spotify and Last.fm. Your real minutes, top songs, and the hours you actually listen.",
};

export const viewport: Viewport = {
  themeColor: "#F5F3EE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen bg-paper text-ink font-sans antialiased overflow-x-hidden">
        <InAppNotice />
        <MotionProvider>
          <AudioPreviewProvider>{children}</AudioPreviewProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
