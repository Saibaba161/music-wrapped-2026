import type { CSSProperties } from "react";
import type { MusicPlatform } from "@/lib/types";
import type { AppId } from "@/lib/apps";
import { GLYPHS } from "./appGlyphs";

/** Maps the app picker ids onto the platforms the icons are drawn for. */
const APP_TO_PLATFORM: Record<AppId, MusicPlatform> = {
  apple: "apple_music",
  youtube: "youtube_music",
  spotify: "spotify",
  lastfm: "lastfm",
  // No history of its own, so it has no platform; it gets its own tile below
  jiosaavn: "local",
  other: "local",
};

export const PLATFORM_NAMES: Record<MusicPlatform, string> = {
  apple_music: "Apple Music",
  youtube_music: "YouTube Music",
  spotify: "Spotify",
  lastfm: "Last.fm",
  listenbrainz: "ListenBrainz",
  soundcloud: "SoundCloud",
  tidal: "TIDAL",
  deezer: "Deezer",
  local: "Music files",
};

/**
 * How each app's home-screen icon is built: tile colour, glyph colour, and how much of the tile the
 * glyph fills. Apple's glyph is already the full rounded square, so it fills the tile edge to edge.
 */
const TILE: Record<MusicPlatform, { bg: string; fg: string; scale: number }> = {
  apple_music: { bg: "#ffffff", fg: "#fa243c", scale: 1 },
  youtube_music: { bg: "#ffffff", fg: "#ff0033", scale: 0.78 },
  spotify: { bg: "#121212", fg: "#1ed760", scale: 0.76 },
  lastfm: { bg: "#d51007", fg: "#ffffff", scale: 0.7 },
  listenbrainz: { bg: "#353070", fg: "#eb743b", scale: 0.7 },
  soundcloud: { bg: "#ff5500", fg: "#ffffff", scale: 0.74 },
  tidal: { bg: "#000000", fg: "#ffffff", scale: 0.62 },
  deezer: { bg: "#000000", fg: "#a238ff", scale: 0.72 },
  local: { bg: "#0d0d0f", fg: "#d4ff3a", scale: 0.6 },
};

// A plain eighth-note pair for "music files" (24×24).
const NOTE = "M9 18.5a3 3 0 1 1-2-2.83V5.2l12-2.4v12.7a3 3 0 1 1-2-2.83V6.03l-8 1.6v10.87Z";

export function AppIcon({
  platform,
  app,
  size = 20,
  className = "",
  title,
}: {
  platform?: MusicPlatform;
  app?: AppId;
  /** px number, or any CSS length (e.g. "4cqw" inside cards) */
  size?: number | string;
  className?: string;
  title?: string;
}) {
  const p: MusicPlatform = platform ?? (app ? APP_TO_PLATFORM[app] : "local");
  const t = app === "jiosaavn" ? { bg: "#2bc5b4", fg: "#ffffff", scale: 0.6 } : TILE[p] ?? TILE.local;
  const dim = typeof size === "number" ? `${size}px` : size;
  const style: CSSProperties = {
    width: dim,
    height: dim,
    background: t.bg,
    borderRadius: "23%",
    boxShadow: t.bg === "#ffffff" ? "inset 0 0 0 1px rgba(13,13,15,.12)" : undefined,
  };
  const inset = ((1 - t.scale) / 2) * 24;
  const view = `${-inset / t.scale} ${-inset / t.scale} ${24 / t.scale} ${24 / t.scale}`;

  return (
    <span
      role="img"
      aria-label={title ?? (app === "jiosaavn" ? "JioSaavn" : PLATFORM_NAMES[p])}
      title={title ?? (app === "jiosaavn" ? "JioSaavn" : PLATFORM_NAMES[p])}
      className={`inline-flex shrink-0 overflow-hidden align-middle ${className}`}
      style={style}
    >
      {p === "listenbrainz" ? (
        <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden>
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontWeight="900"
            fontSize="11"
            fill={t.fg}
          >
            LB
          </text>
        </svg>
      ) : (
        <svg viewBox={view} width="100%" height="100%" aria-hidden>
          <path d={p === "local" ? NOTE : GLYPHS[p as keyof typeof GLYPHS]} fill={t.fg} />
        </svg>
      )}
    </span>
  );
}

/** Small overlapping stack, e.g. for "Tidal, Deezer, SoundCloud". */
export function AppIconStack({ platforms, size = 20 }: { platforms: MusicPlatform[]; size?: number }) {
  return (
    <span className="inline-flex items-center">
      {platforms.map((p, i) => (
        <span
          key={p}
          className="inline-flex rounded-[25%] ring-2 ring-paper"
          style={{
            marginLeft: i ? -size * 0.3 : 0,
            zIndex: platforms.length - i,
          }}
        >
          <AppIcon platform={p} size={size} />
        </span>
      ))}
    </span>
  );
}
