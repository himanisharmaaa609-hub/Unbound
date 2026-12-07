#!/usr/bin/env node
// Builds /case-studies/ and /case-studies/bootcampguide/ from tools/case-study/bootcampguide.json.
// Every chart is plain SVG computed here from the exported Search Console data, so every number on the
// page traces back to that file. Run: node tools/case-study/build.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const D = JSON.parse(readFileSync(path.join(HERE, 'bootcampguide.json'), 'utf8'));
const ORIGIN = 'https://www.weunbound.com';
const V = 'cs5';
const IMG = 'assets/case-studies/bootcampguide';
const IMGDIR = path.join(ROOT, IMG);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (x, dec = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (d) => { const t = new Date(`${d}T00:00:00Z`); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`; };
const r1 = (x) => Math.round(x * 10) / 10;
const logo = (name) => existsSync(path.join(IMGDIR, 'logos', `${name}.svg`)) ? readFileSync(path.join(IMGDIR, 'logos', `${name}.svg`), 'utf8').replace(/<\?xml[^>]*>/, '').replace(/<svg /, '<svg aria-hidden="true" focusable="false" ') : '';

// ---------------------------------------------------------------- derived numbers
const base = D.windows.baseline, latest = D.windows.latest;
const [sep, oct, nov] = D.months;
const clicksX = Math.round(latest.clicks / base.clicks);
const imprX = Math.round(latest.impressions / base.impressions);
const momClicks = Math.round((nov.clicks / oct.clicks - 1) * 100);
const momImpr = Math.round((nov.impressions / oct.impressions - 1) * 100);
const octVsSep = r1(oct.clicks / sep.clicks);
const bfClicks = Math.round((latest.clicks / base.clicks - 1) * 100);
const bfImpr = Math.round((latest.impressions / base.impressions - 1) * 100);
const wk = D.weeks;
const wk7 = wk.filter((w) => w.days === 7);
const preCount = wk7.filter((w) => w.from < D.engagementStart).length;
const lastWeek = wk7.at(-1);
const seriesEnd = D.daily.at(-1).d;
const india = D.countries.top.find((c) => c.country === 'India');
const indiaShare = Math.round(100 * india.clicks / D.totals.clicks);
const dev = Object.fromEntries(D.devices.map((d) => [d.device, d]));
const mobileShare = Math.round(100 * dev.Mobile.clicks / D.totals.clicks);
const [leadLo, leadHi] = D.leads.reportedPerDay;
const [leadWkLo, leadWkHi] = D.leads.reportedPerWeek;
const leadsMonth = Math.round((leadWkLo + leadWkHi) / 2 * 30 / 7 / 5) * 5;
const startIdx = D.daily.findIndex((d) => d.d === D.engagementStart);
const weeksIn = Math.floor((D.daily.length - 1 - startIdx) / 7) + 1;
const posts = (D.blog.posts || []).map((p) => ({ t: p.title, d: p.date }));
const KW = {
  'scaler-forward-deployed-engineer-course-review': 'scaler forward deployed engineer review',
  'cs-course-fees': 'cs course fees', 'ai-course-fees-india': 'ai course fees in india', 'cs-salary-in-india': 'cs salary in india',
  'scaler-academy-fees': 'scaler academy fees', 'data-analyst-course-fees-india': 'data analyst course fees in india',
  'top-ai-courses-india': 'top ai courses in india', 'best-ca-coaching-india': 'best ca coaching in india',
  'best-cfa-coaching-india': 'best cfa coaching in india', 'pw-skills': 'pw skills', 'masai-school-review': 'masai school review',
  'masai-school': 'masai school', 'ca-inter-syllabus': 'ca inter syllabus', 'coding-bootcamps': 'coding bootcamps in india',
  'scaler-academy-vs-masai-school': 'scaler academy vs masai school', 'masai-school-vs-acciojob': 'masai school vs acciojob',
  'upgrad-vs-great-learning-vs-almabetter-vs-acciojob': 'upgrad vs great learning vs almabetter vs acciojob',
};
const kwOf = (p) => KW[p.path.split('/').pop()] || p.path.split('/').pop().replace(/-/g, ' ');

// ---------------------------------------------------------------- svg helpers
function monotone(pts) {
  const n = pts.length; if (n < 2) return '';
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = xs[i + 1] - xs[i]; m[i] = (ys[i + 1] - ys[i]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const tau = 3 / Math.sqrt(s); t[i] = tau * a * m[i]; t[i + 1] = tau * b * m[i]; }
  }
  let d = `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i];
    d += `C${(xs[i] + h / 3).toFixed(1)},${(ys[i] + t[i] * h / 3).toFixed(1)} ${(xs[i + 1] - h / 3).toFixed(1)},${(ys[i + 1] - t[i + 1] * h / 3).toFixed(1)} ${xs[i + 1].toFixed(1)},${ys[i + 1].toFixed(1)}`;
  }
  return d;
}

