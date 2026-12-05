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
  Flame,
  Moon,
  Disc3,
  Users,
  ArrowUpRight,
} from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { AlbumArtwork } from "./AlbumArtwork";
import { PlatformBadge } from "./PlatformBadge";
import { useAudioPreview } from "./AudioPreviewContext";
import { JoyplotRidgeline } from "./JoyplotRidgeline";

interface WrappedDashboardProps {
  report: WrappedReport;
  views?: number;
  onLaunchStory: () => void;
  onOpenShare: () => void;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function WrappedDashboard({
  report,
  onLaunchStory,
  onOpenShare,
}: WrappedDashboardProps) {
  const router = useRouter();
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();
  const [friendInput, setFriendInput] = useState("");
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: string;
    plays: number;
  } | null>(null);

  const handleCompareFriend = () => {
    if (!report.slug) return;
    const cleaned = friendInput
      .trim()
      .replace(/^https?:\/\/[^/]+\/w\//i, "")
      .replace(/^\/?w\//i, "")
      .replace(/[#?].*$/, "")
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

  const topArtist = report.topArtists[0];
  const topTrack = report.topTracks[0];
  const maxClockVal = Math.max(1, ...report.listeningClock.matrix.flat());

  return (
    <div className="relative min-h-screen bg-[#050508] pb-28">
      {/* Full-Bleed Ambient Album-Art Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {heroArt && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroArt}
            alt=""
            className="h-[75vh] w-full scale-125 object-cover opacity-[0.2] blur-[150px] saturate-150"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 65% 45% at 25% 0%, ${accent.glow}, transparent 70%), linear-gradient(180deg, rgba(5,5,8,0.3) 0%, #050508 620px)`,
          }}
        />
      </div>

      {/* Minimal Floating Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#050508]/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-10">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/10">
              <Disc3 className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="font-serif text-lg tracking-wide text-white">
              Wrapped <span className="italic text-white/55">&apos;26</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={onLaunchStory}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/[0.14]"
            >
              <Play className="h-3 w-3 fill-white" />
              Story
            </button>
            <button
              onClick={onOpenShare}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-white/90"
            >
              <Share2 className="h-3 w-3" />
              Share
            </button>
            <Link
              href="/"
              className="hidden items-center gap-1 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-white/70 transition hover:bg-white/[0.08] hover:text-white sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Make yours
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl space-y-16 px-6 pt-12 lg:px-10 lg:pt-16">
        {/* Editorial Hero Spread — No Cluttered Outer Box, Pure Architectural Space */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]"
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {report.platforms.map((p) => (
                <PlatformBadge key={p.platform} platform={p.platform} />
              ))}
            </div>

            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-white/50">
                {report.persona.archetype}
              </p>
              <h1
                className="mt-2 font-serif leading-[0.94] tracking-[-0.03em] text-white"
                style={{ fontSize: "clamp(3.2rem, 6.2vw, 5.4rem)" }}
              >
                {report.displayName}&apos;s{" "}
                <span className="italic text-white/70">{report.year}</span>
              </h1>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
              {report.persona.editorialNotes}
            </p>

            {/* Hairline Editorial Stat Row */}
            <div className="grid grid-cols-2 gap-6 border-t border-white/10 pt-6 sm:grid-cols-4">
              {[
                {
                  label: "Minutes",
                  val: report.headline.totalMinutes.toLocaleString(),
                },
                {
                  label: "Plays",
                  val: report.headline.totalPlays.toLocaleString(),
                },
                {
                  label: "Artists",
                  val: report.headline.uniqueArtists.toLocaleString(),
                },
                {
                  label: "Streak",
                  val: `${report.streaks.longestStreakDays}d`,
                },
              ].map((m) => (
                <div key={m.label}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
                    {m.label}
                  </p>
                  <p className="mt-1 font-serif text-3xl text-white sm:text-4xl tnum">
                    {m.val}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Dimensional 3-Sleeve Cover Showcase */}
          <div className="relative flex items-center justify-center py-4">
            {report.topAlbums[1]?.artworkUrl && (
              <div className="-mr-16 hidden h-40 w-40 -rotate-12 overflow-hidden rounded-2xl border border-white/15 opacity-55 shadow-2xl sm:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={report.topAlbums[1].artworkUrl}
                  alt={report.topAlbums[1].album}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div
              className="relative z-10 h-56 w-56 overflow-hidden rounded-[28px] border border-white/20 sm:h-64 sm:w-64"
              style={{ boxShadow: `0 34px 90px -15px ${accent.glow}` }}
            >
              {heroArt ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={heroArt}
                  alt={report.topTracks[0]?.track || "Top Cover"}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            {report.topAlbums[2]?.artworkUrl && (
              <div className="-ml-16 hidden h-40 w-40 rotate-12 overflow-hidden rounded-2xl border border-white/15 opacity-55 shadow-2xl sm:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={report.topAlbums[2].artworkUrl}
                  alt={report.topAlbums[2].album}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </div>
        </motion.section>

        {/* Asymmetric Bento 1: Full-Height #1 Artist Spotlight + #2..#10 List */}
        {topArtist && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="glass-card-elevated group relative flex min-h-[420px] flex-col justify-end overflow-hidden rounded-[32px] p-7 lg:col-span-5">
              {topArtist.artworkUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={topArtist.artworkUrl}
                  alt={topArtist.artist}
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/55 to-transparent" />

              <div className="relative z-10 space-y-3">
                <span className="inline-block rounded-full border border-white/20 bg-black/45 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-white backdrop-blur-md">
                  #1 Artist of {report.year}
                </span>
                <h2 className="font-serif text-5xl leading-none text-white">
                  {topArtist.artist}
                </h2>
                <div className="flex items-center justify-between pt-2">
                  <p className="font-mono text-xs text-white/75 tnum">
                    {topArtist.minutes.toLocaleString()} min · {topArtist.plays} plays
                  </p>
                  {topArtist.previewUrl && (
                    <button
                      onClick={() =>
                        toggleTrack({
                          title: topArtist.topTrack || topArtist.artist,
                          artist: topArtist.artist,
                          artworkUrl: topArtist.artworkUrl,
                          previewUrl: topArtist.previewUrl!,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
                    >
                      {currentTrack?.previewUrl === topArtist.previewUrl &&
                      isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5 fill-black" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-black" /> Listen
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-[32px] p-6 sm:p-8 lg:col-span-7">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                  Top Artists
                </p>
                <div className="mt-4 divide-y divide-white/[0.06]">
                  {report.topArtists.slice(1, 8).map((artist) => (
                    <div
                      key={artist.artist}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="w-5 font-mono text-xs text-white/35 tnum">
                          0{artist.rank}
                        </span>
                        <AlbumArtwork
                          src={artist.artworkUrl}
                          alt={artist.artist}
                          size="sm"
                          rounded="full"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {artist.artist}
                          </p>
                          <p className="truncate text-xs text-white/45">
                            {artist.topTrack || `${artist.uniqueTracks} songs`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-mono text-xs text-white/75 tnum">
                          {artist.minutes.toLocaleString()}m
                        </span>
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
                              currentTrack?.previewUrl === artist.previewUrl &&
                              isPlaying
                                ? "border-white bg-white text-black"
                                : "border-white/15 text-white/70 hover:bg-white hover:text-black"
                            }`}
                          >
                            {currentTrack?.previewUrl === artist.previewUrl &&
                            isPlaying ? (
                              <Pause className="h-3 w-3 fill-current" />
                            ) : (
                              <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Asymmetric Bento 2: Top Tracks List + #1 Anthem Glass Cover Spotlight */}
        {topTrack && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="glass-panel order-2 rounded-[32px] p-6 sm:p-8 lg:order-1 lg:col-span-7">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                Most Replayed Songs
              </p>
              <div className="mt-4 divide-y divide-white/[0.06]">
                {report.topTracks.slice(1, 8).map((track) => (
                  <div
                    key={`${track.track}-${track.artist}`}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="w-5 font-mono text-xs text-white/35 tnum">
                        0{track.rank}
                      </span>
                      <AlbumArtwork
                        src={track.artworkUrl}
                        alt={track.track}
                        size="sm"
                        rounded="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {track.track}
                        </p>
                        <p className="truncate text-xs text-white/45">
                          {track.artist}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs text-white/75 tnum">
                        {track.plays}×
                      </span>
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
                            currentTrack?.previewUrl === track.previewUrl &&
                            isPlaying
                              ? "border-white bg-white text-black"
                              : "border-white/15 text-white/70 hover:bg-white hover:text-black"
                          }`}
                        >
                          {currentTrack?.previewUrl === track.previewUrl &&
                          isPlaying ? (
                            <Pause className="h-3 w-3 fill-current" />
                          ) : (
                            <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card-elevated order-1 flex flex-col justify-between overflow-hidden rounded-[32px] p-7 lg:order-2 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/50">
                  #1 Song of {report.year}
                </span>
                <PlatformBadge platform={topTrack.dominantPlatform} compact />
              </div>

              <div className="my-6 flex justify-center">
                <AlbumArtwork
                  src={topTrack.artworkUrl}
                  alt={topTrack.track}
                  size="xl"
                  accentColor={accent.primary}
                />
              </div>

              <div className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="truncate font-serif text-4xl leading-tight text-white">
                    {topTrack.track}
                  </h2>
                  <p className="mt-1 text-sm text-white/65">
                    {topTrack.artist} · {topTrack.plays} plays
                  </p>
                </div>
                {topTrack.previewUrl && (
                  <button
                    onClick={() =>
                      toggleTrack({
                        title: topTrack.track,
                        artist: topTrack.artist,
                        artworkUrl: topTrack.artworkUrl,
                        previewUrl: topTrack.previewUrl!,
                      })
                    }
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-black transition hover:scale-105"
                    aria-label={`Play ${topTrack.track}`}
                  >
                    {currentTrack?.previewUrl === topTrack.previewUrl &&
                    isPlaying ? (
                      <Pause className="h-5 w-5 fill-black" />
                    ) : (
                      <Play className="h-5 w-5 translate-x-[1px] fill-black" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Platform Split Strip */}
        <section className="glass-panel rounded-[32px] p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                Where You Listened
              </p>
              <h2 className="mt-1 font-serif text-3xl text-white">
                Your 2026 platform split
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {report.topGenres.slice(0, 4).map((g) => (
                <span
                  key={g.name}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-white/65"
                >
                  {g.name} · {g.share}%
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            {report.platforms.map((p) => (
              <div
                key={p.platform}
                style={{
                  width: `${Math.max(3, p.share)}%`,
                  backgroundColor: p.color,
                }}
                className="h-full"
              />
            ))}
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {report.platforms.map((p) => (
              <div
                key={p.platform}
                className="space-y-2 border-t border-white/[0.08] pt-4"
              >
                <div className="flex items-center justify-between">
                  <PlatformBadge platform={p.platform} />
                  <span className="font-serif text-3xl text-white tnum">
                    {Math.round(p.share)}%
                  </span>
                </div>
                <p className="font-mono text-xs text-white/50 tnum">
                  {p.minutes.toLocaleString()} min · {p.plays.toLocaleString()} plays
                </p>
                <p className="text-xs leading-relaxed text-white/65">{p.insight}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Album Shelf */}
        {report.topAlbums.length > 0 && (
          <section className="space-y-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                Album Shelf
              </p>
              <h2 className="mt-1 font-serif text-3xl text-white">
                Records on heavy rotation
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
              {report.topAlbums.slice(0, 8).map((alb) => (
                <div key={`${alb.rank}-${alb.album}`} className="group space-y-2.5">
                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-white/12 bg-white/[0.04] shadow-xl">
                    {alb.artworkUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={alb.artworkUrl}
                        alt={alb.album}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      />
                    ) : null}
                    <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-0.5 font-mono text-[10px] text-white backdrop-blur-md">
                      #{alb.rank}
                    </span>
                  </div>
                  <div>
                    <p className="truncate text-sm font-semibold text-white">
                      {alb.album}
                    </p>
                    <p className="truncate text-xs text-white/50">{alb.artist}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Interactive 52-Week Listening Ridgeline (Joyplot) */}
        {report.weeklyRidgeline && report.weeklyRidgeline.length > 0 && (
          <section className="glass-panel rounded-[32px] p-6 sm:p-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
              One Line Per Week
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white sm:text-4xl">
              Your {report.year}, hour by hour
            </h2>
            <div className="mt-6">
              <JoyplotRidgeline
                weeks={report.weeklyRidgeline}
                accentColor={accent.primary}
                height={420}
              />
            </div>
          </section>
        )}

        {/* Listening Clock & Monthly Rhythm Bento */}
        <section className="grid gap-6 lg:grid-cols-12">
          {report.listeningClock.hasTimestamps && (
            <div className="glass-panel rounded-[32px] p-6 sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                    Listening Clock
                  </p>
                  <h2 className="mt-1 font-serif text-3xl text-white">
                    {report.listeningClock.timeOfDayPersona}
                  </h2>
                </div>
                <span className="font-mono text-xs text-white/60 tnum">
                  {hoveredCell
                    ? `${hoveredCell.day} ${hoveredCell.hour} · ${hoveredCell.plays} plays`
                    : `Peak · ${report.listeningClock.peakLabel}`}
                </span>
              </div>

              <div className="mt-6 overflow-x-auto">
                <div className="min-w-[480px] space-y-1.5">
                  {report.listeningClock.matrix.map((row, dIdx) => (
                    <div
                      key={DAY_NAMES[dIdx]}
                      className="grid grid-cols-[34px_1fr] items-center gap-2.5"
                    >
                      <span className="font-mono text-[10px] text-white/40">
                        {DAY_NAMES[dIdx]}
                      </span>
                      <div className="grid grid-cols-24 gap-1">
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
                              className="aspect-square cursor-crosshair rounded-[3px] transition-transform hover:scale-125"
                              style={{
                                backgroundColor:
                                  val === 0
                                    ? "rgba(255,255,255,0.045)"
                                    : accent.primary,
                                opacity: val === 0 ? 1 : 0.2 + intensity * 0.8,
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-[34px_1fr] gap-2.5 pt-1">
                    <span />
                    <div className="flex justify-between font-mono text-[9px] text-white/35">
                      <span>12 AM</span>
                      <span>6 AM</span>
                      <span>12 PM</span>
                      <span>6 PM</span>
                      <span>11 PM</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quirks & Highlights Column */}
          <div className="glass-panel flex flex-col justify-between gap-5 rounded-[32px] p-6 sm:p-8 lg:col-span-5">
            <div className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                Signature Moments
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <p className="flex items-center gap-1 font-mono text-[10px] uppercase text-amber-300">
                    <Flame className="h-3 w-3" /> Streak
                  </p>
                  <p className="mt-1.5 font-serif text-4xl text-white tnum">
                    {report.streaks.longestStreakDays}d
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <p className="font-mono text-[10px] uppercase text-sky-300">
                    Discovery
                  </p>
                  <p className="mt-1.5 font-serif text-4xl text-white tnum">
                    {report.quirks.discoveryScore}%
                  </p>
                </div>
              </div>

              {report.quirks.lateNightAnthem && (
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <AlbumArtwork
                    src={report.quirks.lateNightAnthem.artworkUrl}
                    alt={report.quirks.lateNightAnthem.track}
                    size="sm"
                    rounded="md"
                  />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 font-mono text-[10px] uppercase text-indigo-300">
                      <Moon className="h-3 w-3" /> 2 AM Anthem
                    </p>
                    <p className="truncate text-sm font-medium text-white">
                      {report.quirks.lateNightAnthem.track}
                    </p>
                    <p className="truncate text-xs text-white/50">
                      {report.quirks.lateNightAnthem.artist}
                    </p>
                  </div>
                </div>
              )}

              {report.quirks.forgottenObsession && (
                <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <AlbumArtwork
                    src={report.quirks.forgottenObsession.artworkUrl}
                    alt={report.quirks.forgottenObsession.track}
                    size="sm"
                    rounded="md"
                  />
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase text-rose-300">
                      Forgotten Obsession
                    </p>
                    <p className="truncate text-sm font-medium text-white">
                      {report.quirks.forgottenObsession.track}
                    </p>
                    <p className="truncate text-xs text-white/50">
                      Vanished after {report.quirks.forgottenObsession.lastPlayedMonth}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Monthly Eras Waveform + Chapters */}
        {report.monthlyEras.some((m) => m.plays > 0) && (
          <section className="glass-panel rounded-[32px] p-6 sm:p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
              12 Chapters of {report.year}
            </p>
            <h2 className="mt-1 font-serif text-3xl text-white">
              Monthly listening eras
            </h2>

            {(() => {
              const maxM = Math.max(1, ...report.monthlyEras.map((e) => e.minutes));
              const w = 960;
              const h = 110;
              const pts = report.monthlyEras.map((era, i) => {
                const x = 18 + (i / 11) * (w - 36);
                const y = h - 18 - (era.minutes / maxM) * (h - 34);
                return { x, y, era };
              });
              const linePath = pts
                .map(
                  (p, i) =>
                    `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`
                )
                .join(" ");
              const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${
                h - 10
              } L${pts[0].x.toFixed(1)},${h - 10} Z`;
              return (
                <div className="mt-6 overflow-hidden rounded-2xl border border-white/[0.06] bg-black/25 px-4 pt-3 pb-2">
                  <svg
                    viewBox={`0 0 ${w} ${h}`}
                    className="h-24 w-full"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="eraGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={accent.primary}
                          stopOpacity="0.4"
                        />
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
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold uppercase text-white">
                      {era.monthLabel}
                    </span>
                    <span className="font-mono text-[10px] text-white/45 tnum">
                      {era.minutes.toLocaleString()}m
                    </span>
                  </div>
                  <p className="mt-0.5 font-serif text-base italic text-white/70">
                    {era.eraTitle}
                  </p>
                  <div className="mt-3 flex items-center gap-2.5">
                    <AlbumArtwork
                      src={era.artworkUrl}
                      alt={era.topArtist || era.monthLabel}
                      size="sm"
                      rounded="md"
                      className="h-9 w-9"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">
                        {era.topArtist || "—"}
                      </p>
                      <p className="truncate text-[11px] text-white/45">
                        {era.topTrack?.split(" — ")[0] || "Quiet month"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Clean Consumer Footer: Compare with a Friend */}
        {report.slug && (
          <section className="glass-panel flex flex-col justify-between gap-6 rounded-[32px] p-7 sm:p-9 lg:flex-row lg:items-center">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                2026 Blend
              </p>
              <h3 className="font-serif text-3xl text-white">
                See how your music matches a friend&apos;s
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={friendInput}
                onChange={(e) => setFriendInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCompareFriend()}
                placeholder="Paste a friend's Wrapped link"
                className="w-60 rounded-full border border-white/15 bg-black/50 px-4 py-2.5 text-xs text-white placeholder:text-white/35 outline-none focus:border-white/35"
              />
              <button
                onClick={handleCompareFriend}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90"
              >
                <Users className="h-3.5 w-3.5" />
                Compare
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
