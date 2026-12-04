import { NextResponse } from "next/server";

/**
 * Provides lightweight, realistic sample export files for each supported platform
 * so users can test multi-platform file drag-and-drop immediately.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ kind: string }> }
) {
  const { kind } = await context.params;

  if (kind === "apple-csv") {
    const csv = [
      "Artist Name,Song Name,Album Name,Genre,Event Type,End Reason Type,Play Duration Milliseconds,Media Duration In Milliseconds,Event End Timestamp",
      "Frank Ocean,Nights,Blonde,R&B/Soul,PLAY_END,NATURAL_END_OF_TRACK,307000,307000,2026-02-14T23:12:00Z",
      "Frank Ocean,Pink + White,Blonde,R&B/Soul,PLAY_END,NATURAL_END_OF_TRACK,184000,184000,2026-02-14T23:18:00Z",
      "Tame Impala,Let It Happen,Currents,Alternative,PLAY_END,NATURAL_END_OF_TRACK,467000,467000,2026-04-03T18:45:00Z",
      "Billie Eilish,CHIHIRO,HIT ME HARD AND SOFT,Pop,PLAY_END,NATURAL_END_OF_TRACK,303000,303000,2026-06-19T00:30:00Z",
      "Kendrick Lamar,luther,GNX,Hip-Hop/Rap,PLAY_END,NATURAL_END_OF_TRACK,177000,177000,2026-10-11T15:20:00Z",
      "Radiohead,Weird Fishes/Arpeggi,In Rainbows,Alternative,PLAY_END,NATURAL_END_OF_TRACK,318000,318000,2026-11-05T22:40:00Z",
    ].join("\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="Apple Music Play Activity (Sample 2026).csv"',
      },
    });
  }

  if (kind === "apple-xml") {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Tracks</key>
  <dict>
    <key>1</key>
    <dict>
      <key>Track ID</key><integer>1</integer>
      <key>Name</key><string>Nights</string>
      <key>Artist</key><string>Frank Ocean</string>
      <key>Album</key><string>Blonde</string>
      <key>Genre</key><string>R&amp;B/Soul</string>
      <key>Total Time</key><integer>307000</integer>
      <key>Play Count</key><integer>48</integer>
      <key>Skip Count</key><integer>1</integer>
      <key>Play Date UTC</key><date>2026-11-18T23:30:00Z</date>
    </dict>
    <key>2</key>
    <dict>
      <key>Track ID</key><integer>2</integer>
      <key>Name</key><string>BIRDS OF A FEATHER</string>
      <key>Artist</key><string>Billie Eilish</string>
      <key>Album</key><string>HIT ME HARD AND SOFT</string>
      <key>Genre</key><string>Pop</string>
      <key>Total Time</key><integer>210000</integer>
      <key>Play Count</key><integer>39</integer>
      <key>Play Date UTC</key><date>2026-09-22T17:15:00Z</date>
    </dict>
    <key>3</key>
    <dict>
      <key>Track ID</key><integer>3</integer>
      <key>Name</key><string>Let It Happen</string>
      <key>Artist</key><string>Tame Impala</string>
      <key>Album</key><string>Currents</string>
      <key>Genre</key><string>Alternative</string>
      <key>Total Time</key><integer>467000</integer>
      <key>Play Count</key><integer>31</integer>
      <key>Play Date UTC</key><date>2026-10-08T20:10:00Z</date>
    </dict>
  </dict>
</dict>
</plist>`;

    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": 'attachment; filename="Library (Sample 2026).xml"',
      },
    });
  }

  if (kind === "yt-json") {
    const json = JSON.stringify(
      [
        {
          header: "YouTube Music",
          title: "Watched Delilah (pull me out of this)",
          titleUrl: "https://music.youtube.com/watch?v=sample1",
          subtitles: [{ name: "Fred again.. - Topic" }],
          time: "2026-07-12T01:14:00.000Z",
        },
        {
          header: "YouTube Music",
          title: "Watched Aruarian Dance",
          titleUrl: "https://music.youtube.com/watch?v=sample2",
          subtitles: [{ name: "Nujabes - Topic" }],
          time: "2026-08-03T00:42:00.000Z",
        },
        {
          header: "YouTube Music",
          title: "Watched Digital Love",
          titleUrl: "https://music.youtube.com/watch?v=sample3",
          subtitles: [{ name: "Daft Punk - Topic" }],
          time: "2026-09-19T23:05:00.000Z",
        },
      ],
      null,
      2
    );

    return new NextResponse(json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="watch-history (Sample YT Music 2026).json"',
      },
    });
  }

  if (kind === "spotify-json") {
    const json = JSON.stringify(
      [
        {
          ts: "2026-06-15T16:20:00Z",
          ms_played: 133000,
          master_metadata_track_name: "360",
          master_metadata_album_artist_name: "Charli xcx",
          master_metadata_album_album_name: "BRAT",
          skipped: false,
        },
        {
          ts: "2026-07-21T19:05:00Z",
          ms_played: 186000,
          master_metadata_track_name: "10%",
          master_metadata_album_artist_name: "KAYTRANADA",
          master_metadata_album_album_name: "BUBBA",
          skipped: false,
        },
      ],
      null,
      2
    );

    return new NextResponse(json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="Streaming_History_Audio_2026 (Sample).json"',
      },
    });
  }

  return NextResponse.json({ error: "Unknown fixture type." }, { status: 404 });
}