// The interactive timeline chart: clicks area + impressions line + playhead. JS moves the playhead.
function timelineChart() {
  const W = 1000, H = 360, L = 40, R = 56, T = 34, B = 36;
  const days = D.daily, N = days.length, iw = W - L - R, ih = H - T - B;
  const x = (i) => L + (i / (N - 1)) * iw;
  const cmax = 70, imax = 21000;
  const yc = (v) => T + ih - (v / cmax) * ih, yi = (v) => T + ih - (v / imax) * ih;
  const cl = monotone(days.map((d, i) => [x(i), yc(d.c)]));
  const il = monotone(days.map((d, i) => [x(i), yi(d.i)]));
  const area = `${cl} L${x(N - 1).toFixed(1)},${yc(0)} L${x(0).toFixed(1)},${yc(0)} Z`;
  const grid = [0, 20, 40, 60].map((v) => `<line x1="${L}" x2="${W - R}" y1="${yc(v).toFixed(1)}" y2="${yc(v).toFixed(1)}"/><text x="${L - 8}" y="${(yc(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><text x="${W - R + 8}" y="${(yc(v) + 4).toFixed(1)}">${v === 0 ? 0 : `${(v * 300 / 1000).toFixed(0)}k`}</text>`).join('');
  const marks = [];
  days.forEach((d, i) => { if (i === 0 || d.d.endsWith('-01')) marks.push(`<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : 'middle'}">${day(d.d)}</text>`); });
  const sx = x(startIdx).toFixed(1);
  const lx = x(N - 1).toFixed(1);
  const data = { daily: days.map((d) => ({ d: d.d, c: d.c, i: d.i })), x: days.map((_, i) => +x(i).toFixed(1)), yc: days.map((d) => +yc(d.c).toFixed(1)), startIdx, posts };
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily clicks and impressions from Google, ${day(days[0].d)} to ${day(days[N - 1].d)} 2026, with a draggable playhead">
<defs><linearGradient id="cs-ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4A1C" stop-opacity=".30"/><stop offset="1" stop-color="#FF4A1C" stop-opacity="0"/></linearGradient></defs>
<g class="grid">${grid}</g>
<text x="${L - 8}" y="${T - 14}" text-anchor="end">clicks</text><text x="${W - R + 8}" y="${T - 14}">impr.</text>
<g class="mark"><line x1="${sx}" x2="${sx}" y1="${T - 4}" y2="${T + ih}"/><rect x="${(+sx + 8).toFixed(1)}" y="${T - 2}" rx="3" width="112" height="20"/><text x="${(+sx + 16).toFixed(1)}" y="${T + 12}">UNBOUND starts</text></g>
<path class="area" d="${area}" fill="url(#cs-ga)"/>
<path class="ln impr" d="${il}"/>
<path class="ln clicks" d="${cl}"/>
<rect class="cover" x="${lx}" y="${T - 20}" width="0" height="${ih + 20}"/>
<g>${marks.join('')}</g>
<g class="ph"><line x1="${lx}" x2="${lx}" y1="${T - 4}" y2="${T + ih}"/><rect x="${(+lx - 40).toFixed(1)}" y="${T - 30}" rx="3" width="60" height="20"/><text x="${(+lx - 31).toFixed(1)}" y="${T - 16}">${day(days[N - 1].d)}</text><circle cx="${lx}" cy="${yc(days[N - 1].c).toFixed(1)}" r="6"/></g>
</svg>`;
  return { svg, data };
}

function calendar() {
  const level = (c) => (c === 0 ? 0 : c <= 3 ? 1 : c <= 9 ? 2 : c <= 19 ? 3 : c <= 34 ? 4 : c <= 49 ? 5 : 6);
  let idx = 0;
  const cells = wk.map((w) => {
    const days = D.daily.filter((d) => d.d >= w.from && d.d <= w.to);
    return Array.from({ length: 7 - days.length }, () => '<i data-l="x" aria-hidden="true"></i>').join('') +
      days.map((d) => `<i data-l="${level(d.c)}" data-d="${d.d}" style="--i:${idx++}" title="${day(d.d)}: ${d.c} click${d.c === 1 ? '' : 's'}, ${num(d.i)} impressions"></i>`).join('');
  }).join('');
  const months = wk.map((w, i) => { const f = D.daily.find((d) => d.d >= w.from && d.d <= w.to && (d.d.endsWith('-01') || i === 0)); return `<span>${f ? MON[+f.d.slice(5, 7) - 1] : ''}</span>`; }).join('');
  return `<div class="cs-cal"><div class="cs-cal-head"><b>Clicks per day</b><span>one square per day · one column per week · the calendar follows the playhead</span></div>
<div class="cs-cal-months">${months}</div><div class="cs-heat" role="img" aria-label="Calendar of daily clicks: September is almost empty, every day from late October onward is filled">${cells}</div>
<div class="cs-cal-legend">0 <i style="background:#EEEEEB"></i><i style="background:#FFE3D9"></i><i style="background:#FFC2AD"></i><i style="background:#FF9A78"></i><i style="background:#FF6D40"></i><i style="background:#FF4A1C"></i><i style="background:#C8300A"></i> 50+ clicks a day</div></div>`;
}

// The growth diagram: month pillars + weekly staircase, animated by case.js when scrolled into view.
function growth() {
  const months = D.months;
  const cmax = Math.max(...months.map((m) => m.clicks));
  const badge = (i) => (i === 0 ? '<span class="neutral">baseline</span>' : i === 1 ? `<span>${num(octVsSep)}× clicks vs Sep</span>` : `<span>+${num(momClicks)}% clicks</span><span>+${num(momImpr)}% impr.</span>`);
  const mcols = months.map((m, i) => `<div class="cs-gm" style="--i:${i};--p:${(m.clicks / cmax).toFixed(4)}">
<div class="cs-gm-badge">${badge(i)}</div>
<span class="cs-gm-n"><span data-grow-count="${m.clicks}" data-grow-delay="${150 + i * 240}">${num(m.clicks)}</span></span>
<div class="cs-gm-bar"><i class="c"></i></div>
<span class="cs-gm-l"><b>${m.label}</b><small><span data-grow-count="${m.impressions}" data-grow-delay="${150 + i * 240}">${num(m.impressions)}</span> impr.</small><small>avg. position ${m.position}</small></span></div>`).join('');
  const wmax = lastWeek.clicks;
  const wcols = wk7.map((w, i) => {
    const prev = wk7[i - 1], pre = w.from < D.engagementStart;
    const d = prev && prev.clicks && !pre && w.clicks >= 10 ? Math.round((w.clicks / prev.clicks - 1) * 100) : null;
    return `<div class="cs-gw${pre ? ' pre' : ''}" style="--i:${i};--p:${(w.clicks / wmax).toFixed(4)}">${d !== null ? `<span class="cs-gw-d">+${num(d)}%</span>` : ''}<span class="cs-gw-v">${w.clicks}</span><i></i></div>`;
  }).join('');
  const path = monotone(wk7.map((w, i) => [(i + 0.5) * 100 / wk7.length, 100 - 100 * w.clicks / wmax]));
  const xl = wk7.map((w) => `<span>${day(w.from)}</span>`).join('');
  const mAria = months.map((m) => `${m.label}: ${num(m.clicks)} clicks, ${num(m.impressions)} impressions, average position ${m.position}`).join('; ');
  const wAria = wk7.map((w) => `${day(w.from)}: ${w.clicks}`).join(', ');
  return `<div class="cs-grow reveal" data-grow>
  <div class="cs-grow-head"><div><b>Month on month, then week on week</b><small>Clicks from Google · Search Console · ${day(D.daily[0].d)} to ${day(seriesEnd)} 2026</small></div><button type="button" data-grow-replay>Replay <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button></div>
  <div class="cs-grow-body">
    <div class="cs-grow-months" role="img" aria-label="Clicks by month. ${esc(mAria)}">${mcols}</div>
    <div class="cs-grow-weeks">
      <div class="cs-gw-head"><span>Clicks per week</span><span><i class="pre"></i>before UNBOUND<i></i>with UNBOUND</span></div>
      <div class="cs-gw-plot" role="img" aria-label="Clicks per week, ${esc(wAria)}"><div class="cs-gw-mark" style="--x:${(100 * preCount / wk7.length).toFixed(3)}%"><span>UNBOUND starts</span></div><div class="cs-gw-cols">${wcols}</div><svg class="cs-gw-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" pathLength="1" vector-effect="non-scaling-stroke"/></svg></div>
      <div class="cs-gw-x" aria-hidden="true">${xl}</div>
    </div>
  </div>
</div>`;
}

function sparkline() {
  const W = 620, H = 220, L = 6, R = 16, T = 20, B = 10;
  const days = D.daily, N = days.length, iw = W - L - R, ih = H - T - B;
  const x = (i) => L + (i / (N - 1)) * iw, y = (v) => T + ih - (v / 70) * ih;
  const line = monotone(days.map((d, i) => [x(i), y(d.c)]));
  const area = `${line} L${x(N - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ex = x(N - 1).toFixed(1), ey = y(days[N - 1].c).toFixed(1);
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="cs-gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4A1C" stop-opacity=".4"/><stop offset="1" stop-color="#FF4A1C" stop-opacity="0"/></linearGradient></defs>
<path d="${area}" fill="url(#cs-gs)"/><path d="${line}" fill="none" stroke="#FF4A1C" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="${ex}" cy="${ey}" r="6" fill="#FF4A1C"/><circle cx="${ex}" cy="${ey}" r="6" fill="none" stroke="#FF4A1C" stroke-width="2"><animate attributeName="r" from="6" to="22" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" from=".8" to="0" dur="2s" repeatCount="indefinite"/></circle>
<text x="${L}" y="${H}" font-family="JetBrains Mono,monospace" font-size="11" fill="rgba(255,255,255,.5)">5 Sep · ${days[0].c} clicks</text><text x="${W - R}" y="${H}" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="11" fill="rgba(255,255,255,.5)">${day(days[N - 1].d)} · ${days[N - 1].c} clicks</text></svg>`;
}

// ---------------------------------------------------------------- shell (header, nav, footer from the contact page)
function shell({ depth, title, description, canonical, ogImage, jsonld }) {
  const src = readFileSync(path.join(ROOT, 'contact', 'index.html'), 'utf8');
  const a = src.indexOf('<main'), b = src.indexOf('</main>') + '</main>'.length;
  const prefix = depth === 1 ? '../' : '../../';
  const fix = (s) => (depth === 1 ? s : s.replace(/(href|src)="\.\.\//g, `$1="${prefix}`));
  let before = fix(src.slice(0, a)), after = fix(src.slice(b));
  before = before
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}">`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}">`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${canonical}">`)
    .replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${ogImage}">\n<meta name="twitter:card" content="summary_large_image">`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${canonical}">`)
    .replace(/ class="is-active"/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '')
    .replace('</head>', `<link rel="stylesheet" href="${prefix}css/case.css?v=${V}">\n${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}\n</head>`)
    .replace(/(<a href="[^"]*case-studies\/" title="Case studies")/, '$1 class="is-active"');
  after = after.replace('</body>', `<script src="${prefix}js/case.js?v=${V}" defer></script>\n</body>`);
  return { before, after, prefix };
}

const gIcon = logo('google');
const evidenceCard = (e, cls = 'cs-stack-card') => `<a class="${cls}" href="../../${IMG}/serp/${e.file}-full.webp" data-full="../../${IMG}/serp/${e.file}-full.webp" data-title="Google · ${esc(e.query)}" data-meta="India · ${esc(e.captured)}" data-caption="${esc(e.caption)}" data-alt="${esc(e.alt)}">
<div class="cs-q">${gIcon}<span>${esc(e.query)}</span><small>google.com · India</small></div>
<img src="../../${IMG}/serp/${e.file}.webp" alt="${esc(e.alt)}" width="1160" height="580" loading="${cls === 'cs-stack-card' ? 'eager' : 'lazy'}" decoding="async">
<div class="cs-cite"><i></i>AI Overview cites <img src="../../${IMG}/logos/bootcampguide-128.webp" alt="" width="14" height="14"> www.bootcampguide.com${e.rank ? ` · ${esc(e.rank)}` : ''}</div></a>`;
const shot = (file, label, alt, cls = '') => `<figure class="cs-shot${cls ? ` ${cls}` : ''}"><div class="cs-shot-bar" aria-hidden="true"><i></i><i></i><i></i><span>${esc(label)}</span></div><img src="../../${IMG}/${file}" alt="${esc(alt)}" width="1600" height="1000" loading="lazy" decoding="async"></figure>`;
const delta = (v, suffix = '%', cls = '') => `<span class="cs-delta${cls ? ` ${cls}` : ''}">${v > 0 ? '+' : ''}${num(v)}${suffix}</span>`;
const AI = D.ai.run;
const PLATFORMS = [
  { id: 'openai', name: 'ChatGPT', st: `Cited in ${AI.byEngine.chatgpt[0]} of ${AI.byEngine.chatgpt[1]} answers tested`, on: true, note: 'GPTBot and ChatGPT search allowed. Pages readable without JavaScript.' },
  { id: 'perplexity', name: 'Perplexity', st: `Cited in ${AI.byEngine.perplexity[0]} of ${AI.byEngine.perplexity[1]} answers tested`, on: true, note: 'PerplexityBot allowed. Comparison tables in plain HTML.' },
  { id: 'google', name: 'Google AI Overview', st: `Cited in ${AI.byEngine.google_ai_overview[0]} of ${AI.byEngine.google_ai_overview[1]} answers, and ${D.evidence.length} of ${D.evidence.length} live captures`, on: true, note: 'Captured live on 6 Dec 2026, Google India.' },
  { id: 'google', name: 'Google AI Mode', st: `Cited in ${AI.byEngine.google_ai_mode[0]} of ${AI.byEngine.google_ai_mode[1]} answers tested`, on: true, note: 'Course, FAQ and Organization schema on every page.' },
  { id: 'googlegemini', name: 'Gemini', st: 'Google-Extended crawler allowed', on: true, note: 'Not in this test run. llms.txt lists 1,154 pages for assistants.' },
  { id: 'anthropic', name: 'Claude', st: 'ClaudeBot and Claude search allowed', on: true, note: 'Not in this test run. Sitemap with dated pages, 82 ms response.' },
];

// ---------------------------------------------------------------- case study page
function studyPage() {
  const url = `${ORIGIN}/case-studies/bootcampguide/`;
  const title = `BootcampGuide case study: Google clicks up ${num(momClicks)}% month on month · UNBOUND`;
  const description = `How UNBOUND grew bootcampguide.com's Google clicks ${num(momClicks)}% and impressions ${num(momImpr)}% month on month, got it cited by ChatGPT, Perplexity and Google's AI Overview across its category's major keywords, and built a ${num(D.sitemap.total)}-page site that brings ${leadWkLo} to ${leadWkHi} enquiries a week.`;
  const og = `${ORIGIN}/${IMG}/og.webp`;
  const s = shell({
    depth: 2, title, description, canonical: url, ogImage: og,
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: `BootcampGuide: Google clicks up ${num(momClicks)}%, impressions up ${num(momImpr)}%, month on month`, description, datePublished: '2026-12-06', dateModified: '2026-12-06', mainEntityOfPage: url, image: og, author: { '@type': 'Organization', name: 'UNBOUND', url: `${ORIGIN}/` }, publisher: { '@type': 'Organization', name: 'UNBOUND', url: `${ORIGIN}/`, logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/logo-512.png` } }, about: { '@type': 'Organization', name: 'BootcampGuide', url: 'https://www.bootcampguide.com/' } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` }, { '@type': 'ListItem', position: 2, name: 'Case studies', item: `${ORIGIN}/case-studies/` }, { '@type': 'ListItem', position: 3, name: 'BootcampGuide', item: url }] },
    ],
  });
  const tlc = timelineChart();
  const topPages = D.pages.top.slice(0, 8);
  const maxTop = Math.max(...topPages.map((p) => p.clicks));
  const sortedPosts = posts.slice().sort((a, b) => (a.d < b.d ? 1 : -1));
  const half = Math.ceil(sortedPosts.length / 2);
  const chips = (list) => list.map((p) => `<span class="cs-chip">${esc(p.t)}<small>${day(p.d)}</small></span>`).join('');
  const answers = (D.ai.answers || []).filter((a) => a.cited);
  const last5 = wk.slice(-5);

  const html = `${s.before}<main id="top" class="cs">
<nav class="cs-rail" aria-label="Chapters">
  <a href="#overview" class="is-active"><i></i><b>Overview</b></a><a href="#before"><i></i><b>Before</b></a><a href="#curve"><i></i><b>The curve</b></a><a href="#proof"><i></i><b>Google proof</b></a><a href="#ai"><i></i><b>AI answers</b></a><a href="#built"><i></i><b>What we built</b></a><a href="#numbers"><i></i><b>Rankings</b></a><a href="#leads"><i></i><b>Enquiries</b></a>
</nav>

<!-- ========================== HERO ========================== -->
<section class="cs-ink cs-hero" id="overview" aria-labelledby="cs-title">
  <div class="cs-beam" aria-hidden="true"></div>
  <div class="cs-cols" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="cs-tags"><span class="cs-tag idx">Case study 01</span><span class="cs-tag"><i></i>BootcampGuide · bootcampguide.com</span><span class="cs-tag">Education marketplace · India</span><span class="cs-tag">Oct to Nov 2026</span></div>
    <h1 class="cs-h1" id="cs-title"><span data-split>Clicks up</span> <em><span class="odo" data-cs-count="${momClicks}" data-cs-from="0" data-cs-dur="2400">${num(momClicks)}</span>%,</em><br><span data-split>impressions up</span> <em>${num(momImpr)}%,</em> <span data-split>month on month.</span></h1>
    <div class="cs-hero-grid">
      <div>
        <p class="cs-lead">BootcampGuide helps people across India compare courses, coaching classes and bootcamps. UNBOUND took over its marketing in October 2026. From October to November, Google clicks grew <b>${num(momClicks)}%</b> and impressions <b>${num(momImpr)}%</b>. Against the 30 days before we started, clicks are up <b>${num(bfClicks)}%</b> and impressions <b>${num(bfImpr)}%</b>. <b>ChatGPT, Perplexity, Google's AI Overview and AI Mode</b> now cite the site across the category's major keywords, from bootcamp comparisons to course fees and coaching rankings, in <b>${AI.cited} of ${AI.answered} answers tested</b>. It brings in <b>${leadWkLo} to ${leadWkHi} enquiries a week</b>.</p>
        <div class="cs-hero-cta"><a class="btn btn-dark ub-magnet" href="#curve">Scrub the two months <svg><use href="#i-arrow"/></svg></a><a class="btn btn-ghost ub-magnet" href="#proof">See the Google captures</a></div>
      </div>
      <div class="cs-stack" aria-label="Three Google result pages where the AI Overview cites bootcampguide.com">
        ${[D.evidence[1], D.evidence[0], D.evidence[2]].map((e) => evidenceCard(e)).join('')}
      </div>
    </div>
    <div class="cs-hero-foot">
      <div class="cs-ledger">
        <div style="--i:0"><span class="mono">Google clicks · month on month</span><span class="num"><small style="margin:0 2px 0 0">+</small><span data-cs-count="${momClicks}">${num(momClicks)}</span><small>%</small></span><span class="d">October <b>${oct.clicks}</b> → November <b>${num(nov.clicks)}</b></span></div>
        <div style="--i:1"><span class="mono">Impressions · month on month</span><span class="num"><small style="margin:0 2px 0 0">+</small><span data-cs-count="${momImpr}">${num(momImpr)}</span><small>%</small></span><span class="d"><b>${num(oct.impressions)}</b> → <b>${num(nov.impressions)}</b></span></div>
        <div style="--i:2"><span class="mono">Before vs after · 30 days</span><span class="num"><span data-cs-count="${clicksX}">${clicksX}</span><small>×</small><span class="u">clicks</span></span><span class="d"><b>${base.clicks}</b> → <b>${num(latest.clicks)}</b> · impressions <b>${imprX}×</b> · position <b>${base.position}</b> → <b>${latest.position}</b></span></div>
        <div style="--i:3"><span class="mono">AI answers citing the site</span><span class="num"><span data-cs-count="${AI.cited}">${AI.cited}</span><span class="u">of ${AI.answered}</span></span><span class="d">ChatGPT · Perplexity · Google AI Overview · AI Mode</span></div>
        <div style="--i:4"><span class="mono">Enquiries</span><span class="num">${leadWkLo}<small style="color:rgba(255,255,255,.55)">–</small>${leadWkHi}<span class="u">a week</span></span><span class="d"><b>${leadLo}</b> to <b>${leadHi}</b> a day · ≈<b>${leadsMonth}</b> a month</span></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== 01 BEFORE ========================== -->
<section class="cs-ch" id="before" aria-labelledby="h-before">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">01 · Before</span><div><h2 class="cs-h2" id="h-before">A live site that Google <em>ignored</em>.</h2><p>The pages existed, but nothing gave a search engine a reason to send anyone to them. In the 30 days before UNBOUND started, Google sent <b>${base.clicks} visitors in total</b>, and on most days it sent none.</p></div></div>
    <div class="cs-ch-body"><aside class="cs-aside"><b>5 Sep to 4 Oct 2026</b>The 30 days before the engagement.<span class="k">Source · Google Search Console</span></aside>
      <div class="cs-facts reveal" data-delay="1">
        <div><span class="num">${base.clicks}</span><span class="d">clicks from Google in 30 days</span></div>
        <div><span class="num">${base.zeroClickDays}<small>of ${base.days}</small></span><span class="d">days with zero clicks</span></div>
        <div><span class="num">${base.position}</span><span class="d">average position, page 7 of the results</span></div>
        <div><span class="num">${D.blog.listed - D.blog.sinceOct1}</span><span class="d">articles on the blog</span></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== 02 THE CURVE ========================== -->
<section class="cs-ch tint" id="curve" aria-labelledby="h-curve">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">02 · The curve</span><div><h2 class="cs-h2" id="h-curve">Two months, one day at a time.</h2><p>Drag the playhead across the chart. The readout shows what Google sent that day, how many articles were live, and the running total since UNBOUND started. It plays once on its own.</p></div></div>
    <div class="cs-tl reveal" data-delay="1">
      <div class="cs-tl-chart" aria-label="Timeline chart, drag to scrub. Use the left and right arrow keys to move one day.">
        <div class="cs-tl-head"><div><b>Daily clicks and impressions</b><small>Google Search Console · www.bootcampguide.com · ${day(D.daily[0].d)} to ${day(seriesEnd)} 2026</small></div><div class="cs-legend"><span><i></i>Clicks</span><span><i class="v"></i>Impressions</span><span><i class="k"></i>UNBOUND starts</span></div></div>
        ${tlc.svg}
        <div class="cs-tl-hint"><span class="hint-d">Drag anywhere on the chart · arrow keys move a day</span><span class="hint-m">Swipe left or right across the chart</span><button type="button" data-tl="replay">Replay <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button></div>
      </div>
      <div class="cs-tl-read" aria-live="polite">
        <div class="cs-tl-date"><span class="mono">Selected day</span><b data-tl="date">${day(D.daily.at(-1).d)} 2026</b><span class="ph-tag on" data-tl="tag">Week ${weeksIn} with UNBOUND</span></div>
        <div class="cs-tl-stats">
          <div><span>Clicks that day</span><b data-tl="clicks" class="hot">${D.daily.at(-1).c}</b></div>
          <div><span>Impressions that day</span><b data-tl="impr">${num(D.daily.at(-1).i)}</b></div>
          <div><span>7-day average clicks</span><b data-tl="avg">0</b></div>
          <div><span>Clicks since 1 Oct</span><b data-tl="cum">0</b></div>
          <div><span>Articles live</span><b data-tl="posts">${D.blog.listed}</b></div>
        </div>
        <div class="cs-tl-post"><span class="mono" data-tl="latestdate">Latest article</span><b data-tl="latest">${esc(sortedPosts[0]?.t || '')}</b></div>
      </div>
    </div>
    ${calendar()}
    <script type="application/json" id="cs-data">${JSON.stringify(tlc.data).replace(/</g, '\\u003c')}</script>

    ${growth()}
    <details class="cs-grow-tables reveal"><summary><span>Full numbers: every month and every week</span><i aria-hidden="true"></i></summary>
    <div class="cs-table">
      <table>
        <thead><tr><th>Month</th><th class="r">Clicks</th><th class="r">Impressions</th><th class="r">Avg. position</th><th class="r">Zero-click days</th><th class="r">Change</th></tr></thead>
        <tbody>
          <tr><td><span class="lbl">September</span><span class="sub">5 to 30 Sep · before UNBOUND</span></td><td class="r big" data-th="Clicks">${sep.clicks}</td><td class="r" data-th="Impressions">${num(sep.impressions)}</td><td class="r" data-th="Avg. position">${sep.position}</td><td class="r" data-th="Zero-click days">${sep.zeroClickDays} of ${sep.days}</td><td class="r" data-th="Change"><span class="cs-delta neutral">baseline</span></td></tr>
          <tr><td><span class="lbl">October</span><span class="sub">UNBOUND starts</span></td><td class="r big" data-th="Clicks">${oct.clicks}</td><td class="r" data-th="Impressions">${num(oct.impressions)}</td><td class="r" data-th="Avg. position">${oct.position}</td><td class="r" data-th="Zero-click days">${oct.zeroClickDays} of ${oct.days}</td><td class="r" data-th="Change">${delta(octVsSep, '× Sep')}</td></tr>
          <tr class="now"><td><span class="lbl">November</span><span class="sub">month on month</span></td><td class="r big" data-th="Clicks">${num(nov.clicks)}</td><td class="r" data-th="Impressions">${num(nov.impressions)}</td><td class="r" data-th="Avg. position">${nov.position}</td><td class="r" data-th="Zero-click days">${nov.zeroClickDays} of ${nov.days}</td><td class="r" data-th="Change">${delta(momClicks)} clicks · ${delta(momImpr)} impr.</td></tr>
        </tbody>
      </table>
    </div>
    <div class="cs-table">
      <table>
        <thead><tr><th>Week</th><th class="r">Clicks</th><th class="r">Impressions</th><th class="r">Avg. position</th><th>Week on week</th></tr></thead>
        <tbody>
          ${wk7.map((w, i) => { const prev = wk7[i - 1]; const d = prev && prev.clicks ? Math.round((w.clicks / prev.clicks - 1) * 100) : null; const pre = w.from < D.engagementStart; return `<tr${i === wk7.length - 1 ? ' class="now"' : ''}><td><span class="lbl">${day(w.from)} to ${day(w.to)}</span><span class="sub">${pre ? 'before UNBOUND' : `week ${i - preCount + 1} with UNBOUND`}</span></td><td class="r big" data-th="Clicks">${w.clicks}</td><td class="r" data-th="Impressions">${num(w.impressions)}</td><td class="r" data-th="Avg. position">${w.impressions >= 500 ? w.position : '–'}</td><td data-th="Week on week"><div style="display:flex;align-items:center;gap:12px"><div class="cs-bar" style="flex:1"><i class="${pre ? 'pre' : ''}" style="--w:${Math.round(100 * w.clicks / lastWeek.clicks)}%;--i:${i}"></i></div>${d !== null && !pre && w.clicks >= 10 ? delta(d) : '<span class="cs-note">–</span>'}</div></td></tr>`; }).join('')}
        </tbody>
      </table>
    </div>
    </details>
  </div>
</section>

<!-- ========================== 03 GOOGLE PROOF ========================== -->
<section class="cs-ch" id="proof" aria-labelledby="h-proof">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">03 · Google proof</span><div><h2 class="cs-h2" id="h-proof">Cited by Google's AI Overview on the searches that decide a purchase.</h2><p>These are unedited captures of Google India, taken on 6 December 2026. On every comparison search we tested, the AI Overview at the top of the page names <b>www.bootcampguide.com</b> as a source. Click any capture to open the full page.</p></div></div>
    <div class="cs-proof">
      ${D.evidence.map((e, i) => `<div class="reveal" data-delay="${i}">${evidenceCard(e, 'cs-proof-card')}<div class="meta" style="padding:12px 2px 0"><div class="row"><span class="cs-pill on">AI Overview · cited</span>${e.rank ? `<span class="cs-pill ink">${esc(e.rank)}</span>` : ''}<span class="cs-pill">${esc(e.captured)}</span></div><p style="margin-top:10px;font-size:14px;line-height:1.5;color:var(--ink-2)">${esc(e.caption)}</p></div></div>`).join('')}
    </div>
    <p class="cs-proof-note"><span>Captured through RankSpot's page renderer, Google India (hl=en, gl=in), signed out.</span><span>Captures are cropped to the top of the page and otherwise untouched.</span></p>

    <div class="cs-table reveal" style="margin-top:clamp(40px,5vw,64px)">
      <table>
        <thead><tr><th>Page and primary search</th><th class="r">Clicks</th><th class="r">Impressions</th><th>Avg. position</th><th>Share of top-8 clicks</th></tr></thead>
        <tbody>
          ${topPages.map((p, i) => `<tr><td><span class="lbl">${esc(kwOf(p))}</span><span class="sub">bootcampguide.com${esc(p.path)}</span></td><td class="r big" data-th="Clicks">${num(p.clicks)}</td><td class="r" data-th="Impressions">${num(p.impressions)}</td><td data-th="Avg. position"><span class="cs-pos${p.position <= 3 ? ' top' : p.position > 10 ? ' mid' : ''}">${p.position.toFixed(1)}</span></td><td data-th="Share of top-8 clicks" class="barcell"><div class="cs-bar"><i style="--w:${Math.round(100 * p.clicks / maxTop)}%;--i:${i}"></i></div></td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>
