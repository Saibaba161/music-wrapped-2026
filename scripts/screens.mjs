#!/usr/bin/env node
/**
 * Screenshot checks: every key screen at three phone sizes and a desktop, with layout rules checked
 * on each and a pixel comparison against the last accepted run.
 *
 *   pnpm screens                         # against http://localhost:3123
 *   pnpm screens --base=https://…        # against any deployment
 *   pnpm screens --only=story --viewports=se,android
 *   pnpm screens --update                # accept this run as the new baseline
 *
 * Output goes to .screens/: current/, baseline/, diff/, issues/ (annotated), sheets/ (contact sheets)
 * and report.html. Exits 1 when a screen breaks a hard rule or a page throws.
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";
import JSZip from "jszip";

/* ------------------------------ Options ------------------------------ */

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return hit.includes("=") ? hit.split("=").slice(1).join("=") : true;
};
const BASE = String(arg("base", process.env.BASE || "http://localhost:3123")).replace(/\/$/, "");
const ONLY = arg("only", "");
const UPDATE = Boolean(arg("update", false));
const OUT = path.resolve(".screens");
const CHROME =
  process.env.CHROME ||
  ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) =>
    fs.existsSync(p)
  );
const FIXTURES = path.resolve("src/lib/__tests__/fixtures");
const DIFF_LIMIT = 0.01; // share of pixels that may change before a screen is called changed

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1";
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 15; SM-A356E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
const MAC_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const INSTAGRAM_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 19_1; en_IN; en; scale=3.00; 1179x2556; 652087131)";

const ALL_VIEWPORTS = {
  se: { label: "iPhone SE", width: 375, height: 667, phone: true, ua: IPHONE_UA },
  iphone: { label: "iPhone", width: 390, height: 844, phone: true, ua: IPHONE_UA },
  android: { label: "Android", width: 360, height: 780, phone: true, ua: ANDROID_UA },
  desktop: { label: "Desktop", width: 1440, height: 900, phone: false, ua: MAC_UA },
};
const VIEWPORTS = Object.entries(ALL_VIEWPORTS).filter(
  ([k]) => !arg("viewports") || String(arg("viewports")).split(",").includes(k)
);

/* ------------------------------ Layout rules, run inside the page ------------------------------ */

