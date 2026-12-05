"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Disc3,
  Upload,
  Apple,
  Youtube,
  Music2,
  Radio,
  ArrowRight,
  ArrowUpRight,
  X,
  Loader2,
  Check,
  AlertCircle,
  Plus,
} from "lucide-react";
import type {
  ConnectorStatus,
  MusicPlatform,
  SourceBundle,
  WrappedReport,
} from "@/lib/types";
import { parseUploadedFiles } from "@/lib/parsers";
import { saveReportLocally } from "@/lib/shareCodec";
import { PlatformBadge } from "./PlatformBadge";

declare global {
  interface Window {
    MusicKit?: {
      configure: (opts: {
        developerToken: string;
        app: { name: string; build: string };
      }) =>
        | Promise<{ authorize: () => Promise<string> }>
        | { authorize: () => Promise<string> };
      getInstance: () => { authorize: () => Promise<string> };
    };
  }
}

export interface ShowcaseData {
  heroCover?: string;
  sideCoverLeft?: string;
  sideCoverRight?: string;
  totalMinutes: number;
  accent: string;
  topTracks: {
    title: string;
    artist: string;
    artworkUrl?: string;
    platform: MusicPlatform;
  }[];
}

type PlatformChoice = "apple" | "youtube" | "spotify" | "scrobble" | "other";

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
        reject(new Error("Could not load Apple Music."))
      );
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Apple Music."));
    document.head.appendChild(script);
  });
}

const PLATFORMS: {
  id: PlatformChoice;
  name: string;
  dot: string;
  icon: typeof Apple;
}[] = [
  { id: "apple", name: "Apple Music", dot: "#FA2D48", icon: Apple },
  { id: "youtube", name: "YouTube Music", dot: "#FF3B30", icon: Youtube },
  { id: "spotify", name: "Spotify", dot: "#1ED760", icon: Music2 },
  { id: "scrobble", name: "Last.fm / LB", dot: "#EB743B", icon: Radio },
  { id: "other", name: "More", dot: "#38BDF8", icon: Upload },
];

