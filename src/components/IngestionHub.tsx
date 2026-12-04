"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Disc3,
  Upload,
  Sparkles,
  Apple,
  Radio,
  Music2,
  ArrowRight,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  ShieldCheck,
  Layers,
  ExternalLink,
  KeyRound,
  Users,
} from "lucide-react";
import type { ConnectorStatus, SourceBundle, WrappedReport } from "@/lib/types";
import { parseUploadedFiles } from "@/lib/parsers";
import { saveReportLocally } from "@/lib/shareCodec";
import { PlatformBadge } from "./PlatformBadge";
import { ExportGuideDrawer } from "./ExportGuideDrawer";

declare global {
  interface Window {
    MusicKit?: {
      configure: (opts: {
        developerToken: string;
        app: { name: string; build: string };
      }) => Promise<{ authorize: () => Promise<string> }> | { authorize: () => Promise<string> };
      getInstance: () => { authorize: () => Promise<string> };
    };
  }
}

interface RecentReportCard {
  slug: string;
  displayName: string;
  year: number;
  views: number;
  topArtist?: string;
  totalMinutes?: number;
  platforms: string[];
}

function loadMusicKitScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && window.MusicKit) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="musickit.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Failed to load Apple MusicKit JS"))
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Apple MusicKit JS"));
    document.head.appendChild(script);
  });
}

