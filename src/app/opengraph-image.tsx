import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Wrapped ’26: your year in music, from every app";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f5f3ee", color: "#0d0d0f", padding: 64 }}>
        <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, textTransform: "uppercase" }}>Wrapped ’26</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 128, fontWeight: 800, letterSpacing: -6, lineHeight: 0.92 }}>Your year in music.</div>
          <div style={{ display: "flex", marginTop: 8 }}>
            <span style={{ fontSize: 128, fontWeight: 800, letterSpacing: -6, lineHeight: 1, background: "#d4ff3a", padding: "0 12px" }}>All of it.</span>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 28, opacity: 0.7 }}>Apple Music · YouTube Music · Spotify · Last.fm</div>
      </div>
    ),
    size
  );
}
