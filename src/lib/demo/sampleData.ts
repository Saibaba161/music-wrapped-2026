import type { MusicPlatform, PlayEvent, SourceBundle } from "../types";
import { computeDateRange } from "../parsers/normalize";

interface CatalogTrack {
  track: string;
  artist: string;
  album: string;
  genre: string;
  durationMs: number;
  weight: number;
  platform: MusicPlatform;
  lateNightBias?: boolean;
  months?: number[]; // optional seasonal focus
}

const DEMO_CATALOG: CatalogTrack[] = [
  // Apple Music core (daytime + album runs)
  {
    track: "Nights",
    artist: "Frank Ocean",
    album: "Blonde",
    genre: "R&B/Soul",
    durationMs: 307_000,
    weight: 18,
    platform: "apple_music",
    lateNightBias: true,
  },
  {
    track: "Pink + White",
    artist: "Frank Ocean",
    album: "Blonde",
    genre: "R&B/Soul",
    durationMs: 184_000,
    weight: 14,
    platform: "apple_music",
  },
  {
    track: "Self Control",
    artist: "Frank Ocean",
    album: "Blonde",
    genre: "R&B/Soul",
    durationMs: 249_000,
    weight: 11,
    platform: "apple_music",
    lateNightBias: true,
  },
  {
    track: "Let It Happen",
    artist: "Tame Impala",
    album: "Currents",
    genre: "Alternative",
    durationMs: 467_000,
    weight: 15,
    platform: "apple_music",
  },
  {
    track: "The Less I Know The Better",
    artist: "Tame Impala",
    album: "Currents",
    genre: "Alternative",
    durationMs: 216_000,
    weight: 11,
    platform: "apple_music",
  },
  {
    track: "New Person, Same Old Mistakes",
    artist: "Tame Impala",
    album: "Currents",
    genre: "Alternative",
    durationMs: 363_000,
    weight: 9,
    platform: "apple_music",
  },
  {
    track: "BIRDS OF A FEATHER",
    artist: "Billie Eilish",
    album: "HIT ME HARD AND SOFT",
    genre: "Pop",
    durationMs: 210_000,
    weight: 14,
    platform: "apple_music",
    months: [4, 5, 6, 7, 8],
  },
  {
    track: "CHIHIRO",
    artist: "Billie Eilish",
    album: "HIT ME HARD AND SOFT",
    genre: "Pop",
    durationMs: 303_000,
    weight: 12,
    platform: "apple_music",
    lateNightBias: true,
  },
  {
    track: "luther",
    artist: "Kendrick Lamar",
    album: "GNX",
    genre: "Hip-Hop/Rap",
    durationMs: 177_000,
    weight: 13,
    platform: "apple_music",
    months: [0, 1, 2, 9, 10, 11],
  },
  {
    track: "Not Like Us",
    artist: "Kendrick Lamar",
    album: "Not Like Us",
    genre: "Hip-Hop/Rap",
    durationMs: 274_000,
    weight: 8,
    platform: "apple_music",
  },
  {
    track: "Snooze",
    artist: "SZA",
    album: "SOS",
    genre: "R&B/Soul",
    durationMs: 201_000,
    weight: 10,
    platform: "apple_music",
  },
  {
    track: "Sexy to Someone",
    artist: "Clairo",
    album: "Charm",
    genre: "Indie Pop",
    durationMs: 207_000,
    weight: 10,
    platform: "apple_music",
    months: [2, 3, 4, 5],
  },
  {
    track: "Weird Fishes/Arpeggi",
    artist: "Radiohead",
    album: "In Rainbows",
    genre: "Alternative",
    durationMs: 318_000,
    weight: 9,
    platform: "apple_music",
    months: [8, 9, 10, 11],
  },
  // Intentional Forgotten Obsession (heavy Jan-Mar, zero after Apr!)
  {
    track: "Midnight City",
    artist: "M83",
    album: "Hurry Up, We're Dreaming",
    genre: "Electronic",
    durationMs: 243_000,
    weight: 14,
    platform: "apple_music",
    months: [0, 1, 2],
  },

  // YouTube Music (late-night sets, electronic, live grooves)
  {
    track: "Delilah (pull me out of this)",
    artist: "Fred again..",
    album: "Actual Life 3",
    genre: "Electronic",
    durationMs: 250_000,
    weight: 15,
    platform: "youtube_music",
    lateNightBias: true,
  },
  {
    track: "Marea (we've lost dancing)",
    artist: "Fred again..",
    album: "Actual Life",
    genre: "Electronic",
    durationMs: 285_000,
    weight: 10,
    platform: "youtube_music",
    lateNightBias: true,
  },
  {
    track: "Aruarian Dance",
    artist: "Nujabes",
    album: "Samurai Champloo Music Record",
    genre: "Hip-Hop/Rap",
    durationMs: 250_000,
    weight: 12,
    platform: "youtube_music",
    lateNightBias: true,
  },
  {
    track: "Time (You and I)",
    artist: "Khruangbin",
    album: "Mordechai",
    genre: "Funk/Psychedelic",
    durationMs: 342_000,
    weight: 9,
    platform: "youtube_music",
  },
  {
    track: "Tieduprightnow",
    artist: "Parcels",
    album: "Parcels",
    genre: "Indie Pop",
    durationMs: 250_000,
    weight: 8,
    platform: "youtube_music",
  },
  {
    track: "Digital Love",
    artist: "Daft Punk",
    album: "Discovery",
    genre: "Electronic",
    durationMs: 301_000,
    weight: 11,
    platform: "youtube_music",
    lateNightBias: true,
  },

  // Spotify (social/workout/electronic)
  {
    track: "360",
    artist: "Charli xcx",
    album: "BRAT",
    genre: "Pop",
    durationMs: 133_000,
    weight: 10,
    platform: "spotify",
    months: [5, 6, 7, 8],
  },
  {
    track: "10%",
    artist: "KAYTRANADA",
    album: "BUBBA",
    genre: "Electronic",
    durationMs: 186_000,
    weight: 9,
    platform: "spotify",
  },
  {
    track: "Baddy On The Floor",
    artist: "Jamie xx",
    album: "In Waves",
    genre: "Electronic",
    durationMs: 222_000,
    weight: 7,
    platform: "spotify",
  },
  {
    track: "(It Goes Like) Nanana",
    artist: "Peggy Gou",
    album: "I Hear You",
    genre: "Electronic",
    durationMs: 231_000,
    weight: 6,
    platform: "spotify",
  },
];

