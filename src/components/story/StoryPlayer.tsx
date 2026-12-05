"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, LayoutGrid, Pause, Play, Share, Volume2, VolumeX, X } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { CARD_TINT, StoryCard, cardTrack, getCardIds, type CardId } from "@/components/cards/StoryCards";
import { useAudioPreview } from "@/components/AudioPreviewContext";

const DURATION = 7000;

export function StoryPlayer({
  report,
  isSample,
  onExit,
  onShare,
}: {
  report: WrappedReport;
  isSample?: boolean;
  onExit: () => void;
  onShare: (card: CardId) => void;
}) {
  const ids = useMemo(() => getCardIds(report), [report]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const holdRef = useRef<number | null>(null);
  const touchX = useRef<number | null>(null);
  const audio = useAudioPreview();
  const { play, pause: pauseAudio, setPlayerHidden } = audio;

  const id = ids[index];
  const last = index === ids.length - 1;

  const go = useCallback(
    (dir: 1 | -1) => {
      setIndex((i) => Math.min(ids.length - 1, Math.max(0, i + dir)));
      setElapsed(0);
    },
    [ids.length]
  );

  // Auto-advance timer
  useEffect(() => {
    if (paused || last) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      setElapsed((e) => {
        const next = e + (now - prev);
        if (next >= DURATION) {
          setIndex((i) => Math.min(ids.length - 1, i + 1));
          return 0;
        }
        return next;
      });
      prev = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, last, index, ids.length]);

  // Hide the floating mini player and lock page scroll while the story is open
  useEffect(() => {
    setPlayerHidden(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      setPlayerHidden(false);
      document.body.style.overflow = prev;
    };
  }, [setPlayerHidden]);

  // Music follows the card when sound is on
  useEffect(() => {
    if (!sound) return;
    const t = cardTrack(id, report);
    if (t) play(t);
  }, [id, sound, report, play]);

  useEffect(() => {
    if (paused) pauseAudio();
  }, [paused, pauseAudio]);

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("[role=dialog]")) return; // share sheet owns the keyboard
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onExit]);

  const toggleSound = () => {
    if (sound) {
      setSound(false);
      pauseAudio();
    } else {
      setSound(true);
      const t = cardTrack(id, report) ?? cardTrack("songs", report);
      if (t) play(t);
    }
  };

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

  const tint = CARD_TINT[id];

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-ink text-paper">
      {/* Ambient tint */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        animate={{ background: `radial-gradient(60% 55% at 50% 45%, ${tint}33, transparent 70%)` }}
        transition={{ duration: 0.8 }}
      />

      {/* Top bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1240px] items-center justify-between px-4 pt-3 sm:px-6 sm:pt-5">
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-2 rounded-full px-2 py-2 text-[14px] text-paper/70 transition hover:text-paper"
        >
          <X className="h-5 w-5" />
          <span className="hidden sm:inline">Close</span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition ${
              sound ? "bg-lime text-ink" : "bg-paper/10 text-paper hover:bg-paper/20"
            }`}
            aria-pressed={sound}
          >
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">{sound ? "Sound on" : "Sound off"}</span>
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20"
            aria-label={paused ? "Resume" : "Pause"}
          >
            {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
          </button>
        </div>
      </div>

      {/* Stage */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center gap-6 px-3 py-3 sm:py-5">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="Previous card"
          className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20 disabled:opacity-0 md:flex"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        <div
          className="flex flex-col items-center"
          style={{ ["--card-w" as string]: "min(calc(100vw - 24px), calc((100svh - 170px) * 9 / 16), 500px)" }}
        >
          {/* Progress */}
          <div className="mb-3 flex gap-1" style={{ width: "var(--card-w)" }}>
            {ids.map((cid, i) => (
              <div key={cid} className="h-[3px] flex-1 overflow-hidden rounded-full bg-paper/20">
                <div
                  className="h-full bg-paper"
                  style={{
                    width: i < index ? "100%" : i === index ? `${last ? 100 : (elapsed / DURATION) * 100}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div
            className="relative cursor-pointer overflow-hidden rounded-[18px] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]"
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
          </div>
        </div>

        <button
          type="button"
          onClick={() => go(1)}
          disabled={last}
          aria-label="Next card"
          className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper/10 transition hover:bg-paper/20 disabled:opacity-0 md:flex"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Bottom actions */}
      <div className="relative z-10 mx-auto flex w-full max-w-[560px] flex-wrap items-center justify-center gap-2 px-4 pb-5 sm:pb-7">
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
        {isSample && last && (
          <Link
            href="/start"
            className="inline-flex items-center gap-2 rounded-full bg-lime px-5 py-3 text-[14px] font-semibold text-ink"
          >
            Make yours
          </Link>
        )}
      </div>
    </div>
  );
}