</section>

<!-- ========================== 04 AI ANSWERS ========================== -->
<section class="cs-ch tint" id="ai" aria-labelledby="h-ai">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">04 · AI answers</span><div><h2 class="cs-h2" id="h-ai">Cited by ChatGPT, Perplexity and Google's AI across the category's major keywords.</h2><p>On 6 December 2026 we asked ChatGPT, Perplexity, Google's AI Overview and Google AI Mode four questions a course buyer would ask, from India, and recorded every answer with its sources. <b>${AI.cited} of the ${AI.answered} answers</b> that cited sources named bootcampguide.com. Several lean on it as their primary source.</p></div></div>
    <div class="cs-ch-body">
      <aside class="cs-aside"><b>How it was measured</b>4 prompts × 4 engines, asked from India through RankSpot. An answer counts as a citation when a bootcampguide.com page appears in its source list.<span class="k">Recorded 6 Dec 2026</span></aside>
      <div>
        <div class="cs-ai-big reveal"><span class="num"><em><span data-cs-count="${AI.cited}">${AI.cited}</span></em> of ${AI.answered}</span><span class="lbl">AI answers cite bootcampguide.com. ChatGPT ${AI.byEngine.chatgpt[0]} of ${AI.byEngine.chatgpt[1]} · Perplexity ${AI.byEngine.perplexity[0]} of ${AI.byEngine.perplexity[1]} · AI Overview ${AI.byEngine.google_ai_overview[0]} of ${AI.byEngine.google_ai_overview[1]} · AI Mode ${AI.byEngine.google_ai_mode[0]} of ${AI.byEngine.google_ai_mode[1]}</span></div>
        <div class="cs-citegrid reveal" data-delay="1" role="table" aria-label="Which AI engines cited bootcampguide.com for each prompt">
          <div class="hd pr" role="columnheader">Prompt</div><div class="hd" role="columnheader">${logo('openai')}ChatGPT</div><div class="hd" role="columnheader">${logo('perplexity')}Perplexity</div><div class="hd" role="columnheader">${logo('google')}AI Overview</div><div class="hd" role="columnheader">${logo('google')}AI Mode</div>
          ${AI.prompts.map((pr) => `<div class="pr" role="rowheader">“${esc(pr)}”</div>` + AI.engines.map((e) => { const v = AI.grid[pr][e]; return `<div role="cell">${v === null ? '<span class="cs-cell na">no AI answer</span>' : v > 0 ? `<span class="cs-cell on">cited<small> · ${v} page${v > 1 ? 's' : ''}</small></span>` : '<span class="cs-cell off">not cited</span>'}</div>`; }).join('')).join('')}
        </div>
        <div class="cs-answers">${D.ai.answers.map((a, i) => `<article class="cs-answer reveal" data-delay="${i % 2}"><div class="who">${logo(a.logo)}<b>${esc(a.platform)}</b>· ${esc(a.date)} · India</div><p class="prompt">“${esc(a.prompt)}”</p><q>${esc(a.quote)}</q><div class="src">${a.citations.slice(0, 8).map((c, j) => `<span class="cs-pill${/bootcampguide/.test(c) ? ' on' : ''}">${j + 1} · ${esc(c)}</span>`).join('')}${a.citations.length > 8 ? `<span class="cs-pill">+${a.citations.length - 8} more</span>` : ''}</div><span class="mono">${esc(a.note)}</span></article>`).join('')}</div>
        <div class="cs-platforms reveal">
          ${PLATFORMS.map((p) => `<div>${logo(p.id)}<b>${p.name}</b><span class="st${p.on ? '' : ' off'}"><i></i>${esc(p.st)}</span><small>${esc(p.note)}</small></div>`).join('')}
        </div>
        <p class="cs-proof-note" style="margin-top:14px"><span>Crawler access from Fourward's public AI visibility check of bootcampguide.com, 6 Dec 2026: crawler access ${D.ai.categories.crawl[0]} of ${D.ai.categories.crawl[1]}, machine-readable pages ${D.ai.categories.page[0]} of ${D.ai.categories.page[1]}.</span></p>
      </div>
    </div>
  </div>
