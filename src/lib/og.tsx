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

/*
 * Telugu and Tamil. The preview renderer can't join letters in these scripts (conjuncts break
 * apart, vowel signs land on the wrong side), so text in them is drawn by sharp, which shapes
 * them properly, and placed in the preview as a picture.
 */
const SCRIPTS = [
  { test: /[ఀ-౿]/, display: ["noto-telugu-condensed-800", "Noto Sans Telugu Condensed ExtraBold"], text: ["noto-telugu-600", "Noto Sans Telugu SemiBold"] },
  { test: /[஀-௿]/, display: ["noto-tamil-condensed-800", "Noto Sans Tamil Condensed ExtraBold"], text: ["noto-tamil-600", "Noto Sans Tamil SemiBold"] },
] as const;

export type OgText = { text: string } | { src: string; width: number; height: number };

const escapeMarkup = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Plain text when the preview fonts can draw it. Telugu or Tamil comes back as a picture at about
 * `size` px, no wider than `maxWidth`. If the picture can't be made, returns null so the caller can
 * leave that text out rather than show it broken.
 */
export async function ogText(
  text: string,
  { size, color, style, maxWidth }: { size: number; color: string; style: "display" | "text"; maxWidth?: number }
): Promise<OgText | null> {
  const script = SCRIPTS.find((s) => s.test.test(text));
  if (!script) return { text };
  try {
    const sharp = (await import("sharp")).default;
    const [file, family] = script[style];
    // Drawn at twice the size so it stays sharp when the preview scales it
    const { data, info } = await sharp({
      text: {
        text: `<span foreground="${color}">${escapeMarkup(text)}</span>`,
        font: `${family} ${size * 2}`,
        fontfile: join(dir, `${file}.ttf`),
        rgba: true,
        dpi: 72,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    let width = info.width / 2;
    let height = info.height / 2;
    if (maxWidth && width > maxWidth) {
      height = (height * maxWidth) / width;
      width = maxWidth;
    }
    return { src: `data:image/png;base64,${data.toString("base64")}`, width: Math.round(width), height: Math.round(height) };
  } catch (err) {
    console.error("[og] couldn’t draw", style, "text:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Shows an `ogText` result: the text itself, or its picture. */
export function OgRun({ t, style }: { t: OgText; style?: React.CSSProperties }) {
  if ("text" in t) return <span style={style}>{t.text}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={t.src} width={t.width} height={t.height} alt="" />;
}

export const APP_DOTS = [
  { name: "Apple Music", color: "#fa2d48" },
  { name: "YouTube Music", color: "#ff0033" },
  { name: "Spotify", color: "#1ed760" },
  { name: "Last.fm", color: "#d51007" },
  { name: "JioSaavn", color: "#2bc5b4" },
];
