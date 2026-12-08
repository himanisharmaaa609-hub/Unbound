#!/usr/bin/env node
// Cover (1600x1000) and Open Graph card (1200x630) for a post, drawn from a scene + cover.json.
// node autopilot/image.mjs <workDir> <outDir> <sceneId>
// cover.json (written by the writer) is plain text only: { "kicker": "", "headline": "", "chips": ["", ""] }.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './lib/day.mjs';
import { esc } from './lib/md.mjs';
import { launch, toWebp } from './lib/images.mjs';

export function coverSpec(workDir) {
  const meta = JSON.parse(readFileSync(path.join(workDir, 'meta.json'), 'utf8'));
  let c = {};
  try { c = JSON.parse(readFileSync(path.join(workDir, 'cover.json'), 'utf8')); } catch {}
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
  const headline = clean(c.headline, 70) || clean(meta.title, 70);
  const kicker = clean(c.kicker, 24) || clean(meta.category, 24) || 'Insights';
  const chips = (Array.isArray(c.chips) ? c.chips : []).map((x) => clean(x, 26)).filter(Boolean).slice(0, 3);
  const label = clean(c.label, 22) || headline.split(/\s+/).slice(0, 3).join(' ');
  const tagline = clean(c.tagline, 48) || chips.join(' · ');
  let picks = 0;
  try { picks = (readFileSync(path.join(workDir, 'post.md'), 'utf8').match(/^## \d+\.\s/gm) || []).length; } catch {}
  return { headline, kicker, chips, label, tagline, slug: path.basename(path.resolve(workDir)), palette: Number.isInteger(c.palette) ? c.palette : null, title: clean(meta.title, 90), format: clean(meta.format || meta.category, 20), picks };
}

// House cover theme "Bloom": a light, out-of-focus colour field with film grain and a small white card
// carrying the UNBOUND mark, a two or three word title and a one-line tagline. Palette rotates per post.
const PALETTES = [
  { bg: '#9ED8E4', a: '#FFB066', b: '#FF8A5B', c: '#FFE3A3' }, // sky and apricot
  { bg: '#D9CCFF', a: '#FF9FCB', b: '#FFB36B', c: '#FFFFFF' }, // lilac and pink
  { bg: '#BFE8D6', a: '#FFE07A', b: '#7FD1C1', c: '#FFF4CC' }, // mint and sun
  { bg: '#FFD5CC', a: '#B8A6FF', b: '#FF8F70', c: '#FFF0E8' }, // blush and violet
  { bg: '#B9C8FF', a: '#FFD36B', b: '#FF9FB8', c: '#E8EEFF' }, // periwinkle and sunflower
  { bg: '#FFE0B8', a: '#FF7A4D', b: '#C9B6FF', c: '#FFF6E6' }, // apricot and flame
];
function paletteFor(slug) { let h = 0; for (const ch of String(slug)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return { p: PALETTES[h % PALETTES.length], h }; }
function html(spec, scene, w, h) {
  const u = w / 1600; const px = (n) => `${Math.round(n * u)}px`;
  const { p: hp, h: seed } = paletteFor(spec.slug);
  const p = spec.palette != null ? PALETTES[spec.palette % PALETTES.length] : hp;
  const r = (k) => ((seed >> k) & 15) / 15; // 0..1 variations so each post's bloom sits differently
  const cardW = w > 1300 ? 470 : 560; const cardH = w > 1300 ? 560 : 640;
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Inter+Tight:wght@500;600&family=Inter:wght@400;500&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:${w}px;height:${h}px;overflow:hidden;background:${p.bg};position:relative;font-family:Inter,system-ui,sans-serif}
.b{position:absolute;border-radius:50%;filter:blur(${px(46)})}
.b1{width:${px(900)};height:${px(760)};background:radial-gradient(circle at 45% 45%,${p.a} 0%,${p.a} 28%,${p.a}00 72%);right:${px(-200 + r(0) * 120)};top:${px(-120 + r(4) * 140)};transform:rotate(${Math.round(r(8) * 60)}deg)}
.b2{width:${px(700)};height:${px(600)};background:radial-gradient(circle,${p.b} 0%,${p.b} 25%,${p.b}00 70%);right:${px(120 + r(12) * 160)};bottom:${px(-220)};opacity:.9}
.b3{width:${px(700)};height:${px(560)};background:radial-gradient(circle,${p.c},${p.c}00 65%);left:${px(-160)};top:${px(-140 + r(16) * 200)};opacity:.85}
.b4{width:${px(380)};height:${px(900)};background:radial-gradient(ellipse,${p.b}cc,${p.b}00 70%);left:${px(160 + r(20) * 300)};bottom:${px(-300)};transform:rotate(-24deg);opacity:.55}
.grain{position:absolute;inset:0;opacity:.55;mix-blend-mode:soft-light}
.grain2{position:absolute;inset:0;opacity:.10}
.card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:${px(cardW)};height:${px(cardH)};background:#fff;box-shadow:0 ${px(30)} ${px(80)} rgba(40,30,60,.14);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:${px(40)} ${px(36)} ${px(38)};text-align:center}
.logo{display:flex;align-items:center;gap:${px(9)};font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(21)};letter-spacing:.12em;color:#0A0A0B}
.logo svg{width:${px(24)};height:${px(24)}}
.t{font-family:'Instrument Serif',Georgia,serif;font-weight:400;font-size:${px(spec.label.length > 14 ? 58 : 70)};line-height:1.02;letter-spacing:-.01em;color:#141416;text-wrap:balance}
.s{font-size:${px(17)};line-height:1.35;color:#55555C;max-width:${px(cardW - 90)};text-wrap:balance}
</style></head><body>
<div class="b b3"></div><div class="b b1"></div><div class="b b2"></div><div class="b b4"></div>
<svg class="grain" width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<svg class="grain2" width="100%" height="100%"><filter id="g2"><feTurbulence type="turbulence" baseFrequency="0.004 .6" numOctaves="1"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g2)"/></svg>
<div class="card">
  <div class="logo"><svg viewBox="0 0 48 48"><circle cx="21" cy="27" r="14" fill="none" stroke="#0A0A0B" stroke-width="6" stroke-linecap="round" stroke-dasharray="66 21.96" transform="rotate(-20 21 27)"/><circle cx="35" cy="11" r="5" fill="#FF4A1C"/></svg>UNBOUND</div>
  <div class="t">${esc(spec.label)}</div>
  <div class="s">${esc(spec.tagline)}</div>
</div></body></html>`;
}

export async function makeCovers(workDir, outDir, sceneId) {
  const scenes = config('scenes').scenes;
  const scene = scenes.find((s) => s.id === sceneId) || scenes[0];
  const spec = coverSpec(workDir);
  mkdirSync(outDir, { recursive: true });
  const browser = await launch();
  try {
    for (const [name, w, h, maxKB] of [['cover', 1600, 900, 110], ['og', 1200, 630, 90]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.setContent(html(spec, scene, w, h), { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
      await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
      const png = await page.screenshot({ type: 'png' });
      writeFileSync(path.join(outDir, `${name}.webp`), await toWebp(png, { width: w, maxKB }));
      await page.close();
    }
  } finally { await browser.close(); }
  return { scene: scene.id, ...spec };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [workDir, outDir, sceneId] = process.argv.slice(2);
  if (!workDir || !outDir || !existsSync(path.join(workDir, 'meta.json'))) { console.error('usage: image.mjs <workDir> <outDir> <sceneId>'); process.exit(2); }
  makeCovers(workDir, outDir, sceneId).then((r) => console.log(JSON.stringify(r))).catch((e) => { console.error(e); process.exit(1); });
}
