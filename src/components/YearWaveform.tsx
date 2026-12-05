"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { WrappedReport } from "@/lib/types";
import { MONTHS, fmt } from "@/lib/format";

const BAR = 3;
const GAP = 1.6;
const H = 240;

function dateFor(year: number, idx: number) {
  const d = new Date(Date.UTC(year, 0, 1) + idx * 86_400_000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/**
 * The year as an audio waveform: one mirrored bar per day, height = minutes.
 * Scrub with the pointer, or press play to sweep a playhead through the year.
 */
export function YearWaveform({
  report,
  tone = "light",
}: {
  report: WrappedReport;
  tone?: "light" | "dark";
}) {
  const days = useMemo(() => report.daily ?? [], [report.daily]);
  const lastActive = useMemo(() => {
    for (let i = days.length - 1; i >= 0; i--) if (days[i].m > 0) return i;
    return days.length - 1;
  }, [days]);
  const max = useMemo(() => Math.max(...days.map((d) => d.m), 1), [days]);
  const peakIdx = useMemo(() => days.findIndex((d) => d.m === max), [days, max]);

  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const ink = tone === "light" ? "#0d0d0f" : "#f5f3ee";
  const accent = tone === "light" ? "#ff4a1c" : "#d4ff3a";
  const W = days.length * (BAR + GAP);

  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    const start = performance.now();
    const from = cursor !== null && cursor < lastActive - 5 ? cursor : 0;
    const duration = 9000 * ((lastActive - from) / Math.max(lastActive, 1));
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setCursor(Math.round(from + (lastActive - from) * t));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
      else {
        rafRef.current = null;
        setPlaying(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [cursor, lastActive, playing, stop]);

  useEffect(() => () => stop(), [stop]);

  const onPointer = (clientX: number) => {
    const el = wrapRef.current;
    if (!el) return;
    if (playing) stop();
    const rect = el.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), rect.width - 1);
    setCursor(Math.min(days.length - 1, Math.floor((x / rect.width) * days.length)));
  };

  if (!days.length) return null;

  const shown = cursor ?? peakIdx;
  const day = days[shown];
  const monthStarts = MONTHS.map((_, m) =>
    Math.floor((Date.UTC(report.year, m, 1) - Date.UTC(report.year, 0, 1)) / 86_400_000)
  );

  return (
    <div style={{ color: ink }}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] opacity-60">
            {cursor === null ? "Biggest day" : playing ? "Now playing" : "Selected"}
          </div>
          <div className="display mt-2 text-[44px] sm:text-[56px] tnum">
            {dateFor(report.year, shown)}
          </div>
          <div className="mt-2 truncate text-[15px] opacity-80">
            <span className="tnum font-semibold">{fmt(day?.m ?? 0)} min</span>
            {day?.a ? <> · mostly {day.a}</> : day?.m === 0 ? " · silence" : null}
          </div>
        </div>
        <button
          type="button"
          onClick={play}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition active:scale-95"
          style={{ background: accent, color: "#0d0d0f" }}
          aria-label={playing ? "Pause" : "Play through the year"}
        >
          {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
        </button>
      </div>

      <div
        ref={wrapRef}
        className="relative cursor-crosshair touch-pan-y"
        onPointerMove={(e) => onPointer(e.clientX)}
        onPointerDown={(e) => onPointer(e.clientX)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-[180px] w-full sm:h-[240px]"
          role="img"
          aria-label={`Minutes listened each day of ${report.year}`}
        >
          <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke={ink} strokeOpacity={0.15} strokeWidth={1} />
          {days.map((d, i) => {
            const h = d.m > 0 ? Math.max(3, Math.sqrt(d.m / max) * (H / 2 - 6) * 2) : 1.5;
            const played = cursor !== null && i <= cursor;
            const future = i > lastActive;
            return (
              <rect
                key={i}
                x={i * (BAR + GAP)}
                y={H / 2 - h / 2}
                width={BAR}
                height={h}
                rx={BAR / 2}
                fill={played || (cursor === null && i === peakIdx) ? accent : ink}
                fillOpacity={future ? 0.12 : played ? 1 : cursor === null ? 0.9 : 0.55}
              />
            );
          })}
        </svg>
        {cursor !== null && (
          <div
            className="pointer-events-none absolute inset-y-0 w-px"
            style={{ left: `${((cursor + 0.5) / days.length) * 100}%`, background: ink }}
          />
        )}
      </div>

      <div className="relative mt-3 h-4 font-mono text-[10px] uppercase tracking-[0.12em] opacity-55">
        {monthStarts.map((d, m) => (
          <span
            key={m}
            className={`absolute ${m % 2 === 1 ? "hidden sm:block" : ""}`}
            style={{ left: `${(d / days.length) * 100}%` }}
          >
            {MONTHS[m]}
          </span>
        ))}
      </div>
    </div>
  );
}
