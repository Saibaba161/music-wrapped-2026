/**
 * TEMPORARY: finds out what Apple's Replay endpoint will return beyond the documented rankings
 * (play counts, minutes, monthly summaries). Logs response shapes to the server log only.
 * Remove once we know.
 */
const PROBES: [string, string][] = [
  ["base", "/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists,top-albums"],
  ["base-include", "/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists&include=songs,artists"],
  ["ext-playCount", "/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists&extend=playCount"],
  ["ext-plays", "/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists&extend=plays,playCount,listenTime,listenTimeInMinutes,listenDurationInMillis,minutes,totalPlays"],
  ["ext-summary", "/v1/me/music-summaries?filter[year]=latest&views=top-songs&extend=totalListenTime,listenTimeInMinutes,totalMinutes,playCount,milestones"],
  ["ext-views", "/v1/me/music-summaries?filter[year]=latest&views=top-songs,top-artists&extend[song-period-summaries]=playCount,listenTimeInMinutes&extend[artist-period-summaries]=playCount,listenTimeInMinutes"],
  ["year-2026", "/v1/me/music-summaries?filter[year]=2026&views=top-songs"],
  ["month", "/v1/me/music-summaries?filter[year]=latest&filter[period]=month&views=top-songs,top-artists"],
  ["period-month", "/v1/me/music-summaries?filter[year]=latest&period=month&views=top-songs"],
  ["search", "/v1/me/music-summaries/search?filter[year]=latest&views=top-songs"],
  ["search-month", "/v1/me/music-summaries/search?period=month&filter[year]=latest&views=top-songs"],
  ["milestones", "/v1/me/music-summaries/milestones?filter[year]=latest"],
  ["replay-milestones", "/v1/me/replay/milestones?filter[year]=latest"],
];

const cut = (v: unknown, n = 900) => {
  const s = JSON.stringify(v);
  return s && s.length > n ? `${s.slice(0, n)}…` : s;
};

export async function probeReplay(dev: string, user: string): Promise<void> {
  const results = await Promise.all(
    PROBES.map(async ([name, path]) => {
      try {
        const res = await fetch(`https://api.music.apple.com${path}`, {
          headers: { Authorization: `Bearer ${dev}`, "Music-User-Token": user },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        const text = await res.text();
        let body: Record<string, unknown> | null = null;
        try {
          body = JSON.parse(text);
        } catch {}
        const data = (body?.data as Record<string, unknown>[] | undefined) ?? [];
        const first = data[0] ?? {};
        const views = (first.views ?? {}) as Record<string, { data?: Record<string, unknown>[]; meta?: unknown; attributes?: unknown }>;
        const viewInfo = Object.fromEntries(
          Object.entries(views).map(([k, v]) => [
            k,
            { n: v?.data?.length, keys: Object.keys(v ?? {}), meta: v?.meta, attributes: v?.attributes, first: cut(v?.data?.[0], 700) },
          ])
        );
        return {
          name,
          status: res.status,
          topKeys: body ? Object.keys(body) : [],
          meta: cut(body?.meta, 400),
          dataCount: data.length,
          periods: data.slice(0, 14).map((d) => cut(d.attributes, 120)),
          firstKeys: Object.keys(first),
          firstAttrs: cut(first.attributes, 400),
          firstMeta: cut(first.meta, 400),
          viewInfo,
          error: res.ok ? undefined : text.slice(0, 300),
        };
      } catch (e) {
        return { name, error: String(e) };
      }
    })
  );
  for (const r of results) console.info("[replay-probe]", JSON.stringify(r));
}
