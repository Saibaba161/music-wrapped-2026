import { ImageResponse } from "next/og";
import { getWrappedReport } from "@/lib/db";
import { getDemoReport, isDemoSlug } from "@/lib/demo/demoReport";
import { Brand, INK, LIME, OgRun, PAPER, ogFonts, ogText, type OgText } from "@/lib/og";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = isDemoSlug(slug) ? await getDemoReport(slug as "demo-2026") : await getWrappedReport(slug);
  const r = found?.report;

  const first = r?.displayName && !/^your\b/i.test(r.displayName) ? r.displayName.trim().split(/\s+/)[0] : "";
  const name = first ? `${first}’s` : "My";
  const year = r?.year ?? 2026;
  const minutes = r && r.headline.totalMinutes > 0 ? r.headline.totalMinutes.toLocaleString("en-US") : "";
  const covers = Array.from(
    new Set([...(r?.topAlbums ?? []).map((a) => a.artworkUrl), ...(r?.topTracks ?? []).map((t) => t.artworkUrl)].filter(Boolean))
  ).slice(0, 4) as string[];
  const withArt = covers.length > 0;
  // As many top artists as fit on one line beside the card
  const picked: string[] = [];
  for (const a of r?.topArtists.slice(0, 3) ?? []) {
    if (picked.length && [...picked, a.artist].join(" · ").length > (withArt ? 42 : 80)) break;
    picked.push(a.artist);
  }

  // Long names shrink to fit the column
  const column = withArt ? 600 : 1060;
  const nameSize = Math.min(168, Math.floor(column / (Math.max(name.length, 4) * 0.5)));
  const display = { fontFamily: "Display", fontWeight: 800 } as const;

  // Telugu and Tamil come back as pictures; anything that can't be drawn is left out
  const [nameRun, cardName, ...artistRuns] = await Promise.all([
    ogText(name, { size: 128, color: INK, style: "display", maxWidth: column }),
    first ? ogText(first, { size: 17, color: PAPER, style: "text", maxWidth: 180 }) : null,
    ...picked.map((a) => ogText(a, { size: 26, color: INK, style: "text", maxWidth: column })),
  ]);
  const artists = artistRuns.filter((a): a is OgText => a !== null);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: LIME, color: INK, fontFamily: "Geist", position: "relative", overflow: "hidden" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "52px 0 52px 64px", width: withArt ? 680 : 1136 }}>
          <Brand />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", ...display, fontSize: nameSize, lineHeight: 0.88, letterSpacing: -3, marginBottom: nameRun && "src" in nameRun ? 4 : 0 }}>
              <OgRun t={nameRun ?? { text: "My" }} />
            </div>
            <div style={{ ...display, fontSize: 168, lineHeight: 0.88, letterSpacing: -3 }}>{`${year}.`}</div>
            {minutes && (
              <div style={{ display: "flex", marginTop: 26 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10, background: INK, color: LIME, borderRadius: 999, padding: "10px 24px 8px" }}>
                  <span style={{ ...display, fontSize: 44, lineHeight: 1 }}>{minutes}</span>
                  <span style={{ fontSize: 22, fontWeight: 600, color: PAPER }}>minutes</span>
                </div>
              </div>
            )}
          </div>
          {artists.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontFamily: "Mono", fontSize: 16, letterSpacing: 1.5, opacity: 0.6 }}>TOP ARTISTS</div>
              <div style={{ display: "flex", alignItems: "center", fontSize: 26, fontWeight: 600, letterSpacing: -0.3 }}>
                {artists.map((a, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center" }}>
                    {i > 0 && <span style={{ margin: "0 10px" }}>·</span>}
                    <OgRun t={a} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", fontSize: 24, fontWeight: 500, opacity: 0.7 }}>Your year in music, from every app.</div>
          )}
        </div>

        {withArt && (
          // The cover card from the story, tilted like a poster on a wall
          <div
            style={{
              position: "absolute",
              left: 720,
              top: 56,
              width: 420,
              height: 640,
              borderRadius: 32,
              background: INK,
              transform: "rotate(4deg)",
              boxShadow: "0 50px 90px -30px rgba(13,13,15,0.6)",
              display: "flex",
              flexDirection: "column",
              padding: 26,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", color: PAPER, fontSize: 17, fontWeight: 600 }}>
              <span>Wrapped ’26</span>
              <div style={{ display: "flex", opacity: 0.55 }}>
                <OgRun t={cardName ?? { text: "Your 2026" }} />
              </div>
            </div>
            {covers.length >= 4 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
                {covers.map((c, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={c}
                    src={c}
                    width={178}
                    height={178}
                    alt=""
                    style={{ objectFit: "cover", borderRadius: 10, transform: `rotate(${[-3, 2, 2, -2][i]}deg)` }}
                  />
                ))}
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={covers[0]} width={368} height={368} alt="" style={{ objectFit: "cover", borderRadius: 12, marginTop: 24 }} />
            )}
            <div style={{ display: "flex", ...display, color: PAPER, fontSize: 62, lineHeight: 0.9, letterSpacing: -1.5, marginTop: 26 }}>
              <span>
                Your 2026, <span style={{ background: LIME, color: INK, padding: "2px 8px 0" }}>all of it.</span>
              </span>
            </div>
          </div>
        )}
      </div>
    ),
    { ...size, fonts: await ogFonts() }
  );
}
