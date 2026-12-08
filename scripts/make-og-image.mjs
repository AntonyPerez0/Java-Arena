// Draws the link-preview image (public/og-image.png, 1200 x 630, the size Open Graph and Twitter's
// large card use) from the logo in public/favicon.svg, with headless Chromium. Run by hand when the
// logo or the wording changes; the PNG is committed. scripts/prerender.mjs points og:image at it.
import { readFileSync } from "node:fs";
import { launchChromium } from "./browser.mjs";

const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
const font = new URL("../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", import.meta.url).href;
const W = 1200;
const H = 630;
const html = `<!doctype html><html><head><style>
@font-face { font-family: "Inter Variable"; src: url("${font}") format("woff2"); font-weight: 100 900; }
html, body { margin: 0; }
body { width: ${W}px; height: ${H}px; box-sizing: border-box; padding: 80px 88px; background: #09090b; color: #fafafa;
  font-family: "Inter Variable", sans-serif; display: flex; flex-direction: column; justify-content: space-between;
  background-image: radial-gradient(circle at 100% 0%, rgba(225, 29, 33, 0.35), transparent 55%); }
.brand { display: flex; align-items: center; gap: 28px; font-size: 64px; font-weight: 700; letter-spacing: -0.02em; }
.brand svg { width: 112px; height: 112px; display: block; }
.brand b { color: #f87171; font-weight: 800; }
h1 { font-size: 68px; line-height: 1.08; margin: 0; font-weight: 800; letter-spacing: -0.03em; max-width: 960px; }
p { font-size: 32px; margin: 0; color: #d4d4d8; }
</style></head><body>
<div class="brand">${svg}<span>Java <b>Arena</b></span></div>
<h1>Learn Java by writing real Java</h1>
<p>Free lessons with the real javac 21 compiler, running in your browser.</p>
</body></html>`;

const browser = await launchChromium();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const out = new URL("../public/og-image.png", import.meta.url).pathname;
await page.screenshot({ path: out });
console.log("public/og-image.png");
await browser.close();
