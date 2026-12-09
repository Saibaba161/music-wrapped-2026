import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { parseUploadedFiles, SPOTIFY_TECH_LOG } from "../parsers";

async function zipOf(files: Record<string, string>) {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  return zip.generateAsync({ type: "arraybuffer" });
}

describe("Spotify's packages", () => {
  it("says which package to ask for when someone adds the technical log", async () => {
    const content = await zipOf({
      "Spotify Technical Log Information/RawCoreStream.json": JSON.stringify([
        { timestamp_utc: "2026-07-06T15:05:51Z", message_ms_played: 200000, message_content_uri: "spotify:track:abc" },
      ]),
      "Spotify Technical Log Information/Download.json": "[]",
    });
    await expect(parseUploadedFiles([{ name: "my_spotify_data.zip", content }], 2026)).rejects.toThrow(SPOTIFY_TECH_LOG);
  });

  it("still reads Account data", async () => {
    const content = await zipOf({
      "Spotify Account Data/StreamingHistory_music_0.json": JSON.stringify([
        { endTime: "2026-03-01 21:10", artistName: "Anirudh Ravichander", trackName: "Hukum", msPlayed: 210000 },
      ]),
    });
    const [bundle] = await parseUploadedFiles([{ name: "my_spotify_data.zip", content }], 2026);
    expect(bundle.platform).toBe("spotify");
    expect(bundle.events).toHaveLength(1);
  });
});
