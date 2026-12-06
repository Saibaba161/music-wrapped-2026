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
  /** Counts up and expires the counter after ttlSeconds from its first use. */
  count(key: string, ttlSeconds: number): Promise<number>;
  del(...keys: string[]): Promise<void>;
  addRecent(slug: string, at: number): Promise<void>;
  recent(limit: number): Promise<string[]>;
  removeRecent(slug: string): Promise<void>;
  /** Sets only if the key is free; true when it was set. */
  claim(key: string, ttlSeconds: number): Promise<boolean>;
  zadd(key: string, score: number, member: string): Promise<void>;
  /** Members scored at or below `max`, lowest first. */
  zdue(key: string, max: number, limit: number): Promise<string[]>;
  zrem(key: string, member: string): Promise<void>;
  sadd(key: string, member: string): Promise<void>;
  srem(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
}

const ARTWORK_TTL = 60 * 60 * 24 * 30;

// Local runs share the database with production, so keep their links out of production's way
const NS = process.env.VERCEL_ENV === "production" ? "" : `${process.env.VERCEL_ENV || "local"}:`;
const k = {
  report: (slug: string) => `${NS}wrapped:${slug}`,
  views: (slug: string) => `${NS}views:${slug}`,
  recent: `${NS}recent`,
  art: (key: string) => `${NS}art:${key}`,
  owner: (slug: string) => `${NS}owner:${slug}`,
  sources: (slug: string) => `${NS}src:${slug}`,
  reminder: (id: string) => `${NS}rem:${id}`,
  remindersDue: `${NS}rem:due`,
  remindersFor: (slug: string) => `${NS}rem:slug:${slug}`,
  lock: (id: string) => `${NS}lock:${id}`,
  nextYear: `${NS}list:next-year`,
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
    async count(key, ttl) {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, ttl);
      return n;
    },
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
    async claim(key, ttl) {
      return (await redis.set(key, 1, { nx: true, ex: ttl })) === "OK";
    },
    async zadd(key, score, member) {
      await redis.zadd(key, { score, member });
    },
    async zdue(key, max, limit) {
      return redis.zrange<string[]>(key, 0, max, { byScore: true, offset: 0, count: limit });
    },
    async zrem(key, member) {
      await redis.zrem(key, member);
    },
    async sadd(key, member) {
      await redis.sadd(key, member);
    },
    async srem(key, member) {
      await redis.srem(key, member);
    },
    async smembers(key) {
      return redis.smembers(key);
    },
  };
}

function memoryStore(): Store {
  const map = new Map<string, { value: unknown; until?: number }>();
  const recent = new Map<string, number>();
  const zsets = new Map<string, Map<string, number>>();
  const sets = new Map<string, Set<string>>();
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
    async count(key, ttl) {
      const e = live(key);
      const n = Number(e?.value ?? 0) + 1;
      map.set(key, { value: n, until: e?.until ?? Date.now() + ttl * 1000 });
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
    async claim(key, ttl) {
      if (live(key)) return false;
      map.set(key, { value: 1, until: Date.now() + ttl * 1000 });
      return true;
    },
    async zadd(key, score, member) {
      zsets.set(key, (zsets.get(key) ?? new Map()).set(member, score));
    },
    async zdue(key, max, limit) {
      return [...(zsets.get(key) ?? [])]
        .filter(([, score]) => score <= max)
        .sort((a, b) => a[1] - b[1])
        .slice(0, limit)
        .map(([m]) => m);
    },
    async zrem(key, member) {
      zsets.get(key)?.delete(member);
    },
    async sadd(key, member) {
      sets.set(key, (sets.get(key) ?? new Set()).add(member));
    },
    async srem(key, member) {
      sets.get(key)?.delete(member);
    },
    async smembers(key) {
      return [...(sets.get(key) ?? [])];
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

/* ------------------------------ Owners ------------------------------ */
// Whoever made a Wrapped holds a secret token (in their browser, and in their reminder emails).
// Only its hash is stored, so a database read can't be turned into edit rights.

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Buffer.from(buf).toString("hex");
}

export async function setWrappedOwner(slug: string, token: string): Promise<void> {
  await db().set(k.owner(slug), await sha256(token));
}

export async function isWrappedOwner(slug: string, token?: string | null): Promise<boolean> {
  if (!token) return false;
  const stored = await db().get<string>(k.owner(slug));
  return Boolean(stored) && stored === (await sha256(token));
}

export async function wrappedExists(slug: string): Promise<boolean> {
  return Boolean(await db().get(k.report(slug)));
}

/* ------------------------------ Sources kept for finishing later ------------------------------ */
// Sign-in and username sources came from our own server, so keeping them doesn't break
// "your file never leaves your phone". They let a Wrapped be finished later without signing in again.

const SOURCES_TTL = 60 * 60 * 24 * 60;

export async function keepSources(slug: string, packed: string): Promise<void> {
  await db().set(k.sources(slug), packed, SOURCES_TTL);
}

export async function keptSources(slug: string): Promise<string | null> {
  return db().get<string>(k.sources(slug));
}

/* ------------------------------ Reminders ------------------------------ */

export interface Reminder {
  id: string;
  /** For the links in the email: stop, and mark finished */
  token: string;
  email: string;
  app: string;
  appName: string;
  method: string;
  /** The Wrapped this file will finish, and its owner token for the email's link */
  slug?: string;
  ownerToken?: string;
  createdAt: number;
  sendAt: number[];
  sent: number;
  nextYear: boolean;
  doneAt?: number;
  stoppedAt?: number;
}

const REMINDER_TTL = 60 * 60 * 24 * 45;
// Next year's list lives until next December, and so must its "take me off" link
const NEXT_YEAR_TTL = 60 * 60 * 24 * 400;

export async function saveReminder(r: Reminder): Promise<void> {
  await db().set(k.reminder(r.id), r, r.nextYear ? NEXT_YEAR_TTL : REMINDER_TTL);
  const next = r.doneAt || r.stoppedAt ? undefined : r.sendAt[r.sent];
  if (next) await db().zadd(k.remindersDue, next, r.id);
  else await db().zrem(k.remindersDue, r.id);
  if (r.slug) await db().sadd(k.remindersFor(r.slug), r.id);
}

export async function getReminder(id: string): Promise<Reminder | null> {
  return db().get<Reminder>(k.reminder(id));
}

export async function dueReminderIds(now: number, limit = 50): Promise<string[]> {
  return db().zdue(k.remindersDue, now, limit);
}

export async function reminderIdsFor(slug: string): Promise<string[]> {
  return db().smembers(k.remindersFor(slug));
}

/** One sender per reminder at a time, so a repeated run can't send the same email twice. */
export async function claimReminder(id: string, attempt: string): Promise<boolean> {
  return db().claim(k.lock(`${id}:${attempt}`), 60 * 60 * 2);
}

export async function addToNextYear(email: string): Promise<void> {
  await db().sadd(k.nextYear, email.toLowerCase());
}

export async function removeFromNextYear(email: string): Promise<void> {
  await db().srem(k.nextYear, email.toLowerCase());
}

/** True while `key` has been used fewer than `max` times in the last `windowSeconds`. */
export async function underLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    return (await db().count(`${NS}rl:${key}`, windowSeconds)) <= max;
  } catch {
    return true;
  }
}
