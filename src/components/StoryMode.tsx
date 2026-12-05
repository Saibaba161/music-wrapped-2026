"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Share2,
  Flame,
  Moon,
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
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#050508] px-4 py-5">
      {/* Full-Viewport Cinema Blur Backdrop */}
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
              className="h-full w-full scale-125 object-cover opacity-35 blur-[120px] saturate-150"
            />
          ) : null}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 25%, ${accent.glow}, transparent 62%), linear-gradient(180deg, rgba(5,5,8,0.45) 0%, rgba(5,5,8,0.9) 100%)`,
            }}
          />
        </motion.div>
      </AnimatePresence>

      {/* Top Floating Chrome */}
      <div className="relative z-20 mb-4 flex w-full max-w-[430px] items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/60">
          {report.displayName} · {report.year}
        </span>
        <div className="flex items-center gap-1.5">
          {slideAudio && (
            <button
              onClick={() => toggleTrack(slideAudio)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium backdrop-blur-xl transition ${
                isSlideAudioPlaying
                  ? "border-white bg-white text-black"
                  : "border-white/15 bg-white/[0.08] text-white hover:bg-white/[0.16]"
              }`}
            >
              {isSlideAudioPlaying ? (
                <>
                  <Pause className="h-3 w-3 fill-current" />
                  Playing
                </>
              ) : (
                <>
                  <Volume2 className="h-3 w-3" />
                  Listen
                </>
              )}
            </button>
          )}
          <button
            onClick={onOpenShare}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xl transition hover:bg-white/[0.16]"
          >
            <Share2 className="h-3 w-3" />
            Share
          </button>
          <button
            onClick={onExitToDashboard}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xl transition hover:bg-white/[0.16]"
          >
            <LayoutGrid className="h-3 w-3" />
            All stats
          </button>
        </div>
      </div>

      {/* Cinema Row: External Prev Arrow + True 9:16 Poster Card + External Next Arrow */}
      <div className="relative z-20 flex w-full items-center justify-center gap-6">
        <button
          onClick={prev}
          disabled={slide === 0}
          aria-label="Previous slide"
          className="hidden h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white backdrop-blur-2xl transition hover:bg-white/[0.16] disabled:opacity-20 md:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* True 9:16 Poster Frame */}
        <div
          onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX;
            const dx = endX - touchStartX;
            if (dx < -40) next();
            else if (dx > 40) prev();
            setTouchStartX(null);
          }}
          className="glass-card-elevated relative flex h-[min(760px,82vh)] w-full max-w-[430px] flex-col justify-between overflow-hidden rounded-[36px] p-6 sm:p-8"
        >
          {/* Internal Ambient Top Bleed */}
          {backdropArtwork && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={backdropArtwork}
              alt=""
              className="pointer-events-none absolute -top-16 left-0 h-80 w-full scale-125 object-cover opacity-28 blur-[80px] saturate-150"
            />
          )}

          {/* Story Progress Bars */}
          <div className="relative z-10 flex gap-1.5">
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/15"
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: idx <= slide ? "100%" : "0%",
                    backgroundColor:
                      idx === slide ? "#FFFFFF" : "rgba(255,255,255,0.5)",
                  }}
                />
              </button>
            ))}
          </div>

          {/* Slide Body */}
          <div className="relative z-10 flex flex-1 flex-col justify-center py-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide}
                initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="w-full"
              >
                {slide === 0 && (
                  <div className="space-y-7 text-center">
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {report.platforms.map((p) => (
                        <PlatformBadge key={p.platform} platform={p.platform} compact />
                      ))}
                    </div>

                    <div className="mx-auto flex items-center justify-center -space-x-7">
                      {report.topAlbums.slice(0, 3).map((alb, i) => (
                        <AlbumArtwork
                          key={`${alb.album}-${i}`}
                          src={alb.artworkUrl}
                          alt={alb.album}
                          size={i === 1 ? "lg" : "md"}
                          accentColor={accent.primary}
                          className={
                            i === 1
                              ? "z-10 scale-105 shadow-2xl"
                              : i === 0
                              ? "-rotate-6 opacity-75"
                              : "rotate-6 opacity-75"
                          }
                        />
                      ))}
                    </div>

                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
                        Year in Sound
                      </p>
                      <h1 className="mt-2 font-serif text-5xl leading-[0.98] text-white">
                        {report.displayName}&apos;s{" "}
                        <span className="italic text-white/75">{report.year}</span>
                      </h1>
                      <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-white/55">
                        {report.platforms.length > 1
                          ? `${report.platforms.length} music apps, one uninterrupted soundtrack.`
                          : `Everything you played on ${report.platforms[0]?.name ?? "Apple Music"}.`}
                      </p>
                    </div>
                  </div>
                )}

                {slide === 1 && (
                  <div className="space-y-7">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      Time in Headphones
                    </p>
                    <div>
                      <div className="font-serif text-7xl leading-none text-white tnum">
                        {report.headline.totalMinutes.toLocaleString()}
                      </div>
                      <p className="mt-2 text-base text-white/65">
                        minutes{" "}
                        <span className="text-white/40">
                          · {report.headline.totalHours.toLocaleString()} hours
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 pt-2">
                      {[
                        {
                          label: "Plays",
                          val: report.headline.totalPlays.toLocaleString(),
                        },
                        {
                          label: "Artists",
                          val: report.headline.uniqueArtists.toLocaleString(),
                        },
                        {
                          label: "Songs",
                          val: report.headline.uniqueTracks.toLocaleString(),
                        },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                        >
                          <div className="font-mono text-xl font-medium text-white tnum">
                            {stat.val}
                          </div>
                          <div className="mt-1 text-[11px] text-white/45">
                            {stat.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {slide === 2 && (
                  <div className="space-y-6">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      Your Music Split
                    </p>
                    <h2 className="font-serif text-4xl leading-[1.04] text-white">
                      Where your year <span className="italic">really</span> played.
                    </h2>

                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      {report.platforms.map((p) => (
                        <div
                          key={p.platform}
                          style={{
                            width: `${Math.max(4, p.share)}%`,
                            backgroundColor: p.color,
                          }}
                          className="h-full"
                        />
                      ))}
                    </div>

                    <div className="space-y-2.5">
                      {report.platforms.map((p) => (
                        <div
                          key={p.platform}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                        >
                          <div className="min-w-0">
                            <PlatformBadge platform={p.platform} />
                            <p className="mt-1.5 text-[11px] leading-relaxed text-white/60">
                              {p.insight}
                            </p>
                          </div>
                          <div className="shrink-0 font-serif text-3xl text-white tnum">
                            {Math.round(p.share)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {slide === 3 && topArtist && (
                  <div className="flex flex-col items-center space-y-5 text-center">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      #1 Artist
                    </p>
                    <AlbumArtwork
                      src={topArtist.artworkUrl}
                      alt={topArtist.artist}
                      size="xl"
                      rounded="full"
                      accentColor={accent.primary}
                    />
                    <div>
                      <h2 className="font-serif text-5xl leading-tight text-white">
                        {topArtist.artist}
                      </h2>
                      <p className="mt-2 font-mono text-xs text-white/65 tnum">
                        {topArtist.minutes.toLocaleString()} min ·{" "}
                        {topArtist.plays.toLocaleString()} plays
                      </p>
                    </div>
                    {topArtist.topTrack && (
                      <p className="text-xs text-white/55">
                        Most played:{" "}
                        <span className="text-white">{topArtist.topTrack}</span>
                      </p>
                    )}
                  </div>
                )}

                {slide === 4 && topTrack && (
                  <div className="space-y-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      #1 Song of {report.year}
                    </p>
                    <div className="flex items-center gap-4">
                      <AlbumArtwork
                        src={topTrack.artworkUrl}
                        alt={topTrack.track}
                        size="md"
                        accentColor={accent.primary}
                        className="h-24 w-24"
                      />
                      <div className="min-w-0">
                        <h2 className="font-serif text-3xl leading-tight text-white">
                          {topTrack.track}
                        </h2>
                        <p className="mt-1 text-sm text-white/70">{topTrack.artist}</p>
                        <p className="mt-1.5 font-mono text-[11px] text-white/50 tnum">
                          {topTrack.plays.toLocaleString()} plays
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-white/10 pt-4">
                      {report.topTracks.slice(1, 5).map((t) => (
                        <div
                          key={`${t.rank}-${t.track}`}
                          className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.035] px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-4 font-mono text-[11px] text-white/35">
                              0{t.rank}
                            </span>
                            <AlbumArtwork
                              src={t.artworkUrl}
                              alt={t.track}
                              size="sm"
                              rounded="md"
                              className="h-9 w-9"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-white">
                                {t.track}
                              </p>
                              <p className="truncate text-[11px] text-white/50">
                                {t.artist}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-white/45 tnum">
                            {t.plays}×
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {slide === 5 && (
                  <div className="space-y-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      Listening Clock
                    </p>
                    <div>
                      <h2 className="font-serif text-4xl leading-tight text-white">
                        {report.listeningClock.timeOfDayPersona}
                      </h2>
                      <p className="mt-1.5 text-xs text-white/60">
                        {report.listeningClock.hasTimestamps
                          ? `Your peak hour was ${report.listeningClock.peakLabel}.`
                          : "Your signature listening cadence across the year."}
                      </p>
                    </div>

                    {report.listeningClock.hasTimestamps && (
                      <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
                        <div className="space-y-1">
                          {report.listeningClock.matrix.map((row, dIdx) => {
                            const maxVal = Math.max(
                              1,
                              ...report.listeningClock.matrix.flat()
                            );
                            return (
                              <div key={dIdx} className="grid grid-cols-24 gap-[3px]">
                                {row.map((val, hIdx) => {
                                  const intensity = val / maxVal;
                                  return (
                                    <div
                                      key={hIdx}
                                      className="aspect-square rounded-[2px]"
                                      style={{
                                        backgroundColor:
                                          intensity === 0
                                            ? "rgba(255,255,255,0.05)"
                                            : accent.primary,
                                        opacity:
                                          intensity === 0 ? 1 : 0.2 + intensity * 0.8,
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-2 flex justify-between font-mono text-[9px] text-white/40">
                          <span>12 AM</span>
                          <span>6 AM</span>
                          <span>12 PM</span>
                          <span>6 PM</span>
                          <span>11 PM</span>
                        </div>
                      </div>
                    )}

                    {report.quirks.lateNightAnthem && (
                      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                        <AlbumArtwork
                          src={report.quirks.lateNightAnthem.artworkUrl}
                          alt={report.quirks.lateNightAnthem.track}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-indigo-300">
                            <Moon className="h-3 w-3" /> After-Hours Anthem
                          </p>
                          <p className="truncate text-sm font-medium text-white">
                            {report.quirks.lateNightAnthem.track}
                          </p>
                          <p className="text-[11px] text-white/55">
                            {report.quirks.lateNightAnthem.artist}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {slide === 6 && (
                  <div className="space-y-4">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      <Flame className="h-3.5 w-3.5 text-amber-300" /> Streaks & Quirks
                    </p>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                        <p className="font-mono text-[10px] uppercase text-white/45">
                          Longest Streak
                        </p>
                        <p className="mt-1.5 font-serif text-4xl text-white tnum">
                          {report.streaks.longestStreakDays}
                          <span className="ml-1 font-sans text-xs text-white/50">
                            days
                          </span>
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                        <p className="font-mono text-[10px] uppercase text-white/45">
                          Discovery
                        </p>
                        <p className="mt-1.5 font-serif text-4xl text-white tnum">
                          {report.quirks.discoveryScore}
                          <span className="font-sans text-xs text-white/50">/100</span>
                        </p>
                      </div>
                    </div>

                    {report.streaks.bingeRecord && (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                          Biggest Repeat Day
                        </p>
                        <p className="mt-1 text-sm text-white">
                          <strong>{report.streaks.bingeRecord.track}</strong> played{" "}
                          <span className="font-mono text-amber-300">
                            {report.streaks.bingeRecord.count}×
                          </span>{" "}
                          in one day.
                        </p>
                      </div>
                    )}

                    {report.quirks.forgottenObsession && (
                      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                        <AlbumArtwork
                          src={report.quirks.forgottenObsession.artworkUrl}
                          alt={report.quirks.forgottenObsession.track}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
                            Forgotten Obsession
                          </p>
                          <p className="truncate text-sm font-medium text-white">
                            {report.quirks.forgottenObsession.track}
                          </p>
                          <p className="text-[11px] text-white/55">
                            Nonstop early {report.year}, vanished after{" "}
                            {report.quirks.forgottenObsession.lastPlayedMonth}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {slide === 7 && (
                  <div className="space-y-5 text-center">
                    <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/50">
                      Your {report.year} Persona
                    </p>
                    <h2 className="font-serif text-4xl leading-[1.02] text-white sm:text-5xl">
                      {report.persona.archetype}
                    </h2>
                    <p className="text-sm italic text-white/75">
                      &ldquo;{report.persona.tagline}&rdquo;
                    </p>
                    <p className="text-xs leading-relaxed text-white/60">
                      {report.persona.editorialNotes}
                    </p>
                    <div className="flex flex-col gap-2.5 pt-2">
                      <button
                        onClick={onOpenShare}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-semibold text-black transition hover:bg-white/90"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Save & Share Card
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={onExitToDashboard}
                          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] py-2.5 text-xs font-medium text-white transition hover:bg-white/[0.14]"
                        >
                          <LayoutGrid className="h-3.5 w-3.5" />
                          All stats
                        </button>
                        {report.slug && (
                          <Link
                            href={`/compare/${report.slug}/${
                              report.slug === "maya-2026" ? "demo-2026" : "maya-2026"
                            }`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] py-2.5 text-xs font-medium text-white transition hover:bg-white/[0.14]"
                          >
                            <Users className="h-3.5 w-3.5" />
                            Compare
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Minimal Bottom Tap / Mobile Nav Bar */}
          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-4">
            <button
              onClick={prev}
              disabled={slide === 0}
              className="inline-flex items-center gap-1 text-xs text-white/65 transition hover:text-white disabled:opacity-25"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
            <span className="font-mono text-[10px] text-white/40 tnum">
              {String(slide + 1).padStart(2, "0")} / {String(TOTAL_SLIDES).padStart(2, "0")}
            </span>
            <button
              onClick={slide === TOTAL_SLIDES - 1 ? onExitToDashboard : next}
              className="inline-flex items-center gap-1 text-xs font-medium text-white transition hover:text-white/80"
            >
              {slide === TOTAL_SLIDES - 1 ? "Done" : "Next"}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          onClick={slide === TOTAL_SLIDES - 1 ? onExitToDashboard : next}
          aria-label="Next slide"
          className="hidden h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white backdrop-blur-2xl transition hover:bg-white/[0.16] md:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
