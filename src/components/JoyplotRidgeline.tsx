"use client";

import { useState, useMemo } from "react";
import type { WrappedReport } from "@/lib/types";

type WeekRow = NonNullable<WrappedReport["weeklyRidgeline"]>[number];

interface JoyplotRidgelineProps {
  weeks: WeekRow[];
  accentColor?: string;
  height?: number;
}

function formatHour(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  if (hr === 0) return "12 AM";
  if (hr === 12) return "12 PM";
  return hr < 12 ? `${hr} AM` : `${hr - 12} PM`;
}

export function JoyplotRidgeline({
  weeks,
  accentColor = "#FA2D48",
  height = 500,
}: JoyplotRidgelineProps) {
  const { peakWeekIdx, peakHourIdx, globalMax } = useMemo(() => {
    let gMax = 0.1;
    let pWeek = 0;
    let pHour = 21;
    let bestRowMax = -1;

    weeks.forEach((w, wIdx) => {
      w.hours.forEach((val, hIdx) => {
        if (val > gMax) gMax = val;
        if (val > bestRowMax) {
          bestRowMax = val;
          pWeek = wIdx;
          pHour = hIdx;
        }
      });
    });

    return { peakWeekIdx: pWeek, peakHourIdx: pHour, globalMax: gMax };
  }, [weeks]);

  const [activeIdx, setActiveIdx] = useState<number>(peakWeekIdx);

  if (!weeks || weeks.length === 0) return null;

  const W = 1040;
  const H = height;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 76;
  const padBottom = 34;

  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;
  const N = weeks.length;
  const stepY = N > 1 ? plotH / (N - 1) : plotH;
  const maxLift = Math.min(72, stepY * 5.2);

  const xForHour = (h: number) => padLeft + (h / 23) * plotW;
  const baseY = (i: number) => padTop + i * stepY;
  const yForVal = (i: number, val: number) =>
    baseY(i) - (val / globalMax) * maxLift;

  const buildSmoothPath = (rowIdx: number, hours: number[]) => {
    const pts = hours.map((v, h) => ({
      x: xForHour(h),
      y: yForVal(rowIdx, v),
    }));
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      const mx = ((curr.x + next.x) / 2).toFixed(1);
      const my = ((curr.y + next.y) / 2).toFixed(1);
      d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${mx} ${my}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    const y0 = baseY(rowIdx).toFixed(1);
    const area = `${d} L ${last.x.toFixed(1)} ${y0} L ${pts[0].x.toFixed(1)} ${y0} Z`;
    return { line: d, area };
  };

  const peakX = xForHour(peakHourIdx);
  const peakY = yForVal(peakWeekIdx, weeks[peakWeekIdx].hours[peakHourIdx]);
  const noteOnRight = peakX < W * 0.62;
  const noteX = noteOnRight ? peakX + 52 : Math.max(padLeft, peakX - 245);
  const noteY = Math.max(30, peakY - 40);

  const activeWeek = weeks[activeIdx] ?? weeks[peakWeekIdx];

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ySvg = ((e.clientY - rect.top) / rect.height) * H;
    const rawIdx = Math.round((ySvg - padTop) / stepY);
    const clamped = Math.max(0, Math.min(N - 1, rawIdx));
    setActiveIdx(clamped);
  };

  return (
    <figure className="relative m-0 w-full select-none">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full cursor-crosshair overflow-visible"
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActiveIdx(peakWeekIdx);
        }}
        role="img"
        aria-label="Interactive weekly listening ridgeline chart across 24 hours of the day"
      >
        {/* Left start/end week labels */}
        <text
          x={0}
          y={baseY(0) + 3}
          className="fill-white/40 font-mono text-[11px]"
        >
          {weeks[0].weekLabel}
        </text>
        <text
          x={0}
          y={baseY(N - 1) + 3}
          className="fill-white/40 font-mono text-[11px]"
        >
          {weeks[N - 1].weekLabel}
        </text>

        {/* Bottom clock axis */}
        {[0, 6, 12, 18, 23].map((hr) => (
          <text
            key={hr}
            x={xForHour(hr)}
            y={H - 6}
            textAnchor={hr === 0 ? "start" : hr === 23 ? "end" : "middle"}
            className="fill-white/35 font-mono text-[11px]"
          >
            {formatHour(hr)}
          </text>
        ))}

        {/* Overlapping Joyplot Ridges */}
        {weeks.map((week, idx) => {
          const { line, area } = buildSmoothPath(idx, week.hours);
          const isActive = idx === activeIdx;
          return (
            <g key={`${week.weekLabel}-${idx}`}>
              <path d={area} fill="#07070A" />
              <path
                d={line}
                fill="none"
                stroke={isActive ? accentColor : "rgba(255,255,255,0.28)"}
                strokeWidth={isActive ? 2.2 : 1}
                strokeLinejoin="round"
                style={{
                  transition: "stroke 120ms ease, stroke-width 120ms ease",
                  filter: isActive
                    ? `drop-shadow(0 0 8px ${accentColor})`
                    : undefined,
                }}
              />
            </g>
          );
        })}

        {/* Handwritten Callout Annotation + Curved Pointer to Peak */}
        <g className="pointer-events-none">
          <path
            d={
              noteOnRight
                ? `M ${noteX - 8} ${noteY - 6} C ${noteX - 34} ${noteY - 2}, ${
                    peakX + 6
                  } ${peakY - 28}, ${peakX + 1} ${peakY - 10}`
                : `M ${noteX + 210} ${noteY - 6} C ${noteX + 236} ${
                    noteY - 2
                  }, ${peakX - 6} ${peakY - 28}, ${peakX - 1} ${peakY - 10}`
            }
            fill="none"
            stroke={accentColor}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle
            cx={peakX}
            cy={peakY}
            r="9"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.5"
            opacity="0.38"
          />
          <circle cx={peakX} cy={peakY} r="4" fill={accentColor} />
          <text
            x={noteX}
            y={noteY}
            fill={accentColor}
            className="font-hand text-[26px] leading-none"
          >
            {`peak week · ${weeks[peakWeekIdx].totalMinutes} min`}
          </text>
        </g>
      </svg>

      {/* Live Interactive Week Readout */}
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3.5 text-sm text-white/55">
        <span className="tnum">
          <strong className="font-medium text-white">
            Week of {activeWeek.weekLabel}
          </strong>{" "}
          · {activeWeek.totalMinutes.toLocaleString()} min · busiest around{" "}
          <span className="text-white/85">{formatHour(activeWeek.peakHour)}</span>
          {activeWeek.topArtist ? (
            <>
              {" "}
              · Top: <span className="text-white/85">{activeWeek.topArtist}</span>
            </>
          ) : null}
        </span>
        <span className="font-mono text-xs text-white/35">
          Hover or drag any ridge
        </span>
      </figcaption>
    </figure>
  );
}
