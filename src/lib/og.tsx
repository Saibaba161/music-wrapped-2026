import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Shared look for the link previews: the site's own fonts, colours and logo. */
export const INK = "#0d0d0f";
export const PAPER = "#f5f3ee";
export const LIME = "#d4ff3a";

const dir = join(process.cwd(), "src/app/og-fonts");
let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 600 | 800; style: "normal" }[]> | null = null;

/** Archivo condensed for headlines (as on the site), Geist for small text. Fixed instances: the renderer can't read variable fonts. */
export function ogFonts() {
  fonts ??= Promise.all([
    readFile(join(dir, "archivo-condensed-800.ttf")).then((data) => ({ name: "Display", data, weight: 800 as const, style: "normal" as const })),
    readFile(join(dir, "geist-500.ttf")).then((data) => ({ name: "Geist", data, weight: 500 as const, style: "normal" as const })),
    readFile(join(dir, "geist-600.ttf")).then((data) => ({ name: "Geist", data, weight: 600 as const, style: "normal" as const })),
    readFile(join(dir, "geist-mono-500.ttf")).then((data) => ({ name: "Mono", data, weight: 500 as const, style: "normal" as const })),
  ]);
  return fonts;
}

/** The record logo plus the word mark, as in the site header. */
export function Brand({ dark = false }: { dark?: boolean }) {
  const fg = dark ? PAPER : INK;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg width="44" height="44" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="15.5" fill={dark ? PAPER : INK} />
        <circle cx="16" cy="16" r="10.5" fill="none" stroke={dark ? INK : PAPER} strokeOpacity=".3" />
        <circle cx="16" cy="16" r="7" fill="none" stroke={dark ? INK : PAPER} strokeOpacity=".3" />
        <circle cx="16" cy="16" r="4" fill={LIME} />
      </svg>
      <div style={{ display: "flex", fontFamily: "Geist", fontWeight: 600, fontSize: 30, letterSpacing: -0.6, color: fg }}>
        wrapped<span style={{ opacity: 0.45 }}>’26</span>
      </div>
    </div>
  );
}

export const APP_DOTS = [
  { name: "Apple Music", color: "#fa2d48" },
  { name: "YouTube Music", color: "#ff0033" },
  { name: "Spotify", color: "#1ed760" },
  { name: "Last.fm", color: "#d51007" },
  { name: "JioSaavn", color: "#2bc5b4" },
];
