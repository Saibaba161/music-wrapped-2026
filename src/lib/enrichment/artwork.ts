import { getCachedArtwork, setCachedArtwork, type ArtworkCacheEntry } from "../db";
import type { WrappedReport } from "../types";
import { pickPalette } from "../analytics/engine";
import { extractPaletteFromImageUrl } from "./colors";

interface ItunesResult {
  artworkUrl100?: string;
  previewUrl?: string;
  collectionName?: string;
  primaryGenreName?: string;
  artistName?: string;
  trackName?: string;
}

const norm = (v?: string) =>
  (v ?? "").toLowerCase().normalize("NFKD").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9]+/g, "");

const KNOCKOFF = /tribute|karaoke|lullab|made famous|in the style|instrumental|piano version|cover version|8-bit|string quartet|vitamin string|rockabye/i;

/** iTunes ranks tribute and karaoke albums highly; score results so the real release wins. */
function pickBestItunes(
  results: ItunesResult[] | undefined,
  artist: string,
  title: string,
  kind: "song" | "album"
): ItunesResult | undefined {
  if (!results?.length) return undefined;
  const a = norm(artist);
  const t = norm(title);
  let best: ItunesResult | undefined;
  let bestScore = -Infinity;
  results.forEach((r, i) => {
    const name = kind === "song" ? r.trackName : r.collectionName;
    let score = -i * 0.1;
    const ra = norm(r.artistName);
    if (ra === a) score += 4;
    else if (ra.includes(a) || a.includes(ra)) score += 1.5;
    const rn = norm(name);
    if (rn === t) score += 3;
    else if (rn.includes(t)) score += 1;
    if (KNOCKOFF.test(`${r.collectionName ?? ""} ${r.artistName ?? ""} ${r.trackName ?? ""}`)) score -= 8;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  });
  return best;
}

function upscaleItunesArtwork(url?: string): string | null {
  if (!url) return null;
  return url.replace("100x100bb", "600x600bb");
}

async function fetchWithTimeout(url: string, ms = 3500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "MusicWrapped2026/1.0" },
    });
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupTrackMetadata(
  artist: string,
  track: string
): Promise<ArtworkCacheEntry> {
  const cacheKey = `track2::${artist.toLowerCase().trim()}::${track.toLowerCase().trim()}`;
  const cached = getCachedArtwork(cacheKey);
  // Refresh cache if older record lacked previewUrl
  if (cached && cached.previewUrl) return cached;

  const query = encodeURIComponent(`${artist} ${track}`);
  const res = await fetchWithTimeout(
    `https://itunes.apple.com/search?term=${query}&media=music&entity=song&limit=15`
  );

  let entry: ArtworkCacheEntry = cached ?? {
    artworkUrl: null,
    previewUrl: null,
    albumName: null,
    genre: null,
    accentColor: pickPalette(artist + track).primary,
  };

  if (res) {
    try {
      const json = (await res.json()) as { results?: ItunesResult[] };
      const hit = pickBestItunes(json.results, artist, track, "song");
      if (hit) {
        entry = {
          artworkUrl: upscaleItunesArtwork(hit.artworkUrl100) ?? entry.artworkUrl,
          previewUrl: hit.previewUrl ?? entry.previewUrl,
          albumName: hit.collectionName ?? entry.albumName,
          genre: hit.primaryGenreName ?? entry.genre,
          accentColor: pickPalette(artist + (hit.collectionName || track)).primary,
        };
      }
    } catch {
      // Keep default
    }
  }

  setCachedArtwork(cacheKey, entry);
  return entry;
}

async function lookupAlbumMetadata(
  artist: string,
  album: string
): Promise<ArtworkCacheEntry> {
  const cacheKey = `album2::${artist.toLowerCase().trim()}::${album.toLowerCase().trim()}`;
  const cached = getCachedArtwork(cacheKey);
  if (cached && cached.artworkUrl) return cached;

  const query = encodeURIComponent(`${artist} ${album}`);
  const res = await fetchWithTimeout(
    `https://itunes.apple.com/search?term=${query}&media=music&entity=album&limit=15`
  );

  let entry: ArtworkCacheEntry = cached ?? {
    artworkUrl: null,
    previewUrl: null,
    albumName: album,
    genre: null,
    accentColor: pickPalette(artist + album).primary,
  };

  if (res) {
    try {
      const json = (await res.json()) as { results?: ItunesResult[] };
      const hit = pickBestItunes(json.results, artist, album, "album");
      if (hit) {
        entry = {
          artworkUrl: upscaleItunesArtwork(hit.artworkUrl100) ?? entry.artworkUrl,
          previewUrl: entry.previewUrl,
          albumName: hit.collectionName ?? album,
          genre: hit.primaryGenreName ?? entry.genre,
          accentColor: pickPalette(artist + album).primary,
        };
      }
    } catch {
      // Ignore
    }
  }

  setCachedArtwork(cacheKey, entry);
  return entry;
}

