export type MusicPlatform =
  | "apple_music"
  | "youtube_music"
  | "spotify"
  | "lastfm"
  | "listenbrainz"
  | "soundcloud"
  | "tidal"
  | "deezer"
  | "local";

export type IngestionMethod =
  | "musickit"
  | "apple_privacy_csv"
  | "apple_daily_csv"
  | "apple_library_xml"
  | "yt_takeout"
  | "spotify_export"
  | "spotify_oauth"
  | "listenbrainz"
  | "lastfm"
  | "generic_csv"
  | "demo";

export interface PlatformMeta {
  id: MusicPlatform;
  name: string;
  shortName: string;
  color: string;
  glow: string;
}

export const PLATFORM_META: Record<MusicPlatform, PlatformMeta> = {
  apple_music: {
    id: "apple_music",
    name: "Apple Music",
    shortName: "Apple",
    color: "#FA2D48",
    glow: "rgba(250, 45, 72, 0.35)",
  },
  youtube_music: {
    id: "youtube_music",
    name: "YouTube Music",
    shortName: "YT Music",
    color: "#FF3B30",
    glow: "rgba(255, 59, 48, 0.35)",
  },
  spotify: {
    id: "spotify",
    name: "Spotify",
    shortName: "Spotify",
    color: "#1ED760",
    glow: "rgba(30, 215, 96, 0.32)",
  },
  lastfm: {
    id: "lastfm",
    name: "Last.fm",
    shortName: "Last.fm",
    color: "#D51007",
    glow: "rgba(213, 16, 7, 0.32)",
  },
  listenbrainz: {
    id: "listenbrainz",
    name: "ListenBrainz",
    shortName: "ListenBrainz",
    color: "#EB743B",
    glow: "rgba(235, 116, 59, 0.32)",
  },
  soundcloud: {
    id: "soundcloud",
    name: "SoundCloud",
    shortName: "SoundCloud",
    color: "#FF5500",
    glow: "rgba(255, 85, 0, 0.32)",
  },
  tidal: {
    id: "tidal",
    name: "TIDAL",
    shortName: "TIDAL",
    color: "#E2E8F0",
    glow: "rgba(226, 232, 240, 0.25)",
  },
  deezer: {
    id: "deezer",
    name: "Deezer",
    shortName: "Deezer",
    color: "#A238FF",
    glow: "rgba(162, 56, 255, 0.35)",
  },
  local: {
    id: "local",
    name: "Local Library",
    shortName: "Local",
    color: "#38BDF8",
    glow: "rgba(56, 189, 248, 0.32)",
  },
};

export interface PlayEvent {
  platform: MusicPlatform;
  track: string;
  artist: string;
  album?: string;
  genre?: string;
  playedAt?: string; // ISO-8601 UTC timestamp
  msPlayed: number;
  trackDurationMs?: number;
  skipped?: boolean;
  playCount?: number; // >1 for daily rollups or Library.xml
  skipCount?: number;
  artworkUrl?: string;
  externalId?: string;
}

export interface RankedItem {
  rank: number;
  name: string;
  artist?: string;
  album?: string;
  playCount?: number;
  minutes?: number;
  artworkUrl?: string;
  genre?: string;
  platform: MusicPlatform;
}

export interface SummaryRankings {
  platform: MusicPlatform;
  year: number;
  totalMinutes?: number;
  topSongs: RankedItem[];
  topArtists: RankedItem[];
  topAlbums: RankedItem[];
}

export interface SourceBundle {
  id: string;
  platform: MusicPlatform;
  label: string;
  ingestionMethod: IngestionMethod;
  events: PlayEvent[];
  summary?: SummaryRankings;
  rawCount: number;
  dateRange?: { start: string; end: string };
  warnings: string[];
}

export interface EnrichedTrackStat {
  rank: number;
  track: string;
  artist: string;
  album?: string;
  plays: number;
  minutes: number;
  dominantPlatform: MusicPlatform;
  platforms: MusicPlatform[];
  artworkUrl?: string;
  previewUrl?: string;
  accentColor?: string;
  genre?: string;
}

export interface EnrichedArtistStat {
  rank: number;
  artist: string;
  plays: number;
  minutes: number;
  uniqueTracks: number;
  topTrack?: string;
  dominantPlatform: MusicPlatform;
  platforms: MusicPlatform[];
  artworkUrl?: string;
  previewUrl?: string;
  /** Title of the song behind previewUrl, so the story can say what's playing */
  previewTrack?: string;
  accentColor?: string;
  genre?: string;
}

export interface EnrichedAlbumStat {
  rank: number;
  album: string;
  artist: string;
  plays: number;
  minutes: number;
  dominantPlatform: MusicPlatform;
  artworkUrl?: string;
  previewUrl?: string;
  accentColor?: string;
}

