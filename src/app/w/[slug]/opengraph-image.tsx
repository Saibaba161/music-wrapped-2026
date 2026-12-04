import { ImageResponse } from "next/og";
import { getWrappedReport } from "@/lib/db";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const found = getWrappedReport(slug);

  const displayName = found?.report.displayName ?? "Music Wrapped";
  const year = found?.report.year ?? 2026;
  const minutes = found?.report.headline.totalMinutes.toLocaleString() ?? "2026";
  const topArtist = found?.report.topArtists[0]?.artist ?? "Universal Sound";
  const archetype = found?.report.persona.archetype ?? "Year in Sound";
  const platforms =
    found?.report.platforms.map((p) => p.name).join(" · ") ??
    "Apple Music · YouTube Music · Spotify";
  const accent = found?.report.accentPalette.primary ?? "#FA2D48";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 68px",
          backgroundImage: "linear-gradient(135deg, #07070A 0%, #161422 55%, #1F101A 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 20,
            letterSpacing: "0.18em",
            color: "rgba(255,255,255,0.65)",
            textTransform: "uppercase",
          }}
        >
          <span>{`MUSIC WRAPPED ${year}`}</span>
          <span style={{ color: accent }}>{platforms}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 700, lineHeight: 1.05 }}>
            {`${displayName}'s ${year}`}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "rgba(255,255,255,0.72)" }}>
            {archetype}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 48,
            padding: "28px 36px",
            borderRadius: 24,
            backgroundColor: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.14)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: 16,
                color: "rgba(255,255,255,0.5)",
                letterSpacing: "0.15em",
              }}
            >
              MINUTES
            </span>
            <span style={{ fontSize: 46, fontWeight: 700, marginTop: 6 }}>
              {minutes}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: 16,
                color: "rgba(255,255,255,0.5)",
                letterSpacing: "0.15em",
              }}
            >
              #1 ARTIST
            </span>
            <span style={{ fontSize: 46, fontWeight: 700, marginTop: 6 }}>
              {topArtist}
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
