"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Play,
  Pause,
  Share2,
  Plus,
  Clock,
  Flame,
  Sparkles,
  Moon,
  Layers,
  Disc3,
  Calendar,
  TrendingUp,
  Users,
  Download,
} from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { AlbumArtwork } from "./AlbumArtwork";
import { PlatformBadge } from "./PlatformBadge";
import { useAudioPreview } from "./AudioPreviewContext";

interface WrappedDashboardProps {
  report: WrappedReport;
  views?: number;
  onLaunchStory: () => void;
  onOpenShare: () => void;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function WrappedDashboard({
  report,
  views,
  onLaunchStory,
  onOpenShare,
}: WrappedDashboardProps) {
  const router = useRouter();
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();
  const [friendSlug, setFriendSlug] = useState("");
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: string;
    plays: number;
  } | null>(null);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `music-wrapped-${report.year}-${report.slug || "export"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCompareFriend = () => {
    if (!report.slug) return;
    const cleaned = friendSlug
      .trim()
      .replace(/^https?:\/\/[^/]+\/w\//i, "")
      .replace(/^\/?w\//i, "")
      .replace(/\/.*$/, "");
    const target =
      cleaned || (report.slug === "maya-2026" ? "demo-2026" : "maya-2026");
    router.push(`/compare/${report.slug}/${target}`);
  };

  const accent = report.accentPalette;
  const heroArt =
    report.topAlbums[0]?.artworkUrl ||
    report.topTracks[0]?.artworkUrl ||
    report.topArtists[0]?.artworkUrl;

  const maxClockVal = Math.max(1, ...report.listeningClock.matrix.flat());
  const maxArtistMinutes = Math.max(1, report.topArtists[0]?.minutes ?? 1);
  const maxTrackPlays = Math.max(1, report.topTracks[0]?.plays ?? 1);

  return (
    <div className="relative min-h-screen bg-[#07070A] pb-24">
      {/* Ambient Blurred Album-Art Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {heroArt && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroArt}
            alt=""
            className="h-[680px] w-full scale-125 object-cover opacity-20 blur-[130px] saturate-150"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 65% 45% at 20% 0%, ${accent.glow}, transparent 70%), linear-gradient(180deg, rgba(7,7,10,0.35) 0%, #07070A 520px)`,
          }}
        />
      </div>

      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#07070A]/70 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10"
              style={{ boxShadow: `0 0 18px ${accent.glow}` }}
            >
              <Disc3 className="h-4 w-4 text-white" />
            </span>
            <span className="font-serif text-lg tracking-wide text-white">
              Wrapped <span className="italic text-white/65">{report.year}</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={onLaunchStory}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/[0.14]"
            >
              <Play className="h-3.5 w-3.5 fill-white" />
              Story Mode
            </button>
            {report.slug && (
              <Link
                href={`/compare/${report.slug}/${
                  report.slug === "maya-2026" ? "demo-2026" : "maya-2026"
                }`}
                className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-medium text-white/85 transition hover:bg-white/[0.14] hover:text-white md:inline-flex"
              >
                <Users className="h-3.5 w-3.5" />
                Blend
              </Link>
            )}
            <button
              onClick={onOpenShare}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-white/90"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share & Export
            </button>
            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-white/75 transition hover:bg-white/[0.09] hover:text-white sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Make Yours
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-8 px-5 pt-10">
        {/* Editorial Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-panel relative overflow-hidden rounded-[32px] p-7 sm:p-10"
        >
          <div className="grid items-center gap-8 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {report.platforms.map((p) => (
                  <PlatformBadge key={p.platform} platform={p.platform} />
                ))}
                {views !== undefined && (
                  <span className="font-mono text-[11px] text-white/40 tnum">
                    · {views.toLocaleString()} views
                  </span>
                )}
              </div>

              <div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-white/50">
                  {report.persona.archetype}
                </p>
                <h1 className="mt-2 font-serif text-5xl leading-[1.02] tracking-tight text-white sm:text-6xl">
                  {report.displayName}&apos;s{" "}
                  <span className="italic text-white/85">Year in Sound</span>
                </h1>
              </div>

              <p className="max-w-2xl text-sm leading-relaxed text-white/70 sm:text-base">
                {report.persona.editorialNotes}
              </p>

              <div className="flex flex-wrap gap-2">
                {report.persona.traits.map((trait) => (
                  <span
                    key={trait}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/75"
                  >
                    {trait}
                  </span>
                ))}
              </div>
            </div>

            {/* Album Art Collage Stack */}
            <div className="flex flex-col items-center justify-center">
              <div className="relative flex items-center justify-center">
                {report.topAlbums[1] && (
                  <div className="-mr-12 -rotate-6 opacity-75 transition hover:z-20 hover:rotate-0 hover:opacity-100">
                    <AlbumArtwork
                      src={report.topAlbums[1].artworkUrl}
                      alt={report.topAlbums[1].album}
                      size="md"
                      accentColor={accent.secondary}
                    />
                  </div>
                )}
                <div className="z-10">
                  <AlbumArtwork
                    src={heroArt}
                    alt={report.topTracks[0]?.track || report.displayName}
                    size="lg"
                    accentColor={accent.primary}
                  />
                </div>
                {report.topAlbums[2] && (
                  <div className="-ml-12 rotate-6 opacity-75 transition hover:z-20 hover:rotate-0 hover:opacity-100">
                    <AlbumArtwork
                      src={report.topAlbums[2].artworkUrl}
                      alt={report.topAlbums[2].album}
                      size="md"
                      accentColor={accent.secondary}
                    />
                  </div>
                )}
              </div>
              {report.topTracks[0] && (
                <p className="mt-4 text-center text-xs text-white/55">
                  #1 Track:{" "}
                  <span className="text-white">{report.topTracks[0].track}</span> —{" "}
                  {report.topTracks[0].artist}
                </p>
              )}
            </div>
          </div>

          {/* Headline Metric Strip */}
          <div className="mt-8 grid grid-cols-2 gap-3 border-t border-white/10 pt-7 sm:grid-cols-4">
            {[
              {
                label: report.headline.estimatedFlag ? "Est. Minutes" : "Minutes Listened",
                value: report.headline.totalMinutes.toLocaleString(),
                sub: `${report.headline.totalHours.toLocaleString()} hours`,
              },
              {
                label: "Total Plays",
                value: report.headline.totalPlays.toLocaleString(),
                sub:
                  report.headline.deduplicatedCount > 0
                    ? `${report.headline.deduplicatedCount} dupes merged`
                    : `${report.headline.activeDays || "—"} active days`,
              },
              {
                label: "Unique Artists",
                value: report.headline.uniqueArtists.toLocaleString(),
                sub: `Discovery ${report.quirks.discoveryScore}/100`,
              },
              {
                label: "Unique Tracks",
                value: report.headline.uniqueTracks.toLocaleString(),
                sub: `${report.headline.uniqueAlbums.toLocaleString()} albums`,
              },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4"
              >
                <p className="font-mono text-[11px] uppercase tracking-wider text-white/45">
                  {m.label}
                </p>
                <p className="mt-1.5 font-serif text-3xl text-white sm:text-4xl tnum">
                  {m.value}
                </p>
                <p className="mt-1 text-xs text-white/50 tnum">{m.sub}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* Cross-Platform Breakdown */}
        <section className="glass-panel rounded-[28px] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                <Layers className="h-3.5 w-3.5" /> Multi-Platform DNA
              </p>
              <h2 className="mt-1 font-serif text-3xl text-white">
                How your listening split across platforms
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {report.topGenres.slice(0, 4).map((g) => (
                <span
                  key={g.name}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-white/70"
                >
                  {g.name} · {g.share}%
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-white/10">
            {report.platforms.map((p) => (
              <div
                key={p.platform}
                style={{
                  width: `${Math.max(3, p.share)}%`,
                  backgroundColor: p.color,
                }}
                title={`${p.name}: ${p.share}%`}
                className="h-full transition-all"
              />
            ))}
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {report.platforms.map((p) => (
              <div
                key={p.platform}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5"
              >
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={p.platform} />
                  <span className="font-serif text-3xl text-white tnum">
                    {Math.round(p.share)}%
                  </span>
                </div>
                <p className="mt-3 font-mono text-xs text-white/55 tnum">
                  {p.minutes.toLocaleString()} min · {p.plays.toLocaleString()} plays
                </p>
                <p className="mt-2 text-xs leading-relaxed text-white/70">
                  {p.insight}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Top Artists & Top Tracks Side-by-Side */}
        <section className="grid gap-8 lg:grid-cols-2">
          {/* Top Artists */}
          <div className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Top 10 Artists
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              The voices that defined {report.year}
            </h2>

            <div className="mt-6 space-y-3">
              {report.topArtists.map((artist) => {
                const pct = Math.max(8, (artist.minutes / maxArtistMinutes) * 100);
                return (
                  <div
                    key={`${artist.rank}-${artist.artist}`}
                    className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 transition hover:border-white/15 hover:bg-white/[0.05]"
                  >
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 opacity-15 transition-all"
                      style={{
                        width: `${pct}%`,
                        background: `linear-gradient(90deg, ${artist.accentColor || accent.primary}, transparent)`,
                      }}
                    />
                    <div className="relative flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="w-6 font-mono text-xs text-white/40 tnum">
                          {String(artist.rank).padStart(2, "0")}
                        </span>
                        <AlbumArtwork
                          src={artist.artworkUrl}
                          alt={artist.artist}
                          size="sm"
                          rounded="full"
                          accentColor={artist.accentColor || accent.primary}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {artist.artist}
                          </p>
                          <p className="truncate text-xs text-white/55">
                            {artist.topTrack
                              ? `Top: ${artist.topTrack}`
                              : `${artist.uniqueTracks} tracks`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        {artist.previewUrl && (
                          <button
                            onClick={() =>
                              toggleTrack({
                                title: artist.topTrack || artist.artist,
                                artist: artist.artist,
                                artworkUrl: artist.artworkUrl,
                                previewUrl: artist.previewUrl!,
                              })
                            }
                            aria-label={`Preview ${artist.artist}`}
                            className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                              currentTrack?.previewUrl === artist.previewUrl && isPlaying
                                ? "border-white bg-white text-black"
                                : "border-white/15 bg-white/[0.06] text-white/75 hover:bg-white hover:text-black"
                            }`}
                          >
                            {currentTrack?.previewUrl === artist.previewUrl && isPlaying ? (
                              <Pause className="h-3 w-3 fill-current" />
                            ) : (
                              <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                            )}
                          </button>
                        )}
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-mono text-xs text-white tnum">
                            {artist.minutes.toLocaleString()} min
                          </span>
                          <PlatformBadge platform={artist.dominantPlatform} compact />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Tracks */}
          <div className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Top 10 Tracks
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Songs on permanent repeat
            </h2>

            <div className="mt-6 space-y-3">
              {report.topTracks.map((track) => {
                const pct = Math.max(8, (track.plays / maxTrackPlays) * 100);
                return (
                  <div
                    key={`${track.rank}-${track.track}-${track.artist}`}
                    className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 transition hover:border-white/15 hover:bg-white/[0.05]"
                  >
                    <div
                      className="pointer-events-none absolute inset-y-0 left-0 opacity-15"
                      style={{
                        width: `${pct}%`,
                        background: `linear-gradient(90deg, ${track.accentColor || accent.secondary}, transparent)`,
                      }}
                    />
                    <div className="relative flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="w-6 font-mono text-xs text-white/40 tnum">
                          {String(track.rank).padStart(2, "0")}
                        </span>
                        <AlbumArtwork
                          src={track.artworkUrl}
                          alt={track.track}
                          size="sm"
                          rounded="md"
                          accentColor={track.accentColor || accent.secondary}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {track.track}
                          </p>
                          <p className="truncate text-xs text-white/55">
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        {track.previewUrl && (
                          <button
                            onClick={() =>
                              toggleTrack({
                                title: track.track,
                                artist: track.artist,
                                artworkUrl: track.artworkUrl,
                                previewUrl: track.previewUrl!,
                              })
                            }
                            aria-label={`Preview ${track.track}`}
                            className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                              currentTrack?.previewUrl === track.previewUrl && isPlaying
                                ? "border-white bg-white text-black"
                                : "border-white/15 bg-white/[0.06] text-white/75 hover:bg-white hover:text-black"
                            }`}
                          >
                            {currentTrack?.previewUrl === track.previewUrl && isPlaying ? (
                              <Pause className="h-3 w-3 fill-current" />
                            ) : (
                              <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                            )}
                          </button>
                        )}
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-mono text-xs text-white tnum">
                            {track.plays.toLocaleString()} plays
                          </span>
                          <PlatformBadge platform={track.dominantPlatform} compact />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Top Albums Gallery */}
        {report.topAlbums.length > 0 && (
          <section className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              Album Shelf
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Records you lived inside
            </h2>

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {report.topAlbums.map((alb) => (
                <div
                  key={`${alb.rank}-${alb.album}`}
                  className="group rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]">
                    {alb.artworkUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={alb.artworkUrl}
                        alt={alb.album}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center font-serif text-3xl text-white/60"
                        style={{
                          background: `radial-gradient(circle at 25% 25%, ${accent.primary}55, #111119)`,
                        }}
                      >
                        {alb.album.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-md">
                      #{alb.rank}
                    </span>
                  </div>
                  <p className="mt-3 truncate text-sm font-semibold text-white">
                    {alb.album}
                  </p>
                  <p className="truncate text-xs text-white/55">{alb.artist}</p>
                  <p className="mt-1.5 font-mono text-[11px] text-white/45 tnum">
                    {alb.minutes.toLocaleString()} min · {alb.plays} plays
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Listening Clock 7x24 Heatmap */}
        {report.listeningClock.hasTimestamps && (
          <section className="glass-panel rounded-[28px] p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
                  <Clock className="h-3.5 w-3.5" /> Listening Clock
                </p>
                <h2 className="mt-1 font-serif text-3xl text-white">
                  {report.listeningClock.timeOfDayPersona}
                </h2>
              </div>
              <div className="text-right font-mono text-xs text-white/65 tnum">
                {hoveredCell ? (
                  <span>
                    {hoveredCell.day} · {hoveredCell.hour} —{" "}
                    <strong className="text-white">{hoveredCell.plays} plays</strong>
                  </span>
                ) : (
                  <span>Peak window: {report.listeningClock.peakLabel}</span>
                )}
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <div className="min-w-[600px] space-y-2">
                {report.listeningClock.matrix.map((row, dIdx) => (
                  <div
                    key={DAY_NAMES[dIdx]}
                    className="grid grid-cols-[40px_1fr] items-center gap-3"
                  >
                    <span className="font-mono text-[11px] text-white/45">
                      {DAY_NAMES[dIdx]}
                    </span>
                    <div className="grid grid-cols-24 gap-1.5">
                      {row.map((val, hIdx) => {
                        const intensity = val / maxClockVal;
                        const label =
                          hIdx === 0
                            ? "12 AM"
                            : hIdx === 12
                            ? "12 PM"
                            : hIdx < 12
                            ? `${hIdx} AM`
                            : `${hIdx - 12} PM`;
                        return (
                          <div
                            key={hIdx}
                            onMouseEnter={() =>
                              setHoveredCell({
                                day: DAY_NAMES[dIdx],
                                hour: label,
                                plays: val,
                              })
                            }
                            onMouseLeave={() => setHoveredCell(null)}
                            className="aspect-square cursor-crosshair rounded-[4px] transition-transform hover:scale-125"
                            style={{
                              backgroundColor:
                                val === 0
                                  ? "rgba(255,255,255,0.045)"
                                  : accent.primary,
                              opacity: val === 0 ? 1 : 0.22 + intensity * 0.78,
                              boxShadow:
                                intensity > 0.7
                                  ? `0 0 12px ${accent.glow}`
                                  : undefined,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-[40px_1fr] gap-3 pt-1">
                  <span />
                  <div className="flex justify-between font-mono text-[10px] text-white/40">
                    <span>12 AM</span>
                    <span>4 AM</span>
                    <span>8 AM</span>
                    <span>12 PM</span>
                    <span>4 PM</span>
                    <span>8 PM</span>
                    <span>11 PM</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Monthly Eras Timeline */}
        {report.monthlyEras.some((m) => m.plays > 0) && (
          <section className="glass-panel rounded-[28px] p-6 sm:p-8">
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              <Calendar className="h-3.5 w-3.5" /> 12 Chapters of {report.year}
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Your Monthly Listening Eras
            </h2>

            {/* Smooth 2026 Monthly Listening Curve SVG */}
            {(() => {
              const maxM = Math.max(1, ...report.monthlyEras.map((e) => e.minutes));
              const w = 840;
              const h = 110;
              const pts = report.monthlyEras.map((era, i) => {
                const x = 18 + (i / 11) * (w - 36);
                const y = h - 18 - (era.minutes / maxM) * (h - 34);
                return { x, y, era };
              });
              const linePath = pts
                .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                .join(" ");
              const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${h - 10} L${pts[0].x.toFixed(1)},${h - 10} Z`;
              return (
                <div className="mt-5 overflow-hidden rounded-2xl border border-white/[0.07] bg-black/25 px-4 pt-3 pb-2">
                  <svg
                    viewBox={`0 0 ${w} ${h}`}
                    className="h-24 w-full"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="eraGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={accent.primary} stopOpacity="0.42" />
                        <stop offset="100%" stopColor={accent.primary} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#eraGrad)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke={accent.primary}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {pts.map((p) => (
                      <circle
                        key={p.era.monthLabel}
                        cx={p.x}
                        cy={p.y}
                        r="3.5"
                        fill="#FFFFFF"
                        stroke={accent.primary}
                        strokeWidth="2"
                      />
                    ))}
                  </svg>
                  <div className="mt-1 flex justify-between px-1 font-mono text-[10px] text-white/40">
                    {report.monthlyEras.map((e) => (
                      <span key={e.monthLabel}>{e.monthLabel}</span>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {report.monthlyEras.map((era) => (
                <div
                  key={era.monthLabel}
                  className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/15"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-white">
                      {era.monthLabel}
                    </span>
                    <span className="font-mono text-[11px] text-white/45 tnum">
                      {era.minutes.toLocaleString()}m
                    </span>
                  </div>
                  <p className="mt-1 font-serif text-lg italic text-white/75">
                    {era.eraTitle}
                  </p>
                  <div className="mt-3 flex items-center gap-2.5">
                    <AlbumArtwork
                      src={era.artworkUrl}
                      alt={era.topArtist || era.monthLabel}
                      size="sm"
                      rounded="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">
                        {era.topArtist || "No plays"}
                      </p>
                      <p className="truncate text-[11px] text-white/50">
                        {era.topTrack?.split(" — ")[0] || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Streaks & Listening Quirks */}
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="glass-panel rounded-[24px] p-6">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-amber-300">
              <Flame className="h-3.5 w-3.5" /> Longest Daily Streak
            </div>
            <p className="mt-3 font-serif text-5xl text-white tnum">
              {report.streaks.longestStreakDays}{" "}
              <span className="font-sans text-base text-white/50">days</span>
            </p>
            {report.streaks.streakStart && (
              <p className="mt-2 font-mono text-xs text-white/50">
                {report.streaks.streakStart} → {report.streaks.streakEnd}
              </p>
            )}
            {report.streaks.biggestDay && (
              <p className="mt-3 border-t border-white/10 pt-3 text-xs text-white/65">
                Biggest day:{" "}
                <strong className="text-white">{report.streaks.biggestDay.date}</strong>{" "}
                ({report.streaks.biggestDay.minutes} min)
              </p>
            )}
          </div>

          <div className="glass-panel rounded-[24px] p-6">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-sky-300">
              <TrendingUp className="h-3.5 w-3.5" /> Taste Profile
            </div>
            <div className="mt-4 space-y-3">
              {[
                { label: "Discovery Score", value: report.quirks.discoveryScore, color: "#38BDF8" },
                { label: "Top-5 Loyalty", value: report.quirks.loyaltyScore, color: accent.primary },
                { label: "Skip Rate", value: report.quirks.skipRate, color: "#F59E0B" },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex justify-between text-xs">
                    <span className="text-white/70">{bar.label}</span>
                    <span className="font-mono text-white tnum">{bar.value}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, bar.value)}%`,
                        backgroundColor: bar.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-[24px] p-6 space-y-4">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-rose-300">
              <Sparkles className="h-3.5 w-3.5" /> Deep-Cut Highlights
            </div>
            {report.quirks.forgottenObsession && (
              <div className="flex items-center gap-3">
                <AlbumArtwork
                  src={report.quirks.forgottenObsession.artworkUrl}
                  alt={report.quirks.forgottenObsession.track}
                  size="sm"
                  rounded="md"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase text-white/45">
                    Forgotten Obsession
                  </p>
                  <p className="truncate text-sm font-medium text-white">
                    {report.quirks.forgottenObsession.track}
                  </p>
                  <p className="text-xs text-white/55">
                    {report.quirks.forgottenObsession.earlyPlays} plays early, gone after{" "}
                    {report.quirks.forgottenObsession.lastPlayedMonth}
                  </p>
                </div>
              </div>
            )}
            {report.quirks.lateNightAnthem && (
              <div className="flex items-center gap-3 border-t border-white/10 pt-3">
                <AlbumArtwork
                  src={report.quirks.lateNightAnthem.artworkUrl}
                  alt={report.quirks.lateNightAnthem.track}
                  size="sm"
                  rounded="md"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-[11px] font-mono uppercase text-indigo-300">
                    <Moon className="h-3 w-3" /> 2 AM Anthem
                  </p>
                  <p className="truncate text-sm font-medium text-white">
                    {report.quirks.lateNightAnthem.track}
                  </p>
                  <p className="text-xs text-white/55">
                    {report.quirks.lateNightAnthem.artist} ·{" "}
                    {report.quirks.lateNightAnthem.plays} late-night plays
                  </p>
                </div>
              </div>
            )}
            {report.streaks.bingeRecord && (
              <div className="border-t border-white/10 pt-3 text-xs text-white/65">
                Single-day binge:{" "}
                <strong className="text-white">{report.streaks.bingeRecord.track}</strong>{" "}
                ({report.streaks.bingeRecord.count}× on {report.streaks.bingeRecord.date})
              </div>
            )}
          </div>
        </section>

        {/* Bottom Blend + Data Ownership Action Bar */}
        <section className="glass-panel flex flex-col justify-between gap-6 rounded-[28px] p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">
              <Users className="h-3.5 w-3.5" /> Cross-Platform Blend & Archive
            </p>
            <h3 className="font-serif text-2xl text-white sm:text-3xl">
              Compare taste with a friend — or download your 2026 data
            </h3>
            <p className="text-xs text-white/55">
              Paste any Wrapped profile slug to compute a 2026 Music Compatibility score, or leave blank to blend with our demo friend profile.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {report.slug && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={friendSlug}
                  onChange={(e) => setFriendSlug(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCompareFriend()}
                  placeholder="Friend's /w/slug (or Maya)"
                  className="w-48 rounded-full border border-white/15 bg-black/50 px-4 py-2 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/35"
                />
                <button
                  onClick={handleCompareFriend}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
                >
                  <Users className="h-3.5 w-3.5" />
                  Blend
                </button>
              </div>
            )}
            <button
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-medium text-white/85 transition hover:bg-white/15 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