// Deterministic PRNG (Mulberry32) so demo data is crisp and consistent
function createRng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoSourceBundles(year = 2026): SourceBundle[] {
  const rng = createRng(20261205);
  const byPlatform: Record<"apple_music" | "youtube_music" | "spotify", PlayEvent[]> = {
    apple_music: [],
    youtube_music: [],
    spotify: [],
  };

  // Generate 338 days across 2026 (Jan 1 -> Dec 4, 2026)
  const startMs = Date.UTC(year, 0, 1);
  const totalDays = 338;

  for (let dayOffset = 0; dayOffset < totalDays; dayOffset++) {
    const dayDate = new Date(startMs + dayOffset * 86_400_000);
    const month = dayDate.getUTCMonth();

    // Ensure a 34-day continuous streak in Oct-Nov (days 275..308)
    const inStreak = dayOffset >= 275 && dayOffset <= 308;
    // Skip ~16% of days outside the streak for realism
    if (!inStreak && rng() < 0.16) continue;

    // Make Oct 14 a big listening day + binge day
    const isBigDay = dayOffset === 286;
    const playsToday = isBigDay ? 26 : 4 + Math.floor(rng() * 8);

    const eligible = DEMO_CATALOG.filter(
      (c) => !c.months || c.months.includes(month)
    );
    const totalWeight = eligible.reduce((s, c) => s + c.weight, 0);

    for (let p = 0; p < playsToday; p++) {
      let chosen: CatalogTrack;
      if (isBigDay && p < 9) {
        chosen = DEMO_CATALOG[0]; // Frank Ocean - Nights binge!
      } else {
        let roll = rng() * totalWeight;
        chosen = eligible[eligible.length - 1];
        for (const item of eligible) {
          roll -= item.weight;
          if (roll <= 0) {
            chosen = item;
            break;
          }
        }
      }

      // Realistic hour distribution
      let hour: number;
      if (chosen.lateNightBias && rng() < 0.58) {
        const lateHours = [22, 23, 0, 1, 2];
        hour = lateHours[Math.floor(rng() * lateHours.length)];
      } else {
        const daytimeHours = [8, 9, 10, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
        hour = daytimeHours[Math.floor(rng() * daytimeHours.length)];
      }
      const minute = Math.floor(rng() * 60);
      const ts = new Date(
        Date.UTC(year, dayDate.getUTCMonth(), dayDate.getUTCDate(), hour, minute, 0)
      );

      const isSkipped = chosen.track === "Not Like Us" ? rng() < 0.32 : rng() < 0.05;
      const msPlayed = isSkipped
        ? 8_000 + Math.floor(rng() * 10_000)
        : chosen.durationMs;

      const event: PlayEvent = {
        platform: chosen.platform,
        track: chosen.track,
        artist: chosen.artist,
        album: chosen.album,
        genre: chosen.genre,
        playedAt: ts.toISOString(),
        msPlayed,
        trackDurationMs: chosen.durationMs,
        skipped: isSkipped,
        playCount: isSkipped ? 0 : 1,
        skipCount: isSkipped ? 1 : 0,
      };

      const targetBucket = chosen.platform as "apple_music" | "youtube_music" | "spotify";
      byPlatform[targetBucket].push(event);

      // Inject ~18 cross-platform overlapping plays so users can see deduplication work
      if (!isSkipped && chosen.platform === "apple_music" && rng() < 0.015) {
        byPlatform.spotify.push({
          ...event,
          platform: "spotify",
          playedAt: new Date(ts.getTime() + 45_000).toISOString(),
        });
      }
    }
  }

  return [
    {
      id: "demo-apple-music",
      platform: "apple_music",
      label: "Apple Music (Play Activity 2026)",
      ingestionMethod: "demo",
      events: byPlatform.apple_music,
      rawCount: byPlatform.apple_music.length,
      dateRange: computeDateRange(byPlatform.apple_music),
      warnings: [],
    },
    {
      id: "demo-youtube-music",
      platform: "youtube_music",
      label: "YouTube Music (Google Takeout 2026)",
      ingestionMethod: "demo",
      events: byPlatform.youtube_music,
      rawCount: byPlatform.youtube_music.length,
      dateRange: computeDateRange(byPlatform.youtube_music),
      warnings: [],
    },
    {
      id: "demo-spotify",
      platform: "spotify",
      label: "Spotify (Extended History 2026)",
      ingestionMethod: "demo",
      events: byPlatform.spotify,
      rawCount: byPlatform.spotify.length,
      dateRange: computeDateRange(byPlatform.spotify),
      warnings: [],
    },
  ];
}

const FRIEND_CATALOG: CatalogTrack[] = [
  // Shared favorites with Alex
  {
    track: "Nights",
    artist: "Frank Ocean",
    album: "Blonde",
    genre: "R&B/Soul",
    durationMs: 307_000,
    weight: 16,
    platform: "apple_music",
    lateNightBias: true,
  },
  {
    track: "CHIHIRO",
    artist: "Billie Eilish",
    album: "HIT ME HARD AND SOFT",
    genre: "Pop",
    durationMs: 303_000,
    weight: 15,
    platform: "apple_music",
    lateNightBias: true,
  },
  {
    track: "Delilah (pull me out of this)",
    artist: "Fred again..",
    album: "Actual Life 3",
    genre: "Electronic",
    durationMs: 250_000,
    weight: 14,
    platform: "spotify",
    lateNightBias: true,
  },
  {
    track: "Let It Happen",
    artist: "Tame Impala",
    album: "Currents",
    genre: "Alternative",
    durationMs: 467_000,
    weight: 10,
    platform: "apple_music",
  },
  {
    track: "360",
    artist: "Charli xcx",
    album: "BRAT",
    genre: "Pop",
    durationMs: 133_000,
    weight: 13,
    platform: "spotify",
  },
  // Unique to Maya (great recommendations!)
  {
    track: "Cranes in the Sky",
    artist: "Solange",
    album: "A Seat at the Table",
    genre: "R&B/Soul",
    durationMs: 251_000,
    weight: 15,
    platform: "apple_music",
  },
  {
    track: "Two Thousand and Seventeen",
    artist: "Four Tet",
    album: "New Energy",
    genre: "Electronic",
    durationMs: 252_000,
    weight: 14,
    platform: "soundcloud",
    lateNightBias: true,
  },
  {
    track: "Be Sweet",
    artist: "Japanese Breakfast",
    album: "Jubilee",
    genre: "Indie Pop",
    durationMs: 195_000,
    weight: 12,
    platform: "apple_music",
  },
  {
    track: "Charcoal Baby",
    artist: "Blood Orange",
    album: "Negro Swan",
    genre: "Alternative",
    durationMs: 242_000,
    weight: 11,
    platform: "apple_music",
  },
  {
    track: "Taro",
    artist: "alt-J",
    album: "An Awesome Wave",
    genre: "Alternative",
    durationMs: 312_000,
    weight: 10,
    platform: "spotify",
  },
  {
    track: "Windowlicker",
    artist: "Aphex Twin",
    album: "Windowlicker",
    genre: "Electronic",
    durationMs: 367_000,
    weight: 9,
    platform: "soundcloud",
    lateNightBias: true,
  },
  {
    track: "Finesse",
    artist: "Pheelz",
    album: "Finesse",
    genre: "Afrobeats",
    durationMs: 155_000,
    weight: 8,
    platform: "spotify",
  },
];

export function generateFriendDemoSourceBundles(year = 2026): SourceBundle[] {
  const rng = createRng(99887766);
  const byPlatform: Record<"apple_music" | "spotify" | "soundcloud", PlayEvent[]> = {
    apple_music: [],
    spotify: [],
    soundcloud: [],
  };

  const startMs = Date.UTC(year, 0, 1);
  const totalWeight = FRIEND_CATALOG.reduce((s, c) => s + c.weight, 0);

  for (let dayOffset = 0; dayOffset < 335; dayOffset++) {
    if (rng() < 0.19) continue;
    const dayDate = new Date(startMs + dayOffset * 86_400_000);
    const playsToday = 4 + Math.floor(rng() * 6);

    for (let p = 0; p < playsToday; p++) {
      let roll = rng() * totalWeight;
      let chosen = FRIEND_CATALOG[FRIEND_CATALOG.length - 1];
      for (const item of FRIEND_CATALOG) {
        roll -= item.weight;
        if (roll <= 0) {
          chosen = item;
          break;
        }
      }

      const hours = chosen.lateNightBias
        ? [21, 22, 23, 0, 1]
        : [9, 10, 11, 14, 15, 16, 17, 18, 19];
      const hour = hours[Math.floor(rng() * hours.length)];
      const ts = new Date(
        Date.UTC(
          year,
          dayDate.getUTCMonth(),
          dayDate.getUTCDate(),
          hour,
          Math.floor(rng() * 60),
          0
        )
      );

      const target = chosen.platform as "apple_music" | "spotify" | "soundcloud";
      byPlatform[target].push({
        platform: target,
        track: chosen.track,
        artist: chosen.artist,
        album: chosen.album,
        genre: chosen.genre,
        playedAt: ts.toISOString(),
        msPlayed: chosen.durationMs,
        trackDurationMs: chosen.durationMs,
        playCount: 1,
        skipCount: 0,
        skipped: false,
      });
    }
  }

  return [
    {
      id: "maya-apple",
      platform: "apple_music",
      label: "Apple Music (Play Activity 2026)",
      ingestionMethod: "demo",
      events: byPlatform.apple_music,
      rawCount: byPlatform.apple_music.length,
      dateRange: computeDateRange(byPlatform.apple_music),
      warnings: [],
    },
    {
      id: "maya-spotify",
      platform: "spotify",
      label: "Spotify (Extended History 2026)",
      ingestionMethod: "demo",
      events: byPlatform.spotify,
      rawCount: byPlatform.spotify.length,
      dateRange: computeDateRange(byPlatform.spotify),
      warnings: [],
    },
    {
      id: "maya-soundcloud",
      platform: "soundcloud",
      label: "SoundCloud (2026 History)",
      ingestionMethod: "demo",
      events: byPlatform.soundcloud,
      rawCount: byPlatform.soundcloud.length,
      dateRange: computeDateRange(byPlatform.soundcloud),
      warnings: [],
    },
  ];
}