</section>

<!-- ========================== 05 WHAT WE BUILT ========================== -->
<section class="cs-ch" id="built" aria-labelledby="h-built">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">05 · What UNBOUND built</span><div><h2 class="cs-h2" id="h-built">Answer the questions people actually search for, at scale.</h2><p>No paid traffic and no tricks. Four things, built in the first weeks and compounding every week since.</p></div></div>
    <div class="cs-steps">
      <div class="cs-step reveal"><div class="no">Content engine<b>01</b></div><div><h3>${D.blog.sinceOct1} articles in two months, each aimed at a real search.</h3><p>Fees, syllabus, salary, reviews and head-to-head comparisons: the exact questions people type before they choose a course. ${D.blog.byMonth['2026-10']} published in October, ${D.blog.byMonth['2026-11']} in November.</p><ul><li><b>${num(D.pages.bySection.blog.clicks)} clicks</b> and <b>${num(D.pages.bySection.blog.impressions)} impressions</b> from the blog in the period</li><li>Top article: <b>${num(topPages[0].clicks)} clicks</b> at an average position of ${topPages[0].position}</li><li>The comparison articles are the ones Google's AI Overview cites</li></ul></div>${shot('blog.webp', 'bootcampguide.com/blog/scaler-forward-deployed-engineer-course-review', 'A BootcampGuide article page: the Scaler Forward Deployed Engineer course review')}</div>
      <div class="cs-step reveal"><div class="no">Programmatic catalogue<b>02</b></div><div><h3>${num(D.sitemap.sections.courses)} course pages and ${D.sitemap.sections.institute} institute pages search engines can read.</h3><p>Every course, city and institute combination has its own page, with structured data for Course, FAQ, Organization and Breadcrumb, so Google and AI assistants understand exactly what each page is about.</p><ul><li><b>${num(D.pages.bySection.courses.pages)} course pages</b> and <b>${D.pages.bySection.institute.pages} institute pages</b> earned impressions in the period</li><li><b>${D.pages.top10With100Impressions} pages</b> rank in Google's top 10 with 100+ impressions each</li><li>Sitemap with dated pages, canonical tags, one H1 per page</li></ul></div>${shot('institute.webp', 'bootcampguide.com/institute/masai-school', 'A BootcampGuide institute page for Masai School with courses, fees and batches')}</div>
      <div class="cs-step reveal"><div class="no">Technical base<b>03</b></div><div><h3>Fast, clean and built to be crawled.</h3><p>A marketplace only ranks if every page loads fast and says what it is. The homepage answers in 82 ms and carries 970 words of readable copy before any script runs.</p><ul><li>Server answers in <b>82 ms</b>, HTTP redirects to HTTPS, one address for www and non-www</li><li>Open Graph complete, alt text on <b>100%</b> of images, language and canonical set</li><li>Mobile first: <b>${mobileShare}%</b> of clicks come from phones, at an average position of ${dev.Mobile.position}</li></ul></div>${shot('home.webp', 'bootcampguide.com', 'The BootcampGuide homepage: find and compare institutes in India')}</div>
      <div class="cs-step reveal"><div class="no">AI readiness<b>04</b></div><div><h3>Open to AI search from day one.</h3><p>Every major AI crawler is allowed in, an llms.txt lists ${num(1154)} pages, and comparison pages are plain HTML tables that an AI answer can quote.</p><ul><li>AI crawler access scored <b>${D.ai.categories.crawl[0]} of ${D.ai.categories.crawl[1]}</b> in Fourward's public check</li><li>What pages tell machines: <b>${D.ai.categories.page[0]} of ${D.ai.categories.page[1]}</b></li><li><b>7</b> comparison and best-of pages, the kind AI answers cite</li></ul></div>${shot('course.webp', 'bootcampguide.com/courses/forward-deployed-engineer-program', 'A BootcampGuide course page with fees and batches for the Forward Deployed Engineer Program')}</div>
    </div>
    <div class="cs-gal-cap" style="margin-top:clamp(28px,3vw,44px)"><span>The site today · drag to browse</span><span>Captured 6 Dec 2026</span></div>
    <div class="cs-gal" aria-label="Screenshots of bootcampguide.com">
      ${shot('home.webp', 'bootcampguide.com', 'BootcampGuide homepage')}${shot('directory.webp', 'bootcampguide.com/coding-bootcamps', 'Best coding bootcamps in India directory page')}${shot('blog-index.webp', 'bootcampguide.com/blog', 'BootcampGuide blog index')}${shot('home-mobile.webp', 'bootcampguide.com · mobile', 'BootcampGuide homepage on a phone', 'm')}${shot('institute.webp', 'bootcampguide.com/institute/masai-school', 'Masai School institute page')}${shot('course.webp', 'bootcampguide.com/courses/forward-deployed-engineer-program', 'Course page')}
    </div>
    <div class="cs-mqs reveal" aria-label="Articles published since October 2026"><div class="cs-mq"><div class="cs-mq-track">${chips(sortedPosts.slice(0, half))}</div></div><div class="cs-mq" data-dir="r"><div class="cs-mq-track">${chips(sortedPosts.slice(half))}</div></div></div>
  </div>
