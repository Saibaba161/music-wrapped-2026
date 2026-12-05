"use client";

import { AppIcon } from "@/components/AppIcon";
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import type { WrappedReport } from "@/lib/types";
import {
  DAY_NAMES,
  MONTHS,
  dayOfYear,
  firstName,
  fmt,
  hourLabel,
  hourTotals,
  proxied,
  shortDate,
  songTitle,
  albumTitle,
} from "@/lib/format";

/* ------------------------------------------------------------------ */
/* Card system: every card is a 9:16 poster sized with container units */
/* (1cqw = 1% of card width) so it renders identically at any size —   */
/* in the hero, the story player, and the 1080×1920 share export.      */
/* ------------------------------------------------------------------ */

export type CardId =
  | "cover"
  | "minutes"
  | "apps"
  | "artist"
  | "songs"
  | "artists"
  | "albums"
  | "clock"
  | "eras"
  | "bigday"
  | "obsession"
  | "streak"
  | "summary";

export const CARD_LABELS: Record<CardId, string> = {
  cover: "The cover",
  minutes: "Minutes",
  apps: "Your apps",
  artist: "#1 artist",
  songs: "Top songs",
  artists: "Top artists",
  albums: "Top albums",
  clock: "Your hours",
  eras: "Your eras",
  bigday: "Biggest day",
  obsession: "The one you dropped",
  streak: "Your streak",
  summary: "The summary",
};

/** Each card's background, so a full-screen phone story can fill the edges around the 9:16 poster. */
export const CARD_BG: Record<CardId, string> = {
  cover: "#0d0d0f",
  minutes: "#d4ff3a",
  apps: "#2a3cff",
  artist: "#0d0d0f",
  songs: "#f1e6cf",
  artists: "#2a3cff",
  albums: "#ff9ad5",
  clock: "#0d0d0f",
  eras: "#ff4a1c",
  bigday: "#ff9ad5",
  obsession: "#ebe8e0",
  streak: "#f5f3ee",
  summary: "#0d0d0f",
};

/** Signature color per card, used for the ambient glow behind the story player. */
export const CARD_TINT: Record<CardId, string> = {
  cover: "#d4ff3a",
  minutes: "#d4ff3a",
  apps: "#2a3cff",
  artist: "#d4ff3a",
  songs: "#f1e6cf",
  artists: "#2a3cff",
  albums: "#ff9ad5",
  clock: "#d4ff3a",
  eras: "#ff4a1c",
  bigday: "#ff9ad5",
  obsession: "#ebe8e0",
  streak: "#ff4a1c",
  summary: "#d4ff3a",
};

/**
 * True when all we have are rankings (Apple sign-in gives Replay's ranked lists, not minutes or play
 * times), so no card should show minutes or play counts.
 */
export function rankingsOnly(report: WrappedReport): boolean {
  return report.dataGranularity === "summary";
}

export function getCardIds(report: WrappedReport): CardId[] {
  const ranked = rankingsOnly(report);
  const ids: CardId[] = ["cover"];
  if (!ranked) ids.push("minutes");
  if (report.platforms.length > 1) ids.push("apps");
  if (report.topArtists[0]) ids.push("artist");
  if (report.topTracks.length >= 3) ids.push("songs");
  if (report.topArtists.length >= 5) ids.push("artists");
  if (report.topAlbums.filter((a) => a.artworkUrl).length >= 4) ids.push("albums");
  if (report.listeningClock.hasTimestamps) ids.push("clock");
  if (report.monthlyEras.filter((m) => m.plays > 0).length >= 4) ids.push("eras");
  if (report.streaks.biggestDay) ids.push("bigday");
  if (report.quirks.forgottenObsession) ids.push("obsession");
  if (report.streaks.longestStreakDays > 2 && report.activeDayIndices?.length) ids.push("streak");
  ids.push("summary");
  return ids;
}

const ProxyContext = createContext(false);

export function CardExportProvider({ children }: { children: ReactNode }) {
  return <ProxyContext.Provider value={true}>{children}</ProxyContext.Provider>;
}

const cq = (n: number) => `${n}cqw`;

