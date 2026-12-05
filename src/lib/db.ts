import { Redis } from "@upstash/redis";
import type { WrappedReport } from "./types";

/**
 * Wrapped links and the artwork cache live in Upstash Redis, so a link made on one server opens on every other.
 * Without Redis settings (tests, a fresh checkout) everything stays in memory for the life of the process.
 */

interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
  incr(key: string): Promise<number>;
  del(...keys: string[]): Promise<void>;
  addRecent(slug: string, at: number): Promise<void>;
  recent(limit: number): Promise<string[]>;
  removeRecent(slug: string): Promise<void>;
}

const ARTWORK_TTL = 60 * 60 * 24 * 30;

// Local runs share the database with production, so keep their links out of production's way
const NS = process.env.VERCEL_ENV === "production" ? "" : `${process.env.VERCEL_ENV || "local"}:`;
const k = {
  report: (slug: string) => `${NS}wrapped:${slug}`,
  views: (slug: string) => `${NS}views:${slug}`,
  recent: `${NS}recent`,
  art: (key: string) => `${NS}art:${key}`,
};

function redisStore(redis: Redis): Store {
  return {
    async get<T>(key: string) {
      return (await redis.get<T>(key)) ?? null;
    },
    async set(key, value, ttl) {
      if (ttl) await redis.set(key, value, { ex: ttl });
      else await redis.set(key, value);
    },
    incr: (key) => redis.incr(key),
    async del(...keys) {
      if (keys.length) await redis.del(...keys);
    },
    async addRecent(slug, at) {
      await redis.zadd(k.recent, { score: at, member: slug });
    },
    async recent(limit) {
      return redis.zrange<string[]>(k.recent, 0, limit - 1, { rev: true });
    },
    async removeRecent(slug) {
      await redis.zrem(k.recent, slug);
    },
  };
}

function memoryStore(): Store {
  const map = new Map<string, { value: unknown; until?: number }>();
  const recent = new Map<string, number>();
  const live = (key: string) => {
    const e = map.get(key);
    if (e?.until && e.until < Date.now()) map.delete(key);
    return map.get(key);
  };
  return {
    async get<T>(key: string) {
      return (structuredClone(live(key)?.value) as T) ?? null;
    },
    async set(key, value, ttl) {
      map.set(key, { value: structuredClone(value), until: ttl ? Date.now() + ttl * 1000 : undefined });
    },
    async incr(key) {
      const n = Number(live(key)?.value ?? 0) + 1;
      map.set(key, { value: n });
      return n;
    },
    async del(...keys) {
      keys.forEach((key) => map.delete(key));
    },
    async addRecent(slug, at) {
      recent.set(slug, at);
    },
    async recent(limit) {
      return [...recent].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([s]) => s);
    },
    async removeRecent(slug) {
      recent.delete(slug);
    },
  };
}

let store: Store | null = null;
function db(): Store {
  if (store) return store;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    // Many artwork lookups fire at once; batch them into one request
    store = redisStore(new Redis({ url, token, enableAutoPipelining: true }));
  } else {
    if (process.env.VERCEL) console.error("[db] no Redis settings; Wrapped links will not survive this server");
    store = memoryStore();
  }
  return store;
}

/* ------------------------------ Wrapped links ------------------------------ */

export async function saveWrappedReport(slug: string, report: WrappedReport): Promise<void> {
  const withSlug: WrappedReport = { ...report, slug, createdAt: report.createdAt || new Date().toISOString() };
  await db().set(k.report(slug), withSlug);
  // Sample Wrappeds aren't anyone's, so they stay off the recent list
  if (!withSlug.demoVersion) await db().addRecent(slug, Date.parse(withSlug.createdAt) || Date.now());
}

/** Loads a Wrapped. Pass countView when a person is opening it, so the view count goes up once. */
export async function getWrappedReport(
  slug: string,
  { countView = false }: { countView?: boolean } = {}
): Promise<{ report: WrappedReport; views: number } | null> {
  const report = await db().get<WrappedReport>(k.report(slug));
  if (!report) return null;
  const views = countView ? await db().incr(k.views(slug)) : Number((await db().get<number>(k.views(slug))) ?? 0);
  return { report, views: Math.max(1, views) };
}

export async function deleteWrappedReport(slug: string): Promise<void> {
  await db().del(k.report(slug), k.views(slug));
  await db().removeRecent(slug);
}

export async function listRecentReports(limit = 6): Promise<
  {
    slug: string;
    displayName: string;
    year: number;
    createdAt: string;
    views: number;
    topArtist?: string;
    totalMinutes?: number;
    platforms: string[];
  }[]
> {
  const slugs = await db().recent(limit);
  const found = await Promise.all(slugs.map(async (slug) => ({ slug, f: await getWrappedReport(slug) })));
  return found.flatMap(({ slug, f }) =>
    f
      ? [
          {
            slug,
            displayName: f.report.displayName,
            year: f.report.year,
            createdAt: f.report.createdAt,
            views: f.views,
            topArtist: f.report.topArtists[0]?.artist,
            totalMinutes: f.report.headline.totalMinutes,
            platforms: f.report.platforms.map((p) => p.name),
          },
        ]
      : []
  );
}

/* ------------------------------ Artwork cache ------------------------------ */

export interface ArtworkCacheEntry {
  artworkUrl: string | null;
  previewUrl: string | null;
  albumName: string | null;
  genre: string | null;
  accentColor: string | null;
}

export async function getCachedArtwork(cacheKey: string): Promise<ArtworkCacheEntry | null> {
  try {
    return await db().get<ArtworkCacheEntry>(k.art(cacheKey));
  } catch (err) {
    // A cache miss only costs a slower lookup, so never fail a Wrapped over it
    console.error("[db] artwork read failed", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function setCachedArtwork(cacheKey: string, entry: ArtworkCacheEntry): Promise<void> {
  try {
    await db().set(k.art(cacheKey), entry, ARTWORK_TTL);
  } catch (err) {
    console.error("[db] artwork write failed", err instanceof Error ? err.message : err);
  }
}