</section>

<!-- ========================== 06 NUMBERS ========================== -->
<section class="cs-ch tint" id="numbers" aria-labelledby="h-numbers">
  <div class="wrap">
    <div class="cs-ch-head reveal"><span class="no">06 · Rankings and reach</span><div><h2 class="cs-h2" id="h-numbers">Page one in India, seen in ${D.countries.withImpressions} countries.</h2></div></div>
    <div class="cs-two">
      <div class="cs-kpis reveal" data-delay="1">
        <div><span class="num"><span data-cs-count="${D.pages.top10With100Impressions}">${D.pages.top10With100Impressions}</span></span><span class="l">pages in Google's top 10, each with 100+ impressions</span></div>
        <div><span class="num"><span data-cs-count="${D.pages.withClicks}">${D.pages.withClicks}</span></span><span class="l">different pages earned clicks in the period</span></div>
        <div><span class="num"><span data-cs-count="1000">1,000</span><small>+</small></span><span class="l">pages appeared in Google results (the report lists at most 1,000)</span></div>
        <div><span class="num"><span data-cs-count="${D.countries.withImpressions}">${D.countries.withImpressions}</span></span><span class="l">countries where the site appeared; ${D.countries.withClicks} of them sent clicks</span></div>
      </div>
      <div class="cs-kpis reveal" data-delay="2">
        <div><span class="num"><span data-cs-count="${indiaShare}">${indiaShare}</span><small>%</small></span><span class="l">of clicks from India, the audience the site is built for</span></div>
        <div><span class="num"><span data-cs-count="${mobileShare}">${mobileShare}</span><small>%</small></span><span class="l">of clicks from mobile, at an average position of ${dev.Mobile.position}</span></div>
        <div style="display:block"><div class="cs-devbar"><i style="width:${(100 * dev.Mobile.clicks / D.totals.clicks).toFixed(1)}%"></i><i style="width:${(100 * dev.Desktop.clicks / D.totals.clicks).toFixed(1)}%"></i><i style="width:${(100 * dev.Tablet.clicks / D.totals.clicks).toFixed(1)}%"></i></div><div class="cs-devleg"><span><i style="background:#FF4A1C"></i>Mobile ${num(dev.Mobile.clicks)}</span><span><i style="background:#0A0A0B"></i>Desktop ${num(dev.Desktop.clicks)}</span><span><i style="background:#D6D6D1"></i>Tablet ${num(dev.Tablet.clicks)}</span></div><div class="cs-devleg" style="margin-top:12px">${D.countries.top.slice(0, 5).map((c) => `<span>${esc(c.country)} <b>${num(c.clicks)}</b></span>`).join('')}</div></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== 07 ENQUIRIES ========================== -->