function Art({
  src,
  alt,
  className = "",
  style,
  fallback = "#1b1b1f",
}: {
  src?: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  fallback?: string;
}) {
  const proxy = useContext(ProxyContext);
  const [err, setErr] = useState(false);
  const url = proxied(src, proxy);
  if (!url || err) {
    // No cover: a type-only sleeve in one of our colours, so it reads as designed, not broken
    const title = alt.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+(single|ep)$/i, "").trim() || alt;
    const tones = [
      ["#2a3cff", "#f5f3ee"],
      ["#ff4a1c", "#0d0d0f"],
      ["#ff9ad5", "#0d0d0f"],
      ["#d4ff3a", "#0d0d0f"],
      ["#f1e6cf", "#0d0d0f"],
    ];
    const [bg, fg] = tones[[...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % tones.length];
    return (
      <div
        className={`relative overflow-hidden ${className}`}
        style={{ background: fallback === "#1b1b1f" ? bg : fallback, color: fg, containerType: "inline-size", ...style }}
        aria-label={alt}
      >
        <span
          className="display absolute inset-x-0 bottom-0 block break-words"
          style={{ fontSize: title.length > 14 ? "13cqw" : "18cqw", lineHeight: 0.92, padding: "8cqw" }}
        >
          {title}
        </span>
        <span className="absolute font-mono" style={{ top: "7cqw", left: "8cqw", fontSize: "7cqw", opacity: 0.6 }}>
          ♪
        </span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      crossOrigin={proxy ? "anonymous" : undefined}
      onError={() => setErr(true)}
      className={`object-cover ${className}`}
      style={style}
      draggable={false}
    />
  );
}

function Frame({
  bg,
  color,
  children,
  className = "",
}: {
  bg: string;
  color: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grain relative aspect-[9/16] w-full overflow-hidden select-none ${className}`}
      style={{ background: bg, color, containerType: "inline-size" }}
    >
      {children}
    </div>
  );
}

function Kicker({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      className="font-semibold"
      style={{ fontSize: cq(3.8), letterSpacing: "-0.005em", ...style }}
    >
      {children}
    </div>
  );
}

function Foot({ report, tone = "currentColor" }: { report: WrappedReport; tone?: string }) {
  return (
    <div
      className="absolute inset-x-0 bottom-0 flex items-end justify-between font-medium"
      style={{
        padding: `${cq(6)} ${cq(7)}`,
        fontSize: cq(3.2),
        color: tone,
        opacity: 0.7,
      }}
    >
      <span>Wrapped ’{String(report.year).slice(2)}</span>
      <span>{report.displayName}</span>
    </div>
  );
}

function fitSize(text: string, max: number, min: number, perChar: number): number {
  return Math.max(min, Math.min(max, perChar / Math.max(text.length, 1)));
}

function uniqueCovers(report: WrappedReport, n: number) {
  const seen = new Set<string>();
  const out: { src?: string; alt: string }[] = [];
  const pool = [
    ...report.topAlbums.map((a) => ({ src: a.artworkUrl, alt: a.album })),
    ...report.topTracks.map((t) => ({ src: t.artworkUrl, alt: t.album || t.track })),
  ];
  // Real artwork first; designed fallbacks only if there isn't enough art to fill the grid
  for (const withArt of [true, false]) {
    for (const p of pool) {
      if (Boolean(p.src) !== withArt) continue;
      const key = p.src || p.alt;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
      if (out.length === n) return out;
    }
  }
  return out;
}

/* ------------------------------- Cards ------------------------------ */

function CoverCard({ report }: { report: WrappedReport }) {
  const covers = uniqueCovers(report, 4);
  const owner = firstName(report.displayName);
  return (
    <Frame bg="#0d0d0f" color="#f5f3ee">
      <div className="absolute inset-x-0 top-0 flex justify-between" style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Wrapped ’{String(report.year).slice(2)}</Kicker>
        <Kicker style={{ opacity: 0.6 }}>
          {report.platforms.length} {report.platforms.length === 1 ? "app" : "apps"}
        </Kicker>
      </div>

      <div
        className="absolute grid grid-cols-2"
        style={{
          left: cq(14),
          top: cq(22),
          width: cq(72),
          gap: cq(2),
          transform: "rotate(-7deg)",
        }}
      >
        {covers.map((c, i) => (
          <Art
            key={i}
            src={c.src}
            alt={c.alt}
            className="aspect-square w-full"
            style={{ boxShadow: "0 3cqw 8cqw rgba(0,0,0,.55)" }}
          />
        ))}
      </div>

      <div className="absolute inset-x-0" style={{ bottom: cq(7), padding: `0 ${cq(7)}` }}>
        <div className="display" style={{ fontSize: cq(17) }}>
          {owner}
          <br />
          {report.year},
          <br />
          <span style={{ background: "#d4ff3a", color: "#0d0d0f", padding: `0 ${cq(1.2)}` }}>
            all of it.
          </span>
        </div>
        <div className="flex flex-wrap" style={{ marginTop: cq(5), gap: cq(1.6) }}>
          {report.platforms.map((p) => (
            <span
              key={p.platform}
              className="inline-flex items-center rounded-full font-medium"
              style={{
                border: "1px solid rgba(245,243,238,.25)",
                padding: `${cq(0.9)} ${cq(2.4)} ${cq(0.9)} ${cq(1)}`,
                fontSize: cq(3),
                gap: cq(1.4),
              }}
            >
              <AppIcon platform={p.platform} size={cq(4.2)} />
              {p.name}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
}

function MinutesCard({ report }: { report: WrappedReport }) {
  const { totalMinutes, activeDays, totalPlays } = report.headline;
  const days = totalMinutes / 1440;
  const perDay = Math.round(totalMinutes / Math.max(activeDays, 1));
  const num = fmt(totalMinutes);
  return (
    <Frame bg="#d4ff3a" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>You listened for</Kicker>
      </div>
      <div style={{ padding: `${cq(10)} ${cq(6)} 0` }}>
        <div className="display tnum" style={{ fontSize: cq(fitSize(num, 34, 20, 190)), lineHeight: 0.8 }}>
          {num}
        </div>
        <div className="display" style={{ fontSize: cq(15), marginTop: cq(2) }}>
          minutes.
        </div>
      </div>
      <MonthBars report={report} />
      <div className="absolute inset-x-0" style={{ bottom: cq(16), padding: `0 ${cq(7)}` }}>
        {[
          [`${days >= 1 ? days.toFixed(1) : (totalMinutes / 60).toFixed(1)}`, days >= 1 ? "days, back to back" : "hours in total"],
          [fmt(perDay), "minutes on a normal day"],
          [fmt(totalPlays), "songs played"],
        ].map(([v, l]) => (
          <div
            key={l}
            className="flex items-baseline justify-between"
            style={{ borderTop: "1.5px solid #0d0d0f", padding: `${cq(2.4)} 0` }}
          >
            <span style={{ fontSize: cq(4) }}>{l}</span>
            <span className="display tnum" style={{ fontSize: cq(8) }}>
              {v}
            </span>
          </div>
        ))}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function MonthBars({ report }: { report: WrappedReport }) {
  const months = report.monthlyEras;
  const max = Math.max(...months.map((m) => m.minutes), 1);
  return (
    <div className="absolute" style={{ left: cq(7), right: cq(7), top: cq(84), height: cq(30) }}>
      <div className="flex h-full items-end" style={{ gap: cq(1.2) }}>
        {months.map((m) => (
          <div key={m.monthIndex} className="flex h-full flex-1 flex-col justify-end" style={{ gap: cq(1.2) }}>
            <div style={{ height: `${Math.max(2, (m.minutes / max) * 100)}%`, background: "#0d0d0f" }} />
            <div className="text-center font-medium" style={{ fontSize: cq(2.6), opacity: 0.7 }}>
              {MONTHS[m.monthIndex][0]}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AppsCard({ report }: { report: WrappedReport }) {
  const top = report.platforms[0];
  return (
    <Frame bg="#2a3cff" color="#f5f3ee">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Where it happened</Kicker>
        <div className="display" style={{ fontSize: cq(11.5), marginTop: cq(4) }}>
          {Math.round(top.share)}% of your year was on {top.name}.
        </div>
      </div>
      <div
        className="absolute flex items-end"
        style={{ left: cq(7), right: cq(7), top: cq(62), height: cq(58), gap: cq(3) }}
      >
        {report.platforms.slice(0, 4).map((p, i) => (
          <div key={p.platform} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="display tnum" style={{ fontSize: cq(i === 0 ? 12 : 8), marginBottom: cq(1.5) }}>
              {Math.round(p.share)}%
            </div>
            <div
              style={{
                height: `${Math.max(3, (p.share / report.platforms[0].share) * 72)}%`,
                background: i === 0 ? "#f5f3ee" : "rgba(245,243,238,.45)",
              }}
            />
            <div className="truncate font-medium" style={{ fontSize: cq(3.4), marginTop: cq(2) }}>
              {p.name}
            </div>
            <div className="font-mono tnum" style={{ fontSize: cq(2.6), opacity: 0.7 }}>
              {fmt(p.minutes)} min
            </div>
          </div>
        ))}
      </div>
      <div
        className="absolute inset-x-0"
        style={{ bottom: cq(15), padding: `0 ${cq(7)}`, fontSize: cq(3.8), lineHeight: 1.35 }}
      >
        {report.platforms[1]?.insight ?? top.insight}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function ArtistCard({ report }: { report: WrappedReport }) {
  const a = report.topArtists[0];
  const size = fitSize(a.artist, 22, 10, 150);
  const ranked = rankingsOnly(report);
  const key = a.artist.toLowerCase();
  const theirSongs = report.topTracks.filter((t) => t.artist.toLowerCase().includes(key));
  return (
    <Frame bg="#0d0d0f" color="#f5f3ee">
      <div className="absolute inset-x-0 top-0" style={{ height: "72%" }}>
        <Art
          src={a.artworkUrl}
          alt={a.artist}
          className="h-full w-full"
          style={{ filter: "grayscale(1) contrast(1.25) brightness(1.05)" }}
          fallback="#2a3cff"
        />
        <div className="absolute inset-0" style={{ background: "#d4ff3a", mixBlendMode: "multiply" }} />
        <div
          className="absolute inset-x-0 bottom-0"
          style={{ height: "40%", background: "linear-gradient(to bottom, transparent, #0d0d0f)" }}
        />
      </div>
      <div style={{ padding: `${cq(7)} ${cq(7)} 0`, position: "relative" }}>
        <span
          className="inline-block font-semibold"
          style={{ background: "#0d0d0f", color: "#d4ff3a", fontSize: cq(3.8), padding: `${cq(1)} ${cq(2.4)}` }}
        >
          Your #1 artist
        </span>
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(6)}` }}>
        <div className="display" style={{ fontSize: cq(size), wordBreak: "break-word" }}>
          {a.artist}
        </div>
        {ranked ? (
          <div style={{ marginTop: cq(4), fontSize: cq(3.8) }}>
            <b className="display tnum" style={{ fontSize: cq(7) }}>{theirSongs.length}</b>{" "}
            of your top {report.topTracks.length} songs are theirs
            {theirSongs[0] && (
              <div style={{ opacity: 0.7, marginTop: cq(1.5) }}>Highest: {songTitle(theirSongs[0].track)}</div>
            )}
          </div>
        ) : (
          <>
            <div
              className="flex flex-wrap"
              style={{ marginTop: cq(4), gap: `${cq(1)} ${cq(5)}`, fontSize: cq(3.6) }}
            >
              <span>
                <b className="display tnum" style={{ fontSize: cq(7) }}>{fmt(a.minutes)}</b> min
              </span>
              <span>
                <b className="display tnum" style={{ fontSize: cq(7) }}>{fmt(a.plays)}</b> plays
              </span>
            </div>
            {a.topTrack && (
              <div style={{ fontSize: cq(3.6), opacity: 0.7, marginTop: cq(1.5) }}>
                Most played: {songTitle(a.topTrack)}
              </div>
            )}
          </>
        )}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function SongsCard({ report }: { report: WrappedReport }) {
  const [first, ...rest] = report.topTracks.slice(0, 5);
  return (
    <Frame bg="#f1e6cf" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Your top songs</Kicker>
      </div>
      <div style={{ padding: `${cq(5)} ${cq(7)} 0` }}>
        <div className="flex items-end justify-between" style={{ gap: cq(4) }}>
          <Art
            src={first.artworkUrl}
            alt={first.album || first.track}
            className="aspect-square shrink-0"
            style={{ width: cq(52), boxShadow: "0 2cqw 6cqw rgba(0,0,0,.25)" }}
          />
          <div className="display tnum" style={{ fontSize: cq(34), lineHeight: 0.74, marginRight: cq(-1) }}>
            1
          </div>
        </div>
        <div
          className="display-normal line-clamp-2"
          style={{ fontSize: cq(7.2), lineHeight: 1, marginTop: cq(4) }}
        >
          {songTitle(first.track)}
        </div>
        <div className="truncate" style={{ fontSize: cq(3.8), opacity: 0.65, marginTop: cq(1.4) }}>
          {first.artist}
          {rankingsOnly(report) ? "" : ` · ${fmt(first.plays)} plays`}
        </div>
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(7)}` }}>
        {rest.map((t) => (
          <div
            key={t.rank}
            className="flex items-center"
            style={{ borderTop: "1.5px solid #0d0d0f", padding: `${cq(2.2)} 0`, gap: cq(3.4) }}
          >
            <span className="display tnum" style={{ fontSize: cq(8), width: cq(6) }}>
              {t.rank}
            </span>
            <Art src={t.artworkUrl} alt={t.album || t.track} className="aspect-square shrink-0" style={{ width: cq(11) }} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold" style={{ fontSize: cq(4.2) }}>
                {songTitle(t.track)}
              </div>
              <div className="truncate" style={{ fontSize: cq(3.3), opacity: 0.65 }}>
                {t.artist}
              </div>
            </div>
            {!rankingsOnly(report) && (
              <span className="font-mono tnum" style={{ fontSize: cq(3.2) }}>
                {fmt(t.plays)}
              </span>
            )}
          </div>
        ))}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function ArtistsCard({ report }: { report: WrappedReport }) {
  const top = report.topArtists.slice(0, 5);
  return (
    <Frame bg="#2a3cff" color="#f5f3ee">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Your top artists</Kicker>
      </div>
      <div className="absolute inset-x-0 flex flex-col justify-between" style={{ top: cq(18), bottom: cq(16), padding: `0 ${cq(7)}` }}>
        {top.map((a, i) => (
          <div key={a.artist} className="flex items-center" style={{ gap: cq(4) }}>
            <Art
              src={a.artworkUrl}
              alt={a.artist}
              className="aspect-square shrink-0 rounded-full"
              style={{ width: cq(i === 0 ? 26 : 19), filter: "grayscale(1) contrast(1.15)" }}
            />
            <div className="min-w-0">
              <div className="display tnum" style={{ fontSize: cq(4.4), opacity: 0.6 }}>
                {i + 1}
              </div>
              <div
                className="display"
                style={{ fontSize: cq(i === 0 ? fitSize(a.artist, 10, 6.4, 120) : fitSize(a.artist, 7.4, 5, 100)), lineHeight: 0.95 }}
              >
                {a.artist}
              </div>
            </div>
          </div>
        ))}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function AlbumsCard({ report }: { report: WrappedReport }) {
  const albums = report.topAlbums.filter((a) => a.artworkUrl).slice(0, 4);
  return (
    <Frame bg="#ff9ad5" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Albums you kept coming back to</Kicker>
      </div>
      <div className="grid grid-cols-2" style={{ padding: `${cq(6)} ${cq(7)} 0`, gap: `${cq(5)} ${cq(4)}` }}>
        {albums.map((al, i) => (
          <div key={al.album + i} className="min-w-0">
            <div className="relative">
              <Art src={al.artworkUrl} alt={al.album} className="aspect-square w-full" style={{ boxShadow: "0 2cqw 5cqw rgba(0,0,0,.25)" }} />
              <span
                className="display tnum absolute flex items-center justify-center rounded-full"
                style={{ left: cq(-2.5), top: cq(-2.5), width: cq(9), height: cq(9), fontSize: cq(5), background: "#0d0d0f", color: "#ff9ad5" }}
              >
                {i + 1}
              </span>
            </div>
            <div className="truncate font-semibold" style={{ fontSize: cq(3.8), marginTop: cq(2) }}>
              {albumTitle(al.album)}
            </div>
            <div className="truncate" style={{ fontSize: cq(3.2), opacity: 0.65 }}>
              {al.artist}
            </div>
          </div>
        ))}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function RadialClock({ totals, peak, ink, accent }: { totals: number[]; peak: number; ink: string; accent: string }) {
  const max = Math.max(...totals, 1);
  const cx = 50;
  const cy = 50;
  const r0 = 15;
  const r1 = 46;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <circle cx={cx} cy={cy} r={r0 - 2} fill="none" stroke={ink} strokeOpacity={0.25} strokeWidth={0.3} />
      {totals.map((v, h) => {
        const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
        const len = r0 + (r1 - r0) * (v / max);
        return (
          <line
            key={h}
            x1={r2(cx + Math.cos(a) * r0)}
            y1={r2(cy + Math.sin(a) * r0)}
            x2={r2(cx + Math.cos(a) * len)}
            y2={r2(cy + Math.sin(a) * len)}
            stroke={h === peak ? accent : ink}
            strokeOpacity={h === peak ? 1 : 0.85}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
        );
      })}
      {[0, 6, 12, 18].map((h) => {
        const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
        return (
          <text
            key={h}
            x={r2(cx + Math.cos(a) * 9)}
            y={r2(cy + Math.sin(a) * 9 + 1)}
            textAnchor="middle"
            fontSize={2.6}
            fill={ink}
            fillOpacity={0.6}
            fontFamily="var(--font-mono)"
          >
            {h === 0 ? "12A" : h === 6 ? "6A" : h === 12 ? "12P" : "6P"}
          </text>
        );
      })}
    </svg>
  );
}

function ClockCard({ report }: { report: WrappedReport }) {
  const totals = hourTotals(report.listeningClock.matrix);
  const peak = report.listeningClock.peakHour;
  return (
    <Frame bg="#0d0d0f" color="#f5f3ee">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>When you listen</Kicker>
        <div className="display" style={{ fontSize: cq(13), marginTop: cq(4) }}>
          {report.listeningClock.timeOfDayPersona}.
        </div>
      </div>
      <div className="absolute" style={{ left: cq(3), right: cq(3), top: cq(46), aspectRatio: "1" }}>
        <RadialClock totals={totals} peak={peak} ink="#f5f3ee" accent="#d4ff3a" />
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(7)}` }}>
        <div style={{ fontSize: cq(4.2), lineHeight: 1.35 }}>
          Your loudest hour was{" "}
          <span style={{ background: "#d4ff3a", color: "#0d0d0f", padding: `0 ${cq(1)}` }}>
            {hourLabel(peak)}
          </span>
          . {DAY_NAMES[report.listeningClock.peakDay] ?? "Saturday"}s were your biggest days.
        </div>
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function ErasCard({ report }: { report: WrappedReport }) {
  const months = report.monthlyEras;
  const maxMin = Math.max(...months.map((m) => m.minutes), 1);
  const peakIdx = months.findIndex((m) => m.minutes === maxMin);
  return (
    <Frame bg="#ff4a1c" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Your year, month by month</Kicker>
      </div>
      <div style={{ padding: `${cq(5)} ${cq(7)} 0` }}>
        {months.map((m, i) => (
          <div
            key={m.monthIndex}
            className="flex items-baseline"
            style={{
              gap: cq(3),
              borderTop: i === 0 ? undefined : "1px solid rgba(13,13,15,.3)",
              padding: `${cq(0.9)} 0`,
            }}
          >
            <span className="font-medium" style={{ fontSize: cq(3.4), width: cq(9), opacity: 0.7 }}>
              {MONTHS[m.monthIndex]}
            </span>
            <span
              className="display min-w-0 flex-1 truncate"
              style={{
                fontSize: cq(7.4),
                lineHeight: 1.02,
                color: i === peakIdx ? "#f5f3ee" : undefined,
              }}
            >
              {m.plays > 0 ? m.topArtist ?? "—" : "—"}
            </span>
            <span className="font-mono tnum" style={{ fontSize: cq(2.8), opacity: 0.75 }}>
              {m.plays > 0 ? `${fmt(m.minutes)}m` : ""}
            </span>
          </div>
        ))}
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function BigDayCard({ report }: { report: WrappedReport }) {
  const d = report.streaks.biggestDay!;
  const binge = report.streaks.bingeRecord;
  const track = report.topTracks.find((t) => t.track === (binge?.track ?? d.topTrack));
  const date = shortDate(d.date).split(" ");
  return (
    <Frame bg="#ff9ad5" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Your biggest day</Kicker>
      </div>
      <div style={{ padding: `${cq(8)} ${cq(6)} 0` }}>
        <div className="display" style={{ fontSize: cq(36), lineHeight: 0.78 }}>
          {date[0]}
          <br />
          {date[1]}
        </div>
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(7)}` }}>
        <div className="display tnum" style={{ fontSize: cq(12) }}>
          {fmt(d.minutes)} minutes
        </div>
        <div className="flex items-center" style={{ gap: cq(4), marginTop: cq(5), borderTop: "1.5px solid #0d0d0f", paddingTop: cq(4) }}>
          <Art src={track?.artworkUrl} alt={binge?.track ?? d.topTrack} className="aspect-square shrink-0" style={{ width: cq(18) }} />
          <div style={{ fontSize: cq(4.2), lineHeight: 1.3 }}>
            {binge && binge.date === d.date ? (
              <>
                You played <b>{songTitle(binge.track)}</b> {binge.count} times that day.
              </>
            ) : (
              <>
                {fmt(d.plays)} songs. The one on repeat: <b>{songTitle(d.topTrack)}</b>.
              </>
            )}
          </div>
        </div>
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function ObsessionCard({ report }: { report: WrappedReport }) {
  const o = report.quirks.forgottenObsession!;
  return (
    <Frame bg="#ebe8e0" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Remember this one?</Kicker>
      </div>
      <div className="flex justify-center" style={{ paddingTop: cq(10) }}>
        <Art
          src={o.artworkUrl}
          alt={o.track}
          className="aspect-square"
          style={{ width: cq(62), transform: "rotate(4deg)", boxShadow: "0 3cqw 9cqw rgba(0,0,0,.28)", filter: "saturate(.35)" }}
        />
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(7)}` }}>
        <div className="display" style={{ fontSize: cq(11) }}>
          {o.earlyPlays} plays.
          <br />
          Then nothing.
        </div>
        <div style={{ fontSize: cq(4.2), lineHeight: 1.35, marginTop: cq(3) }}>
          <b>{songTitle(o.track)}</b> by {o.artist} owned the start of your year. You haven’t played it since {o.lastPlayedMonth}.
        </div>
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function StreakCard({ report }: { report: WrappedReport }) {
  const active = new Set(report.activeDayIndices ?? []);
  const s = report.streaks;
  const sStart = s.streakStart ? dayOfYear(s.streakStart, report.year) : -1;
  const sEnd = s.streakEnd ? dayOfYear(s.streakEnd, report.year) : -1;
  const cols = 19;
  const rows = Math.ceil(365 / cols);
  return (
    <Frame bg="#f5f3ee" color="#0d0d0f">
      <div style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <Kicker>Every day of {report.year}</Kicker>
        <div className="display" style={{ fontSize: cq(14), marginTop: cq(4) }}>
          {s.longestStreakDays} days in a row.
        </div>
      </div>
      <div
        className="absolute grid"
        style={{
          left: cq(7),
          right: cq(7),
          top: cq(56),
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gap: cq(1),
        }}
      >
        {Array.from({ length: cols * rows }, (_, i) => {
          const inYear = i < 365;
          const isStreak = i >= sStart && i <= sEnd;
          const on = active.has(i);
          return (
            <span
              key={i}
              className="aspect-square rounded-full"
              style={{
                background: !inYear ? "transparent" : isStreak ? "#ff4a1c" : on ? "#0d0d0f" : "rgba(13,13,15,.12)",
              }}
            />
          );
        })}
      </div>
      <div className="absolute inset-x-0" style={{ bottom: cq(15), padding: `0 ${cq(7)}`, fontSize: cq(4.2), lineHeight: 1.35 }}>
        <span style={{ color: "#ff4a1c", fontWeight: 700 }}>
          {shortDate(s.streakStart)} – {shortDate(s.streakEnd)}
        </span>{" "}
        without missing a day. Music on {report.headline.activeDays} days this year.
      </div>
      <Foot report={report} />
    </Frame>
  );
}

function SummaryCard({ report }: { report: WrappedReport }) {
  const covers = uniqueCovers(report, 4);
  const genre = report.topGenres[0]?.name;
  return (
    <Frame bg="#0d0d0f" color="#f5f3ee">
      {/* One column that fills the poster: lists take whatever height is left, so there's no dead gap */}
      <div className="absolute inset-0 flex flex-col" style={{ paddingBottom: cq(15) }}>
      <div className="flex items-start justify-between" style={{ padding: `${cq(7)} ${cq(7)} 0` }}>
        <div className="display" style={{ fontSize: cq(9) }}>
          {firstName(report.displayName)}
          <br />
          {report.year}
        </div>
        <Kicker style={{ opacity: 0.6, fontSize: cq(3.2), marginTop: cq(1) }}>
          Wrapped ’{String(report.year).slice(2)}
        </Kicker>
      </div>
      <div className="grid grid-cols-4" style={{ padding: `${cq(6)} ${cq(7)} 0`, gap: cq(2) }}>
        {covers.map((c, i) => (
          <Art key={i} src={c.src} alt={c.alt} className="aspect-square w-full" />
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2" style={{ padding: `${cq(7)} ${cq(7)} ${cq(5)}`, gap: cq(5) }}>
        {[
          ["Top artists", report.topArtists.slice(0, 5).map((a) => a.artist)],
          ["Top songs", report.topTracks.slice(0, 5).map((t) => songTitle(t.track))],
        ].map(([title, items]) => (
          <div key={title as string} className="flex min-w-0 flex-col">
            <Kicker style={{ opacity: 0.6, fontSize: cq(3.2) }}>{title as string}</Kicker>
            <ol className="flex flex-1 flex-col justify-around" style={{ marginTop: cq(2.4) }}>
              {(items as string[]).map((name, i) => (
                <li key={i} className="flex min-w-0 items-baseline" style={{ gap: cq(2), fontSize: cq(4.8), lineHeight: 1.25 }}>
                  <span className="font-mono tnum" style={{ opacity: 0.5 }}>
                    {i + 1}
                  </span>
                  <span className="truncate font-medium">{name}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div style={{ padding: `0 ${cq(7)}` }}>
        <div className="grid grid-cols-2" style={{ gap: cq(5), borderTop: "1px solid rgba(245,243,238,.25)", paddingTop: cq(4) }}>
          {rankingsOnly(report) && report.topAlbums[0] ? (
            <div className="min-w-0">
              <Kicker style={{ opacity: 0.6, fontSize: cq(3.2) }}>Top album</Kicker>
              <div
                className="display line-clamp-2"
                style={{ fontSize: cq(fitSize(report.topAlbums[0].album, 11, 5.6, 80)), lineHeight: 0.95, color: "#d4ff3a", marginTop: cq(1.5) }}
              >
                {albumTitle(report.topAlbums[0].album)}
              </div>
            </div>
          ) : (
            <div>
              <Kicker style={{ opacity: 0.6, fontSize: cq(3.2) }}>Minutes</Kicker>
              <div className="display tnum" style={{ fontSize: cq(11), color: "#d4ff3a", marginTop: cq(1.5) }}>
                {fmt(report.headline.totalMinutes)}
              </div>
            </div>
          )}
          <div className="min-w-0">
            <Kicker style={{ opacity: 0.6, fontSize: cq(3.2) }}>{genre ? "Top genre" : "Apps"}</Kicker>
            <div className="display truncate" style={{ fontSize: cq(genre && genre.length > 10 ? 7 : 11), marginTop: cq(1.5) }}>
              {genre ?? report.platforms.length}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap" style={{ gap: cq(1.6), marginTop: cq(4) }}>
          {report.platforms.map((p) => (
            <span key={p.platform} className="inline-flex items-center" style={{ gap: cq(1.2), fontSize: cq(3), opacity: 0.8 }}>
              <AppIcon platform={p.platform} size={cq(4)} />
              {p.name} {Math.round(p.share)}%
            </span>
          ))}
        </div>
      </div>
      </div>
      <Foot report={report} />
    </Frame>
  );
}

export function StoryCard({ id, report }: { id: CardId; report: WrappedReport }) {
  switch (id) {
    case "cover":
      return <CoverCard report={report} />;
    case "minutes":
      return <MinutesCard report={report} />;
    case "apps":
      return <AppsCard report={report} />;
    case "artist":
      return <ArtistCard report={report} />;
    case "songs":
      return <SongsCard report={report} />;
    case "artists":
      return <ArtistsCard report={report} />;
    case "albums":
      return <AlbumsCard report={report} />;
    case "clock":
      return <ClockCard report={report} />;
    case "eras":
      return <ErasCard report={report} />;
    case "bigday":
      return <BigDayCard report={report} />;
    case "obsession":
      return <ObsessionCard report={report} />;
    case "streak":
      return <StreakCard report={report} />;
    case "summary":
      return <SummaryCard report={report} />;
  }
}

/** The track a card is "about", for 30-second previews in the story player. */
export interface CardSound {
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl: string;
}

/**
 * One song per card, like a mixtape: each card gets the song that belongs to it (your #1 artist's
 * top song, your late-night anthem, the song from your biggest day…), never the same song twice in a
 * row, and anything left over is filled from your top songs. Cards with no fitting song keep the
 * previous one playing instead of going silent.
 */
export function storySoundtrack(ids: CardId[], report: WrappedReport): (CardSound | null)[] {
  const playable = report.topTracks.filter((t) => t.previewUrl);
  const toSound = (t?: { track: string; artist: string; artworkUrl?: string; previewUrl?: string }) =>
    t?.previewUrl ? { title: t.track, artist: t.artist, artworkUrl: t.artworkUrl, previewUrl: t.previewUrl } : null;
  const byName = (name?: string) => {
    if (!name) return undefined;
    const [track, artist] = name.split(" — ");
    return playable.find((t) => t.track === track && (!artist || t.artist === artist));
  };
  const peakEra = [...report.monthlyEras].sort((a, b) => b.plays - a.plays)[0];
  const secondPlatform = report.platforms[1]?.platform;
  const topArtist = report.topArtists[0]?.artist;
  type T = { track: string; artist: string; artworkUrl?: string; previewUrl?: string } | undefined;
  const artistSong = (a?: WrappedReport["topArtists"][number]): T =>
    a?.previewUrl && a.previewTrack
      ? playable.find((t) => t.previewUrl === a.previewUrl) ?? {
          track: a.previewTrack,
          artist: a.artist,
          artworkUrl: a.artworkUrl,
          previewUrl: a.previewUrl,
        }
      : undefined;
  const of = (...xs: T[]) => xs.filter((x): x is NonNullable<T> => Boolean(x?.previewUrl));

  // Candidates per card, best first
  const wish: Record<CardId, NonNullable<T>[]> = {
    cover: of(playable[2], playable[0]),
    minutes: of(playable[1], playable[0]),
    apps: of(playable.find((t) => t.dominantPlatform === secondPlatform), playable[3]),
    artist: of(
      byName(report.topArtists[0]?.topTrack),
      artistSong(report.topArtists[0]),
      ...playable.filter((t) => topArtist && t.artist.toLowerCase().includes(topArtist.toLowerCase()))
    ),
    songs: of(playable[0]),
    artists: of(artistSong(report.topArtists[1]), artistSong(report.topArtists[2]), playable[2]),
    albums: of(...playable.filter((t) => t.album && t.album === report.topAlbums[0]?.album), playable[4]),
    clock: of(byName(report.quirks.lateNightAnthem?.track), report.quirks.lateNightAnthem),
    eras: of(byName(peakEra?.topTrack), playable[4]),
    bigday: of(byName(report.streaks.bingeRecord?.track), byName(report.streaks.biggestDay?.topTrack)),
    obsession: of(report.quirks.forgottenObsession),
    streak: of(playable[3], playable[5]),
    summary: of(playable[0]),
  };

  const used = new Set<string>();
  let prev: string | undefined;
  return ids.map((id) => {
    const c = wish[id];
    // A fresh song that fits the card; else one that fits even if heard before (never twice in a row,
    // except the finale reprising your #1); else any song not heard yet.
    const pick =
      c.find((t) => !used.has(t.previewUrl!)) ??
      c.find((t) => t.previewUrl !== prev || id === "summary") ??
      // An artist's card never borrows someone else's song; it keeps the last one playing instead
      (id === "artist" ? undefined : playable.find((t) => !used.has(t.previewUrl!)));
    const sound = toSound(pick);
    if (sound) {
      used.add(sound.previewUrl);
      prev = sound.previewUrl;
    }
    return sound;
  });
}
