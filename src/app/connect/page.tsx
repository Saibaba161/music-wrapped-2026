"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Apple,
  CheckCircle2,
  XCircle,
  KeyRound,
  Download,
  RefreshCw,
  Radio,
  Music2,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { ConnectorStatus } from "@/lib/types";

interface DecodedJwtPreview {
  alg?: string;
  kid?: string;
  iss?: string;
  exp?: string;
}

function decodeJwtSafe(token: string): DecodedJwtPreview | null {
  try {
    const [h, p] = token.split(".");
    const header = JSON.parse(atob(h.replace(/-/g, "+").replace(/_/g, "/")));
    const payload = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/")));
    return {
      alg: header.alg,
      kid: header.kid,
      iss: payload.iss,
      exp: payload.exp ? new Date(payload.exp * 1000).toISOString() : undefined,
    };
  } catch {
    return null;
  }
}

export default function ConnectDiagnosticsPage() {
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [testingJwt, setTestingJwt] = useState(false);
  const [jwtPreview, setJwtPreview] = useState<DecodedJwtPreview | null>(null);
  const [jwtError, setJwtError] = useState<string | null>(null);

  const loadStatus = async () => {
    const res = await fetch("/api/connectors/status");
    const data = (await res.json()) as ConnectorStatus;
    setStatus(data);
  };

  useEffect(() => {
    loadStatus().catch(() => null);
  }, []);

  const handleTestAppleJwt = async () => {
    setTestingJwt(true);
    setJwtError(null);
    setJwtPreview(null);
    try {
      const res = await fetch("/api/apple/token");
      const data = (await res.json()) as { developerToken?: string; error?: string };
      if (!res.ok || !data.developerToken) {
        setJwtError(data.error || "Apple Developer credentials not configured.");
      } else {
        setJwtPreview(decodeJwtSafe(data.developerToken));
      }
    } catch (err) {
      setJwtError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setTestingJwt(false);
    }
  };

  const fixtures = [
    {
      kind: "apple-csv",
      title: "Apple Music Play Activity (.csv)",
      desc: "Granular event rows with timestamps, durations & skips",
    },
    {
      kind: "apple-xml",
      title: "macOS Music.app Library (.xml)",
      desc: "Apple plist format with cumulative Play Count & Skip Count",
    },
    {
      kind: "yt-json",
      title: "YouTube Music Takeout (.json)",
      desc: "Google Takeout watch-history entries tagged YouTube Music",
    },
    {
      kind: "spotify-json",
      title: "Spotify Extended History (.json)",
      desc: "Official ms_played + master_metadata schema",
    },
  ];

  return (
    <div className="dark-surface min-h-screen bg-[#07070A] pb-24 text-[#F5F5F7]">
      <header className="border-b border-white/[0.08] bg-[#07070A]/80 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Studio
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
            Connectors & Apple Dev Diagnostics
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-5 pt-10">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#FA2D48]">
            Developer Control Plane
          </p>
          <h1 className="mt-2 font-serif text-4xl text-white sm:text-5xl">
            Live Connectors & <span className="italic">Apple MusicKit</span> Setup
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/65">
            Verify your Apple Developer ES256 MusicKit token signing, check connector environment status, or download realistic sample export fixtures to test multi-platform merging.
          </p>
        </div>

        {/* Connector Matrix */}
        <section className="grid gap-4 sm:grid-cols-2">
          {[
            {
              name: "Apple MusicKit JS (Official Replay)",
              ok: status?.appleMusicKit.configured,
              icon: Apple,
              detail: status?.appleMusicKit.configured
                ? "ES256 Developer JWT signing is active."
                : `Missing: ${status?.appleMusicKit.missingVars.join(", ") || "env vars"}`,
            },
            {
              name: "ListenBrainz (Full-Year Live API)",
              ok: true,
              icon: Radio,
              detail: "Active out of the box — zero API keys required.",
            },
            {
              name: "Last.fm (Full-Year Scrobbles)",
              ok: status?.lastfm.configured,
              icon: Radio,
              detail: status?.lastfm.configured
                ? "LASTFM_API_KEY configured."
                : "Optional — set LASTFM_API_KEY in .env.local.",
            },
            {
              name: "Spotify OAuth (Dev Mode)",
              ok: status?.spotifyOAuth.configured,
              icon: Music2,
              detail: status?.spotifyOAuth.configured
                ? "SPOTIFY_CLIENT_ID configured (up to 5 allowlisted dev users)."
                : "Optional — Spotify JSON export drop-in works for unlimited users.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="glass-panel rounded-2xl p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-white/80" />
                    <h2 className="text-sm font-semibold text-white">{item.name}</h2>
                  </div>
                  {item.ok ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> READY
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
                      <XCircle className="h-3 w-3" /> SETUP
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-white/60">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </section>

        {/* Apple MusicKit Token Verification */}
        <section className="glass-panel rounded-[28px] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                <KeyRound className="h-3.5 w-3.5 text-[#FA2D48]" /> Apple Developer .p8 Verification
              </p>
              <h2 className="mt-1 font-serif text-3xl text-white">
                Test MusicKit ES256 JWT Signing
              </h2>
            </div>
            <button
              onClick={handleTestAppleJwt}
              disabled={testingJwt}
              className="inline-flex items-center gap-2 rounded-full bg-[#FA2D48] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#ff3b56] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testingJwt ? "animate-spin" : ""}`} />
              Sign & Verify Test Token
            </button>
          </div>

          {jwtPreview && (
            <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 font-mono text-xs text-emerald-200">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> Valid ES256 Apple Developer Token Signed!
              </p>
              <div className="mt-2 grid gap-1 text-[11px] text-emerald-100/80 sm:grid-cols-2">
                <span>alg: {jwtPreview.alg}</span>
                <span>kid: {jwtPreview.kid}</span>
                <span>iss (Team ID): {jwtPreview.iss}</span>
                <span>exp: {jwtPreview.exp}</span>
              </div>
            </div>
          )}

          {jwtError && (
            <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
              {jwtError}
            </div>
          )}

          <div className="mt-6 rounded-2xl border border-white/10 bg-black/50 p-4">
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-white/50">
              <Terminal className="h-3.5 w-3.5" /> .env.local template (or Vercel Environment Variables)
            </p>
            <pre className="mt-3 overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
{`APPLE_TEAM_ID=YOUR_10_CHAR_TEAM_ID
APPLE_KEY_ID=YOUR_10_CHAR_KEY_ID
# Local Mac:
APPLE_PRIVATE_KEY_PATH=/Users/giridhar/Downloads/AuthKey_XXXXXXXXXX.p8
# Or on Vercel (paste PEM with \\n newlines):
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----"`}
            </pre>
          </div>
        </section>

        {/* Downloadable Sample Export Fixtures */}
        <section className="glass-panel rounded-[28px] p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
            Instant Test Fixtures
          </p>
          <h2 className="mt-1 font-serif text-3xl text-white">
            Download sample platform exports
          </h2>
          <p className="mt-2 text-xs text-white/60">
            Want to test dropping multiple files from Apple Music + YouTube Music + Spotify together before your real archives arrive? Download any combination below and drop them onto the home screen.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {fixtures.map((fx) => (
              <a
                key={fx.kind}
                href={`/api/fixtures/${fx.kind}`}
                download
                className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/25 hover:bg-white/[0.07]"
              >
                <div>
                  <p className="text-sm font-medium text-white">{fx.title}</p>
                  <p className="mt-0.5 text-xs text-white/55">{fx.desc}</p>
                </div>
                <Download className="h-4 w-4 shrink-0 text-white/70" />
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