<section class="cs-ink cs-leads" id="leads" aria-labelledby="h-leads">
  <div class="cs-cols" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="cs-leads-grid">
      <div class="reveal"><span class="cs-pulse"><i></i>Live pipeline</span><h2 class="cs-h2" id="h-leads">From traffic to <em>enquiries</em>, every day.</h2><p>Search traffic only matters if it turns into conversations. BootcampGuide now receives <b>${leadWkLo} to ${leadWkHi} enquiries a week</b> from people choosing a course or an institute, as reported by its team: ${leadLo} to ${leadHi} every day. At that rate the site generates about ${leadsMonth} conversations a month, from a standing start in October.</p></div>
      <div class="cs-leadnum reveal" data-delay="1">
        <div><span class="num hot">${leadWkLo}<small>to</small> ${leadWkHi}<small>a week</small></span><span class="l">enquiries, weekly average reported by the BootcampGuide team</span></div>
        <div><span class="num">${leadLo}<small>to</small> ${leadHi}<small>a day</small></span><span class="l">on an average day</span></div>
        <div><span class="num">≈<span data-cs-count="${leadsMonth}">${leadsMonth}</span><small>a month</small></span><span class="l">at the current rate</span></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== CTA ========================== -->
<section class="cs-ink cs-cta" aria-labelledby="h-cta">
  <div class="cs-cols" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="wrap">
    <span class="eyebrow reveal" style="display:inline-flex">Your turn</span>
    <h2 class="cs-h2 reveal" data-delay="1" id="h-cta">Want this curve for your brand?</h2>
    <p class="reveal" data-delay="2">One retainer, one team: strategy, content, SEO, PR, social and the website, run by senior people who report every month. The first 30 minutes are free, and useful even if we never work together.</p>
    <div class="row reveal" data-delay="3"><a class="btn btn-dark btn-lg ub-magnet" href="../../#book">Book a free 30-minute call <svg><use href="#i-arrow"/></svg></a><a class="btn btn-ghost btn-lg ub-magnet" href="../../#services">See what we do</a></div>
  </div>
