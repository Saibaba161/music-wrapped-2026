import type { WrappedReport } from "./types";

const STORAGE_PREFIX = "mw26:report:";

export function saveReportLocally(slug: string, report: WrappedReport): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${slug}`,
      JSON.stringify({ ...report, slug })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadReportLocally(slug: string): WrappedReport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${slug}`);
    if (!raw) return null;
    return JSON.parse(raw) as WrappedReport;
  } catch {
    return null;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Compresses a WrappedReport into a URL-safe deflated token using browser CompressionStream
 * so shared links work permanently across any serverless instance without an external DB.
 */
export async function encodeReportToToken(report: WrappedReport): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    // Strip verbose source metadata to keep URL compact
    const compact: WrappedReport = {
      ...report,
      topArtists: report.topArtists.slice(0, 8),
      topTracks: report.topTracks.slice(0, 8),
      topAlbums: report.topAlbums.slice(0, 6),
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(compact));
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    writer.write(jsonBytes);
    writer.close();
    const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    return bytesToBase64Url(compressed);
  } catch {
    return null;
  }
}

export async function decodeReportFromToken(token: string): Promise<WrappedReport | null> {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const bytes = base64UrlToBytes(token);
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(bytes as unknown as BufferSource);
    writer.close();
    const text = await new Response(ds.readable).text();
    const parsed = JSON.parse(text) as WrappedReport;
    if (!parsed?.headline || !parsed?.platforms) return null;
    return parsed;
  } catch {
    return null;
  }
}
