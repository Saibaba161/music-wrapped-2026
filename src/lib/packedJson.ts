/**
 * A year of plays is a long, repetitive list, and the server only takes 4.5 MB per request.
 * Gzip shrinks it to around a tenth, so even a very heavy listener fits.
 */

export const PACKED_HEADER = "x-wrapped-packed";

/** For fetch(): the JSON, gzipped when the browser can do it. */
export async function packJson(data: unknown): Promise<{ body: BodyInit; headers: Record<string, string> }> {
  const text = JSON.stringify(data);
  if (typeof CompressionStream === "undefined") {
    return { body: text, headers: { "Content-Type": "application/json" } };
  }
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return {
    body: await new Response(stream).blob(),
    headers: { "Content-Type": "application/octet-stream", [PACKED_HEADER]: "gzip" },
  };
}