</section>

<!-- ========================== METHOD ========================== -->
<section class="cs-method" aria-label="How these numbers were measured">
  <div class="wrap">
    <span class="mono"><b>How these numbers were measured.</b></span>
    <ul>
      <li>Traffic: Google Search Console performance export for www.bootcampguide.com, web search, exported ${day(D.source.exported)} 2026. Daily, weekly and monthly figures run from ${day(D.daily[0].d)} to ${day(seriesEnd)} 2026; December is left out as a partial month. The before-and-after comparison uses two 30-day windows, ${day(base.from)} to ${day(base.to)} (before UNBOUND) and ${day(latest.from)} to ${day(latest.to)}. Weeks are 7-day blocks ending ${day(seriesEnd)}. Page, country and device breakdowns cover the whole export, ${day(D.source.from)} to ${day(D.source.to)}. Average position is weighted by impressions.</li>
      <li>Google captures: result pages for Google India, signed out, rendered on 6 December 2026 through RankSpot. Cropped to the top of the page, otherwise unedited.</li>
      <li>Pages: counted from the site's sitemap on ${day(D.sitemap.checked)} 2026 (${num(D.sitemap.total)} URLs) and from the Search Console pages report, which lists at most 1,000 pages. Article dates come from the blog's own published dates.</li>
      <li>AI answers: four prompts asked from India on 6 December 2026 through RankSpot's AI visibility run, on ChatGPT, Perplexity, Google AI Overview and Google AI Mode; 16 answers recorded, 15 with source lists. A citation means a bootcampguide.com URL appears in the answer's recorded sources. Crawler access from Fourward's public AI visibility check, same day.</li>
      <li>Enquiries: weekly range as reported by the BootcampGuide team in December 2026, with the daily figure they quote alongside it; the monthly figure is the weekly midpoint multiplied out.</li>
    </ul>
  </div>