export interface PlatformBreakdown {
  platform: MusicPlatform;
  name: string;
  plays: number;
  minutes: number;
  share: number; // 0..100
  color: string;
  insight: string;
}

export interface MonthlyEra {
  monthIndex: number; // 0..11
  monthLabel: string; // "Jan" .. "Dec"
  plays: number;
  minutes: number;
  topArtist?: string;
  topTrack?: string;
  artworkUrl?: string;
  previewUrl?: string;
  eraTitle: string;
}

export interface WrappedReport {
  slug?: string;
  displayName: string;
  year: number;
  createdAt: string;
  sources: {
    platform: MusicPlatform;
    label: string;
    ingestionMethod: IngestionMethod;
    playCount: number;
  }[];
  dataGranularity: "granular" | "summary" | "hybrid";
  accentPalette: {
    primary: string;
    secondary: string;
    glow: string;
  };
  headline: {
    totalMinutes: number;
    totalHours: number;
    totalPlays: number;
    uniqueArtists: number;
    uniqueTracks: number;
    uniqueAlbums: number;
    activeDays: number;
    deduplicatedCount: number;
    estimatedFlag: boolean;
  };
  platforms: PlatformBreakdown[];
  topArtists: EnrichedArtistStat[];
  topTracks: EnrichedTrackStat[];
  topAlbums: EnrichedAlbumStat[];
  topGenres: { name: string; plays: number; share: number }[];
  listeningClock: {
    matrix: number[][]; // [7 days Sun..Sat][24 hours 0..23]
    peakHour: number;
    peakDay: number;
    peakLabel: string;
    timeOfDayPersona: string;
    hasTimestamps: boolean;
  };
  weeklyRidgeline?: {
    weekLabel: string; // e.g. "Jan 5"
    hours: number[]; // 24 hourly listening intensities (smoothed minutes)
    totalMinutes: number;
    peakHour: number;
    topArtist?: string;
  }[];
  activeDayIndices?: number[];
  daily?: { m: number; a?: string }[]; // per day-of-year: minutes + top artist
  monthlyEras: MonthlyEra[];
  streaks: {
    longestStreakDays: number;
    streakStart?: string;
    streakEnd?: string;
    biggestDay?: {
      date: string;
      minutes: number;
      plays: number;
      topTrack: string;
    };
    bingeRecord?: {
      track: string;
      artist: string;
      count: number;
      date: string;
    };
  };
  quirks: {
    discoveryScore: number; // 0..100
    loyaltyScore: number; // 0..100
    skipRate: number; // 0..100
    mostSkipped?: { track: string; artist: string; skips: number };
    neverSkipped?: { track: string; artist: string; plays: number };
    forgottenObsession?: {
      track: string;
      artist: string;
      earlyPlays: number;
      lastPlayedMonth: string;
      artworkUrl?: string;
      previewUrl?: string;
    };
    lateNightAnthem?: {
      track: string;
      artist: string;
      plays: number;
      artworkUrl?: string;
      previewUrl?: string;
    };
  };
  persona: {
    archetype: string;
    tagline: string;
    editorialNotes: string;
    traits: string[];
  };
  timezoneOffsetMinutes?: number;
  demoVersion?: number;
}

export interface CompatibilityReport {
  slugA: string;
  slugB: string;
  nameA: string;
  nameB: string;
  year: number;
  score: number; // 0..100
  verdict: string;
  summary: string;
  sharedArtists: {
    artist: string;
    artworkUrl?: string;
    minutesA: number;
    minutesB: number;
    rankA: number;
    rankB: number;
  }[];
  sharedTracks: {
    track: string;
    artist: string;
    artworkUrl?: string;
    previewUrl?: string;
    playsA: number;
    playsB: number;
  }[];
  sharedGenres: string[];
  sharedPlatforms: MusicPlatform[];
  recommendAtoB: EnrichedTrackStat[];
  recommendBtoA: EnrichedTrackStat[];
  circadianMatch: {
    label: string;
    hourDiff: number;
    personaA: string;
    personaB: string;
  };
  statsComparison: {
    minutesA: number;
    minutesB: number;
    discoveryA: number;
    discoveryB: number;
    loyaltyA: number;
    loyaltyB: number;
    streakA: number;
    streakB: number;
  };
}

export interface ConnectorStatus {
  appleMusicKit: {
    configured: boolean;
    missingVars: string[];
  };
  lastfm: {
    configured: boolean;
  };
  listenbrainz: {
    configured: boolean;
  };
  spotifyOAuth: {
    configured: boolean;
  };
}
