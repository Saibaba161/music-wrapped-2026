# Music Wrapped 2026 — Universal Year in Sound

A full-stack **Dark Editorial / Album-Art Glass** web app that unifies listening history across **Apple Music, YouTube Music, Spotify, Last.fm, ListenBrainz**, and generic CSV exports into a single interactive Story Mode (with 30-second audio previews!), analytics dashboard, 2026 Blend compatibility reports, shareable public profiles (`/w/[slug]`), dynamic OpenGraph images, and downloadable 1080p Share Cards.

## Highlights

- **3-Tier Data Ingestion**
  - **Apple Music Live (MusicKit JS v3):** ES256 Developer JWT signing (`GET /api/apple/token`) + official Apple Music Replay (`v1/me/music-summaries`), `recent/played/tracks`, and `heavy-rotation`.
  - **Live Scrobble APIs:** ListenBrainz (zero keys required) + Last.fm + optional Spotify OAuth.
  - **Browser-Side File Drop-In (`.zip`, `.csv`, `.json`, `.xml`, `.html`):** Apple Privacy ZIP/CSV, **macOS Music.app `Library.xml`**, Google Takeout `watch-history.json` **and** default `watch-history.html`, Spotify Extended Streaming History (auto-merges shards), plus generic CSVs.
- **Real Album-Art Color Extraction + 30s Audio Previews**
  - Automatically enriches top tracks/artists/albums via iTunes Search + Deezer APIs, caches in SQLite, extracts real vibrant accent palettes via `sharp`, and plays 30s AAC audio previews inside Story Mode, Dashboard, and Compare Mode.
- **2026 Blend / Music Compatibility (`/compare/[slugA]/[slugB]`)**
  - Head-to-head stats, shared artists/tracks, circadian alignment, and mutual track-swap recommendations (demo: `/compare/demo-2026/maya-2026`).
- **Apple Dev & Connectors Studio (`/connect`)**
  - Test ES256 Apple Developer JWT signing live and download realistic sample platform export fixtures.

## Quick Start

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) — try **Launch 2026 Multi-Platform Demo** or **Blend Demo** right away.

## Deploying to `wrapped.gdr7.me` (Vercel + Spaceship DNS)

This repo is pre-configured with `vercel.json` and Vercel-safe SQLite paths (`/tmp` on serverless; demo routes auto-seed on cold start):

1. Import `https://github.com/Saibaba161/music-wrapped-2026` in [vercel.com/new](https://vercel.com/new).
2. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_APP_URL=https://wrapped.gdr7.me`
   - `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (paste `.p8` PEM with `\n` newlines)
   - *(Optional)* `LASTFM_API_KEY`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`
3. In Vercel → Project → **Settings → Domains**, add `wrapped.gdr7.me`.
4. In **Spaceship DNS** for `gdr7.me`, add one record:
   - Type: `CNAME` · Host: `wrapped` · Value: `cname.vercel-dns.com`

## Scripts

- `pnpm dev` — Start local dev server
- `pnpm test` — Run full Vitest suite (15 tests)
- `pnpm build` — Production build check