</section>

<div class="cs-lb" role="dialog" aria-modal="true" aria-label="Full capture"><figure><div class="top"><div><b></b><span class="mono"></span></div><button type="button">Close</button></div><div class="scroll"><img src="" alt=""></div><figcaption></figcaption></figure></div>
</main>${s.after}`;
  mkdirSync(path.join(ROOT, 'case-studies', 'bootcampguide'), { recursive: true });
  writeFileSync(path.join(ROOT, 'case-studies', 'bootcampguide', 'index.html'), html);
}

// ---------------------------------------------------------------- hub page
function hubPage() {
  const url = `${ORIGIN}/case-studies/`;
  const title = 'Case studies · UNBOUND';
  const description = 'Proof, not promises. How UNBOUND grows brands as their outsourced marketing team, with the numbers behind each engagement.';
  const s = shell({
    depth: 1, title, description, canonical: url, ogImage: `${ORIGIN}/${IMG}/og.webp`,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'UNBOUND case studies', url, publisher: { '@type': 'Organization', name: 'UNBOUND', url: `${ORIGIN}/` } }],
  });
  const html = `${s.before}<main id="top" class="cs">
<section class="cs-hub-hero" aria-labelledby="cs-hub"><div class="wrap"><div class="cs-ch-head reveal" style="margin-bottom:0"><span class="no">Case studies</span><div><h1 class="cs-h2" id="cs-hub" style="font-size:clamp(44px,7vw,110px);max-width:none">Proof, not <em>promises</em>.</h1><p>The numbers behind the brands we run marketing for, measured in the tools the brands themselves use.</p></div></div></div></section>
<section class="cs-ch" style="border-top:0;padding-top:0" aria-label="Featured case study"><div class="wrap">
  <a class="cs-feature reveal" href="bootcampguide/">
    <div class="cs-feature-body"><div><div class="cs-tags"><span class="cs-tag idx">01</span><span class="cs-tag"><i></i>BootcampGuide</span><span class="cs-tag">Education marketplace · India</span></div><h2>Clicks up <em>${num(momClicks)}%</em>, impressions up <em>${num(momImpr)}%</em>, month on month.</h2><p>Cited by ChatGPT, Perplexity and Google's AI across the category's major keywords, ${num(D.sitemap.total)} pages live, ${D.blog.sinceOct1} articles written, and ${leadWkLo} to ${leadWkHi} enquiries a week from a standing start.</p></div>
    <div><div class="cs-feature-stats"><div><b><small>+</small>${num(momClicks)}<small>%</small></b><small>clicks, month on month</small></div><div><b><small>+</small>${num(momImpr)}<small>%</small></b><small>impressions, month on month</small></div><div><b>${leadWkLo}–${leadWkHi}</b><small>enquiries a week</small></div></div><span class="btn btn-dark" style="margin-top:26px">Read the case study <svg><use href="#i-arrow"/></svg></span></div></div>
    <div class="cs-feature-vis">${sparkline()}</div>
  </a>
  <div class="cs-soon reveal" data-delay="1"><span><b>More studies are on the way.</b> Each engagement is written up once its numbers have had time to prove themselves.</span><a class="btn btn-ghost" href="../#book">Book a free 30-minute call</a></div>
</div></section>
</main>${s.after}`;
  mkdirSync(path.join(ROOT, 'case-studies'), { recursive: true });
  writeFileSync(path.join(ROOT, 'case-studies', 'index.html'), html);
}

studyPage();
hubPage();
console.log(JSON.stringify({ clicksX, imprX, momClicks, momImpr, bfClicks, bfImpr, octVsSep, weeksIn, leadsMonth, indiaShare, mobileShare, posts: posts.length, evidence: D.evidence.length }));
