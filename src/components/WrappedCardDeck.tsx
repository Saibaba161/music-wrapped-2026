"use client";

import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Play, Pause, ArrowDown } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { useAudioPreview } from "./AudioPreviewContext";

interface WrappedCardDeckProps {
  report: WrappedReport;
  onGetYoursClick?: () => void;
}

export function WrappedCardDeck({
  report,
  onGetYoursClick,
}: WrappedCardDeckProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);
  const { currentTrack, isPlaying, toggleTrack } = useAudioPreview();

  const syncArrows = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 8);
  };

  useEffect(() => {
    syncArrows();
  }, []);

  const stepScroll = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 316, behavior: "smooth" });
  };

  const activeSet = new Set(report.activeDayIndices ?? []);
  const topArtist = report.topArtists[0];
  const topTrack = report.topTracks[0];
  const heroArt =
    topTrack?.artworkUrl ||
    report.topAlbums[0]?.artworkUrl ||
    topArtist?.artworkUrl;

  const totalCards = 6;

  const BarStrip = ({ activeCount }: { activeCount: number }) => (
    <div className="mb-5 flex gap-[3px]">
      {Array.from({ length: totalCards }).map((_, idx) => (
        <i
          key={idx}
          className={`h-[2.5px] flex-1 rounded-full bg-current transition-opacity ${
            idx < activeCount ? "opacity-100" : "opacity-25"
          }`}
        />
      ))}
    </div>
  );

  return (
    <div className="relative min-w-0">
      {/* Handwritten Margin Note + Curved SVG Arrow + Prev/Next Buttons */}
      <div className="relative mb-2 flex h-9 items-end justify-between">
        <div className="pointer-events-none relative flex items-center pl-14 sm:pl-20">
          <svg
            viewBox="0 0 46 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-8 w-10 text-white/85"
          >
            <path d="M40 4C28 5 14 12 8 33" />
            <path d="M3 24l5 10 9-6" />
          </svg>
          <span className="-ml-1 -mt-5 -rotate-3 font-hand text-[26px] leading-none text-white/90">
            real 2026 cards
          </span>
        </div>

        <div className="hidden gap-2 sm:flex">
          <button
            type="button"
            onClick={() => stepScroll(-1)}
            disabled={!canPrev}
            aria-label="Previous card"
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/[0.04] text-white transition hover:border-white/40 hover:bg-white/[0.1] disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => stepScroll(1)}
            disabled={!canNext}
            aria-label="Next card"
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/[0.04] text-white transition hover:border-white/40 hover:bg-white/[0.1] disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Horizontal 9:16 Scroll-Snap Deck */}
      <div className="relative">
        <div
          ref={scrollerRef}
          onScroll={syncArrows}
          tabIndex={0}
          aria-label="2026 Wrapped cards preview"
          className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pr-10 pt-1"
        >
          {/* CARD 1: Album-Art Glass Volume Card */}
          <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] border border-white/15 bg-[#0D0D13] p-[22px] text-white shadow-2xl">
            {heroArt && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroArt}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl saturate-150"
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-black/35 to-black/90" />

            <div className="relative z-10 flex flex-1 flex-col">
              <BarStrip activeCount={1} />
              <p className="text-[13px] font-medium text-white/80">
                Your 2026 in headphones
              </p>

              <div className="mt-auto">
                <div className="font-sans text-[82px] font-semibold leading-[0.86] tracking-[-0.06em] text-white tnum">
                  {report.headline.totalMinutes.toLocaleString()}
                </div>
                <p className="mt-3 text-[20px] font-semibold leading-[1.15] tracking-[-0.02em] text-white">
                  minutes across {report.platforms.length} music apps.
                </p>
                <p className="mt-2 text-[13px] text-white/70">
                  {report.headline.totalHours.toLocaleString()} hours ·{" "}
                  {report.headline.uniqueArtists} artists
                </p>
              </div>

              <div className="mt-auto flex items-end justify-between pt-5 text-[11px] text-white/70">
                <span>Wrapped &apos;26</span>
                <span className="font-mono">01 / 06</span>
              </div>
            </div>
          </article>

          {/* CARD 2: Bold Crimson Platform Split Card */}
          <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-[#FA2D48] p-[22px] text-white shadow-2xl">
            <BarStrip activeCount={2} />
            <p className="text-[13px] font-medium opacity-85">
              Where your year lived
            </p>
            <h3 className="mt-2 text-[24px] font-semibold leading-[1.08] tracking-[-0.025em]">
              {Math.round(report.platforms[0]?.share ?? 61)}% {report.platforms[0]?.name}.
              The rest? Everywhere else.
            </h3>

            {/* Architectural Vertical Split Bars */}
            <div className="mt-auto pt-8">
              <div className="flex h-[168px] items-end gap-2">
                {report.platforms.slice(0, 3).map((p, idx) => (
                  <div
                    key={p.platform}
                    className="relative flex-1 rounded-t-md"
                    style={{
                      height: `${Math.max(14, p.share * 1.45)}%`,
                      backgroundColor:
                        idx === 0
                          ? "#0B0B0C"
                          : idx === 1
                          ? "rgba(11,11,12,0.52)"
                          : "rgba(11,11,12,0.28)",
                    }}
                  >
                    <span className="absolute -top-5 left-0 right-0 text-center font-mono text-[11px] font-semibold text-white tnum">
                      {Math.round(p.share)}%
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                {report.platforms.slice(0, 3).map((p) => (
                  <span
                    key={p.platform}
                    className="flex-1 text-center text-[11px] font-medium leading-tight text-white/90"
                  >
                    {p.name.replace(" Music", "")}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-auto flex items-end justify-between pt-5 text-[11px] opacity-80">
              <span>Apple + YT + Spotify</span>
              <span className="font-mono">02 / 06</span>
            </div>
          </article>

          {/* CARD 3: Serrated Paper Receipt Card (Top 5 Tracks) */}
          <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-[#E8E6E1] p-[22px] text-[#0B0B0C] shadow-2xl">
            <BarStrip activeCount={3} />
            <p className="text-[13px] font-medium opacity-70">
              On permanent repeat
            </p>
            <h3 className="mt-1 text-[22px] font-semibold leading-[1.1] tracking-[-0.025em]">
              Your 2026 receipt.
            </h3>

            {/* Serrated Paper Receipt */}
            <div className="receipt-edge mt-4 bg-white px-4 pb-6 pt-4 font-mono text-[11.5px] leading-[1.95] text-[#0B0B0C] shadow-sm tnum">
              <div className="mb-2 border-b border-dashed border-[#C6C6CC] pb-1.5 text-[10px] uppercase tracking-wider text-[#6A6E76]">
                ORDER #2026 · TOP TRACKS
              </div>
              {report.topTracks.slice(0, 5).map((t) => (
                <div key={t.rank} className="leader-row leader-row-dark">
                  <span className="truncate font-medium">
                    {t.rank}. {t.track.slice(0, 17)}
                  </span>
                  <i className="dots-fill" />
                  <span className="shrink-0">{t.plays}×</span>
                </div>
              ))}
              <div className="leader-row leader-row-dark mt-2.5 border-t border-[#0B0B0C] pt-2 text-[13px] font-semibold">
                <span>TOTAL HOURS</span>
                <i className="dots-fill" />
                <span>{report.headline.totalHours}h</span>
              </div>
            </div>

            <div className="mt-auto flex items-end justify-between pt-4 text-[11px] text-[#6A6E76]">
              <span>Wrapped &apos;26</span>
              <span className="font-mono">03 / 06</span>
            </div>
          </article>

          {/* CARD 4: Cobalt 365-Day Dot Matrix & Streak Card */}
          <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] bg-[#2F4BFF] p-[22px] text-white shadow-2xl">
            <BarStrip activeCount={4} />
            <p className="text-[13px] font-medium opacity-85">
              Every day of 2026
            </p>
            <div className="mt-2 font-sans text-[74px] font-semibold leading-[0.86] tracking-[-0.06em] tnum">
              {report.streaks.longestStreakDays}
              <small className="ml-1 text-[0.38em] tracking-[-0.03em]">days</small>
            </div>
            <p className="mt-2 text-[17px] font-semibold leading-tight tracking-[-0.02em]">
              straight without missing a song.
            </p>

            {/* 365-day Dot Matrix */}
            <div className="mt-4 grid grid-cols-20 gap-[3px]">
              {Array.from({ length: 340 }).map((_, d) => {
                const on = activeSet.size > 0 ? activeSet.has(d) : d % 5 !== 0;
                return (
                  <i
                    key={d}
                    className={`aspect-square rounded-full ${
                      on ? "bg-white" : "bg-white/25"
                    }`}
                  />
                );
              })}
            </div>

            <div className="mt-3 flex gap-3 text-[10.5px] opacity-90">
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2 w-2 rounded-full bg-white" />
                {report.headline.activeDays} active days
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2 w-2 rounded-full bg-white/30" />
                quiet
              </span>
            </div>

            <div className="mt-auto flex items-end justify-between pt-4 text-[11px] opacity-80">
              <span>Peak · {report.listeningClock.peakLabel}</span>
              <span className="font-mono">04 / 06</span>
            </div>
          </article>

          {/* CARD 5: Full-Bleed #1 Artist Portrait + Playable 30s Audio Preview */}
          {topArtist && (
            <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] border border-white/15 bg-[#121218] p-[22px] text-white shadow-2xl">
              {topArtist.artworkUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={topArtist.artworkUrl}
                  alt={topArtist.artist}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/92" />

              <div className="relative z-10 flex flex-1 flex-col">
                <BarStrip activeCount={5} />
                <p className="text-[13px] font-medium text-white/85">
                  #1 Artist of {report.year}
                </p>

                <div className="mt-auto space-y-2">
                  <h3 className="font-serif text-[44px] leading-[0.95] text-white">
                    {topArtist.artist}
                  </h3>
                  <p className="font-mono text-[12px] text-white/80 tnum">
                    {topArtist.minutes.toLocaleString()} min · {topArtist.plays} plays
                  </p>

                  {topArtist.previewUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        toggleTrack({
                          title: topArtist.topTrack || topArtist.artist,
                          artist: topArtist.artist,
                          artworkUrl: topArtist.artworkUrl,
                          previewUrl: topArtist.previewUrl!,
                        })
                      }
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-black transition hover:bg-white/90"
                    >
                      {currentTrack?.previewUrl === topArtist.previewUrl &&
                      isPlaying ? (
                        <>
                          <Pause className="h-3 w-3 fill-black" /> Playing 30s
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-black" /> Hear #1 artist
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="mt-auto flex items-end justify-between pt-5 text-[11px] text-white/75">
                  <Link
                    href="/w/demo-2026"
                    className="underline decoration-white/40 underline-offset-2 hover:text-white"
                  >
                    Open full report →
                  </Link>
                  <span className="font-mono">05 / 06</span>
                </div>
              </div>
            </article>
          )}

          {/* CARD 6: Closing "Your Turn" Card */}
          <article className="relative flex aspect-[9/16] w-[min(296px,76vw)] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[22px] border border-white/15 bg-[#101016] p-[22px] text-white shadow-2xl">
            <BarStrip activeCount={6} />
            <div className="my-auto space-y-4 text-center">
              <p className="font-hand text-[32px] leading-none text-[#FA2D48]">
                your turn
              </p>
              <h3 className="font-serif text-4xl leading-[1.02]">
                See your real 2026.
              </h3>
              <p className="text-xs leading-relaxed text-white/60">
                Drop Apple Music, YouTube Music, or Spotify — takes under a minute.
              </p>
              <button
                type="button"
                onClick={onGetYoursClick}
                className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90"
              >
                Get yours
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex justify-center text-[11px] text-white/45">
              Private · stays in your browser
            </div>
          </article>
        </div>

        {/* Right Edge Editorial Fade */}
        <div className="pointer-events-none absolute bottom-0 right-0 top-0 w-10 bg-gradient-to-l from-[#060609] to-transparent" />
      </div>
    </div>
  );
}