export function IngestionHub({ showcase }: { showcase?: ShowcaseData }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [selected, setSelected] = useState<PlatformChoice>("apple");
  const [bundles, setBundles] = useState<SourceBundle[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [scrobbleService, setScrobbleService] = useState<"listenbrainz" | "lastfm">(
    "listenbrainz"
  );
  const [username, setUsername] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/connectors/status")
      .then((r) => r.json())
      .then((d: ConnectorStatus) => setStatus(d))
      .catch(() => null);
  }, []);

  const addBundles = useCallback((incoming: SourceBundle[]) => {
    setBundles((prev) => {
      const next = [...prev];
      for (const b of incoming) {
        const idx = next.findIndex(
          (x) => x.platform === b.platform && x.ingestionMethod === b.ingestionMethod
        );
        if (idx >= 0) next[idx] = b;
        else next.push(b);
      }
      return next;
    });
  }, []);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMsg(null);
    setBusy("files");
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
          "No listening history found in that file. Try your Apple Music Library.xml, Apple Privacy ZIP, Google Takeout, or Spotify history."
        );
      } else {
        addBundles(parsed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not read that file.");
    } finally {
      setBusy(null);
    }
  };

  const handleAppleConnect = async () => {
    setErrorMsg(null);
    setBusy("apple");
    try {
      const tokenRes = await fetch("/api/apple/token");
      const tokenData = (await tokenRes.json()) as {
        developerToken?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.developerToken) {
        throw new Error("Apple Music sign-in isn't enabled yet.");
      }

      await loadMusicKitScript();
      if (!window.MusicKit) throw new Error("Apple Music failed to start.");

      const instance = await window.MusicKit.configure({
        developerToken: tokenData.developerToken,
        app: { name: "Music Wrapped 2026", build: "2026.1.0" },
      });

      const musicUserToken = await instance.authorize();
      if (!musicUserToken) throw new Error("Sign-in cancelled.");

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
        throw new Error(syncData.error || "Could not load Apple Music history.");
      }
      addBundles([syncData.bundle]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Apple Music connection failed."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleScrobbleConnect = async () => {
    if (!username.trim()) return;
    setErrorMsg(null);
    setBusy("scrobble");
    try {
      const endpoint =
        scrobbleService === "lastfm"
          ? "/api/connectors/lastfm"
          : "/api/connectors/listenbrainz";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), year: 2026 }),
      });
      const data = (await res.json()) as { bundle?: SourceBundle; error?: string };
      if (!res.ok || !data.bundle) {
        throw new Error(data.error || "Username not found.");
      }
      addBundles([data.bundle]);
      if (!displayName) setDisplayName(username.trim());
      setUsername("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Couldn't sync username.");
    } finally {
      setBusy(null);
    }
  };

  const handleGenerate = async () => {
    if (bundles.length === 0) return;
    setErrorMsg(null);
    setBusy("generate");
    try {
      const res = await fetch("/api/wrapped/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bundles,
          displayName: displayName.trim() || "Your 2026",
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
        throw new Error(data.error || "Could not build your Wrapped.");
      }
      if (data.report) {
        saveReportLocally(data.slug, data.report);
      }
      router.push(`/w/${data.slug}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not build your Wrapped."
      );
      setBusy(null);
    }
  };

  const accent = showcase?.accent || "#FA2D48";

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#050508]">
      {/* Full-Bleed Ambient Album-Art Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {showcase?.heroCover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={showcase.heroCover}
            alt=""
            className="absolute -right-24 top-0 h-[85vh] w-[70vw] scale-125 object-cover opacity-[0.16] blur-[150px] saturate-150"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 55% 45% at 75% 32%, ${accent}28, transparent 70%), radial-gradient(ellipse 45% 45% at 15% 15%, rgba(250,45,72,0.14), transparent 70%)`,
          }}
        />
        <div className="editorial-grain absolute inset-0 opacity-45" />
      </div>

      {/* Minimal Floating Header */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-7 lg:px-10">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.08]">
            <Disc3 className="h-4 w-4 text-white" />
          </span>
          <span className="font-serif text-xl tracking-wide text-white">
            Wrapped <span className="italic text-white/55">&apos;26</span>
          </span>
        </Link>

        <Link
          href="/w/demo-2026"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/80 backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.1] hover:text-white"
        >
          See an example
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      {/* Main Editorial Stage — True Viewport Proportions */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center px-6 py-8 lg:px-10 lg:py-12">
        <div className="grid w-full items-center gap-14 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16">
          {/* Left: Bold Editorial Copy + Ultra-Clean 1-Step Picker */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl space-y-10"
          >
            <div className="space-y-5">
              <h1
                className="font-serif leading-[0.94] tracking-[-0.03em] text-white"
                style={{ fontSize: "clamp(3.4rem, 6.8vw, 5.8rem)" }}
              >
                Your 2026 in music.{" "}
                <span className="block italic text-white/60">
                  Every app, one story.
                </span>
              </h1>
              <p className="max-w-md text-[15px] leading-relaxed text-white/55 sm:text-base">
                Combine Apple Music, YouTube Music, Spotify, and more into one shareable year-in-review.
              </p>
            </div>

            {/* Clean Platform Picker + Single Action Bar */}
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => {
                  const Icon = p.icon;
                  const active = selected === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelected(p.id);
                        setErrorMsg(null);
                      }}
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition duration-200 ${
                        active
                          ? "border-white bg-white text-black shadow-[0_8px_30px_rgba(255,255,255,0.18)]"
                          : "border-white/10 bg-white/[0.04] text-white/75 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
                      }`}
                    >
                      <Icon
                        className="h-3.5 w-3.5"
                        style={{ color: active ? "#000000" : p.dot }}
                      />
                      {p.name}
                    </button>
                  );
                })}
              </div>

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

              {/* Sleek Frosted Glass Action Dock */}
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
                className={`glass-panel rounded-[26px] p-5 transition duration-200 sm:p-6 ${
                  dragging ? "border-[#FA2D48] bg-[#FA2D48]/10" : ""
                }`}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selected}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.18 }}
                  >
                    {selected === "apple" && (
                      <div className="space-y-4">
                        {status?.appleMusicKit.configured && (
                          <button
                            type="button"
                            onClick={handleAppleConnect}
                            disabled={busy !== null}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FA2D48] py-3.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(250,45,72,0.4)] transition hover:brightness-110 disabled:opacity-50"
                          >
                            {busy === "apple" ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Apple className="h-4 w-4" />
                            )}
                            Continue with Apple Music
                          </button>
                        )}

                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-white">
                              Upload your Apple Music library
                            </p>
                            <p className="text-xs leading-relaxed text-white/50">
                              On Mac: Music → File → Library → Export Library. Or drop your{" "}
                              <a
                                href="https://privacy.apple.com"
                                target="_blank"
                                rel="noreferrer"
                                className="text-white/80 underline decoration-white/30 underline-offset-2 hover:text-white"
                              >
                                Apple Privacy ZIP
                              </a>
                              .
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={busy !== null}
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                          >
                            {busy === "files" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            Choose file
                          </button>
                        </div>
                      </div>
                    )}

                    {selected === "youtube" && (
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-white">
                            Upload your YouTube Music history
                          </p>
                          <p className="text-xs leading-relaxed text-white/50">
                            Grab YouTube History from{" "}
                            <a
                              href="https://takeout.google.com"
                              target="_blank"
                              rel="noreferrer"
                              className="text-white/80 underline decoration-white/30 underline-offset-2 hover:text-white"
                            >
                              Google Takeout
                            </a>{" "}
                            and drop the ZIP, JSON, or HTML file here.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={busy !== null}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                        >
                          {busy === "files" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          Choose file
                        </button>
                      </div>
                    )}

                    {selected === "spotify" && (
                      <div className="space-y-4">
                        {status?.spotifyOAuth.configured && (
                          <a
                            href="/api/spotify/login"
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1ED760] py-3.5 text-sm font-semibold text-black transition hover:brightness-110"
                          >
                            <Music2 className="h-4 w-4" />
                            Continue with Spotify
                          </a>
                        )}
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-white">
                              Upload your Spotify history
                            </p>
                            <p className="text-xs leading-relaxed text-white/50">
                              Drop the ZIP or JSON files from{" "}
                              <a
                                href="https://www.spotify.com/account/privacy/"
                                target="_blank"
                                rel="noreferrer"
                                className="text-white/80 underline decoration-white/30 underline-offset-2 hover:text-white"
                              >
                                Spotify Privacy
                              </a>
                              .
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={busy !== null}
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                          >
                            {busy === "files" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            Choose file
                          </button>
                        </div>
                      </div>
                    )}

                    {selected === "scrobble" && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          {(["listenbrainz", "lastfm"] as const).map((svc) => (
                            <button
                              key={svc}
                              type="button"
                              onClick={() => setScrobbleService(svc)}
                              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                                scrobbleService === svc
                                  ? "bg-white/15 text-white"
                                  : "text-white/45 hover:text-white/80"
                              }`}
                            >
                              {svc === "listenbrainz" ? "ListenBrainz" : "Last.fm"}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            onKeyDown={(e) =>
                              e.key === "Enter" && handleScrobbleConnect()
                            }
                            placeholder={`Your ${
                              scrobbleService === "listenbrainz"
                                ? "ListenBrainz"
                                : "Last.fm"
                            } username`}
                            className="w-full rounded-full border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/35"
                          />
                          <button
                            type="button"
                            onClick={handleScrobbleConnect}
                            disabled={busy !== null || !username.trim()}
                            className="inline-flex shrink-0 items-center justify-center rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
                          >
                            {busy === "scrobble" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Connect"
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {selected === "other" && (
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-white">
                            Tidal, Deezer, SoundCloud, or CSV
                          </p>
                          <p className="text-xs leading-relaxed text-white/50">
                            Drop any listening history export — we handle the rest.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={busy !== null}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                        >
                          {busy === "files" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          Choose file
                        </button>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                {errorMsg && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <p className="flex-1">{errorMsg}</p>
                    <button
                      type="button"
                      onClick={() => setErrorMsg(null)}
                      className="text-rose-300/70 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {bundles.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-5 space-y-4 border-t border-white/10 pt-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {bundles.map((b) => (
                        <span
                          key={b.id}
                          className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-white"
                        >
                          <Check className="h-3 w-3 text-emerald-400" />
                          <PlatformBadge
                            platform={b.platform}
                            compact
                            className="border-0 bg-transparent px-0 py-0"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setBundles((prev) =>
                                prev.filter((x) => x.id !== b.id)
                              )
                            }
                            className="text-white/45 hover:text-white"
                            aria-label="Remove platform"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <span className="inline-flex items-center gap-1 text-[11px] text-white/45">
                        <Plus className="h-3 w-3" /> Add another app above
                      </span>
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name (optional)"
                        className="rounded-full border border-white/15 bg-black/50 px-4 py-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/35 sm:w-44"
                      />
                      <button
                        type="button"
                        onClick={handleGenerate}
                        disabled={busy !== null}
                        className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black shadow-[0_14px_40px_rgba(255,255,255,0.22)] transition hover:bg-white/90 disabled:opacity-50"
                      >
                        {busy === "generate" ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Building your 2026...
                          </>
                        ) : (
                          <>
                            Reveal My 2026 Wrapped
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>

              <p className="px-1 text-[11px] text-white/40">
                Files stay private in your browser · Combine multiple apps anytime
              </p>
            </div>
          </motion.div>

          {/* Right: 3-Plane Dimensional Album-Art Glass Poster Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto flex w-full max-w-[420px] items-center justify-center py-6 lg:max-w-[460px]"
          >
            {/* Floating Back-Left Tilted Album Sleeve */}
            {showcase?.sideCoverLeft && (
              <div className="pointer-events-none absolute -left-8 top-12 hidden h-44 w-44 -rotate-12 overflow-hidden rounded-3xl border border-white/15 opacity-55 shadow-2xl sm:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={showcase.sideCoverLeft}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              </div>
            )}

            {/* Floating Back-Right Tilted Album Sleeve */}
            {showcase?.sideCoverRight && (
              <div className="pointer-events-none absolute -right-8 bottom-14 hidden h-44 w-44 rotate-12 overflow-hidden rounded-3xl border border-white/15 opacity-55 shadow-2xl sm:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={showcase.sideCoverRight}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              </div>
            )}

            {/* Main 9:13 Editorial Glass Poster Card */}
            <Link
              href="/w/demo-2026"
              className="glass-card-elevated group relative z-10 block w-full overflow-hidden rounded-[34px] p-5 transition duration-500 hover:-translate-y-1.5 hover:border-white/25 sm:p-6"
            >
              {/* Soft internal album bleed */}
              {showcase?.heroCover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={showcase.heroCover}
                  alt=""
                  className="pointer-events-none absolute -top-20 left-0 h-72 w-full scale-125 object-cover opacity-30 blur-[70px] saturate-150"
                />
              )}

              <div className="relative space-y-5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.22em] text-white/55">
                  <span>WRAPPED 2026</span>
                  <span className="inline-flex items-center gap-1 text-white/80">
                    Open Story
                    <ArrowUpRight className="h-3 w-3 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>

                {/* Big Hero Album Cover + Stat Overlay */}
                <div className="flex items-center gap-4">
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-white/20 shadow-[0_18px_40px_rgba(0,0,0,0.65)] sm:h-28 sm:w-28">
                    {showcase?.heroCover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={showcase.heroCover}
                        alt="Top Album"
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-[#FA2D48]/60 to-[#111119]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/50">
                      Time Listened
                    </p>
                    <p className="mt-1 font-serif text-5xl leading-none text-white tnum">
                      {(showcase?.totalMinutes ?? 9248).toLocaleString()}
                    </p>
                    <p className="mt-1.5 text-xs text-white/60">
                      minutes · 3 platforms
                    </p>
                  </div>
                </div>

                {/* Platform Split Bar */}
                <div className="space-y-2">
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-[#FA2D48]" style={{ width: "61%" }} />
                    <div className="h-full bg-[#FF6B35]" style={{ width: "31%" }} />
                    <div className="h-full bg-[#1ED760]" style={{ width: "8%" }} />
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-white/50">
                    <span>Apple Music 61%</span>
                    <span>YT Music 31%</span>
                    <span>Spotify 8%</span>
                  </div>
                </div>

                {/* Real Album-Art Track Rows */}
                <div className="space-y-2 border-t border-white/10 pt-4">
                  {(
                    showcase?.topTracks ?? [
                      {
                        title: "Nights",
                        artist: "Frank Ocean",
                        platform: "apple_music" as MusicPlatform,
                      },
                      {
                        title: "Let It Happen",
                        artist: "Tame Impala",
                        platform: "apple_music" as MusicPlatform,
                      },
                      {
                        title: "Delilah (pull me out of this)",
                        artist: "Fred again..",
                        platform: "youtube_music" as MusicPlatform,
                      },
                    ]
                  ).map((t, idx) => (
                    <div
                      key={t.title}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="font-mono text-[10px] text-white/35">
                          0{idx + 1}
                        </span>
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-white/5">
                          {t.artworkUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={t.artworkUrl}
                              alt={t.title}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {t.title}
                          </p>
                          <p className="truncate text-[11px] text-white/50">
                            {t.artist}
                          </p>
                        </div>
                      </div>
                      <PlatformBadge
                        platform={t.platform}
                        compact
                        className="shrink-0"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </Link>
          </motion.div>
        </div>
      </main>

      {/* Subtle Bottom Footer Line */}
      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] px-6 py-5 text-xs text-white/40 lg:px-10">
        <span>Apple Music · YouTube Music · Spotify · Last.fm · ListenBrainz</span>
        <Link
          href="/compare/demo-2026/maya-2026"
          className="transition hover:text-white/80"
        >
          Compare taste with friends →
        </Link>
      </footer>
    </div>
  );
}
