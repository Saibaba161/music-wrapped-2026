import { generateAppleDeveloperToken, getAppleConfigStatus } from "../connectors/appleMusicKit";

/**
 * Apple Music catalog search with our MusicKit developer token. Unlike the public iTunes Search API
 * (about 20 calls a minute per IP, which a single Wrapped can use up), this is meant for apps, so
 * artwork and previews come back for every song instead of going blank halfway down the list.
 */

export interface CatalogHit {
  name: string;
  artistName: string;
  albumName?: string;
  artworkUrl?: string;
  previewUrl?: string;
  genre?: string;
}

interface CatalogResource {
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    artwork?: { url?: string };
    previews?: { url?: string }[];
    genreNames?: string[];
  };
}

type Kind = "songs" | "albums" | "artists";

export const catalogAvailable = () => getAppleConfigStatus().configured;

export const artworkFromTemplate = (tpl: string | undefined, size = 600) =>
  tpl ? tpl.replace("{w}", String(size)).replace("{h}", String(size)).replace("{c}", "bb").replace("{f}", "jpg") : undefined;

export async function catalogSearch(term: string, kind: Kind, storefront = "us"): Promise<CatalogHit[]> {
  if (!catalogAvailable() || !term.trim()) return [];
  let token: string;
  try {
    token = await generateAppleDeveloperToken();
  } catch {
    return [];
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.music.apple.com/v1/catalog/${storefront}/search?term=${encodeURIComponent(term)}&types=${kind}&limit=10`,
      { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store" }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Partial<Record<Kind, { data?: CatalogResource[] }>> };
    return (json.results?.[kind]?.data ?? [])
      .filter((d) => d.attributes?.name)
      .map((d) => ({
        name: d.attributes!.name!,
        artistName: d.attributes!.artistName ?? (kind === "artists" ? d.attributes!.name! : ""),
        albumName: d.attributes!.albumName,
        artworkUrl: artworkFromTemplate(d.attributes!.artwork?.url),
        previewUrl: d.attributes!.previews?.[0]?.url,
        genre: d.attributes!.genreNames?.find((g) => g !== "Music"),
      }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
