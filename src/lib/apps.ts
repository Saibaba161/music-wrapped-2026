export type AppId = "apple" | "youtube" | "spotify" | "lastfm" | "jiosaavn" | "other";

export interface AppInfo {
  id: AppId;
  name: string;
  color: string;
  /** Short line for the hero tiles */
  fastest: string;
  /** One sentence for the "how long" table */
  how: string;
  wait: string;
}

export const APPS: AppInfo[] = [
  {
    id: "apple",
    name: "Apple Music",
    color: "#fa2d48",
    fastest: "10 seconds on a Mac",
    how: "On a Mac, export your library from the Music app. For every play with a time stamp, ask Apple for your data.",
    wait: "10 sec – 7 days",
  },
  {
    id: "youtube",
    name: "YouTube Music",
    color: "#ff0033",
    fastest: "About 10 minutes",
    how: "Use Google Takeout with only YouTube selected. Google emails you a link when it’s ready.",
    wait: "~10 minutes",
  },
  {
    id: "spotify",
    name: "Spotify",
    color: "#1ed760",
    fastest: "A few days",
    how: "Ask Spotify for your data from your account’s privacy page. The year’s history comes by email.",
    wait: "~5 days",
  },
  {
    id: "lastfm",
    name: "Last.fm",
    color: "#d51007",
    fastest: "About a minute",
    how: "Download your scrobbles with a free exporter, or type your ListenBrainz username. Works for any app you scrobble from.",
    wait: "~1 minute",
  },
  {
    id: "jiosaavn",
    name: "JioSaavn",
    color: "#2bc5b4",
    fastest: "Start counting today",
    how: "JioSaavn doesn’t share listening history. Scrobble your plays to Last.fm from today, and they’ll all count.",
    wait: "From today",
  },
  {
    id: "other",
    name: "Something else",
    color: "#7c7a73",
    fastest: "Tidal, Deezer, SoundCloud",
    how: "Tidal, Deezer, SoundCloud or a music folder: drop any CSV with song, artist and time.",
    wait: "Varies",
  },
];

export const appById = (id: string | null | undefined) => APPS.find((a) => a.id === id);
