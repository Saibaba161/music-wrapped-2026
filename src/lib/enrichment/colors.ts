import sharp from "sharp";

export interface ExtractedPalette {
  primary: string;
  secondary: string;
  glow: string;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * Extracts a luminous dark-mode-safe primary & secondary accent palette
 * directly from an album cover image buffer using sharp.
 */
export async function extractPaletteFromBuffer(
  imageBuffer: Buffer
): Promise<ExtractedPalette | null> {
  try {
    const { data, info } = await sharp(imageBuffer)
      .resize(24, 24, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Bucket into 12 hue slices (30° each) weighted by vibrancy
    const buckets = Array.from({ length: 12 }, () => ({
      weight: 0,
      r: 0,
      g: 0,
      b: 0,
    }));

    const pixelCount = info.width * info.height;
    for (let i = 0; i < pixelCount; i++) {
      const r = data[i * 3];
      const g = data[i * 3 + 1];
      const b = data[i * 3 + 2];
      const [h, s, l] = rgbToHsl(r, g, b);

      // Skip near-black, near-white, and muddy gray pixels
      if (l < 0.14 || l > 0.88 || s < 0.18) continue;

      const idx = Math.floor(((h % 360) + 360) % 360 / 30) % 12;
      const lumScore = 1 - Math.abs(l - 0.52) * 1.4;
      const weight = s * s * Math.max(0.2, lumScore);

      buckets[idx].weight += weight;
      buckets[idx].r += r * weight;
      buckets[idx].g += g * weight;
      buckets[idx].b += b * weight;
    }

    const ranked = buckets
      .map((b, idx) => ({ ...b, idx }))
      .filter((b) => b.weight > 0.05)
      .sort((a, b) => b.weight - a.weight);

    if (ranked.length === 0) return null;

    // Ensure luminous dark-UI readability by clamping lightness into [0.50, 0.64]
    const polish = (bucket: { weight: number; r: number; g: number; b: number }) => {
      const avgR = bucket.r / bucket.weight;
      const avgG = bucket.g / bucket.weight;
      const avgB = bucket.b / bucket.weight;
      const [h, s, l] = rgbToHsl(avgR, avgG, avgB);
      const clampedS = Math.min(0.92, Math.max(0.55, s));
      const clampedL = Math.min(0.64, Math.max(0.52, l));
      return hslToRgb(h, clampedS, clampedL);
    };

    const [pR, pG, pB] = polish(ranked[0]);

    // Pick a distinct secondary bucket at least 2 hue steps (60°) away
    const secondBucket = ranked.find(
      (b) =>
        Math.min(
          Math.abs(b.idx - ranked[0].idx),
          12 - Math.abs(b.idx - ranked[0].idx)
        ) >= 2
    );

    let sR: number, sG: number, sB: number;
    if (secondBucket) {
      [sR, sG, sB] = polish(secondBucket);
    } else {
      const [h, s, l] = rgbToHsl(pR, pG, pB);
      [sR, sG, sB] = hslToRgb((h + 45) % 360, s, l);
    }

    return {
      primary: rgbToHex(pR, pG, pB),
      secondary: rgbToHex(sR, sG, sB),
      glow: `rgba(${pR}, ${pG}, ${pB}, 0.34)`,
    };
  } catch {
    return null;
  }
}

export async function extractPaletteFromImageUrl(
  url: string
): Promise<ExtractedPalette | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    return await extractPaletteFromBuffer(Buffer.from(arrayBuf));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
