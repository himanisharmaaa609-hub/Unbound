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

// House cover theme "Atelier": warm ivory paper, a large serif headline with an italic last word,
// hairline rules, and one arch-shaped art window in a muted two-tone gradient with a single flame-orange
// accent. The window's composition follows the post format; its palette is set by cover.json "palette".
const PALETTES = [
  { a: '#F8E1D0', b: '#F0A98C', c: '#E9D9F3', ink: '#7A3B26' }, // dawn
  { a: '#E4EDE0', b: '#A7C7B3', c: '#F5ECD2', ink: '#2F5443' }, // sage
  { a: '#DDE8F6', b: '#A6BEE6', c: '#F7E5DA', ink: '#2C456F' }, // sky
  { a: '#F3E7D4', b: '#E2B98D', c: '#F8F0E6', ink: '#6F4A22' }, // sand
  { a: '#E7E0F8', b: '#B8A8E6', c: '#FADFD8', ink: '#45357A' }, // iris
  { a: '#F6DCD2', b: '#DA927B', c: '#F4E8DB', ink: '#74362A' }, // clay
];
function hashOf(slug) { let h = 0; for (const ch of String(slug)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
function art(kind, W, H) {
  const cx = W / 2; const O = '#FF4A1C';
  const line = (extra) => `fill="none" stroke="#fff" stroke-width="1.6" ${extra || ''}`;
  if (kind === 'duo') {
    const r = W * 0.3; const y = H * 0.56;
    return `<circle cx="${cx - r * 0.5}" cy="${y}" r="${r}" fill="#fff" opacity=".42"/><circle cx="${cx + r * 0.5}" cy="${y}" r="${r}" fill="#fff" opacity=".42"/>
<circle cx="${cx - r * 0.5}" cy="${y}" r="${r}" ${line('opacity=".9"')}/><circle cx="${cx + r * 0.5}" cy="${y}" r="${r}" ${line('opacity=".9"')}/>
<circle cx="${cx}" cy="${y}" r="${W * 0.035}" fill="${O}"/>`;
  }
  if (kind === 'orbits') {
    const y = H * 0.56; let o = '';
    for (let i = 1; i <= 5; i++) o += `<circle cx="${cx}" cy="${y}" r="${W * 0.085 * i}" ${line(`opacity="${1 - i * 0.13}"`)}/>`;
    const a = -0.9; const rr = W * 0.085 * 3;
    return `${o}<circle cx="${cx}" cy="${y}" r="${W * 0.05}" fill="#fff" opacity=".9"/><circle cx="${cx + Math.cos(a) * rr}" cy="${y + Math.sin(a) * rr}" r="${W * 0.034}" fill="${O}"/>`;
  }
  if (kind === 'steps') {
    const n = 4; const bw = W * 0.135; const gap = W * 0.045; const total = n * bw + (n - 1) * gap; const x0 = cx - total / 2; let o = '';
    for (let i = 0; i < n; i++) {
      const h = H * (0.2 + i * 0.115); const x = x0 + i * (bw + gap); const y = H - h;
      o += `<path d="M${x} ${H} V${y + bw / 2} a${bw / 2} ${bw / 2} 0 0 1 ${bw} 0 V${H} Z" fill="#fff" opacity="${0.34 + i * 0.16}"/>`;
    }
    const lx = x0 + (n - 1) * (bw + gap) + bw / 2; const ly = H - H * (0.2 + (n - 1) * 0.115) - W * 0.075;
    return `${o}<circle cx="${lx}" cy="${ly}" r="${W * 0.036}" fill="${O}"/>`;
  }
  // sun
  const y = H * 0.6; let o = '';
  for (let i = 0; i < 6; i++) o += `<line x1="0" x2="${W}" y1="${y + 26 + i * i * 7 + i * 16}" y2="${y + 26 + i * i * 7 + i * 16}" stroke="#fff" stroke-width="1.6" opacity="${0.9 - i * 0.12}"/>`;
  return `<circle cx="${cx}" cy="${y}" r="${W * 0.27}" fill="url(#sun)"/><rect x="0" y="${y}" width="${W}" height="${H - y}" fill="url(#sea)"/>${o}`;
}
function html(spec, scene, w, h) {
  const u = w / 1600; const px = (n) => `${Math.round(n * u * 10) / 10}px`;
  const seed = hashOf(spec.slug);
  const p = PALETTES[(spec.palette != null ? spec.palette : seed) % PALETTES.length];
  const fmt = String(spec.format || '').toLowerCase();
  const kind = fmt.startsWith('compar') ? 'duo' : fmt.startsWith('guide') ? 'orbits' : (seed % 2 ? 'steps' : 'sun');
  const words = spec.headline.trim().split(/\s+/); const last = words.pop();
  const len = spec.headline.length;
  const fs = len <= 16 ? 150 : len <= 24 ? 128 : len <= 32 ? 112 : len <= 40 ? 98 : 88;
  const AW = 500; const AH = 660;
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@500;600&family=Inter:wght@400;500&family=JetBrains+Mono:wght@500&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:${w}px;height:${h}px;overflow:hidden;background:#F7F4EE;position:relative;font-family:Inter,system-ui,sans-serif;color:#131316}
.glow{position:absolute;inset:0;background:radial-gradient(ellipse at 78% 50%,${p.a}88 0%,${p.a}00 55%),radial-gradient(ellipse at 0% 0%,#ffffff 0%,#ffffff00 45%)}
.grain{position:absolute;inset:0;opacity:.34;mix-blend-mode:multiply;pointer-events:none}
.frame{position:absolute;inset:${px(36)};border:1px solid rgba(19,19,22,.10)}
.top{position:absolute;left:${px(92)};right:${px(92)};top:${px(84)};display:flex;justify-content:space-between;align-items:center;font-family:'JetBrains Mono',monospace;font-size:${px(20)};letter-spacing:.16em;text-transform:uppercase;color:#6B6860}
.k{display:flex;align-items:center;gap:${px(12)};color:#131316}
.k i{width:${px(9)};height:${px(9)};border-radius:50%;background:#FF4A1C;display:block}
.copy{position:absolute;left:${px(92)};top:${px(150)};bottom:${px(150)};width:${px(820)};display:flex;flex-direction:column;justify-content:center}
h1{font-family:'Instrument Serif',Georgia,serif;font-weight:400;font-size:${px(fs)};line-height:.98;letter-spacing:-.022em;text-wrap:balance}
h1 em{font-style:italic;color:${p.ink}}
.rule{width:${px(72)};height:1px;background:#131316;margin:${px(40)} 0 ${px(26)}}
.s{font-size:${px(31)};line-height:1.4;color:#56544E;max-width:${px(620)}}
.foot{position:absolute;left:${px(92)};right:${px(92)};bottom:${px(80)};display:flex;justify-content:space-between;align-items:center}
.logo{display:flex;align-items:center;gap:${px(11)};font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(23)};letter-spacing:.13em}
.logo svg{width:${px(28)};height:${px(28)}}
.url{font-family:'JetBrains Mono',monospace;font-size:${px(18)};letter-spacing:.12em;color:#6B6860}
.arch{position:absolute;right:${px(150)};top:50%;width:${px(AW)};height:${px(AH)};transform:translateY(-50%);border-radius:${px(AW / 2)} ${px(AW / 2)} ${px(10)} ${px(10)};overflow:hidden;box-shadow:0 ${px(40)} ${px(90)} ${p.ink}26,0 ${px(2)} ${px(6)} ${p.ink}1f}
.arch svg{display:block;width:100%;height:100%}
.ring{position:absolute;right:${px(150 - 22)};top:50%;width:${px(AW + 44)};height:${px(AH + 44)};transform:translateY(-50%);border:1px solid ${p.ink}33;border-radius:${px(AW / 2 + 22)} ${px(AW / 2 + 22)} ${px(18)} ${px(18)}}
</style></head><body>
<div class="glow"></div>
<div class="frame"></div>
<div class="top"><span class="k"><i></i>${esc(spec.kicker)}</span><span>UNBOUND Insights</span></div>
<div class="copy"><h1>${esc(words.join(' '))} <em>${esc(last)}</em></h1><div class="rule"></div><div class="s">${esc(spec.tagline)}</div></div>
<div class="ring"></div>
<div class="arch"><svg viewBox="0 0 ${AW} ${AH}" preserveAspectRatio="none">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${p.c}"/><stop offset=".5" stop-color="${p.a}"/><stop offset="1" stop-color="${p.b}"/></linearGradient>
<radialGradient id="sun" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#FF8A4D"/><stop offset="1" stop-color="#FF4A1C"/></radialGradient>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="${p.a}"/></linearGradient>
<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer></filter>
</defs>
<rect width="${AW}" height="${AH}" fill="url(#bg)"/>
${art(kind, AW, AH)}
<rect width="${AW}" height="${AH}" filter="url(#n)" opacity=".32" style="mix-blend-mode:soft-light"/>
</svg></div>
<div class="foot"><div class="logo"><svg viewBox="0 0 48 48"><circle cx="21" cy="27" r="14" fill="none" stroke="#0A0A0B" stroke-width="6" stroke-linecap="round" stroke-dasharray="66 21.96" transform="rotate(-20 21 27)"/><circle cx="35" cy="11" r="5" fill="#FF4A1C"/></svg>UNBOUND</div><div class="url">weunbound.com</div></div>
<svg class="grain" width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".16"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
</body></html>`;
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
