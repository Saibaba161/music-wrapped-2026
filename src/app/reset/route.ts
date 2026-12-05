/**
 * Unlisted: /reset wipes everything this site keeps in the visitor's browser (saved Wrappeds,
 * the Apple Music sign-in token, caches) via the Clear-Site-Data header, then starts over.
 */
export function GET() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Starting fresh</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f3ee;color:#0d0d0f;font:500 18px/1.4 system-ui,sans-serif}</style></head>
<body><p>Your data is cleared. Starting fresh…</p>
<script>try{localStorage.clear();sessionStorage.clear()}catch(e){}setTimeout(function(){location.replace("/start")},1200)</script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Clear-Site-Data": '"cache", "cookies", "storage"',
    },
  });
}