async function lookupArtistPortrait(artist: string): Promise<ArtworkCacheEntry> {
  const cacheKey = `artist2::${artist.toLowerCase().trim()}`;
  const cached = getCachedArtwork(cacheKey);
  if (cached && cached.artworkUrl && cached.previewUrl) return cached;

  let entry: ArtworkCacheEntry = cached ?? {
    artworkUrl: null,
    previewUrl: null,
    albumName: null,
    genre: null,
    accentColor: pickPalette(artist).primary,
  };

  // Deezer public API returns crisp artist portraits without an API key
  if (!entry.artworkUrl) {
    const dzRes = await fetchWithTimeout(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=10`
    );
    if (dzRes) {
      try {
        const json = (await dzRes.json()) as {
          data?: { name?: string; nb_fan?: number; picture_big?: string; picture_xl?: string }[];
        };
        const target = norm(artist);
        const candidates = (json.data ?? []).filter((d) => d.picture_xl || d.picture_big);
        // Exact name match with the most fans beats Deezer's relevance order,
        // which often surfaces tribute acts ("Frank Ocean (IT)") first.
        const exact = candidates
          .filter((d) => norm(d.name) === target)
          .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0));
        const best =
          exact[0] ??
          candidates
            .filter((d) => norm(d.name).startsWith(target))
            .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
        const pic = best?.picture_xl || best?.picture_big;
        if (pic && !/\/artist\/\/|\/images\/artist\/\//.test(pic)) {
          entry.artworkUrl = pic;
        }
      } catch {
        // Fall through to iTunes
      }
    }
  }

  // Grab top song preview + genre + album art fallback from iTunes Search
  const itRes = await fetchWithTimeout(
    `https://itunes.apple.com/search?term=${encodeURIComponent(
      artist
    )}&media=music&entity=song&limit=15`
  );
  if (itRes) {
    try {
      const json = (await itRes.json()) as { results?: ItunesResult[] };
      const hit = pickBestItunes(json.results, artist, "", "song");
      if (hit) {
        if (!entry.artworkUrl) {
          entry.artworkUrl = upscaleItunesArtwork(hit.artworkUrl100);
        }
        if (!entry.previewUrl && hit.previewUrl) {
          entry.previewUrl = hit.previewUrl;
        }
        if (!entry.genre && hit.primaryGenreName) {
          entry.genre = hit.primaryGenreName;
        }
      }
    } catch {
      // Ignore
    }
  }

  setCachedArtwork(cacheKey, entry);
  return entry;
}

/**
 * Enriches top tracks, artists, albums, and special quirk highlights with:
 * - Real high-res Apple Music / Deezer cover art
 * - Real 30-second AAC audio preview URLs (iTunes Search API)
 * - True dominant vibrant color palette extracted directly from the #1 album cover
 */
export async function enrichWrappedReport(
  report: WrappedReport
): Promise<WrappedReport> {
  const cloned: WrappedReport = structuredClone(report);

  await Promise.all([
    Promise.all(
      cloned.topTracks.map(async (t) => {
        if (t.artworkUrl && t.previewUrl && t.genre && t.album) return;
        const meta = await lookupTrackMetadata(t.artist, t.track);
        if (!t.artworkUrl && meta.artworkUrl) t.artworkUrl = meta.artworkUrl;
        if (!t.previewUrl && meta.previewUrl) t.previewUrl = meta.previewUrl;
        if (!t.album && meta.albumName) t.album = meta.albumName;
        if (!t.genre && meta.genre) t.genre = meta.genre;
        t.accentColor = meta.accentColor ?? undefined;
      })
    ),
    Promise.all(
      cloned.topArtists.map(async (a) => {
        if (a.artworkUrl && a.previewUrl && a.genre) return;
        const meta = await lookupArtistPortrait(a.artist);
        if (!a.artworkUrl && meta.artworkUrl) a.artworkUrl = meta.artworkUrl;
        if (!a.previewUrl && meta.previewUrl) a.previewUrl = meta.previewUrl;
        if (!a.genre && meta.genre) a.genre = meta.genre;
        a.accentColor = meta.accentColor ?? undefined;
      })
    ),
    Promise.all(
      cloned.topAlbums.map(async (alb) => {
        if (alb.artworkUrl) return;
        const meta = await lookupAlbumMetadata(alb.artist, alb.album);
        if (meta.artworkUrl) alb.artworkUrl = meta.artworkUrl;
        alb.accentColor = meta.accentColor ?? undefined;
      })
    ),
  ]);

  // Match artist previewUrl with their top enriched track if available
  const trackByArtist = new Map<string, string>();
  for (const t of cloned.topTracks) {
    if (t.previewUrl && !trackByArtist.has(t.artist)) {
      trackByArtist.set(t.artist, t.previewUrl);
    }
  }
  for (const a of cloned.topArtists) {
    if (trackByArtist.has(a.artist)) {
      a.previewUrl = trackByArtist.get(a.artist);
    }
  }

  // Enrich special quirk tracks
  if (cloned.quirks.forgottenObsession) {
    const meta = await lookupTrackMetadata(
      cloned.quirks.forgottenObsession.artist,
      cloned.quirks.forgottenObsession.track
    );
    if (!cloned.quirks.forgottenObsession.artworkUrl && meta.artworkUrl) {
      cloned.quirks.forgottenObsession.artworkUrl = meta.artworkUrl;
    }
    if (!cloned.quirks.forgottenObsession.previewUrl && meta.previewUrl) {
      cloned.quirks.forgottenObsession.previewUrl = meta.previewUrl;
    }
  }

  if (cloned.quirks.lateNightAnthem) {
    const meta = await lookupTrackMetadata(
      cloned.quirks.lateNightAnthem.artist,
      cloned.quirks.lateNightAnthem.track
    );
    if (!cloned.quirks.lateNightAnthem.artworkUrl && meta.artworkUrl) {
      cloned.quirks.lateNightAnthem.artworkUrl = meta.artworkUrl;
    }
    if (!cloned.quirks.lateNightAnthem.previewUrl && meta.previewUrl) {
      cloned.quirks.lateNightAnthem.previewUrl = meta.previewUrl;
    }
  }

  // Backfill monthly era artwork & previews from top artists/tracks
  const artistArtMap = new Map(
    cloned.topArtists.filter((a) => a.artworkUrl).map((a) => [a.artist, a.artworkUrl!])
  );
  const artistPreviewMap = new Map(
    cloned.topArtists.filter((a) => a.previewUrl).map((a) => [a.artist, a.previewUrl!])
  );
  for (const era of cloned.monthlyEras) {
    if (!era.artworkUrl && era.topArtist && artistArtMap.has(era.topArtist)) {
      era.artworkUrl = artistArtMap.get(era.topArtist);
    }
    if (!era.previewUrl && era.topArtist && artistPreviewMap.has(era.topArtist)) {
      era.previewUrl = artistPreviewMap.get(era.topArtist);
    }
  }

  // Backfill genres if input sources (like YT Takeout) lacked genre tags
  if (cloned.topGenres.length === 0) {
    const counts = new Map<string, number>();
    for (const t of cloned.topTracks) {
      if (t.genre) counts.set(t.genre, (counts.get(t.genre) ?? 0) + t.plays);
    }
    for (const a of cloned.topArtists) {
      if (a.genre) counts.set(a.genre, (counts.get(a.genre) ?? 0) + a.plays);
    }
    const total = Array.from(counts.values()).reduce((s, v) => s + v, 0);
    cloned.topGenres = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, plays]) => ({
        name,
        plays,
        share: total > 0 ? Math.round((plays / total) * 100) : 0,
      }));
  }

  // Extract REAL dominant vibrant color palette from #1 cover art!
  const heroArtUrl =
    cloned.topTracks[0]?.artworkUrl ||
    cloned.topAlbums[0]?.artworkUrl ||
    cloned.topArtists[0]?.artworkUrl;
  if (heroArtUrl) {
    const extracted = await extractPaletteFromImageUrl(heroArtUrl);
    if (extracted) {
      cloned.accentPalette = extracted;
    }
  }

  return cloned;
}
