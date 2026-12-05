import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { exportPKCS8, generateKeyPair } from "jose";
import { fetchAppleMusicKitBundle } from "../connectors/appleMusicKit";
import { buildWrappedReport } from "../analytics/engine";
import { getCardIds } from "../../components/cards/StoryCards";

// Real Replay song entries are bare references; names come from the catalog
const song = (i: number) => ({
  id: `sps-${i}`,
  type: "song-period-summaries",
  relationships: { song: { data: [{ id: `s${i}`, type: "songs", href: `/v1/catalog/in/songs/s${i}` }] } },
});
const catalogSong = (id: string) => {
  const i = Number(id.slice(1));
  return {
    id,
    type: "songs",
    attributes: {
      name: `Song ${i}`,
      artistName: i % 3 === 0 ? "Sai Abhyankkar" : `Artist ${i}`,
      albumName: `Album ${i % 5}`,
      genreNames: ["Tamil", "Music"],
      artwork: { url: `https://img/${i}/{w}x{h}bb.jpg` },
    },
  };
};
const artist = (i: number) => ({
  id: `aps-${i}`,
  type: "artist-period-summaries",
  relationships: { artist: { data: [{ id: `a${i}`, type: "artists", attributes: { name: i === 0 ? "Sai Abhyankkar" : `Artist ${i}` } }] } },
});
const album = (i: number) => ({
  id: `alps-${i}`,
  type: "album-period-summaries",
  relationships: {
    album: { data: [{ id: `al${i}`, type: "albums", attributes: { name: `Album ${i}`, artistName: `Artist ${i}`, artwork: { url: `https://img/al${i}/{w}x{h}bb.jpg` } } }] },
  },
});

describe("Apple sign-in (Replay)", () => {
  const realFetch = globalThis.fetch;
  beforeAll(async () => {
    const { privateKey } = await generateKeyPair("ES256", { extractable: true });
    process.env.APPLE_PRIVATE_KEY = await exportPKCS8(privateKey);
    process.env.APPLE_TEAM_ID = "TEAM";
    process.env.APPLE_KEY_ID = "KEY";
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (u.includes("/v1/catalog/in/songs?ids=")) {
        const ids = u.split("ids=")[1].split(",");
        return json({ data: ids.map(catalogSong) });
      }
      if (u.includes("/v1/me/music-summaries/top-songs-page2")) return json({ data: Array.from({ length: 10 }, (_, i) => song(i + 10)) });
      if (u.includes("/v1/me/music-summaries"))
        return json({
          data: [
            {
              id: "2026",
              type: "music-summaries",
              attributes: { period: "year", year: 2026 },
              views: {
                "top-songs": { data: Array.from({ length: 10 }, (_, i) => song(i)), next: "/v1/me/music-summaries/top-songs-page2" },
                "top-artists": { data: Array.from({ length: 6 }, (_, i) => artist(i)) },
                "top-albums": { data: Array.from({ length: 5 }, (_, i) => album(i)) },
              },
            },
          ],
        });
      if (u.includes("/recent/played/tracks"))
        return json({ data: [{ id: "r1", type: "songs", attributes: { name: "Recent", artistName: "Someone", durationInMillis: 200000 } }] });
      return json({ data: [] });
    }) as typeof fetch;
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  it("reads songs, artists and albums out of Replay's period summaries, across pages", async () => {
    const b = await fetchAppleMusicKitBundle("user-token");
    expect(b.summary?.topSongs).toHaveLength(20);
    expect(b.summary?.topSongs[0]).toMatchObject({ name: "Song 0", artist: "Sai Abhyankkar", genre: "Tamil" });
    expect(b.summary?.topSongs[0].artworkUrl).toBe("https://img/0/600x600bb.jpg");
    expect(b.summary?.topArtists[0].name).toBe("Sai Abhyankkar");
    expect(b.summary?.topAlbums).toHaveLength(5);
  });

  it("builds a rankings-only Wrapped without made-up minutes cards", async () => {
    const b = await fetchAppleMusicKitBundle("user-token");
    const r = buildWrappedReport([b], { displayName: "Giri", year: 2026 });
    expect(r.dataGranularity).toBe("summary");
    expect(r.topTracks[0].track).toBe("Song 0");
    expect(r.topArtists[0].artist).toBe("Sai Abhyankkar");
    const ids = getCardIds(r);
    expect(ids).not.toContain("minutes");
    expect(ids).toEqual(expect.arrayContaining(["cover", "artist", "songs", "artists", "albums", "summary"]));
  });
});
