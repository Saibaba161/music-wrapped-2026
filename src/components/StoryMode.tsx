"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Share2,
  Sparkles,
  Flame,
  Moon,
  Layers,
  Clock,
  Volume2,
  Pause,
  Users,
} from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { AlbumArtwork } from "./AlbumArtwork";
import { PlatformBadge } from "./PlatformBadge";
import { useAudioPreview } from "./AudioPreviewContext";

interface StoryModeProps {
  report: WrappedReport;
  onExitToDashboard: () => void;
  onOpenShare: () => void;
}

const TOTAL_SLIDES = 8;

export function StoryMode({
  report,
  onExitToDashboard,
  onOpenShare,
}: StoryModeProps) {
  const [slide, setSlide] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();

  const next = useCallback(() => {
    setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
  }, []);

  const prev = useCallback(() => {
    setSlide((s) => Math.max(0, s - 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "Escape") {
        onExitToDashboard();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onExitToDashboard]);

  // Dynamic ambient backdrop artwork per slide
  const backdropArtwork =
    slide === 3
      ? report.topArtists[0]?.artworkUrl
      : slide === 4
      ? report.topTracks[0]?.artworkUrl
      : slide === 6
      ? report.quirks.forgottenObsession?.artworkUrl || report.topAlbums[0]?.artworkUrl
      : report.topAlbums[0]?.artworkUrl ||
        report.topTracks[0]?.artworkUrl ||
        report.topArtists[0]?.artworkUrl;

  const topArtist = report.topArtists[0];
  const topTrack = report.topTracks[0];
  const accent = report.accentPalette;

  // Slide-contextual 30s audio preview track
  const slideAudio =
    slide === 3 && topArtist?.previewUrl
      ? {
          title: topArtist.topTrack || topArtist.artist,
          artist: topArtist.artist,
          artworkUrl: topArtist.artworkUrl,
          previewUrl: topArtist.previewUrl,
        }
      : slide === 5 && report.quirks.lateNightAnthem?.previewUrl
      ? {
          title: report.quirks.lateNightAnthem.track,
          artist: report.quirks.lateNightAnthem.artist,
          artworkUrl: report.quirks.lateNightAnthem.artworkUrl,
          previewUrl: report.quirks.lateNightAnthem.previewUrl,
        }
      : slide === 6 && report.quirks.forgottenObsession?.previewUrl
      ? {
          title: report.quirks.forgottenObsession.track,
          artist: report.quirks.forgottenObsession.artist,
          artworkUrl: report.quirks.forgottenObsession.artworkUrl,
          previewUrl: report.quirks.forgottenObsession.previewUrl,
        }
      : topTrack?.previewUrl
      ? {
          title: topTrack.track,
          artist: topTrack.artist,
          artworkUrl: topTrack.artworkUrl,
          previewUrl: topTrack.previewUrl,
        }
      : null;

  const isSlideAudioPlaying =
    Boolean(slideAudio) &&
    currentTrack?.previewUrl === slideAudio?.previewUrl &&
    isPlaying;

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#07070A] px-4 py-6">
      {/* Dynamic Album-Art Glass Ambient Bleed */}
      <AnimatePresence mode="wait">
        <motion.div
          key={backdropArtwork || slide}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          {backdropArtwork ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={backdropArtwork}
              alt=""
              className="h-full w-full scale-125 object-cover opacity-30 blur-[110px] saturate-150"
            />
          ) : null}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 30% 20%, ${accent.glow}, transparent 55%), radial-gradient(circle at 80% 80%, rgba(56,189,248,0.16), transparent 55%), linear-gradient(180deg, rgba(7,7,10,0.55) 0%, rgba(7,7,10,0.88) 100%)`,
            }}
          />
        </motion.div>
      </AnimatePresence>

      {/* Top Controls Bar */}
      <div className="relative z-20 flex w-full max-w-2xl items-center justify-between gap-4 pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/60">
            WRAPPED {report.year}
          </span>
          <span className="text-white/25">/</span>
          <span className="font-mono text-[11px] text-white/60 tnum">
            {String(slide + 1).padStart(2, "0")} — {String(TOTAL_SLIDES).padStart(2, "0")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {slideAudio && (
            <button
              onClick={() => toggleTrack(slideAudio)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-xl transition ${
                isSlideAudioPlaying
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.14]"
              }`}
              title={`Preview ${slideAudio.title}`}
            >
              {isSlideAudioPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  Playing
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Hear Track
                </>
              )}
            </button>
          )}
          <button
            onClick={onOpenShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition hover:bg-white/[0.14]"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
          <button
            onClick={onExitToDashboard}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition hover:bg-white/[0.14]"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Full Dashboard
          </button>
        </div>
      </div>

      {/* Main Editorial Story Frame */}
      <div
        onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          if (touchStartX === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX;
          const dx = endX - touchStartX;
          if (dx < -45) next();
          else if (dx > 45) prev();
          setTouchStartX(null);
        }}
        className="glass-panel relative z-20 flex min-h-[580px] w-full max-w-2xl flex-col justify-between overflow-hidden rounded-[32px] p-6 sm:p-10"
      >
        {/* Progress Bars */}
        <div className="mb-8 flex gap-1.5">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <button
              key={idx}
              onClick={() => setSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className="h-1 flex-1 overflow-hidden rounded-full bg-white/15"
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: idx <= slide ? "100%" : "0%",
                  backgroundColor: idx === slide ? "#FFFFFF" : "rgba(255,255,255,0.55)",
                }}
              />
            </button>
          ))}
        </div>

        {/* Animated Slide Content */}
        <div className="flex flex-1 flex-col justify-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={slide}
              initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              {slide === 0 && (
                <div className="space-y-6 text-center">
                  <div className="flex flex-wrap justify-center gap-2">
                    {report.platforms.map((p) => (
                      <PlatformBadge key={p.platform} platform={p.platform} />
                    ))}
                  </div>
                  <div className="mx-auto flex justify-center">
                    <div className="relative flex items-center -space-x-6">
                      {report.topAlbums.slice(0, 3).map((alb, i) => (
                        <AlbumArtwork
                          key={`${alb.album}-${i}`}
                          src={alb.artworkUrl}
                          alt={alb.album}
                          size={i === 1 ? "lg" : "md"}
                          accentColor={accent.primary}
                          className={i === 1 ? "z-10 scale-105" : "opacity-80"}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.26em] text-white/55">
                      Universal Year in Sound
                    </p>
                    <h1 className="mt-2 font-serif text-5xl leading-[1.02] tracking-tight text-white sm:text-6xl">
                      {report.displayName}&apos;s <span className="italic">{report.year}</span>
                    </h1>
                    <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-white/65">
                      {report.platforms.length > 1
                        ? `${report.platforms.length} music ecosystems stitched into one uninterrupted record.`
                        : `Your complete listening story on ${report.platforms[0]?.name ?? "Apple Music"}.`}
                    </p>
                  </div>
                </div>
              )}

              {slide === 1 && (
                <div className="space-y-8">
                  <p className="font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    Volume & Scale
                  </p>
                  <div>
                    <div className="font-serif text-7xl leading-none text-white sm:text-8xl tnum">
                      {report.headline.totalMinutes.toLocaleString()}
                    </div>
                    <p className="mt-2 text-lg text-white/70">
                      minutes in headphones{" "}
                      <span className="text-white/45">
                        ({report.headline.totalHours.toLocaleString()} hours)
                      </span>
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      {
                        label: "Total Plays",
                        val: report.headline.totalPlays.toLocaleString(),
                      },
                      {
                        label: "Unique Artists",
                        val: report.headline.uniqueArtists.toLocaleString(),
                      },
                      {
                        label: "Unique Tracks",
                        val: report.headline.uniqueTracks.toLocaleString(),
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                      >
                        <div className="font-mono text-2xl font-medium text-white tnum">
                          {stat.val}
                        </div>
                        <div className="mt-1 text-xs text-white/50">{stat.label}</div>
                      </div>
                    ))}
                  </div>
                  {report.headline.deduplicatedCount > 0 && (
                    <p className="text-xs text-white/55">
                      Cross-platform engine automatically merged & deduplicated{" "}
                      <span className="font-mono text-white">
                        {report.headline.deduplicatedCount}
                      </span>{" "}
                      overlapping streams.
                    </p>
                  )}
                </div>
              )}

              {slide === 2 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    <Layers className="h-3.5 w-3.5" />
                    Ecosystem Split
                  </div>
                  <h2 className="font-serif text-4xl leading-tight text-white sm:text-5xl">
                    Where your year <span className="italic">actually</span> lived.
                  </h2>

                  {/* Proportional Multi-Platform Bar */}
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
                    {report.platforms.map((p) => (
                      <div
                        key={p.platform}
                        style={{
                          width: `${Math.max(4, p.share)}%`,
                          backgroundColor: p.color,
                        }}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                      />
                    ))}
                  </div>

                  <div className="space-y-3">
                    {report.platforms.map((p) => (
                      <div
                        key={p.platform}
                        className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <PlatformBadge platform={p.platform} />
                            <span className="font-mono text-xs text-white/55 tnum">
                              {p.minutes.toLocaleString()} min · {p.plays.toLocaleString()} plays
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-white/70">
                            {p.insight}
                          </p>
                        </div>
                        <div className="font-serif text-3xl text-white tnum">
                          {Math.round(p.share)}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slide === 3 && topArtist && (
                <div className="flex flex-col items-center space-y-6 text-center">
                  <p className="font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    #1 Artist of {report.year}
                  </p>
                  <AlbumArtwork
                    src={topArtist.artworkUrl}
                    alt={topArtist.artist}
                    size="xl"
                    rounded="full"
                    accentColor={accent.primary}
                  />
                  <div>
                    <h2 className="font-serif text-5xl text-white sm:text-6xl">
                      {topArtist.artist}
                    </h2>
                    <p className="mt-2 font-mono text-sm text-white/70 tnum">
                      {topArtist.minutes.toLocaleString()} minutes ·{" "}
                      {topArtist.plays.toLocaleString()} plays · {topArtist.uniqueTracks} tracks
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {topArtist.platforms.map((pl) => (
                      <PlatformBadge key={pl} platform={pl} />
                    ))}
                  </div>
                  {topArtist.topTrack && (
                    <p className="text-xs text-white/60">
                      Most replayed track:{" "}
                      <span className="text-white">{topArtist.topTrack}</span>
                    </p>
                  )}
                </div>
              )}

              {slide === 4 && topTrack && (
                <div className="space-y-6">
                  <p className="font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    Your {report.year} Anthem
                  </p>
                  <div className="flex flex-col items-center gap-6 sm:flex-row">
                    <AlbumArtwork
                      src={topTrack.artworkUrl}
                      alt={topTrack.track}
                      size="lg"
                      accentColor={accent.primary}
                    />
                    <div className="text-center sm:text-left">
                      <span className="inline-block rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-white">
                        #1 TRACK
                      </span>
                      <h2 className="mt-2 font-serif text-4xl leading-tight text-white">
                        {topTrack.track}
                      </h2>
                      <p className="mt-1 text-base text-white/75">{topTrack.artist}</p>
                      <p className="mt-3 font-mono text-xs text-white/55 tnum">
                        {topTrack.plays.toLocaleString()} plays ·{" "}
                        {topTrack.minutes.toLocaleString()} min
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    {report.topTracks.slice(1, 5).map((t) => (
                      <div
                        key={`${t.rank}-${t.track}`}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-5 font-mono text-xs text-white/40 tnum">
                            0{t.rank}
                          </span>
                          <AlbumArtwork src={t.artworkUrl} alt={t.track} size="sm" rounded="md" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {t.track}
                            </p>
                            <p className="truncate text-xs text-white/55">{t.artist}</p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-white/55 tnum">
                          {t.plays} plays
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {slide === 5 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    <Clock className="h-3.5 w-3.5" />
                    Circadian Rhythm
                  </div>
                  <div>
                    <h2 className="font-serif text-4xl text-white sm:text-5xl">
                      {report.listeningClock.timeOfDayPersona}
                    </h2>
                    <p className="mt-2 text-sm text-white/65">
                      {report.listeningClock.hasTimestamps
                        ? `Peak listening energy hit at ${report.listeningClock.peakLabel}.`
                        : "Import timestamped exports (Apple Play Activity or YT Takeout) to unlock your hourly listening clock."}
                    </p>
                  </div>

                  {/* Compact 7x24 Glowing Heatmap */}
                  {report.listeningClock.hasTimestamps && (
                    <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                      <div className="space-y-1.5">
                        {report.listeningClock.matrix.map((row, dIdx) => {
                          const maxVal = Math.max(
                            1,
                            ...report.listeningClock.matrix.flat()
                          );
                          return (
                            <div key={dIdx} className="grid grid-cols-24 gap-1">
                              {row.map((val, hIdx) => {
                                const intensity = val / maxVal;
                                return (
                                  <div
                                    key={hIdx}
                                    className="aspect-square rounded-[3px]"
                                    style={{
                                      backgroundColor:
                                        intensity === 0
                                          ? "rgba(255,255,255,0.05)"
                                          : accent.primary,
                                      opacity: intensity === 0 ? 1 : 0.2 + intensity * 0.8,
                                    }}
                                  />
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex justify-between font-mono text-[10px] text-white/40">
                        <span>12 AM</span>
                        <span>6 AM</span>
                        <span>12 PM</span>
                        <span>6 PM</span>
                        <span>11 PM</span>
                      </div>
                    </div>
                  )}

                  {report.quirks.lateNightAnthem && (
                    <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <AlbumArtwork
                        src={report.quirks.lateNightAnthem.artworkUrl}
                        alt={report.quirks.lateNightAnthem.track}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-indigo-300">
                          <Moon className="h-3 w-3" /> After-Hours Anthem (11 PM – 4 AM)
                        </div>
                        <p className="mt-0.5 truncate text-base font-medium text-white">
                          {report.quirks.lateNightAnthem.track}
                        </p>
                        <p className="text-xs text-white/60">
                          {report.quirks.lateNightAnthem.artist} ·{" "}
                          {report.quirks.lateNightAnthem.plays} midnight plays
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {slide === 6 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-white/50">
                    <Flame className="h-3.5 w-3.5" />
                    Streaks & Listening Quirks
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                      <p className="font-mono text-[11px] uppercase text-white/50">
                        Longest Streak
                      </p>
                      <p className="mt-2 font-serif text-5xl text-white tnum">
                        {report.streaks.longestStreakDays}
                        <span className="ml-1.5 font-sans text-base text-white/55">
                          days
                        </span>
                      </p>
                      {report.streaks.streakStart && (
                        <p className="mt-1 font-mono text-[11px] text-white/45">
                          {report.streaks.streakStart} → {report.streaks.streakEnd}
                        </p>
                      )}
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                      <p className="font-mono text-[11px] uppercase text-white/50">
                        Discovery vs Loyalty
                      </p>
                      <p className="mt-2 font-serif text-5xl text-white tnum">
                        {report.quirks.discoveryScore}
                        <span className="font-sans text-base text-white/55">/100</span>
                      </p>
                      <p className="mt-1 text-xs text-white/55">
                        Top 5 loyalty: {report.quirks.loyaltyScore}%
                      </p>
                    </div>
                  </div>

                  {report.streaks.bingeRecord && (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
                        Single-Day Obsession
                      </p>
                      <p className="mt-1 text-base text-white">
                        You played{" "}
                        <strong>{report.streaks.bingeRecord.track}</strong>{" "}
                        <span className="font-mono text-amber-300">
                          {report.streaks.bingeRecord.count}×
                        </span>{" "}
                        on {report.streaks.bingeRecord.date}.
                      </p>
                    </div>
                  )}

                  {report.quirks.forgottenObsession && (
                    <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <AlbumArtwork
                        src={report.quirks.forgottenObsession.artworkUrl}
                        alt={report.quirks.forgottenObsession.track}
                        size="md"
                      />
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-wider text-rose-300">
                          Forgotten Early-Year Obsession
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-white">
                          {report.quirks.forgottenObsession.track} —{" "}
                          {report.quirks.forgottenObsession.artist}
                        </p>
                        <p className="text-xs text-white/60">
                          {report.quirks.forgottenObsession.earlyPlays} plays early in{" "}
                          {report.year}, then vanished after{" "}
                          {report.quirks.forgottenObsession.lastPlayedMonth}.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {slide === 7 && (
                <div className="space-y-6 text-center">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-white/75">
                    <Sparkles className="h-3.5 w-3.5" />
                    Your {report.year} Archetype
                  </div>
                  <h2 className="font-serif text-5xl leading-[1.04] text-white sm:text-6xl">
                    {report.persona.archetype}
                  </h2>
                  <p className="mx-auto max-w-md text-base italic text-white/75">
                    &ldquo;{report.persona.tagline}&rdquo;
                  </p>
                  <p className="mx-auto max-w-lg text-sm leading-relaxed text-white/65">
                    {report.persona.editorialNotes}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {report.persona.traits.map((trait) => (
                      <span
                        key={trait}
                        className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-xs text-white/80"
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 pt-4">
                    <button
                      onClick={onOpenShare}
                      className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition hover:bg-white/90"
                    >
                      <Share2 className="h-4 w-4" />
                      Download Share Card & Link
                    </button>
                    <button
                      onClick={onExitToDashboard}
                      className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-6 py-3 text-sm font-medium text-white transition hover:bg-white/[0.12]"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Explore Full Dashboard
                    </button>
                    {report.slug && (
                      <Link
                        href={`/compare/${report.slug}/${
                          report.slug === "maya-2026" ? "demo-2026" : "maya-2026"
                        }`}
                        className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-medium text-white/85 transition hover:bg-white/[0.12] hover:text-white"
                      >
                        <Users className="h-4 w-4" />
                        Compare / Blend 2026
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom Navigation Controls */}
        <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
          <button
            onClick={prev}
            disabled={slide === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>
          <span className="hidden font-mono text-[11px] text-white/40 sm:inline">
            Use ← → arrow keys
          </span>
          <button
            onClick={slide === TOTAL_SLIDES - 1 ? onExitToDashboard : next}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
          >
            {slide === TOTAL_SLIDES - 1 ? "Open Dashboard" : "Next Slide"}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