// Returns problems as { rule, level: "fail" | "warn", text, rect }.
function layoutRules({ phone, width }) {
  const issues = [];
  // Phones widen the layout to fit an over-wide page (it opens zoomed out), so measure against the device
  const vw = width;
  const add = (rule, level, text, r) =>
    issues.push({ rule, level, text: String(text).trim().replace(/\s+/g, " ").slice(0, 80), rect: r && { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height } });

  // A full-screen layer (the story, a dialog) hides everything under it
  const layers = [...document.querySelectorAll("body *")].filter((el) => {
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed") return false;
    const r = el.getBoundingClientRect();
    const opaque = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
    return r.width >= vw * 0.95 && r.height >= innerHeight * 0.95 && (opaque || el.getAttribute("role") === "dialog");
  });
  const top = layers[layers.length - 1];
  // Card previews (finale grid, report, landing) are full cards shrunk on purpose; the story checks them full size
  const thumbnail = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.containerType && cs.containerType !== "normal" && a.getBoundingClientRect().width < Math.min(vw * 0.6, 360)) return true;
    }
    return false;
  };
  const ignored = (el) => el.closest("[aria-hidden='true'], [data-screens-ignore]") || (top && !top.contains(el)) || thumbnail(el);
  const visible = (el) =>
    el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) ?? true;
  // The ancestors whose box cuts off what's inside them
  const clippers = (el) => {
    const out = [];
    // The text's own element counts too: that's where "truncate" clips
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible" || cs.clipPath !== "none") out.push(a);
    }
    return out;
  };
  const intersect = (a, b) => {
    const x = Math.max(a.left, b.left), y = Math.max(a.top, b.top);
    const r = Math.min(a.right, b.right), btm = Math.min(a.bottom, b.bottom);
    return r > x && btm > y ? new DOMRect(x, y, r - x, btm - y) : null;
  };
  const area = (r) => (r ? r.width * r.height : 0);
  const intentionallyCut = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.textOverflow === "ellipsis" || (cs.webkitLineClamp && cs.webkitLineClamp !== "none")) return true;
      if (a.hasAttribute("data-marquee")) return true;
    }
    return false;
  };

  // 1. Sideways scroll
  const pageWidth = Math.max(document.documentElement.scrollWidth, window.innerWidth);
  if (pageWidth > vw + 1)
    add("too-wide", "fail", `page is ${pageWidth}px wide on a ${vw}px screen${phone ? ", so phones open it zoomed out" : " and scrolls sideways"}`);

  // 2. Every piece of text, line by line, cut down to the part you can actually see
  const clip = (r, boxes) => {
    let out = r;
    for (const b of boxes) {
      out = intersect(out, b);
      if (!out) return null;
    }
    return out;
  };
  const union = (rs) =>
    rs.reduce((u, r) => (u ? new DOMRect(Math.min(u.left, r.left), Math.min(u.top, r.top), Math.max(u.right, r.right) - Math.min(u.left, r.left), Math.max(u.bottom, r.bottom) - Math.min(u.top, r.top)) : r), null);
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent ?? "";
    if (!text.trim()) continue;
    const el = node.parentElement;
    if (!el || ignored(el) || !visible(el) || ["SCRIPT", "STYLE", "NOSCRIPT", "TITLE"].includes(el.tagName)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const raw = [...range.getClientRects()].filter((r) => r.width >= 1 && r.height >= 1);
    if (!raw.length) continue;
    const cutters = clippers(el);
    const boxes = cutters.map((c) => c.getBoundingClientRect());
    const lines = raw.map((r) => clip(r, boxes)).filter(Boolean);
    // A card half-visible at the edge of a sideways rail is normal; only fixed boxes "cut off" text
    const scroller = (c) => /auto|scroll/.test(getComputedStyle(c).overflowX + getComputedStyle(c).overflowY);
    const fixedBoxes = cutters.filter((c) => !scroller(c)).map((c) => c.getBoundingClientRect());
    const kept = raw.map((r) => clip(r, fixedBoxes)).filter(Boolean);
    if (!lines.length) continue; // scrolled away inside a carousel or clipped on purpose
    const full = union(raw);
    const shown = union(lines);
    const cs = getComputedStyle(el);
    texts.push({ el, text, lines, shown, fixed: isFixed(el) });

    // 3. Text cut off by a box around it
    const seen = kept.reduce((s, r) => s + area(r), 0);
    const total = raw.reduce((s, r) => s + area(r), 0);
    // Inside a sideways rail, a card peeking at the edge is how carousels look
    const inRail = cutters.some(scroller);
    if (seen < total * 0.92 && !inRail && !intentionallyCut(el)) add("text-cut-off", "fail", text, full);
    // 4. Text running off the side of the screen
    if (shown.right > vw + 1 || shown.left < -1) add("off-screen", "fail", text, shown);
    // 5. Text too small to read on a phone
    if (phone && parseFloat(cs.fontSize) < 10.5 && text.trim().length > 2) add("tiny-text", "warn", `${text} (${parseFloat(cs.fontSize).toFixed(1)}px)`, full);
  }

  function isFixed(el) {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const p = getComputedStyle(a).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  }

  // 6. Text drawn over other text. Line boxes carry leading above and below the letters, so trim it.
  const ink = (r) => new DOMRect(r.left, r.top + r.height * 0.2, r.width, r.height * 0.6);
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      // A pinned bar over scrolling text is normal; rule 7 checks the page's end clears it
      if (a.fixed !== b.fixed) continue;
      if (!intersect(a.shown, b.shown)) continue;
      for (const la of a.lines) {
        let hit = null;
        for (const lb of b.lines) {
          const h = intersect(ink(la), ink(lb));
          if (h && area(h) > Math.min(area(ink(la)), area(ink(lb))) * 0.2 && h.height > 3) hit = h;
        }
        if (hit) {
          add("overlapping-text", "fail", `"${a.text.trim()}" over "${b.text.trim()}"`, hit);
          break;
        }
      }
    }
  }

  // 7. Content hidden under a bar pinned to the bottom (checked with the page scrolled to its end)
  const bars = [...document.querySelectorAll("body *")].filter((el) => {
    if (ignored(el) || !visible(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed" && cs.position !== "sticky") return false;
    const r = el.getBoundingClientRect();
    return r.height > 20 && r.width > vw * 0.5 && r.bottom >= innerHeight - 2 && r.top > innerHeight * 0.5;
  });
  for (const bar of bars) {
    const br = bar.getBoundingClientRect();
    for (const t of texts) {
      if (bar.contains(t.el) || t.fixed) continue;
      const hit = intersect(t.shown, br);
      if (hit && area(hit) > area(t.shown) * 0.3) add("under-bottom-bar", "fail", t.text, t.shown);
    }
  }

  // 8. Things to tap that are too small for a thumb
  if (phone) {
    for (const el of document.querySelectorAll("a[href], button, [role=button], [role=radio], input:not([type=hidden]), select")) {
      if (ignored(el) || !visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const inline = getComputedStyle(el).display === "inline" && el.closest("p");
      if (!inline && (r.width < 32 || r.height < 32)) add("small-tap-target", "warn", el.getAttribute("aria-label") || el.textContent || el.tagName, r);
    }
  }

  // 9. Images that didn't load
  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0 && visible(img) && img.getBoundingClientRect().width > 0)
      add("broken-image", "fail", img.currentSrc || img.src, img.getBoundingClientRect());
  }

  // Keep one of each rule per spot
  const seen = new Set();
  return issues.filter((i) => {
    const k = `${i.rule}|${i.text}|${Math.round(i.rect?.x ?? 0)}|${Math.round(i.rect?.y ?? 0)}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

/* ------------------------------ Helpers ------------------------------ */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const pageErrors = [];
for (const d of ["current", "diff", "issues", "sheets"]) {
  fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, d), { recursive: true });
}
fs.mkdirSync(path.join(OUT, "baseline"), { recursive: true });

async function newPage(browser, vpKey, { ua } = {}) {
  const vp = ALL_VIEWPORTS[vpKey];
  const page = await browser.newPage();
  await page.setUserAgent(ua ?? vp.ua);
  await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.phone, hasTouch: vp.phone, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(() => {
    // Silent, instant pages: no audio, animations jump to their end
    HTMLMediaElement.prototype.play = function () {
      return Promise.resolve();
    };
    const style = () => {
      const s = document.createElement("style");
      s.textContent =
        "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}nextjs-portal{display:none!important}";
      document.head.appendChild(s);
    };
    if (document.head) style();
    else document.addEventListener("DOMContentLoaded", style);
  });
  page.on("pageerror", (e) => pageErrors.push({ vp: vpKey, url: page.url(), message: e.message }));
  page.on("console", (m) => {
    if (m.type() === "error" && !/NotAllowedError|favicon|Failed to load resource/i.test(m.text()))
      pageErrors.push({ vp: vpKey, url: page.url(), message: `console: ${m.text().slice(0, 200)}` });
  });
  page.on("response", (r) => {
    if (r.status() >= 500 && r.url().startsWith(BASE)) pageErrors.push({ vp: vpKey, url: r.url(), message: `HTTP ${r.status()}` });
  });
  return page;
}

async function settle(page, ms = 400) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = [...document.images].filter((i) => !i.complete);
    await Promise.race([Promise.all(imgs.map((i) => new Promise((r) => (i.onload = i.onerror = r)))), new Promise((r) => setTimeout(r, 6000))]);
  });
  await sleep(ms);
}

async function shot(page, vpKey, name, { fullPage = false } = {}) {
  if (ONLY && !name.includes(ONLY)) return;
  const vp = ALL_VIEWPORTS[vpKey];
  await settle(page);
  // Read down the page like a person, so sections that fade in as they scroll into view have appeared
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(innerHeight * 0.7)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
  });
  await sleep(400);
  // Bottom bars are checked with the page at its end, where the last content has to clear them
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await sleep(250);
  const issues = (await page.evaluate(layoutRules, { phone: vp.phone, width: vp.width })).filter((i) => i.rule === "under-bottom-bar");
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(250);
  issues.push(...(await page.evaluate(layoutRules, { phone: vp.phone, width: vp.width })).filter((i) => i.rule !== "under-bottom-bar"));

  const file = `${vpKey}/${name}.png`;
  const cur = path.join(OUT, "current", file);
  fs.mkdirSync(path.dirname(cur), { recursive: true });
  await page.screenshot({ path: cur, fullPage });

  // Outline the problems on a copy
  if (issues.length) {
    const boxes = issues
      .filter((i) => i.rect)
      .map(
        (i) =>
          `<rect x="${i.rect.x}" y="${i.rect.y}" width="${Math.max(i.rect.w, 2)}" height="${Math.max(i.rect.h, 2)}" fill="none" stroke="${i.level === "fail" ? "#ff1a1a" : "#ff9900"}" stroke-width="3"/>`
      )
      .join("");
    const meta = await sharp(cur).metadata();
    const out = path.join(OUT, "issues", file);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(cur)
      .composite([{ input: Buffer.from(`<svg width="${meta.width}" height="${meta.height}" xmlns="http://www.w3.org/2000/svg">${boxes}</svg>`) }])
      .toFile(out);
  }

  // Compare with the accepted baseline
  const base = path.join(OUT, "baseline", file);
  let diff = null;
  if (fs.existsSync(base) && !UPDATE) {
    const a = PNG.sync.read(fs.readFileSync(base));
    const b = PNG.sync.read(fs.readFileSync(cur));
    if (a.width !== b.width || a.height !== b.height) {
      diff = { changed: 1, note: `size ${a.width}×${a.height} → ${b.width}×${b.height}` };
    } else {
      const d = new PNG({ width: a.width, height: a.height });
      const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.15 });
      diff = { changed: n / (a.width * a.height) };
      if (diff.changed > DIFF_LIMIT) {
        const dp = path.join(OUT, "diff", file);
        fs.mkdirSync(path.dirname(dp), { recursive: true });
        fs.writeFileSync(dp, PNG.sync.write(d));
      }
    }
  }
  if (UPDATE || !fs.existsSync(base)) {
    fs.mkdirSync(path.dirname(base), { recursive: true });
    fs.copyFileSync(cur, base);
  }
  results.push({ vp: vpKey, name, file, issues, diff });
  const fails = issues.filter((i) => i.level === "fail").length;
  const warns = issues.length - fails;
  const changed = diff && diff.changed > DIFF_LIMIT ? ` changed ${diff.note ?? `${(diff.changed * 100).toFixed(1)}%`}` : "";
  console.log(`  ${fails ? "✗" : warns ? "!" : "✓"} ${vpKey.padEnd(8)} ${name}${fails ? ` ${fails} fail` : ""}${warns ? ` ${warns} warn` : ""}${changed}`);
}

