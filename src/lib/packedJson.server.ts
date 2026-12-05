import { gunzipSync } from "node:zlib";

/** For a route handler: reads a body sent with packJson (gzipped or plain). */
export async function readPackedJson<T>(req: Request): Promise<T> {
  const bytes = Buffer.from(await req.arrayBuffer());
  // Gzip always starts 1f 8b, so look at the bytes rather than trust what came in front of them
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
  // Node's zlib, not DecompressionStream: on Vercel the stream version passed the bytes through untouched
  return JSON.parse((packed ? gunzipSync(bytes) : bytes).toString("utf8")) as T;
}
