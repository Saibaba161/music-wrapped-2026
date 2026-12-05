"use client";

import { useEffect, useRef } from "react";
import type { CardSound } from "@/components/cards/StoryCards";

const FULL = 0.85;
const FADE_IN = 900;
const FADE_OUT = 700;

/**
 * Story soundtrack: one 30-second preview per card, crossfaded. Every preview gets its own
 * <audio> element so the next card's song is already buffered when its card comes up.
 * (iOS ignores element volume, so there the change is a cut instead of a fade.)
 */
export function useStorySound({
  sounds,
  index,
  on,
  paused,
  finale,
  onBlocked,
}: {
  sounds: (CardSound | null)[];
  index: number;
  on: boolean;
  paused: boolean;
  finale: boolean;
  /** The browser refused to play (no click yet); the caller asks for a tap */
  onBlocked?: () => void;
}) {
  const blockedRef = useRef(onBlocked);
  blockedRef.current = onBlocked;
  const pool = useRef(new Map<string, HTMLAudioElement>());
  const fades = useRef(new Map<HTMLAudioElement, number>());
  const current = useRef<HTMLAudioElement | null>(null);

  const element = (url: string) => {
    let a = pool.current.get(url);
    if (!a) {
      a = new Audio();
      a.preload = "auto";
      a.loop = true;
      a.volume = 0;
      a.src = url;
      pool.current.set(url, a);
    }
    return a;
  };

  const fade = (a: HTMLAudioElement, to: number, ms: number, then?: () => void) => {
    cancelAnimationFrame(fades.current.get(a) ?? 0);
    const from = a.volume;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * (1 - Math.pow(1 - k, 2))));
      if (k < 1) fades.current.set(a, requestAnimationFrame(step));
      else {
        fades.current.delete(a);
        then?.();
      }
    };
    fades.current.set(a, requestAnimationFrame(step));
  };

  // Which song should be playing right now: this card's, or the last card's that had one
  const target = (() => {
    for (let i = index; i >= 0; i--) if (sounds[i]) return sounds[i]!.previewUrl;
    return sounds.find(Boolean)?.previewUrl ?? null;
  })();

  // Warm up the next card's song
  useEffect(() => {
    const next = sounds[index + 1];
    if (on && next) element(next.previewUrl).load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, on, sounds]);

  useEffect(() => {
    const wanted = on && !paused && target ? element(target) : null;
    const level = finale ? FULL * 0.45 : FULL;
    const prev = current.current;

    if (prev && prev !== wanted) {
      fade(prev, 0, FADE_OUT, () => prev.pause());
    }
    if (wanted) {
      if (wanted !== prev) {
        // Start a fresh card's song from the top; a resumed one carries on where it was
        if (wanted.paused && wanted.currentTime > 25) wanted.currentTime = 0;
        wanted.volume = 0;
      }
      wanted.play().catch((err: unknown) => {
        if ((err as { name?: string })?.name === "NotAllowedError") blockedRef.current?.();
      });
      fade(wanted, level, FADE_IN);
    }
    current.current = wanted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, on, paused, finale]);

  // Stop everything when the story closes
  useEffect(() => {
    const p = pool.current;
    const f = fades.current;
    return () => {
      f.forEach((id) => cancelAnimationFrame(id));
      p.forEach((a) => {
        a.pause();
        a.src = "";
      });
      p.clear();
    };
  }, []);

  return target ? sounds.find((s) => s?.previewUrl === target) ?? null : null;
}
