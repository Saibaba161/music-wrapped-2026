"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Disc3,
  Play,
  Pause,
  Sparkles,
  Clock,
  Share2,
  Check,
  Shuffle,
} from "lucide-react";
import type { CompatibilityReport, WrappedReport } from "@/lib/types";
import { AlbumArtwork } from "./AlbumArtwork";
import { PlatformBadge } from "./PlatformBadge";
import { useAudioPreview } from "./AudioPreviewContext";

interface CompareViewProps {
  compatibility: CompatibilityReport;
  reportA: WrappedReport;
  reportB: WrappedReport;
}

export function CompareView({
  compatibility,
  reportA,
  reportB,
}: CompareViewProps) {
  const router = useRouter();
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();
  const [otherSlug, setOtherSlug] = useState("");
  const [copied, setCopied] = useState(false);

  const colorA = reportA.accentPalette.primary;
  const colorB = reportB.accentPalette.primary;

  const handleCopy = async () => {
    if (typeof window === "undefined") return;
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSwapFriend = () => {
    const cleaned = otherSlug
      .trim()
      .replace(/^https?:\/\/[^/]+\/w\//i, "")
      .replace(/^\/?w\//i, "")
      .replace(/\/.*$/, "");
    if (!cleaned) return;
    router.push(`/compare/${compatibility.slugA}/${cleaned}`);
  };

  const statRows = [
    {
      label: "Minutes Listened",
      a: compatibility.statsComparison.minutesA,
      b: compatibility.statsComparison.minutesB,
      fmt: (v: number) => `${v.toLocaleString()}m`,
    },
    {
      label: "Discovery Score",
      a: compatibility.statsComparison.discoveryA,
      b: compatibility.statsComparison.discoveryB,
      fmt: (v: number) => `${v}/100`,
    },
    {
      label: "Top-5 Loyalty",
      a: compatibility.statsComparison.loyaltyA,
      b: compatibility.statsComparison.loyaltyB,
      fmt: (v: number) => `${v}%`,
    },
    {
      label: "Longest Streak",
      a: compatibility.statsComparison.streakA,
      b: compatibility.statsComparison.streakB,
      fmt: (v: number) => `${v}d`,
    },
  ];

  return (
    <div className="relative min-h-screen bg-[#07070A] pb-24">
      {/* Dual-Aura Ambient Glass Glow */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute -left-24 top-0 h-[520px] w-[520px] rounded-full opacity-30 blur-[150px]"
          style={{ background: `radial-gradient(circle, ${colorA}, transparent 70%)` }}
        />
        <div
          className="absolute -right-24 top-10 h-[520px] w-[520px] rounded-full opacity-30 blur-[150px]"
          style={{ background: `radial-gradient(circle, ${colorB}, transparent 70%)` }}
        />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#07070A]/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href={`/w/${compatibility.slugA}?view=dashboard`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {compatibility.nameA}
            </Link>
            <span className="hidden font-serif text-lg text-white sm:inline">
              Blend <span className="italic text-white/60">{compatibility.year}</span>
            </span>
          </div>

          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-white/90"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" /> Copied Link
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" /> Share Match
              </>
            )}
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-8 px-5 pt-10">
        {/* Hero Compatibility Score Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel rounded-[32px] p-7 text-center sm:p-11"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-white/75">
            <Sparkles className="h-3.5 w-3.5" /> Cross-Platform Blend {compatibility.year}
          </div>

          <div className="mt-7 flex flex-col items-center justify-center gap-6 sm:flex-row sm:gap-10">
            <Link
              href={`/w/${compatibility.slugA}?view=dashboard`}
              className="flex flex-col items-center gap-2 transition hover:opacity-85"
            >
              <AlbumArtwork
                src={reportA.topArtists[0]?.artworkUrl}
                alt={compatibility.nameA}
                size="md"
                rounded="full"
                accentColor={colorA}
              />
              <span className="text-sm font-semibold text-white">
                {compatibility.nameA}
              </span>
              <span className="font-mono text-[11px] text-white/50">
                {reportA.platforms[0]?.name}
              </span>
            </Link>

            <div className="flex flex-col items-center">
              <div
                className="font-serif text-7xl leading-none text-white sm:text-8xl tnum"
                style={{
                  textShadow: `0 0 48px ${colorA}70`,
                }}
              >
                {compatibility.score}%
              </div>
              <p className="mt-2 font-serif text-2xl italic text-white/85">
                {compatibility.verdict}
              </p>
            </div>

            <Link
              href={`/w/${compatibility.slugB}?view=dashboard`}
              className="flex flex-col items-center gap-2 transition hover:opacity-85"
            >
              <AlbumArtwork
                src={reportB.topArtists[0]?.artworkUrl}
                alt={compatibility.nameB}
                size="md"
                rounded="full"
                accentColor={colorB}
              />
              <span className="text-sm font-semibold text-white">
                {compatibility.nameB}
              </span>
              <span className="font-mono text-[11px] text-white/50">
                {reportB.platforms[0]?.name}
              </span>
            </Link>
          </div>

          <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-white/70">
            {compatibility.summary}
          </p>

          {compatibility.sharedPlatforms.length > 0 && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {compatibility.sharedPlatforms.map((p) => (
                <PlatformBadge key={p} platform={p} />
              ))}
              {compatibility.sharedGenres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-0.5 text-[11px] text-white/70"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </motion.section>

        {/* Shared Artists & Shared Tracks */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Shared Obsessions
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Artists in both top charts ({compatibility.sharedArtists.length})
            </h2>

            {compatibility.sharedArtists.length === 0 ? (
              <p className="mt-5 text-sm text-white/55">
                No exact Top-10 artist overlap — totally fresh worlds to trade!
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {compatibility.sharedArtists.map((a) => (
                  <div
                    key={a.artist}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AlbumArtwork
                        src={a.artworkUrl}
                        alt={a.artist}
                        size="sm"
                        rounded="full"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {a.artist}
                        </p>
                        <p className="font-mono text-[11px] text-white/50 tnum">
                          #{a.rankA} for {compatibility.nameA} · #{a.rankB} for{" "}
                          {compatibility.nameB}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-white/75 tnum">
                      {(a.minutesA + a.minutesB).toLocaleString()}m combined
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Shared Anthems
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Tracks you both replayed ({compatibility.sharedTracks.length})
            </h2>

            {compatibility.sharedTracks.length === 0 ? (
              <p className="mt-5 text-sm text-white/55">
                Zero overlapping Top-10 tracks — check the track swap below!
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {compatibility.sharedTracks.map((t) => {
                  const active =
                    currentTrack?.previewUrl === t.previewUrl && isPlaying;
                  return (
                    <div
                      key={`${t.track}-${t.artist}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AlbumArtwork
                          src={t.artworkUrl}
                          alt={t.track}
                          size="sm"
                          rounded="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {t.track}
                          </p>
                          <p className="truncate text-xs text-white/55">
                            {t.artist} · {t.playsA} vs {t.playsB} plays
                          </p>
                        </div>
                      </div>
                      {t.previewUrl && (
                        <button
                          onClick={() =>
                            toggleTrack({
                              title: t.track,
                              artist: t.artist,
                              artworkUrl: t.artworkUrl,
                              previewUrl: t.previewUrl!,
                            })
                          }
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white hover:text-black"
                          aria-label={`Preview ${t.track}`}
                        >
                          {active ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Head-to-Head Stats + Circadian Match */}
        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Head-to-Head
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              By the numbers
            </h2>
            <div className="mt-6 space-y-5">
              {statRows.map((row) => {
                const max = Math.max(1, row.a, row.b);
                return (
                  <div key={row.label} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-white tnum">
                        {compatibility.nameA}: {row.fmt(row.a)}
                      </span>
                      <span className="font-mono text-[11px] uppercase tracking-wider text-white/45">
                        {row.label}
                      </span>
                      <span className="font-mono text-white tnum">
                        {compatibility.nameB}: {row.fmt(row.b)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex justify-end overflow-hidden rounded-full bg-white/10 h-2">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(8, (row.a / max) * 100)}%`,
                            backgroundColor: colorA,
                          }}
                        />
                      </div>
                      <div className="overflow-hidden rounded-full bg-white/10 h-2">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(8, (row.b / max) * 100)}%`,
                            backgroundColor: colorB,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-panel flex flex-col justify-between rounded-[28px] p-6 sm:p-8">
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                <Clock className="h-3.5 w-3.5" /> Circadian Sync
              </div>
              <h2 className="font-serif text-3xl text-white">
                {compatibility.circadianMatch.hourDiff <= 2
                  ? "Same Clock"
                  : `${compatibility.circadianMatch.hourDiff}h Apart`}
              </h2>
              <p className="text-sm leading-relaxed text-white/70">
                {compatibility.circadianMatch.label}
              </p>
              <div className="space-y-2 pt-2 text-xs">
                <div className="flex justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <span className="text-white/55">{compatibility.nameA}</span>
                  <span className="text-white">
                    {compatibility.circadianMatch.personaA}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <span className="text-white/55">{compatibility.nameB}</span>
                  <span className="text-white">
                    {compatibility.circadianMatch.personaB}
                  </span>
                </div>
              </div>
            </div>

            {/* Compare with another slug */}
            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-white/45">
                <Shuffle className="h-3 w-3" /> Compare with another profile
              </p>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={otherSlug}
                  onChange={(e) => setOtherSlug(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSwapFriend()}
                  placeholder="Paste a friend's Wrapped link"
                  className="w-full rounded-full border border-white/12 bg-black/50 px-3.5 py-2 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/35"
                />
                <button
                  onClick={handleSwapFriend}
                  className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
                >
                  Compare
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Mutual Track Swap Recommendations */}
        <section className="grid gap-6 lg:grid-cols-2">
          {[
            {
              title: `From ${compatibility.nameA} → ${compatibility.nameB}`,
              tracks: compatibility.recommendAtoB,
            },
            {
              title: `From ${compatibility.nameB} → ${compatibility.nameA}`,
              tracks: compatibility.recommendBtoA,
            },
          ].map((col) => (
            <div key={col.title} className="glass-panel rounded-[28px] p-6 sm:p-8">
              <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                <Disc3 className="h-3.5 w-3.5" /> Track Swap
              </p>
              <h3 className="mt-1 font-serif text-2xl text-white">{col.title}</h3>
              <div className="mt-5 space-y-2.5">
                {col.tracks.map((t) => {
                  const active =
                    currentTrack?.previewUrl === t.previewUrl && isPlaying;
                  return (
                    <div
                      key={`${t.track}-${t.artist}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AlbumArtwork
                          src={t.artworkUrl}
                          alt={t.track}
                          size="sm"
                          rounded="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">
                            {t.track}
                          </p>
                          <p className="truncate text-xs text-white/55">{t.artist}</p>
                        </div>
                      </div>
                      {t.previewUrl && (
                        <button
                          onClick={() =>
                            toggleTrack({
                              title: t.track,
                              artist: t.artist,
                              artworkUrl: t.artworkUrl,
                              previewUrl: t.previewUrl!,
                            })
                          }
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white hover:text-black"
                        >
                          {active ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
