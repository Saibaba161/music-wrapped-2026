"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, LayoutGrid, Pause, Play, RotateCcw, Share, Volume2, VolumeX, X } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { CARD_LABELS, CARD_TINT, StoryCard, getCardIds, storySoundtrack, type CardId } from "@/components/cards/StoryCards";
import { useAudioPreview } from "@/components/AudioPreviewContext";
import { firstName } from "@/lib/format";
import { useStorySound } from "./useStorySound";

const DURATION = 7000;

export function StoryPlayer({
  report,
  isSample,
  gate = true,
  onExit,
  onShare,
}: {
  report: WrappedReport;
  isSample?: boolean;
  /** Show the "press play" screen first. Needed when nobody has clicked yet, because browsers only allow sound after a click. */
  gate?: boolean;
  onExit: () => void;
  onShare: (card: CardId) => void;
}) {
  const ids = useMemo(() => getCardIds(report), [report]);
  const sounds = useMemo(() => storySoundtrack(ids, report), [ids, report]);
  const hasSound = sounds.some(Boolean);
  const [started, setStarted] = useState(!gate);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(!gate && hasSound);
  const [finale, setFinale] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const holdRef = useRef<number | null>(null);
  const touchX = useRef<number | null>(null);
  const { pause: pauseMiniPlayer, setPlayerHidden } = useAudioPreview();

  const id = ids[index];
  const last = index === ids.length - 1;
  const owner = firstName(report.displayName);

  const nowPlaying = useStorySound({ sounds, index, on: sound && started, paused, finale });

  const go = useCallback(
    (dir: 1 | -1) => {
      if (finale) {
        if (dir === -1) setFinale(false);
        return;
      }
      if (dir === 1 && last) {
        setFinale(true);
        return;
      }
      setIndex((i) => Math.min(ids.length - 1, Math.max(0, i + dir)));
      setElapsed(0);
    },
    [ids.length, last, finale]
  );

  const restart = () => {
    setFinale(false);
    setIndex(0);
    setElapsed(0);
    setPaused(false);
  };

  // Auto-advance; after the last card comes the finale
  useEffect(() => {
    if (!started || paused || finale) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      setElapsed((e) => {
        const next = e + (now - prev);
        if (next >= DURATION) {
          if (last) setFinale(true);
          else setIndex((i) => Math.min(ids.length - 1, i + 1));
          return 0;
        }
        return next;
      });
      prev = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, paused, finale, last, index, ids.length]);

  // Hide the page's mini player and lock scroll while the story is open
  useEffect(() => {
    pauseMiniPlayer();
    setPlayerHidden(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      setPlayerHidden(false);
      document.body.style.overflow = prev;
    };
  }, [setPlayerHidden, pauseMiniPlayer]);

  const begin = (withSound: boolean) => {
    setSound(withSound && hasSound);
    setStarted(true);
  };

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog]")) return; // share sheet owns the keyboard
      if (!started) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          begin(true);
        } else if (e.key === "Escape") onExit();
        return;
      }
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, onExit, started]);

  const heldRef = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touchX.current = e.clientX;
    heldRef.current = false;
    holdRef.current = window.setTimeout(() => {
      heldRef.current = true;
      setPaused(true);
    }, 260);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdRef.current) clearTimeout(holdRef.current);
    holdRef.current = null;
    if (heldRef.current) {
      heldRef.current = false;
      setPaused(false);
      return;
    }
    const startX = touchX.current ?? e.clientX;
    touchX.current = null;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 50) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    go(e.clientX - rect.left < rect.width * 0.3 ? -1 : 1);
  };

  const tint = finale ? "#d4ff3a" : CARD_TINT[id];
  const backdrop =
    nowPlaying?.artworkUrl ??
    report.topTracks.find((t) => t.artworkUrl)?.artworkUrl ??
    report.topAlbums.find((a) => a.artworkUrl)?.artworkUrl;

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col overflow-hidden transition-colors duration-500 ${
        finale ? "bg-lime text-ink" : "bg-ink text-paper"
      }`}
    >
      {/* Backdrop: the current song's cover, blown up and blurred, drifting slowly */}
      <div aria-hidden className={`pointer-events-none absolute inset-0 ${started && !finale ? "" : "hidden"}`}>
        <AnimatePresence initial={false}>
          {backdrop && (
            <motion.div
              key={backdrop}
              className="absolute inset-[-10%]"
              initial={{ opacity: 0, scale: 1.05 }}
              animate={{ opacity: 0.55, scale: 1.18 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 1.2 }, scale: { duration: 14, ease: "linear" } }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={backdrop} alt="" className="h-full w-full object-cover" style={{ filter: "blur(70px) saturate(1.5)" }} />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          className="absolute inset-0"
          animate={{ background: `radial-gradient(55% 50% at 50% 50%, ${tint}26, transparent 70%)` }}
          transition={{ duration: 0.8 }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_50%,transparent_35%,rgba(13,13,15,0.85))]" />
        <div className="grain absolute inset-0 opacity-40" />
      </div>

      {/* Top bar */}
      <div
        className={`relative z-10 mx-auto w-full max-w-[1240px] items-center justify-between px-4 pt-3 sm:px-6 sm:pt-5 ${
          started && !finale ? "hidden sm:flex" : "flex"
        }`}
      >
        <button
          type="button"
          onClick={onExit}
          className={`flex items-center gap-2 rounded-full px-2 py-2 text-[14px] transition ${
            finale ? "text-ink/70 hover:text-ink" : "text-paper/70 hover:text-paper"
          }`}
        >
          <X className="h-5 w-5" />
          <span className="hidden sm:inline">Close</span>
        </button>
        {started && (
          <div className="flex items-center gap-1.5">
            {hasSound && (
              <button
                type="button"
                onClick={() => setSound((s) => !s)}
                className={`flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition ${
                  finale
                    ? sound
                      ? "bg-ink text-lime"
                      : "bg-ink/10 text-ink"
                    : sound
                      ? "bg-lime text-ink"
                      : "bg-paper/10 text-paper hover:bg-paper/20"
                }`}
                aria-pressed={sound}
              >
                {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                <span className="hidden sm:inline">{sound ? "Sound on" : "Sound off"}</span>
              </button>
            )}
            {!finale && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20"
                aria-label={paused ? "Resume" : "Pause"}
              >
                {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!started ? (
          /* ------------------------------ Press play ------------------------------ */
          <motion.div
            key="gate"
            className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
          >
            <div className="relative mb-8 h-[200px] w-[300px] sm:mb-10 sm:h-[280px] sm:w-[420px]" aria-hidden>
              {ids.slice(0, 3).map((cid, i) => (
                <motion.div
                  key={cid}
                  className="absolute left-1/2 top-0 w-[112px] overflow-hidden rounded-[10px] shadow-[0_24px_50px_-20px_rgba(0,0,0,0.9)] sm:w-[156px]"
                  style={{ zIndex: i === 0 ? 3 : 1 }}
                  initial={{ x: "-50%", rotate: 0, y: 30, opacity: 0 }}
                  animate={{ x: `${-50 + (i === 0 ? 0 : i === 1 ? -62 : 62)}%`, rotate: i === 0 ? 0 : i === 1 ? -9 : 9, y: i === 0 ? 0 : 14, opacity: 1 }}
                  transition={{ delay: 0.1 + i * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                >
                  <StoryCard id={cid} report={report} />
                </motion.div>
              ))}
            </div>
            <h1 className="display text-[56px] leading-[0.9] sm:text-[104px]">
              {owner} {report.year}
              <br />
              <span className="text-lime">is ready.</span>
            </h1>
            {hasSound ? (
              <>
                <button
                  type="button"
                  onClick={() => begin(true)}
                  className="group mt-9 flex items-center gap-4 rounded-full bg-lime py-3 pl-3 pr-8 text-ink transition hover:scale-[1.03]"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-lime">
                    <Play className="h-6 w-6 translate-x-0.5 fill-current" />
                  </span>
                  <span className="text-left">
                    <span className="block text-[18px] font-semibold leading-tight">Play with sound</span>
                    <span className="block text-[13px] text-ink/65">Every card has its own song</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => begin(false)}
                  className="mt-5 text-[14px] text-paper/55 underline-offset-4 hover:text-paper hover:underline"
                >
                  Play without sound
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => begin(false)}
                className="mt-12 inline-flex items-center gap-3 rounded-full bg-lime px-8 py-4 text-[18px] font-semibold text-ink"
              >
                <Play className="h-5 w-5 fill-current" /> Play
              </button>
            )}
          </motion.div>
        ) : finale ? (
          /* ------------------------------ Finale ------------------------------ */
          <motion.div
            key="finale"
            className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mx-auto w-full max-w-[1240px] px-4 pb-10 pt-4 sm:px-6 sm:pt-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <h2 className="display text-[60px] leading-[0.88] sm:text-[120px]">
                  That’s {owner === "Your" ? "your" : `${owner}`} {report.year}.
                </h2>
                <div className="flex flex-wrap gap-2 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => onShare("summary")}
                    className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-lime transition hover:bg-ink/90"
                  >
                    <Share className="h-4 w-4" /> Share my cards
                  </button>
                  <button
                    type="button"
                    onClick={restart}
                    className="inline-flex items-center gap-2 rounded-full border-2 border-ink px-6 py-3 text-[15px] font-semibold transition hover:bg-ink/5"
                  >
                    <RotateCcw className="h-4 w-4" /> Watch again
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="inline-flex items-center gap-2 rounded-full border-2 border-ink px-6 py-3 text-[15px] font-semibold transition hover:bg-ink/5"
                  >
                    <LayoutGrid className="h-4 w-4" /> All my stats
                  </button>
                  {isSample && (
                    <Link
                      href="/start"
                      className="inline-flex items-center gap-2 rounded-full bg-paper px-6 py-3.5 text-[15px] font-semibold text-ink"
                    >
                      Make yours
                    </Link>
                  )}
                </div>
              </div>

              <p className="mt-10 text-[15px] font-medium text-ink/70">Tap a card to share it on its own.</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
                {ids.map((cid, i) => (
                  <motion.button
                    key={cid}
                    type="button"
                    onClick={() => onShare(cid)}
                    className="text-left"
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.04, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    whileHover={{ y: -6 }}
                  >
                    <span className="block overflow-hidden rounded-[12px] shadow-[0_18px_36px_-18px_rgba(13,13,15,0.6)]">
                      <StoryCard id={cid} report={report} />
                    </span>
                    <span className="mt-2 block text-[14px] font-semibold">{CARD_LABELS[cid]}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          /* ------------------------------ Cards ------------------------------ */
          <motion.div
            key="stage"
            className="relative z-10 flex min-h-0 flex-1 items-start justify-center gap-6 pt-[max(6px,env(safe-area-inset-top))] sm:items-center sm:px-3 sm:py-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              onClick={() => go(-1)}
              disabled={index === 0}
              aria-label="Previous card"
              className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20 disabled:opacity-0 md:flex"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <div className="flex flex-col items-center [--card-w:min(100vw,calc((100svh-78px)*9/16))] sm:[--card-w:min(calc(100vw-24px),calc((100svh-200px)*9/16),500px)]">
              {/* Progress (desktop: above the card) */}
              <div className="mb-3 hidden gap-1 sm:flex" style={{ width: "var(--card-w)" }}>
                {ids.map((cid, i) => (
                  <div key={cid} className="h-[3px] flex-1 overflow-hidden rounded-full bg-paper/20">
                    <div
                      className="h-full bg-paper"
                      style={{ width: i < index ? "100%" : i === index ? `${(elapsed / DURATION) * 100}%` : "0%" }}
                    />
                  </div>
                ))}
              </div>

              <div
                className="relative cursor-pointer overflow-hidden rounded-[14px] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] sm:rounded-[18px]"
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                  if (holdRef.current) clearTimeout(holdRef.current);
                  holdRef.current = null;
                  if (heldRef.current) setPaused(false);
                  heldRef.current = false;
                }}
                style={{ touchAction: "pan-y", width: "var(--card-w)", aspectRatio: "9 / 16" }}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={id}
                    className="absolute inset-0 [&>div]:h-full"
                    initial={{ opacity: 0, scale: 1.04 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <StoryCard id={id} report={report} />
                  </motion.div>
                </AnimatePresence>

                {/* Phone: thin progress bars along the card's top edge, like a story */}
                <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex gap-[3px] bg-gradient-to-b from-black/25 to-transparent px-2 pb-3 pt-[7px] sm:hidden">
                  {ids.map((cid, i) => (
                    <div key={cid} className="h-[2.5px] flex-1 overflow-hidden rounded-full bg-white/35">
                      <div
                        className="h-full bg-white"
                        style={{ width: i < index ? "100%" : i === index ? `${(elapsed / DURATION) * 100}%` : "0%" }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Now playing */}
              <div className="mt-3 hidden h-6 items-center justify-center sm:flex" style={{ width: "var(--card-w)" }}>
                <AnimatePresence mode="wait">
                  {sound && nowPlaying && (
                    <motion.p
                      key={nowPlaying.previewUrl}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="flex min-w-0 items-center gap-2 text-[12px] text-paper/70"
                    >
                      <span className="flex h-3 items-end gap-[2px]" aria-hidden>
                        {[0, 1, 2].map((b) => (
                          <span
                            key={b}
                            className="w-[3px] rounded-full bg-lime"
                            style={{ height: "100%", animation: paused ? "none" : `eq 0.9s ${b * 0.15}s ease-in-out infinite` }}
                          />
                        ))}
                      </span>
                      <span className="truncate">
                        <span className="font-medium text-paper">{nowPlaying.title}</span> · {nowPlaying.artist}
                      </span>
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next card"
              className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20 md:flex"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom actions */}
      {/* Phone: one slim row under the card */}
      {started && !finale && (
        <div className="relative z-10 flex items-center gap-2 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 sm:hidden">
          {hasSound && (
            <button
              type="button"
              onClick={() => setSound((v) => !v)}
              aria-label={sound ? "Sound off" : "Sound on"}
              aria-pressed={sound}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                sound ? "bg-lime text-ink" : "bg-paper/10 text-paper"
              }`}
            >
              {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          )}
          <div className="min-w-0 flex-1 text-[12px] leading-tight text-paper/60">
            {paused ? (
              <span className="text-paper">Paused</span>
            ) : sound && nowPlaying ? (
              <>
                <span className="block truncate font-medium text-paper">{nowPlaying.title}</span>
                <span className="block truncate">{nowPlaying.artist}</span>
              </>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onShare(id)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-paper px-4 py-2.5 text-[14px] font-semibold text-ink"
          >
            <Share className="h-4 w-4" /> Share
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {started && !finale && (
        <div className="relative z-10 mx-auto hidden w-full max-w-[560px] flex-wrap items-center justify-center gap-2 px-4 pb-5 sm:flex sm:pb-7">
          <button
            type="button"
            onClick={() => onShare(id)}
            className="inline-flex items-center gap-2 rounded-full bg-paper px-5 py-3 text-[14px] font-semibold text-ink transition hover:bg-lime"
          >
            <Share className="h-4 w-4" /> Share this card
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-full bg-paper/10 px-5 py-3 text-[14px] font-medium transition hover:bg-paper/20"
          >
            <LayoutGrid className="h-4 w-4" /> All my stats
          </button>
        </div>
      )}
    </div>
  );
}
