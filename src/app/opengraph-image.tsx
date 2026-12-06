import { ImageResponse } from "next/og";
import { APP_DOTS, Brand, INK, LIME, PAPER, ogFonts } from "@/lib/og";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Wrapped ’26: your year in music, from every app";

// The sample's months, as in the hero card on the site
const BARS = [0.42, 0.44, 0.5, 0.58, 0.64, 0.7, 0.86, 0.36, 0.56, 1, 0.74, 0.06];

export default async function OpenGraphImage() {
  const display = { fontFamily: "Display", fontWeight: 800 } as const;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, color: INK, fontFamily: "Geist", position: "relative", overflow: "hidden" }}>
        {/* Left: the promise */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "52px 0 52px 64px", width: 700 }}>
          <Brand />
          <div style={{ display: "flex", flexDirection: "column", ...display, fontSize: 128, lineHeight: 0.86, letterSpacing: -2.5 }}>
            <div>Your year</div>
            <div>in music.</div>
            <div style={{ display: "flex", marginTop: 10 }}>
              <span style={{ background: LIME, padding: "6px 16px 0 12px" }}>All of it.</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {APP_DOTS.map((a) => (
              <div
                key={a.name}
                style={{ display: "flex", alignItems: "center", gap: 7, border: "1.5px solid rgba(13,13,15,0.14)", borderRadius: 999, padding: "6px 12px 6px 9px", fontSize: 17, fontWeight: 500 }}
              >
                <div style={{ width: 12, height: 12, borderRadius: 3, background: a.color }} />
                {a.name}
              </div>
            ))}
          </div>
        </div>

        {/* Right: the card stack from the hero */}
        <div style={{ display: "flex", position: "absolute", left: 742, top: 70, width: 380, height: 640 }}>
          <div style={{ position: "absolute", left: 92, top: 26, width: 340, height: 600, borderRadius: 30, background: "#ff5a1f", transform: "rotate(9deg)" }} />
          <div style={{ position: "absolute", left: 48, top: 10, width: 340, height: 600, borderRadius: 30, background: INK, transform: "rotate(4deg)" }} />
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 340,
              height: 600,
              borderRadius: 30,
              background: LIME,
              transform: "rotate(-3deg)",
              boxShadow: "0 40px 80px -30px rgba(13,13,15,0.55)",
              display: "flex",
              flexDirection: "column",
              padding: "28px 26px",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>You listened for</div>
            <div style={{ ...display, fontSize: 104, lineHeight: 0.9, letterSpacing: -2, marginTop: 22 }}>37,142</div>
            <div style={{ ...display, fontSize: 48, lineHeight: 1, letterSpacing: -1 }}>minutes.</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120, marginTop: 52 }}>
              {BARS.map((h, i) => (
                <div key={i} style={{ width: 19, height: Math.max(4, h * 120), background: INK, borderRadius: 2 }} />
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Mono", fontSize: 12, marginTop: 8, opacity: 0.7 }}>
              {"JFMAMJJASOND".split("").map((m, i) => (
                <span key={i} style={{ width: 19, textAlign: "center" }}>
                  {m}
                </span>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${INK}`, marginTop: 22, paddingTop: 12, fontSize: 17 }}>
              <span>minutes a day</span>
              <span style={{ ...display, fontSize: 30 }}>121</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() }
  );
}