async function post(urlPath, body) {
  const res = await fetch(`${BASE}${urlPath}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${urlPath}: ${json.error ?? res.status}`);
  return json;
}

/* ------------------------------ Test data ------------------------------ */

// A Wrapped from Apple sign-in alone: Replay rankings, no minutes
async function makeRankedWrapped() {
  const songs = [
    ["Illuminati", "Sushin Shyam", "Aavesham"], ["Jaada", "Sushin Shyam", "Aavesham"], ["Galatta", "Sushin Shyam", "Aavesham"],
    ["Kuthanthram", "Sushin Shyam", "Manjummel Boys"], ["Hukum - Thalaivar Alappara", "Anirudh Ravichander", "Jailer"],
    ["Chuttamalle", "Shilpa Rao", "Devara Part 1"], ["Samajavaragamana", "Sid Sriram", "Ala Vaikunthapurramuloo"],
    ["Kurchi Madathapetti", "Thaman S", "Guntur Kaaram"], ["Fear Song", "Anirudh Ravichander", "Devara Part 1"],
    ["Golden Sparrow", "G. V. Prakash", "Nilavuku En Mel Ennadi Kobam"], ["Naa Ready", "Anirudh Ravichander", "Leo"],
    ["Kesariya", "Arijit Singh", "Brahmastra"],
  ];
  const ranked = (list, key) => list.map((x, i) => ({ rank: i + 1, platform: "apple_music", ...key(x) }));
  const bundle = {
    id: "screens-replay",
    platform: "apple_music",
    label: "Apple Music sign-in",
    ingestionMethod: "musickit",
    events: [],
    rawCount: 0,
    warnings: [],
    summary: {
      platform: "apple_music",
      year: 2026,
      topSongs: ranked(songs, ([name, artist, album]) => ({ name, artist, album, genre: "Malayalam" })),
      topArtists: ranked(["Sushin Shyam", "Anirudh Ravichander", "Sid Sriram", "Shilpa Rao", "Thaman S", "Arijit Singh"], (name) => ({ name })),
      topAlbums: ranked([["Aavesham", "Sushin Shyam"], ["Jailer", "Anirudh Ravichander"], ["Devara Part 1", "Anirudh Ravichander"], ["Guntur Kaaram", "Thaman S"]], ([name, artist]) => ({ name, artist })),
    },
  };
  const { report } = await post("/api/wrapped/generate", { bundles: [bundle], displayName: "Giri", publish: false });
  // The same link every run; its owner token is kept next to the screenshots so it can be replaced
  const tokenFile = path.join(OUT, "ranked-owner.txt");
  const ownerToken = fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, "utf8").trim() : undefined;
  const res = await fetch(`${BASE}/api/wrapped/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ report, customSlug: "screens-replay", ownerToken }),
  });
  // Made before links had owners: take a fresh link instead
  const out = res.ok ? await res.json() : await post("/api/wrapped/publish", { report });
  fs.mkdirSync(OUT, { recursive: true });
  if (out.ownerToken && res.ok) fs.writeFileSync(tokenFile, out.ownerToken);
  return out.slug;
}

async function appleZip() {
  const dir = "Apple_Media_Services/Apple Music Activity/";
  const inner = new JSZip();
  for (const f of ["Apple Music Play Activity.csv", "Apple Music - Play History Daily Tracks.csv", "Apple Music Library Tracks.json"])
    inner.file(dir + f, fs.readFileSync(path.join(FIXTURES, "apple-2026", f)));
  const outer = new JSZip();
  outer.file("Apple_Media_Services.zip", await inner.generateAsync({ type: "uint8array" }));
  const out = path.join(OUT, "Apple Media Services information.zip");
  fs.writeFileSync(out, await outer.generateAsync({ type: "uint8array" }));
  return out;
}

/* ------------------------------ Screens ------------------------------ */

async function story(page, vpKey, slug, prefix) {
  await page.goto(`${BASE}/w/${slug}`, { waitUntil: "networkidle2" });
  await page.waitForSelector("[data-card]", { timeout: 20000 });
  // Hold the story still so each card is captured whole
  await page.evaluate(() => document.querySelector("[aria-label='Pause']")?.click());
  const seen = [];
  for (let i = 0; i < 20; i++) {
    const id = await page.evaluate(() => document.querySelector("[data-card]")?.getAttribute("data-card"));
    if (!id || seen.includes(id)) break;
    seen.push(id);
    await sleep(500);
    await shot(page, vpKey, `${prefix}-${String(i + 1).padStart(2, "0")}-${id}`);
    await page.keyboard.press("ArrowRight");
    await sleep(350);
  }
  // Past the last card: the finale
  await page.waitForFunction(() => !document.querySelector("[data-card]") || /That’s/.test(document.body.innerText), { timeout: 8000 }).catch(() => {});
  await shot(page, vpKey, `${prefix}-finale`, { fullPage: true });
  return seen;
}

async function run() {
  if (!CHROME) throw new Error("Chrome not found. Set CHROME=/path/to/chrome.");
  const ping = await fetch(BASE).catch(() => null);
  if (!ping?.ok) throw new Error(`${BASE} isn't answering. Start the app (pnpm dev -p 3123) or pass --base=.`);
  console.log(`Screens of ${BASE}${UPDATE ? " (updating baseline)" : ""}\n`);

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const ranked = await makeRankedWrapped();
  const zip = await appleZip();
  let fileSlug = null;

  try {
    for (const [vpKey, vp] of VIEWPORTS) {
      console.log(`${vp.label} ${vp.width}×${vp.height}`);
      let page = await newPage(browser, vpKey);
      // One broken step is recorded as a failure; the rest of the run carries on
      const step = async (label, fn) => {
        try {
          await fn();
        } catch (e) {
          pageErrors.push({ vp: vpKey, url: label, message: `step failed: ${String(e.message).split("\n")[0]}` });
          console.log(`  ✗ ${vpKey.padEnd(8)} ${label}: ${String(e.message).split("\n")[0]}`);
        }
      };

      await step("landing", async () => {
        await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
        await shot(page, vpKey, "landing", { fullPage: true });
      });

      await step("start", async () => {
        await page.goto(`${BASE}/start`, { waitUntil: "networkidle2" });
        await shot(page, vpKey, "start-pick", { fullPage: true });
        await page.goto(`${BASE}/start?app=apple`, { waitUntil: "networkidle2" });
        await shot(page, vpKey, "start-apple", { fullPage: true });
      });

      // Adding Apple's privacy zip: the "ready" moment, then the ready list
      await step("add Apple zip", async () => {
        await page.goto(`${BASE}/start?app=apple`, { waitUntil: "networkidle2" });
        await page.evaluate(() => [...document.querySelectorAll("[role=radio]")].find((b) => b.innerText.includes("Full history"))?.click());
        await shot(page, vpKey, "start-apple-file", { fullPage: true });
        const input = await page.waitForSelector("input[type=file]");
        await input.uploadFile(zip);
        // Phones say "Apple Music is ready"; desktop lists it under "In your Wrapped"
        await page.waitForFunction(() => /is ready|In your Wrapped/.test(document.body.innerText), { timeout: 20000 });
        await shot(page, vpKey, "start-apple-added");
        await page.waitForFunction(() => /Reveal my/.test(document.body.innerText), { timeout: 10000 });
        await shot(page, vpKey, "start-ready", { fullPage: true });
        if (!fileSlug) {
          await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /Reveal my/.test(b.innerText))?.click());
          await page.waitForFunction(() => /\/w\//.test(location.pathname), { timeout: 60000 });
          fileSlug = new URL(page.url()).pathname.split("/").pop();
        }
      });

      // The lone Play Activity file gets a clear message
      await step("Play Activity alone", async () => {
        await page.goto(`${BASE}/start?app=apple`, { waitUntil: "networkidle2" });
        await page.evaluate(() => [...document.querySelectorAll("[role=radio]")].find((b) => b.innerText.includes("Full history"))?.click());
        await (await page.waitForSelector("input[type=file]")).uploadFile(path.join(FIXTURES, "apple-2026", "Apple Music Play Activity.csv"));
        await page.waitForFunction(() => /whole zip/.test(document.body.innerText), { timeout: 20000 });
        await shot(page, vpKey, "start-apple-error", { fullPage: true });
      });

      // The sample Wrapped, Apple sign-in only (rankings, no minutes), and a small one from Apple's zip
      for (const [label, slug, prefix] of [
        ["sample Wrapped", "demo-2026", "story"],
        ["Replay-only Wrapped", ranked, "ranked"],
        ["Wrapped from a file", fileSlug, "file"],
      ]) {
        if (!slug) continue;
        await step(label, async () => {
          await story(page, vpKey, slug, prefix);
          await page.goto(`${BASE}/w/${slug}?view=dashboard`, { waitUntil: "networkidle2" });
          await shot(page, vpKey, prefix === "story" ? "report" : `${prefix}-report`, { fullPage: true });
        });
      }

      // A link opened inside Instagram
      if (vp.phone) {
        await page.close();
        page = await newPage(browser, vpKey, { ua: INSTAGRAM_UA });
        await step("Instagram browser", async () => {
          await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
          await shot(page, vpKey, "landing-instagram");
        });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  await writeReport();
}

/* ------------------------------ Report ------------------------------ */

async function writeReport() {
  // One contact sheet per viewport, so a whole run can be eyeballed at once
  for (const [vpKey] of VIEWPORTS) {
    const mine = results.filter((r) => r.vp === vpKey);
    if (!mine.length) continue;
    const thumbW = ALL_VIEWPORTS[vpKey].phone ? 195 : 360;
    const thumbH = ALL_VIEWPORTS[vpKey].phone ? 420 : 225;
    const cols = ALL_VIEWPORTS[vpKey].phone ? 8 : 4;
    const pad = 28;
    const rows = Math.ceil(mine.length / cols);
    const tiles = await Promise.all(
      mine.map(async (r, i) => {
        const src = fs.existsSync(path.join(OUT, "issues", r.file)) ? path.join(OUT, "issues", r.file) : path.join(OUT, "current", r.file);
        // Shrink to the tile's width and keep the top, so nothing is cropped from the sides
        const scaled = await sharp(src).resize({ width: thumbW }).png().toBuffer();
        const { height = thumbH } = await sharp(scaled).metadata();
        const img = await sharp(scaled).extract({ left: 0, top: 0, width: thumbW, height: Math.min(height, thumbH) }).png().toBuffer();
        const label = Buffer.from(
          `<svg width="${thumbW}" height="${pad}" xmlns="http://www.w3.org/2000/svg"><text x="2" y="18" font-family="Helvetica" font-size="13" fill="${r.issues.some((x) => x.level === "fail") ? "#d00" : "#111"}">${r.name.replace(/&/g, "&amp;").slice(0, 30)}</text></svg>`
        );
        const x = (i % cols) * (thumbW + 10);
        const y = Math.floor(i / cols) * (thumbH + pad + 10);
        return [
          { input: label, left: x, top: y },
          { input: img, left: x, top: y + pad },
        ];
      })
    );
    await sharp({ create: { width: cols * (thumbW + 10), height: rows * (thumbH + pad + 10), channels: 3, background: "#ffffff" } })
      .composite(tiles.flat())
      .png()
      .toFile(path.join(OUT, "sheets", `${vpKey}.png`));
  }

  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ base: BASE, results, pageErrors }, null, 2));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const rows = results
    .map((r) => {
      const img = fs.existsSync(path.join(OUT, "issues", r.file)) ? `issues/${r.file}` : `current/${r.file}`;
      const diff = r.diff && r.diff.changed > DIFF_LIMIT ? `<a href="diff/${r.file}">changed ${esc(r.diff.note ?? `${(r.diff.changed * 100).toFixed(1)}%`)}</a>` : "";
      const list = r.issues.map((i) => `<li class="${i.level}"><b>${i.rule}</b> ${esc(i.text)}</li>`).join("");
      return `<figure><a href="${img}"><img src="${img}" loading="lazy"></a><figcaption><b>${r.vp}</b> ${esc(r.name)} ${diff}<ul>${list}</ul></figcaption></figure>`;
    })
    .join("\n");
  const errs = pageErrors.map((e) => `<li class="fail">${esc(e.vp)} ${esc(e.url)}: ${esc(e.message)}</li>`).join("");
  fs.writeFileSync(
    path.join(OUT, "report.html"),
    `<!doctype html><meta charset="utf-8"><title>Screens</title><style>body{font:14px system-ui;margin:24px;background:#f5f3ee}figure{display:inline-block;vertical-align:top;width:220px;margin:0 12px 24px 0}img{width:100%;border:1px solid #ccc;background:#fff}ul{padding-left:16px;margin:4px 0}.fail{color:#c00}.warn{color:#b60}</style><h1>Screens of ${esc(BASE)}</h1><ul>${errs}</ul>${rows}`
  );

  const fails = results.filter((r) => r.issues.some((i) => i.level === "fail"));
  const warns = results.filter((r) => r.issues.some((i) => i.level === "warn"));
  const changed = results.filter((r) => r.diff && r.diff.changed > DIFF_LIMIT);
  console.log(
    `\n${results.length} screens · ${fails.length} with failures · ${warns.length} with warnings · ${changed.length} changed since baseline · ${pageErrors.length} page errors`
  );
  for (const e of pageErrors) console.log(`  page error ${e.vp} ${e.url}: ${e.message}`);
  console.log(`Report: ${path.join(OUT, "report.html")}`);
  if (fails.length || pageErrors.length) process.exitCode = 1;
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
