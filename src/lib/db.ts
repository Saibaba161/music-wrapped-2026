import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { WrappedReport } from "./types";

let dbInstance: DatabaseSync | null = null;

function getDbPath(): string {
  if (process.env.DATABASE_PATH) {
    const dir = path.dirname(process.env.DATABASE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return process.env.DATABASE_PATH;
  }
  // Vercel serverless filesystem is read-only outside /tmp
  if (process.env.VERCEL) {
    return "/tmp/music-wrapped-2026.db";
  }
  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, "wrapped.db");
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const db = new DatabaseSync(getDbPath());
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS wrapped_reports (
      slug TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      year INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS artwork_cache (
      cache_key TEXT PRIMARY KEY,
      artwork_url TEXT,
      preview_url TEXT,
      album_name TEXT,
      genre TEXT,
      accent_color TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing databases created before preview_url was added
  const cols = db
    .prepare(`PRAGMA table_info(artwork_cache)`)
    .all() as { name: string }[];
  if (!cols.some((c) => c.name === "preview_url")) {
    db.exec(`ALTER TABLE artwork_cache ADD COLUMN preview_url TEXT`);
  }

  dbInstance = db;
  return db;
}

export function saveWrappedReport(slug: string, report: WrappedReport): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO wrapped_reports (slug, display_name, year, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      display_name = excluded.display_name,
      year = excluded.year,
      payload_json = excluded.payload_json
  `);
  const withSlug: WrappedReport = { ...report, slug };
  stmt.run(
    slug,
    withSlug.displayName,
    withSlug.year,
    JSON.stringify(withSlug),
    withSlug.createdAt || new Date().toISOString()
  );
}

export function getWrappedReport(slug: string): { report: WrappedReport; views: number } | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT payload_json, views FROM wrapped_reports WHERE slug = ?`)
    .get(slug) as { payload_json: string; views: number } | undefined;

  if (!row) return null;

  db.prepare(`UPDATE wrapped_reports SET views = views + 1 WHERE slug = ?`).run(slug);

  return {
    report: JSON.parse(row.payload_json) as WrappedReport,
    views: row.views + 1,
  };
}

export function listRecentReports(limit = 6): {
  slug: string;
  displayName: string;
  year: number;
  createdAt: string;
  views: number;
  topArtist?: string;
  totalMinutes?: number;
  platforms: string[];
}[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT slug, display_name, year, payload_json, created_at, views
       FROM wrapped_reports
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as {
    slug: string;
    display_name: string;
    year: number;
    payload_json: string;
    created_at: string;
    views: number;
  }[];

  return rows.map((r) => {
    try {
      const parsed = JSON.parse(r.payload_json) as WrappedReport;
      return {
        slug: r.slug,
        displayName: r.display_name,
        year: r.year,
        createdAt: r.created_at,
        views: r.views,
        topArtist: parsed.topArtists[0]?.artist,
        totalMinutes: parsed.headline.totalMinutes,
        platforms: parsed.platforms.map((p) => p.name),
      };
    } catch {
      return {
        slug: r.slug,
        displayName: r.display_name,
        year: r.year,
        createdAt: r.created_at,
        views: r.views,
        platforms: [],
      };
    }
  });
}

export interface ArtworkCacheEntry {
  artworkUrl: string | null;
  previewUrl: string | null;
  albumName: string | null;
  genre: string | null;
  accentColor: string | null;
}

export function getCachedArtwork(cacheKey: string): ArtworkCacheEntry | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT artwork_url, preview_url, album_name, genre, accent_color FROM artwork_cache WHERE cache_key = ?`
    )
    .get(cacheKey) as
    | {
        artwork_url: string | null;
        preview_url: string | null;
        album_name: string | null;
        genre: string | null;
        accent_color: string | null;
      }
    | undefined;

  if (!row) return null;
  return {
    artworkUrl: row.artwork_url,
    previewUrl: row.preview_url,
    albumName: row.album_name,
    genre: row.genre,
    accentColor: row.accent_color,
  };
}

export function setCachedArtwork(cacheKey: string, entry: ArtworkCacheEntry): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO artwork_cache (cache_key, artwork_url, preview_url, album_name, genre, accent_color, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET
       artwork_url = excluded.artwork_url,
       preview_url = excluded.preview_url,
       album_name = excluded.album_name,
       genre = excluded.genre,
       accent_color = excluded.accent_color,
       updated_at = excluded.updated_at`
  ).run(
    cacheKey,
    entry.artworkUrl,
    entry.previewUrl,
    entry.albumName,
    entry.genre,
    entry.accentColor,
    new Date().toISOString()
  );
}
