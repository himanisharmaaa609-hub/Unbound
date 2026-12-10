#!/usr/bin/env node
// Cover (1600x1000) and Open Graph card (1200x630) for a post, drawn from a scene + cover.json.
// node autopilot/image.mjs <workDir> <outDir> <sceneId>
// cover.json (written by the writer) is plain text only: { "kicker": "", "headline": "", "chips": ["", ""] }.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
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
  return { headline, kicker, chips, label, tagline, slug: path.basename(path.resolve(workDir)), palette: Number.isInteger(c.palette) ? c.palette : null, shotKeys: Array.isArray(c.shots) ? c.shots.map(String) : [], rowsOverride: Array.isArray(c.rows) ? c.rows.map((x) => clean(x, 44)).filter(Boolean).slice(0, 5) : null, pill: clean(c.pill, 58), title: clean(meta.title, 90), format: clean(meta.format || meta.category, 20), picks };
}

// House cover theme "Preview": light grey canvas, a bold sans headline on the left, and on the right a
// preview of what the post contains. Listicles and comparisons with site screenshots show four of them
// fanned out; every other post shows a white card: a ranked list of its picks, or its section outline.
const TINTS = ['#FFE6DC', '#E4E9FF', '#DDF3E8', '#FFF0C9', '#EDE3FF', '#DDEFF8'];
function rowsFor(workDir) {
  let md = ''; try { md = readFileSync(path.join(workDir, 'post.md'), 'utf8'); } catch {}
  const h2 = [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  const picks = h2.map((t) => t.match(/^\d+\.\s+([^:]+)/)).filter(Boolean).map((m) => m[1].trim());
  if (picks.length >= 3) return { ranked: true, rows: picks.slice(0, 5) };
  const skip = /how .* (picked|fits in)|quick comparison|not published|could not verify/i;
  return { ranked: false, rows: h2.filter((t) => !skip.test(t)).slice(0, 5) };
}
function shotData(outDir, want) {
  let files = []; try { files = readdirSync(outDir).filter((f) => /^shot-.+\.webp$/.test(f) && f !== 'shot-unbound.webp').sort(); } catch {}
  const pref = (want || []).map((k) => `shot-${k}.webp`).filter((f) => files.includes(f));
  files = [...pref, ...files.filter((f) => !pref.includes(f))];
  return files.slice(0, 4).map((f) => 'data:image/webp;base64,' + readFileSync(path.join(outDir, f)).toString('base64'));
}
function html(spec, scene, w, h) {
  const u = w / 1600; const px = (n) => `${Math.round(n * u * 10) / 10}px`;
  const shots = spec.shots || []; const collage = shots.length >= 4;
  const len = spec.headline.length; const colW = collage ? 600 : 660;
  const fs = len <= 14 ? 124 : len <= 22 ? 104 : len <= 30 ? 90 : len <= 38 ? 80 : 70;
  const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).replace(/[\s,:;]+\S*$/, '') + '…' : t);
  const { ranked, rows } = spec.rows;
  const card = `<div class="card"><div class="pill"><i></i><span>${esc(clip(spec.pill || spec.title, 58))}</span></div>
${rows.map((n, i) => `<div class="row"><b>0${i + 1}</b>${ranked ? `<span class="av" style="background:${TINTS[i % TINTS.length]}">${esc(n[0].toUpperCase())}</span>` : ''}<span class="nm">${esc(clip(n, ranked ? 26 : 38))}</span>${ranked ? `<span class="bar" style="width:${px(150 - i * 22)};background:${i === 0 ? '#FF4A1C' : '#DCDCE2'}"></span>` : `<span class="dot" style="background:${i === 0 ? '#FF4A1C' : '#DCDCE2'}"></span>`}</div>`).join('')}</div>`;
  const pos = [[790, 64, -4], [1090, 150, 3], [730, 470, 2], [1050, 505, -3]];
  const fan = shots.map((d, i) => `<img src="${d}" style="left:${px(pos[i][0])};top:${px(pos[i][1])};transform:rotate(${pos[i][2]}deg)">`).join('');
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700&family=Inter:wght@400;500&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:${w}px;height:${h}px;overflow:hidden;background:#F3F4F6;position:relative;font-family:Inter,system-ui,sans-serif;color:#0A0A0B}
.logo{position:absolute;left:${px(96)};top:${px(88)};display:flex;align-items:center;gap:${px(11)};font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(24)};letter-spacing:.13em}
.logo svg{width:${px(30)};height:${px(30)}}
.copy{position:absolute;left:${px(96)};top:${px(170)};bottom:${px(170)};width:${px(colW)};display:flex;align-items:center}
h1{font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(fs)};line-height:1.03;letter-spacing:-.035em;text-wrap:balance}
.s{position:absolute;left:${px(96)};bottom:${px(92)};width:${px(colW)};font-size:${px(28)};font-weight:500;color:#55555C}
.card{position:absolute;right:${px(92)};top:50%;transform:translateY(-50%);width:${px(640)};background:#fff;border-radius:${px(28)};box-shadow:0 ${px(40)} ${px(100)} rgba(20,20,40,.12),0 ${px(2)} ${px(6)} rgba(20,20,40,.06);padding:${px(34)} ${px(36)} ${px(22)}}
.pill{display:flex;gap:${px(14)};align-items:center;font-size:${px(22)};font-weight:500;color:#55555C;background:#F3F4F6;border-radius:${px(999)};padding:${px(17)} ${px(26)};margin-bottom:${px(14)}}
.pill i{flex:none;width:${px(14)};height:${px(14)};border-radius:50%;background:#FF4A1C}
.pill span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row{display:flex;align-items:center;gap:${px(20)};padding:${px(22)} ${px(6)};border-top:1px solid #ECECEF}
.row:first-of-type{border-top:0}
.row b{font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(22)};color:#9A9AA2;width:${px(34)}}
.av{flex:none;width:${px(46)};height:${px(46)};border-radius:${px(12)};display:grid;place-items:center;font-family:'Inter Tight',sans-serif;font-weight:700;font-size:${px(20)}}
.nm{flex:1;font-family:'Inter Tight',sans-serif;font-weight:600;font-size:${px(27)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar{flex:none;height:${px(10)};border-radius:${px(9)}}
.dot{flex:none;width:${px(12)};height:${px(12)};border-radius:50%}
img{position:absolute;width:${px(560)};height:${px(350)};object-fit:cover;object-position:top;border-radius:${px(16)};box-shadow:0 ${px(30)} ${px(70)} rgba(20,20,40,.18);border:1px solid rgba(0,0,0,.06)}
</style></head><body>
<div class="logo"><svg viewBox="0 0 48 48"><circle cx="21" cy="27" r="14" fill="none" stroke="#0A0A0B" stroke-width="6" stroke-linecap="round" stroke-dasharray="66 21.96" transform="rotate(-20 21 27)"/><circle cx="35" cy="11" r="5" fill="#FF4A1C"/></svg>UNBOUND</div>
<div class="copy"><h1>${esc(spec.headline)}</h1></div>
<div class="s">${esc(spec.tagline)}</div>
${collage ? fan : card}
</body></html>`;
}

export async function makeCovers(workDir, outDir, sceneId) {
  const scenes = config('scenes').scenes;
  const scene = scenes.find((s) => s.id === sceneId) || scenes[0];
  const spec = coverSpec(workDir);
  mkdirSync(outDir, { recursive: true });
  const f = String(spec.format).toLowerCase();
  spec.shots = /listicle|compar/.test(f) ? shotData(outDir, spec.shotKeys) : [];
  spec.rows = spec.rowsOverride && spec.rowsOverride.length ? { ranked: false, rows: spec.rowsOverride } : rowsFor(workDir);
  const browser = await launch();
  try {
    for (const [name, w, h, maxKB] of [['cover', 1600, 900, 150], ['og', 1200, 630, 110]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.setContent(html(spec, scene, w, h), { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
      await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
      const png = await page.screenshot({ type: 'png' });
      writeFileSync(path.join(outDir, `${name}.webp`), await toWebp(png, { width: w, maxKB }));
      await page.close();
    }
  } finally { await browser.close(); }
  return { scene: scene.id, ...spec, shots: spec.shots.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [workDir, outDir, sceneId] = process.argv.slice(2);
  if (!workDir || !outDir || !existsSync(path.join(workDir, 'meta.json'))) { console.error('usage: image.mjs <workDir> <outDir> <sceneId>'); process.exit(2); }
  makeCovers(workDir, outDir, sceneId).then((r) => console.log(JSON.stringify(r))).catch((e) => { console.error(e); process.exit(1); });
}