export function IngestionHub() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [recentReports, setRecentReports] = useState<RecentReportCard[]>([]);
  const [bundles, setBundles] = useState<SourceBundle[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [lbUsername, setLbUsername] = useState("");
  const [lastfmUsername, setLastfmUsername] = useState("");
  const [dragging, setDragging] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<
    "apple_live" | "apple_export" | "youtube" | "spotify" | "scrobble"
  >("apple_live");

  useEffect(() => {
    fetch("/api/connectors/status")
      .then((r) => r.json())
      .then((d: ConnectorStatus) => setStatus(d))
      .catch(() => null);

    fetch("/api/wrapped/recent")
      .then((r) => r.json())
      .then((d: { reports?: RecentReportCard[] }) =>
        setRecentReports(d.reports ?? [])
      )
      .catch(() => null);
  }, []);

  const addBundles = useCallback((incoming: SourceBundle[]) => {
    setBundles((prev) => {
      const next = [...prev];
      for (const b of incoming) {
        const existingIdx = next.findIndex(
          (x) => x.platform === b.platform && x.ingestionMethod === b.ingestionMethod
        );
        if (existingIdx >= 0) {
          next[existingIdx] = b;
        } else {
          next.push(b);
        }
      }
      return next;
    });
  }, []);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMsg(null);
    setBusyAction("parsing");
    try {
      const loaded = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          content: await f.arrayBuffer(),
        }))
      );
      const parsed = await parseUploadedFiles(loaded, 2026);
      if (parsed.length === 0) {
        setErrorMsg(
          "No recognized music history found in those files. Check the Export Guide for supported Apple Music, YouTube Music, Spotify, and CSV formats."
        );
      } else {
        addBundles(parsed);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to parse uploaded files."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectAppleMusic = async () => {
    setErrorMsg(null);
    if (status && !status.appleMusicKit.configured) {
      setGuideTab("apple_live");
      setGuideOpen(true);
      return;
    }

    setBusyAction("apple");
    try {
      const tokenRes = await fetch("/api/apple/token");
      const tokenData = (await tokenRes.json()) as {
        developerToken?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.developerToken) {
        setGuideTab("apple_live");
        setGuideOpen(true);
        throw new Error(tokenData.error || "Apple MusicKit is not configured yet.");
      }

      await loadMusicKitScript();
      if (!window.MusicKit) {
        throw new Error("Apple MusicKit JS failed to initialize.");
      }

      const instance = await window.MusicKit.configure({
        developerToken: tokenData.developerToken,
        app: { name: "Music Wrapped 2026", build: "2026.1.0" },
      });

      const musicUserToken = await instance.authorize();
      if (!musicUserToken) {
        throw new Error("Apple Music authorization was cancelled.");
      }

      const syncRes = await fetch("/api/apple/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ musicUserToken, year: 2026 }),
      });
      const syncData = (await syncRes.json()) as {
        bundle?: SourceBundle;
        error?: string;
      };

      if (!syncRes.ok || !syncData.bundle) {
        throw new Error(syncData.error || "Failed to fetch Apple Music Replay data.");
      }

      addBundles([syncData.bundle]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Apple Music connection failed."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectListenBrainz = async () => {
    if (!lbUsername.trim()) return;
    setErrorMsg(null);
    setBusyAction("listenbrainz");
    try {
      const res = await fetch("/api/connectors/listenbrainz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: lbUsername.trim(), year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) {
        throw new Error(data.error || "ListenBrainz lookup failed.");
      }
      addBundles([data.bundle]);
      if (!displayName) setDisplayName(lbUsername.trim());
      setLbUsername("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ListenBrainz sync failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectLastFm = async () => {
    if (!lastfmUsername.trim()) return;
    setErrorMsg(null);
    setBusyAction("lastfm");
    try {
      const res = await fetch("/api/connectors/lastfm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: lastfmUsername.trim(), year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) {
        throw new Error(data.error || "Last.fm lookup failed.");
      }
      addBundles([data.bundle]);
      if (!displayName) setDisplayName(lastfmUsername.trim());
      setLastfmUsername("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Last.fm sync failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerate = async (demo = false) => {
    setErrorMsg(null);
    setBusyAction(demo ? "demo" : "generate");
    try {
      const res = await fetch("/api/wrapped/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          demo,
          bundles: demo ? undefined : bundles,
          displayName: demo ? "Alex Mercer" : displayName.trim() || "Your 2026",
          year: 2026,
          publish: true,
          timezoneOffsetMinutes:
            typeof Date !== "undefined" ? new Date().getTimezoneOffset() : 0,
        }),
      });
      const data = (await res.json()) as {
        slug?: string;
        report?: WrappedReport;
        error?: string;
      };
      if (!res.ok || !data.slug) {
        throw new Error(data.error || "Failed to generate Wrapped report.");
      }
      if (data.report) {
        saveReportLocally(data.slug, data.report);
      }
      router.push(`/w/${data.slug}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not generate Wrapped."
      );
      setBusyAction(null);
    }
  };

  const handleLoadSampleFixtures = async () => {
    setErrorMsg(null);
    setBusyAction("parsing");
    try {
      const specs = [
        { url: "/api/fixtures/apple-xml", name: "Library.xml" },
        { url: "/api/fixtures/yt-json", name: "watch-history.json" },
        { url: "/api/fixtures/spotify-json", name: "Streaming_History_Audio_2026.json" },
      ];
      const loaded = await Promise.all(
        specs.map(async (s) => {
          const r = await fetch(s.url);
          return { name: s.name, content: await r.arrayBuffer() };
        })
      );
      const parsed = await parseUploadedFiles(loaded, 2026);
      addBundles(parsed);
      if (!displayName) setDisplayName("Sample Mix");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load sample export files."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const totalQueuedPlays = bundles.reduce(
    (sum, b) =>
      sum +
      (b.events.reduce((s, e) => s + (e.playCount ?? 1), 0) ||
        b.summary?.topSongs.length ||
        0),
    0
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07070A] pb-24">
      {/* Ambient Editorial Glow */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full opacity-35 blur-[140px]"
          style={{ background: "radial-gradient(circle, #FA2D48 0%, transparent 70%)" }}
        />
        <div
          className="absolute right-0 top-1/4 h-[480px] w-[480px] rounded-full opacity-20 blur-[140px]"
          style={{ background: "radial-gradient(circle, #38BDF8 0%, transparent 70%)" }}
        />
        <div className="editorial-grain absolute inset-0 opacity-60" />
      </div>

      {/* Top Navigation */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-[0_0_24px_rgba(250,45,72,0.35)]">
            <Disc3 className="h-4 w-4 text-white" />
          </span>
          <span className="font-serif text-xl tracking-wide text-white">
            Wrapped <span className="italic text-white/60">2026</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/connect"
            className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:bg-white/[0.1] hover:text-white md:inline-flex"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#FA2D48]" />
            Apple Dev Studio
          </Link>
          <Link
            href="/compare/demo-2026/maya-2026"
            className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:bg-white/[0.1] hover:text-white sm:inline-flex"
          >
            <Users className="h-3.5 w-3.5" />
            Blend Demo
          </Link>
          <button
            onClick={() => {
              setGuideTab("apple_live");
              setGuideOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:bg-white/[0.1] hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Export Guide
          </button>
          <button
            onClick={() => handleGenerate(true)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
          >
            {busyAction === "demo" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Live Demo
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-12 px-5 pt-6">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="mx-auto max-w-3xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-xs text-white/75 backdrop-blur-xl">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FA2D48] shadow-[0_0_8px_#FA2D48]" />
            Apple Music · YouTube Music · Spotify · Last.fm · ListenBrainz
          </div>

          <h1 className="mt-6 font-serif text-5xl leading-[1.02] tracking-tight text-white sm:text-7xl">
            Every platform you listen on.{" "}
            <span className="italic text-white/75">One 2026 Wrapped.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
            Connect Apple Music live via MusicKit Replay, pull ListenBrainz or Last.fm, or drop exports from Apple Music, YouTube Music, and Spotify — merged into one dark album-art glass story with a shareable public link.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => handleGenerate(true)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black shadow-[0_10px_40px_rgba(255,255,255,0.2)] transition hover:bg-white/90 disabled:opacity-50"
            >
              {busyAction === "demo" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Launch 2026 Multi-Platform Demo
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-6 py-3 text-sm font-medium text-white backdrop-blur-xl transition hover:bg-white/[0.12]"
            >
              <Upload className="h-4 w-4" />
              Drop Export Files
            </button>
          </div>
        </motion.section>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mx-auto flex max-w-4xl items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-5 py-4 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <p className="flex-1">{errorMsg}</p>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-xs text-rose-300 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 2-Column Ingestion Studio */}
        <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left: Drop-Any-Export Vault + Live Connectors */}
          <div className="space-y-6">
            {/* Tier 1: Live Connectors */}
            <div className="glass-panel rounded-[28px] p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                    Tier 1 · Instant Live Connect
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-white">
                    Connect your accounts directly
                  </h2>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {/* Apple MusicKit Live Card */}
                <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Apple className="h-4 w-4 text-[#FA2D48]" />
                      <span className="text-sm font-semibold text-white">
                        Apple Music (MusicKit Replay)
                      </span>
                      {status?.appleMusicKit.configured ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          READY
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                          NEEDS .P8 KEY
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/55">
                      Pulls official 2026 Replay top songs, artists, albums & recent plays via{" "}
                      <code className="text-white/75">/v1/me/music-summaries</code>.
                    </p>
                  </div>
                  <button
                    onClick={handleConnectAppleMusic}
                    disabled={busyAction !== null}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#FA2D48] px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_24px_rgba(250,45,72,0.35)] transition hover:bg-[#ff3b56] disabled:opacity-50"
                  >
                    {busyAction === "apple" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Apple className="h-3.5 w-3.5" />
                    )}
                    {status?.appleMusicKit.configured
                      ? "Connect Apple Music"
                      : "Setup MusicKit Key"}
                  </button>
                </div>

                {/* ListenBrainz Live Username */}
                <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Radio className="h-4 w-4 text-[#EB743B]" />
                      <span className="text-sm font-semibold text-white">
                        ListenBrainz
                      </span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        ZERO KEYS
                      </span>
                    </div>
                    <p className="text-xs text-white/55">
                      Full 2026 play-by-play scrobbles from any public username.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={lbUsername}
                      onChange={(e) => setLbUsername(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleConnectListenBrainz()}
                      placeholder="username"
                      className="w-36 rounded-full border border-white/12 bg-black/50 px-3.5 py-1.5 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/35"
                    />
                    <button
                      onClick={handleConnectListenBrainz}
                      disabled={busyAction !== null || !lbUsername.trim()}
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-40"
                    >
                      {busyAction === "listenbrainz" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Sync"
                      )}
                    </button>
                  </div>
                </div>

                {/* Last.fm + Spotify OAuth Row */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Last.fm</span>
                      <span className="font-mono text-[10px] text-white/45">
                        {status?.lastfm.configured ? "LIVE" : "ENV KEY"}
                      </span>
                    </div>
                    <div className="mt-2.5 flex gap-1.5">
                      <input
                        type="text"
                        value={lastfmUsername}
                        onChange={(e) => setLastfmUsername(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleConnectLastFm()}
                        placeholder="Last.fm username"
                        className="w-full rounded-full border border-white/12 bg-black/50 px-3 py-1.5 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/35"
                      />
                      <button
                        onClick={handleConnectLastFm}
                        disabled={busyAction !== null || !lastfmUsername.trim()}
                        className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-40"
                      >
                        {busyAction === "lastfm" ? "..." : "Go"}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Music2 className="h-3.5 w-3.5 text-[#1ED760]" /> Spotify
                      </span>
                      <span className="font-mono text-[10px] text-white/45">
                        {status?.spotifyOAuth.configured ? "DEV OAUTH" : "EXPORT BEST"}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      {status?.spotifyOAuth.configured ? (
                        <a
                          href="/api/spotify/login"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1ED760] py-1.5 text-xs font-semibold text-black transition hover:brightness-110"
                        >
                          Connect Spotify <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <button
                          onClick={() => {
                            setGuideTab("spotify");
                            setGuideOpen(true);
                          }}
                          className="w-full rounded-full border border-white/12 bg-white/[0.04] py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
                        >
                          Drop Spotify JSON instead →
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Tier 2: Drop-Any-Export Vault */}
            <div className="glass-panel rounded-[28px] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                    Tier 2 · Full-Year Deep History (Parsed In Browser)
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-white">
                    Drop exports from any platform
                  </h2>
                </div>
                <span className="hidden items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] text-emerald-300 sm:inline-flex">
                  <ShieldCheck className="h-3 w-3" /> Privacy-First
                </span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition ${
                  dragging
                    ? "border-[#FA2D48] bg-[#FA2D48]/10"
                    : "border-white/20 bg-white/[0.02] hover:border-white/35 hover:bg-white/[0.04]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.csv,.json,.xml,.html,.htm"
                  onChange={(e) => {
                    if (e.target.files) handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />

                {busyAction === "parsing" ? (
                  <Loader2 className="h-8 w-8 animate-spin text-white" />
                ) : (
                  <Upload className="h-8 w-8 text-white/70" />
                )}

                <p className="mt-3 text-sm font-medium text-white">
                  Drop <code className="text-white/90">.zip</code>,{" "}
                  <code className="text-white/90">.csv</code>,{" "}
                  <code className="text-white/90">.json</code>, or macOS{" "}
                  <code className="text-white/90">Library.xml</code>
                </p>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/50">
                  Auto-detects Apple Music Privacy ZIP / Play Activity / Library.xml, YouTube Music Google Takeout, Spotify Extended History, and generic CSVs — drop multiple platforms at once to merge!
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLoadSampleFixtures();
                    }}
                    className="rounded-full border border-[#FA2D48]/40 bg-[#FA2D48]/15 px-3 py-1 text-[11px] font-medium text-white transition hover:bg-[#FA2D48]/30"
                  >
                    Try Sample Multi-Platform Files
                  </button>
                  {[
                    { label: "Apple Library.xml (5s)", tab: "apple_export" as const },
                    { label: "Apple Privacy ZIP", tab: "apple_export" as const },
                    { label: "YT Music Takeout", tab: "youtube" as const },
                    { label: "Spotify JSON", tab: "spotify" as const },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGuideTab(chip.tab);
                        setGuideOpen(true);
                      }}
                      className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-white/70 transition hover:bg-white/15 hover:text-white"
                    >
                      {chip.label} ?
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Merge Queue & Generate Panel */}
          <div className="glass-panel flex flex-col justify-between rounded-[28px] p-6 sm:p-7">
            <div className="space-y-5">
              <div>
                <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                  <Layers className="h-3.5 w-3.5" /> Unified Merge Queue
                </p>
                <h2 className="mt-1 font-serif text-3xl text-white">
                  Your 2026 Sources
                </h2>
              </div>

              <div>
                <label className="font-mono text-[11px] uppercase tracking-wider text-white/50">
                  Profile Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Giridhar"
                  className="mt-2 w-full rounded-2xl border border-white/12 bg-black/45 px-4 py-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/35"
                />
              </div>

              {bundles.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 text-center">
                  <p className="font-serif text-xl text-white/75">
                    No sources added yet
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-white/45">
                    Connect Apple Music or ListenBrainz, drop your macOS{" "}
                    <code className="text-white/65">Library.xml</code>, Apple Privacy ZIP, or Google Takeout — or combine several platforms together!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bundles.map((b) => {
                    const count =
                      b.events.reduce((s, e) => s + (e.playCount ?? 1), 0) ||
                      b.summary?.topSongs.length ||
                      0;
                    return (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-white/12 bg-white/[0.04] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1.5">
                            <PlatformBadge platform={b.platform} />
                            <p className="text-sm font-medium text-white">{b.label}</p>
                            <p className="flex items-center gap-1.5 font-mono text-xs text-emerald-300 tnum">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {count.toLocaleString()}{" "}
                              {b.summary && b.events.length < 35
                                ? "ranked items + recents"
                                : "plays ready"}
                            </p>
                          </div>
                          <button
                            onClick={() =>
                              setBundles((prev) => prev.filter((x) => x.id !== b.id))
                            }
                            className="rounded-full p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white"
                            aria-label="Remove source"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {b.warnings.length > 0 && (
                          <p className="mt-2.5 border-t border-white/10 pt-2 text-[11px] leading-relaxed text-white/50">
                            {b.warnings[0]}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-8 space-y-3 border-t border-white/10 pt-6">
              {bundles.length > 0 && (
                <div className="flex items-center justify-between font-mono text-xs text-white/60 tnum">
                  <span>{bundles.length} source(s) queued</span>
                  <span>{totalQueuedPlays.toLocaleString()} total plays</span>
                </div>
              )}

              <button
                onClick={() => handleGenerate(false)}
                disabled={bundles.length === 0 || busyAction !== null}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-black transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {busyAction === "generate" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enriching Album Art & Building Story...
                  </>
                ) : (
                  <>
                    Generate My 2026 Wrapped
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="text-center text-[11px] text-white/40">
                High-res artwork & palettes enriched automatically via iTunes & Deezer APIs.
              </p>
            </div>
          </div>
        </section>

        {/* Recent Published Wraps */}
        {recentReports.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                Published 2026 Profiles
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentReports.map((r) => (
                <Link
                  key={r.slug}
                  href={`/w/${r.slug}`}
                  className="glass-panel glass-panel-hover block rounded-2xl p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-2xl text-white">
                      {r.displayName}
                    </span>
                    <span className="font-mono text-xs text-white/45 tnum">
                      {r.totalMinutes ? `${r.totalMinutes.toLocaleString()}m` : r.year}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/55">
                    {r.topArtist ? `#1 Artist: ${r.topArtist}` : "Universal 2026 Wrapped"}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.platforms.slice(0, 3).map((p) => (
                      <span
                        key={p}
                        className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-white/65"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <ExportGuideDrawer
        open={guideOpen}
        initialTab={guideTab}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
