# Wrapped ’26 — your year in music, from every app

One Wrapped for **Apple Music, YouTube Music, Spotify, Last.fm/ListenBrainz** and CSV exports. People bring their history from each app, and get one story: real minutes, top songs, the hours they actually listen.

## Product

- **`/` Landing.** Hero with an app picker and a live deck of sample cards, the 11-card gallery, the year waveform (one bar per day, scrub or press play), how long each export takes, privacy, FAQ.
- **`/start` Guided flow.** 1) pick your apps 2) exact steps per app, with method choices (e.g. Apple: Mac library in 10 s vs. full history from Apple), deep links, calendar reminders for slow exports, and a drop zone that reads files in the browser (nested zips included) 3) name + reveal.
- **`/w/[slug]` Your Wrapped.** Full-screen story player (auto-advance, tap/hold/swipe, sound that follows each card) over an editorial stats page. Every card exports as a 1080×1920 PNG; share sheet uses native share on phones.

## Code map

- `src/components/cards/StoryCards.tsx` — the 9:16 poster cards. Sized in container units, so one component renders the hero deck, the story player and the PNG export.
- `src/components/start/StartFlow.tsx` — the guided export flow and all ingestion (files, ListenBrainz/Last.fm, Apple MusicKit sign-in).
- `src/components/report/ReportPage.tsx`, `story/StoryPlayer.tsx`, `share/ShareSheet.tsx`, `YearWaveform.tsx`.
- `src/lib/parsers/*` — export parsers; `src/lib/analytics/engine.ts` — merge, dedupe, stats; `src/lib/enrichment/artwork.ts` — cover art, artist photos and 30 s previews (iTunes + Deezer, skips tribute/karaoke releases).

## Quick start

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Sample Wrapped: `/w/demo-2026`.

## Optional keys

- `LASTFM_API_KEY` adds a “type your Last.fm username” option. Last.fm now only issues keys to Pro subscribers, so by default Last.fm users export their scrobbles as a CSV (lastfm.ghan.nl/export) and drop it in. ListenBrainz works without a key.
- `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` turn on “Sign in with Apple Music” (Replay top songs). Check them at `/connect`.
- `KV_REST_API_URL`, `KV_REST_API_TOKEN` (set by the Upstash integration) keep shared links working. Local runs write under a `development:` prefix.

## Deploying to `wrapped.gdr7.me` (Vercel + Spaceship DNS)

Wrapped links are saved in Upstash Redis (Vercel Marketplace, `wrapped-db`), which sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Without them links only last as long as the server process. Demo routes auto-seed on first load.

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
- `pnpm test` — Run the Vitest suite
- `pnpm build` — Production build check
