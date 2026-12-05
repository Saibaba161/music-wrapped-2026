import { ImageResponse } from "next/og";
import { getWrappedReport } from "@/lib/db";
import { getDemoReport, isDemoSlug } from "@/lib/demo/demoReport";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = isDemoSlug(slug) ? await getDemoReport(slug as "demo-2026") : getWrappedReport(slug);
  const r = found?.report;

  const name = r?.displayName && !/^your\b/i.test(r.displayName) ? `${r.displayName.split(/\s+/)[0]}’s` : "My";
  const minutes = r ? r.headline.totalMinutes.toLocaleString("en-US") : "";
  const artists = r?.topArtists.slice(0, 3).map((a) => a.artist) ?? [];
  const covers = Array.from(
    new Set([...(r?.topAlbums ?? []).map((a) => a.artworkUrl), ...(r?.topTracks ?? []).map((t) => t.artworkUrl)].filter(Boolean))
  ).slice(0, 4) as string[];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#d4ff3a", color: "#0d0d0f", padding: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 4, textTransform: "uppercase" }}>Wrapped ’26</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 112, fontWeight: 800, letterSpacing: -5, lineHeight: 0.95 }}>{name}</div>
            <div style={{ fontSize: 112, fontWeight: 800, letterSpacing: -5, lineHeight: 0.95 }}>{`${r?.year ?? 2026} in music`}</div>
            {minutes && (
              <div style={{ display: "flex", marginTop: 28, fontSize: 34 }}>
                <span style={{ background: "#0d0d0f", color: "#d4ff3a", padding: "4px 14px", fontWeight: 700 }}>{minutes} minutes</span>
              </div>
            )}
          </div>
          <div style={{ display: "flex", fontSize: 26, opacity: 0.75 }}>{artists.join(" · ")}</div>
        </div>
        {covers.length >= 4 && (
          <div style={{ display: "flex", flexWrap: "wrap", width: 440, height: 440, alignSelf: "center", transform: "rotate(-5deg)", gap: 10 }}>
            {covers.map((c) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={c} src={c} width={215} height={215} style={{ objectFit: "cover" }} alt="" />
            ))}
          </div>
        )}
      </div>
    ),
    size
  );
}
