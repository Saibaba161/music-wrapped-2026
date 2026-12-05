import { describe, expect, it } from "vitest";
import { packJson } from "../packedJson";
import { readPackedJson } from "../packedJson.server";

describe("packed JSON uploads", () => {
  it("a heavy listener's year fits well under the 4.5 MB request limit", async () => {
    const events = Array.from({ length: 25_000 }, (_, i) => ({
      platform: "apple-music",
      track: `Hukum - Thalaivar Alappara (From "Jailer") ${i % 800}`,
      artist: "Anirudh Ravichander",
      album: `Jailer (Original Motion Picture Soundtrack) ${i % 60}`,
      playedAt: new Date(Date.UTC(2026, 0, 1) + i * 1_100_000).toISOString(),
      msPlayed: 180_000 + (i % 40_000),
    }));
    const data = { bundles: [{ platform: "apple-music", events }], year: 2026 };
    const packed = await packJson(data);
    const size = packed.body instanceof Blob ? packed.body.size : String(packed.body).length;
    expect(size).toBeLessThan(1_500_000);

    const req = new Request("http://x/api", { method: "POST", headers: packed.headers, body: packed.body });
    expect(await readPackedJson(req)).toEqual(data);
  });

  it("still reads plain JSON", async () => {
    const req = new Request("http://x/api", { method: "POST", body: JSON.stringify({ demo: true }) });
    expect(await readPackedJson(req)).toEqual({ demo: true });
  });
});
