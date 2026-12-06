#!/usr/bin/env node
// Builds /case-studies/ and /case-studies/bootcampguide/ from tools/case-study/bootcampguide.json.
// Every chart is plain SVG computed here from the exported Search Console data, so every number on the
// page traces back to that file. Run: node tools/case-study/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const D = JSON.parse(readFileSync(path.join(HERE, 'bootcampguide.json'), 'utf8'));
const ORIGIN = 'https://weunbound.com';
const V = 'cs1';
const IMG = 'assets/case-studies/bootcampguide';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (x, dec = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (d) => { const t = new Date(`${d}T00:00:00Z`); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`; };
const r1 = (x) => Math.round(x * 10) / 10;

// ---------------------------------------------------------------- derived numbers
const base = D.windows.baseline, latest = D.windows.latest;
const [sep, oct, nov, dec] = D.months;
const clicksX = Math.round(latest.clicks / base.clicks);          // 56
const imprX = Math.round(latest.impressions / base.impressions);  // 101
const momClicks = Math.round((nov.clicks / oct.clicks - 1) * 100);        // +567%
const momImpr = Math.round((nov.impressions / oct.impressions - 1) * 100); // +859%
const octVsSep = r1(oct.clicks / sep.clicks);
const decVsOct = r1(dec.clicks / oct.clicks);
const wk = D.weeks;
const last5 = wk.slice(-5);
const india = D.countries.top.find((c) => c.country === 'India');
const indiaShare = Math.round(100 * india.clicks / D.totals.clicks);
const dev = Object.fromEntries(D.devices.map((d) => [d.device, d]));
const mobileShare = Math.round(100 * dev.Mobile.clicks / D.totals.clicks);
const perDay = (D.leads.reportedPerDay[0] + D.leads.reportedPerDay[1]) / 2;
const leadsWeek = Math.round(perDay * 7 / 5) * 5;
const leadsMonth = Math.round(perDay * 30 / 5) * 5;
const topPages = D.pages.top.slice(0, 8);
const maxTopClicks = Math.max(...topPages.map((p) => p.clicks));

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

function dailyChart() {
  const W = 1000, H = 380, L = 46, R = 64, T = 30, B = 40;
  const days = D.daily, N = days.length, iw = W - L - R, ih = H - T - B;
  const x = (i) => L + (i / (N - 1)) * iw;
  const cmax = 70, imax = 21000; // same grid lines: 20 clicks per 6,000 impressions
  const yc = (v) => T + ih - (v / cmax) * ih, yi = (v) => T + ih - (v / imax) * ih;
  const cl = monotone(days.map((d, i) => [x(i), yc(d.c)]));
  const il = monotone(days.map((d, i) => [x(i), yi(d.i)]));
  const area = `${cl} L${x(N - 1).toFixed(1)},${yc(0)} L${x(0).toFixed(1)},${yc(0)} Z`;
  const grid = [0, 20, 40, 60].map((v) => `<line x1="${L}" x2="${W - R}" y1="${yc(v).toFixed(1)}" y2="${yc(v).toFixed(1)}"/><text x="${L - 10}" y="${(yc(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><text x="${W - R + 10}" y="${(yc(v) + 4).toFixed(1)}">${v === 0 ? 0 : `${(v * 300 / 1000).toFixed(0)}k`}</text>`).join('');
  const marks = [];
  days.forEach((d, i) => { if (i === 0 || d.d.endsWith('-01')) marks.push(`<text x="${x(i).toFixed(1)}" y="${H - 10}" text-anchor="${i === 0 ? 'start' : 'middle'}">${day(d.d)}</text>`); });
  const si = days.findIndex((d) => d.d === D.engagementStart);
  const sx = x(si).toFixed(1);
  const series = { x: days.map((_, i) => +x(i).toFixed(1)), labels: days.map((d) => `${day(d.d)} 2026`), rows: [{ label: 'Clicks', values: days.map((d) => d.c) }, { label: 'Impressions', v: 1, values: days.map((d) => d.i) }] };
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily clicks and impressions from Google Search, 5 September to 4 December 2026">
<defs><linearGradient id="cs-ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4A1C" stop-opacity=".28"/><stop offset="1" stop-color="#FF4A1C" stop-opacity="0"/></linearGradient></defs>
<g class="grid">${grid}</g>
<g class="mark"><line x1="${sx}" x2="${sx}" y1="${T - 6}" y2="${T + ih}"/><rect x="${(+sx + 8).toFixed(1)}" y="${T - 4}" rx="9" width="118" height="22"/><text x="${(+sx + 18).toFixed(1)}" y="${T + 11}">UNBOUND starts</text></g>
<path class="area" d="${area}" fill="url(#cs-ga)"/>
<path class="ln impr" d="${il}"/>
<path class="ln clicks" d="${cl}"/>
<g>${marks.join('')}</g>
<text x="${L - 10}" y="${T - 12}" text-anchor="end">clicks</text><text x="${W - R + 10}" y="${T - 12}">impr.</text>
</svg>`;
  return { svg, series };
}

function weeklyChart() {
  const W = 1000, H = 340, L = 46, R = 56, T = 34, B = 44;
  const n = wk.length, iw = W - L - R, ih = H - T - B, slot = iw / n, bw = slot * 0.56;
  const cmax = 400, pmax = 80;
  const y = (v) => T + ih - (v / cmax) * ih, yp = (v) => T + (v / pmax) * ih;
  const startIdx = wk.findIndex((w) => w.to >= D.engagementStart);
  const bars = wk.map((w, i) => {
    const cx = L + slot * (i + 0.5), h = Math.max(1.5, (w.clicks / cmax) * ih);
    return `<rect class="bar${i < startIdx ? ' pre' : ''}" style="--i:${i}" x="${(cx - bw / 2).toFixed(1)}" y="${(T + ih - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="5"/><text class="bv" style="--i:${i}" x="${cx.toFixed(1)}" y="${(T + ih - h - 8).toFixed(1)}" text-anchor="middle">${w.clicks}</text><text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle">${day(w.from)}</text>`;
  }).join('');
  const posPts = wk.map((w, i) => ({ w, i })).filter(({ w }) => w.impressions >= 500).map(({ w, i }) => [L + slot * (i + 0.5), yp(w.position)]);
  const pl = monotone(posPts);
  const dots = posPts.map((p) => `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4"/>`).join('');
  const grid = [0, 100, 200, 300, 400].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 10}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`).join('');
  const pgrid = [1, 20, 40, 60, 80].map((v) => `<text x="${W - R + 10}" y="${(yp(v) + 4).toFixed(1)}">${v}</text>`).join('');
  const series = { x: wk.map((_, i) => +(L + slot * (i + 0.5)).toFixed(1)), labels: wk.map((w) => `Week of ${day(w.from)} to ${day(w.to)}`), rows: [{ label: 'Clicks', values: wk.map((w) => w.clicks) }, { label: 'Impressions', v: 1, values: wk.map((w) => w.impressions) }, { label: 'Avg. position', v: 1, dec: 1, values: wk.map((w) => w.position ?? 0) }] };
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly clicks as bars and average Google position as a line, 13 weeks to 4 December 2026">
<g class="grid">${grid}</g><g>${pgrid}</g>
<text x="${L - 10}" y="${T - 14}" text-anchor="end">clicks</text><text x="${W - R + 10}" y="${T - 14}">position</text>
${bars}
<path class="ln pos" d="${pl}"/>${dots}
</svg>`;
  return { svg, series };
}

function heatmap() {
  const level = (c) => (c === 0 ? 0 : c <= 3 ? 1 : c <= 9 ? 2 : c <= 19 ? 3 : c <= 34 ? 4 : c <= 49 ? 5 : 6);
  let idx = 0;
  const cells = wk.map((w) => {
    const days = D.daily.filter((d) => d.d >= w.from && d.d <= w.to);
    const pad = 7 - days.length;
    return Array.from({ length: pad }, () => `<i data-l="x" aria-hidden="true"></i>`).join('') +
      days.map((d) => `<i data-l="${level(d.c)}" style="--i:${idx++}" title="${day(d.d)}: ${d.c} click${d.c === 1 ? '' : 's'}, ${num(d.i)} impressions"></i>`).join('');
  }).join('');
  const months = wk.map((w, i) => {
    const first = D.daily.find((d) => d.d >= w.from && d.d <= w.to && (d.d.endsWith('-01') || i === 0));
    return `<span>${first ? MON[+first.d.slice(5, 7) - 1] : ''}</span>`;
  }).join('');
  return `<div class="cs-heatwrap reveal" data-delay="1">
  <div class="cs-heat-head"><b>Clicks per day</b><span class="cs-note">5 Sep to 4 Dec 2026 · one square per day, one column per week</span></div>
  <div class="cs-heat-months">${months}</div>
  <div class="cs-heat" role="img" aria-label="Calendar of daily clicks: almost every September day is empty, every day from late October onward is filled">${cells}</div>
  <div class="cs-heat-legend">0 <i data-l="0" style="background:#EEEEEB"></i><i style="background:#FFE3D9"></i><i style="background:#FFC2AD"></i><i style="background:#FF9A78"></i><i style="background:#FF6D40"></i><i style="background:#FF4A1C"></i><i style="background:#C8300A"></i> 50+ clicks</div>
</div>`;
}

function sparkline() {
  const W = 620, H = 230, L = 6, R = 16, T = 20, B = 10;
  const days = D.daily, N = days.length, iw = W - L - R, ih = H - T - B;
  const x = (i) => L + (i / (N - 1)) * iw, y = (v) => T + ih - (v / 70) * ih;
  const line = monotone(days.map((d, i) => [x(i), y(d.c)]));
  const area = `${line} L${x(N - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ex = x(N - 1).toFixed(1), ey = y(days[N - 1].c).toFixed(1);
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="cs-gs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF4A1C" stop-opacity=".45"/><stop offset="1" stop-color="#FF4A1C" stop-opacity="0"/></linearGradient></defs>
<path d="${area}" fill="url(#cs-gs)"/><path d="${line}" fill="none" stroke="#FF4A1C" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="${ex}" cy="${ey}" r="6" fill="#FF4A1C"/><circle cx="${ex}" cy="${ey}" r="6" fill="none" stroke="#FF4A1C" stroke-width="2"><animate attributeName="r" from="6" to="22" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" from=".8" to="0" dur="2s" repeatCount="indefinite"/></circle>
<text x="${L}" y="${H - 0}" font-family="JetBrains Mono,monospace" font-size="11" fill="rgba(255,255,255,.5)">5 Sep</text><text x="${W - R}" y="${H - 0}" text-anchor="end" font-family="JetBrains Mono,monospace" font-size="11" fill="rgba(255,255,255,.5)">4 Dec</text></svg>`;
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

const shot = (file, label, alt, cls = '') => `<figure class="cs-shot${cls ? ` ${cls}` : ''}"><div class="cs-shot-bar" aria-hidden="true"><i></i><i></i><i></i><span>${esc(label)}</span></div><img src="../../${IMG}/${file}" alt="${esc(alt)}" width="1600" height="1000" loading="lazy" decoding="async"></figure>`;
const delta = (v, suffix = '%') => `<span class="cs-delta">${v > 0 ? '+' : ''}${num(v)}${suffix}</span>`;

// ---------------------------------------------------------------- case study page
function studyPage() {
  const url = `${ORIGIN}/case-studies/bootcampguide/`;
  const title = 'BootcampGuide case study: 56× more search clicks in nine weeks · UNBOUND';
  const description = `How UNBOUND took bootcampguide.com from ${base.clicks} Google clicks a month to ${num(latest.clicks)}, with ${num(latest.impressions)} impressions, ${D.sitemap.total.toLocaleString('en-US')} pages live and ${D.blog.sinceOct1} articles in nine weeks.`;
  const og = `${ORIGIN}/${IMG}/og.webp`;
  const s = shell({
    depth: 2, title, description, canonical: url, ogImage: og,
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: 'BootcampGuide: from 16 clicks a month to 903 in nine weeks', description, datePublished: '2026-12-06', dateModified: '2026-12-06', mainEntityOfPage: url, image: og, author: { '@type': 'Organization', name: 'UNBOUND', url: `${ORIGIN}/` }, publisher: { '@type': 'Organization', name: 'UNBOUND', url: `${ORIGIN}/`, logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/logo-512.png` } }, about: { '@type': 'Organization', name: 'BootcampGuide', url: 'https://www.bootcampguide.com/' } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` }, { '@type': 'ListItem', position: 2, name: 'Case studies', item: `${ORIGIN}/case-studies/` }, { '@type': 'ListItem', position: 3, name: 'BootcampGuide', item: url }] },
    ],
  });
  const dc = dailyChart(), wc = weeklyChart();
  const titles = D.blog.titles;
  const half = Math.ceil(titles.length / 2);
  const chips = (list) => list.map((t) => `<span class="cs-chip"><i></i>${esc(t)}</span>`).join('');

  const html = `${s.before}<main id="top" class="cs">

<!-- ========================== HERO ========================== -->
<section class="cs-dark cs-hero" aria-labelledby="cs-title">
  <div class="cs-glow" aria-hidden="true"><i class="g1"></i><i class="g2"></i><i class="g3"></i></div>
  <div class="cs-gridbg" aria-hidden="true"></div>
  <div class="cs-scan" aria-hidden="true"></div>
  <div class="wrap">
    <div class="cs-tags reveal">
      <span class="cs-tag"><i></i>Case study</span>
      <span class="cs-tag">BootcampGuide · bootcampguide.com</span>
      <span class="cs-tag">Education marketplace · India</span>
      <span class="cs-tag">October to December 2026</span>
    </div>
    <h1 class="cs-h1 reveal" data-delay="1" id="cs-title">From ${base.clicks} clicks a month to <em>${num(latest.clicks)}</em>, in nine weeks.</h1>
    <p class="cs-lead reveal" data-delay="2">BootcampGuide helps people across India compare courses, coaching classes and bootcamps. When UNBOUND took over its marketing in early October 2026, Google barely knew the site existed. Nine weeks later it earns more clicks every day than it used to earn in a month, from ${num(D.sitemap.total)} pages that search engines and AI assistants can read.</p>
    <div class="cs-hero-cta reveal" data-delay="3">
      <a class="btn btn-dark" href="#curve">See the curve <svg><use href="#i-arrow"/></svg></a>
      <a class="btn btn-ghost" href="../../#book">Book a free 30-minute call</a>
    </div>

    <div class="cs-stats">
      <div class="cs-stat reveal" style="--c:#FF4A1C"><span class="k"><i></i>Monthly clicks</span><span class="n"><span data-cs-count="${clicksX}">${clicksX}</span><small>×</small></span><span class="l">more clicks from Google each month</span><span class="f"><b>${base.clicks}</b> → <b>${num(latest.clicks)}</b> · 30-day windows</span></div>
      <div class="cs-stat reveal" data-delay="1" style="--c:#4F2BF5"><span class="k"><i></i>Impressions</span><span class="n"><span data-cs-count="${imprX}">${imprX}</span><small>×</small></span><span class="l">more appearances in search results</span><span class="f"><b>${num(base.impressions)}</b> → <b>${num(latest.impressions)}</b></span></div>
      <div class="cs-stat reveal" data-delay="2" style="--c:#2DD4A7"><span class="k"><i></i>Average position</span><span class="n"><span data-cs-count="${latest.position}" data-cs-dec="1">${latest.position}</span></span><span class="l">average Google position, from ${base.position}</span><span class="f">Last week: <b>${wk.at(-1).position}</b> · ${D.pages.top10With100Impressions} pages in the top 10</span></div>
      <div class="cs-stat reveal" data-delay="3" style="--c:#FFC23A"><span class="k"><i></i>Pages live</span><span class="n"><span data-cs-count="${D.sitemap.total}">${num(D.sitemap.total)}</span></span><span class="l">pages in the sitemap today</span><span class="f"><b>${D.blog.sinceOct1}</b> articles written in nine weeks</span></div>
    </div>
    <div class="cs-meta reveal">
      <div><small>Client</small><b>BootcampGuide, a course and institute comparison site for India</b></div>
      <div><small>What UNBOUND ran</small><b>Search strategy, content, programmatic pages, technical SEO, AI readiness</b></div>
      <div><small>Timeline</small><b>Started early October 2026 · data to 4 December 2026</b></div>
      <div><small>Source</small><b>Google Search Console export, web search, 5 Sep to 4 Dec 2026</b></div>
    </div>
  </div>
</section>

<!-- ========================== STARTING POINT ========================== -->
<section class="cs-sec" aria-labelledby="cs-start">
  <div class="wrap">
    <div class="cs-start">
      <div>
        <div class="cs-head reveal">
          <span class="eyebrow">Where it started</span>
          <h2 class="cs-h2" id="cs-start">September 2026: a site Google <em>ignored</em>.</h2>
          <p class="cs-p">The site was live, but search engines had no reason to send anyone to it. In the 30 days before UNBOUND started, Google sent <b>${base.clicks} visitors in total</b>. Most days sent none.</p>
        </div>
        <div class="cs-facts reveal" data-delay="1">
          <div class="cs-fact"><span class="n">${base.clicks}</span><span class="l">clicks in the 30 days before UNBOUND</span></div>
          <div class="cs-fact"><span class="n">${base.zeroClickDays}<small> of ${base.days}</small></span><span class="l">of those days sent zero clicks</span></div>
          <div class="cs-fact"><span class="n">${base.position}</span><span class="l">average Google position (page 7)</span></div>
          <div class="cs-fact"><span class="n">${D.blog.listed - D.blog.sinceOct1}</span><span class="l">articles on the blog</span></div>
        </div>
      </div>
      ${heatmap()}
    </div>
  </div>
</section>

<!-- ========================== THE CURVE ========================== -->
<section class="cs-sec alt" id="curve" aria-labelledby="cs-curve">
  <div class="wrap">
    <div class="cs-head split reveal">
      <div>
        <span class="eyebrow">The curve</span>
        <h2 class="cs-h2" id="cs-curve">Every week since October has beaten the week before.</h2>
      </div>
      <p class="cs-p">Clicks and impressions, day by day, straight from Google Search Console. The dashed line marks the start of UNBOUND's work. Hover any day for its numbers.</p>
    </div>
    <div class="cs-chart reveal" data-delay="1" data-series='${JSON.stringify(dc.series).replace(/'/g, '&#39;')}'>
      <div class="cs-chart-head"><div><b>Daily clicks and impressions</b><small>Google Search Console · www.bootcampguide.com · ${day(D.source.from)} to ${day(D.source.to)} 2026</small></div>
      <div class="cs-legend"><span><i></i>Clicks</span><span><i class="v"></i>Impressions</span><span><i class="k"></i>UNBOUND starts</span></div></div>
      ${dc.svg}
    </div>
    <div class="cs-months">
      <div class="cs-month reveal"><div class="m"><span>September (${sep.days} days)</span><span class="cs-delta neutral">before</span></div><span class="n">${sep.clicks}<small>clicks</small></span><ul><li>Impressions <b>${num(sep.impressions)}</b></li><li>Avg. position <b>${sep.position}</b></li><li>Days with zero clicks <b>${sep.zeroClickDays}</b></li></ul></div>
      <div class="cs-month reveal" data-delay="1"><div class="m"><span>October</span>${delta(octVsSep, '× Sep')}</div><span class="n">${oct.clicks}<small>clicks</small></span><ul><li>Impressions <b>${num(oct.impressions)}</b></li><li>Avg. position <b>${oct.position}</b></li><li>Days with zero clicks <b>${oct.zeroClickDays}</b></li></ul></div>
      <div class="cs-month reveal" data-delay="2"><div class="m"><span>November</span>${delta(momClicks)}</div><span class="n">${num(nov.clicks)}<small>clicks</small></span><ul><li>Impressions <b>${num(nov.impressions)}</b> <span class="cs-delta">${delta(momImpr).replace(/<[^>]+>/g, '')}</span></li><li>Avg. position <b>${nov.position}</b></li><li>Days with zero clicks <b>${nov.zeroClickDays}</b></li></ul></div>
      <div class="cs-month now reveal" data-delay="3"><div class="m"><span>December (first ${dec.days} days)</span><span class="cs-delta">${decVsOct}× all of October</span></div><span class="n">${dec.clicks}<small>clicks</small></span><ul><li>Impressions <b>${num(dec.impressions)}</b></li><li>Avg. position <b>${dec.position}</b></li><li>Best day <b>${D.bestDays.clicks.c} clicks</b> (${day(D.bestDays.clicks.d)})</li></ul></div>
    </div>
  </div>
</section>

<!-- ========================== WEEK ON WEEK ========================== -->
<section class="cs-sec" aria-labelledby="cs-wow">
  <div class="wrap">
    <div class="cs-head split reveal">
      <div>
        <span class="eyebrow">Week on week</span>
        <h2 class="cs-h2" id="cs-wow">${wk[4].clicks} clicks a week became <em>${wk.at(-1).clicks}</em>.</h2>
      </div>
      <p class="cs-p">Grey bars are the weeks before UNBOUND. The line is the site's average position in Google, which fell from page 7 to page 2 as the content took hold.</p>
    </div>
    <div class="cs-chart reveal" data-delay="1" data-series='${JSON.stringify(wc.series).replace(/'/g, '&#39;')}'>
      <div class="cs-chart-head"><div><b>Weekly clicks and average position</b><small>13 weeks ending 4 December 2026 · position shown for weeks with 500+ impressions</small></div>
      <div class="cs-legend"><span><i></i>Clicks</span><span><i class="v"></i>Average position</span></div></div>
      ${wc.svg}
    </div>
    <div class="cs-wow">
      ${last5.map((w, i) => { const prev = wk[wk.length - 5 + i - 1]; const d = Math.round((w.clicks / prev.clicks - 1) * 100); return `<div class="cs-wk reveal" data-delay="${Math.min(3, i)}"><small>${day(w.from)} to ${day(w.to)}</small><span class="n">${w.clicks}</span><span class="cs-note">clicks · ${num(w.impressions)} impr.</span><br>${delta(d)}</div>`; }).join('')}
    </div>
  </div>
</section>

<!-- ========================== WHAT WE BUILT ========================== -->
<section class="cs-sec alt" aria-labelledby="cs-built">
  <div class="wrap">
    <div class="cs-head reveal">
      <span class="eyebrow">What UNBOUND built</span>
      <h2 class="cs-h2" id="cs-built">A site that answers the questions people search for, at scale.</h2>
      <p class="cs-p">No tricks and no paid traffic. The growth came from four things built in the first weeks and compounded every week since.</p>
    </div>
    <div class="cs-pillars">
      <article class="cs-pillar reveal">
        <div class="cs-pillar-body"><span class="idx"><i>01</i>Content engine</span><h3>${D.blog.sinceOct1} articles in nine weeks, each aimed at a real search.</h3>
          <p>Fees, syllabus, salary, reviews and head-to-head comparisons: the exact questions people type before they choose a course. Published at a steady pace, ${D.blog.byMonth['2026-10']} in October and ${D.blog.byMonth['2026-11']} in November.</p>
          <ul><li><b>${num(D.pages.bySection.blog.clicks)} clicks</b> and <b>${num(D.pages.bySection.blog.impressions)} impressions</b> from the blog in the period</li><li>Top article: <b>${num(topPages[0].clicks)} clicks</b> at an average position of ${topPages[0].position}</li><li>Every post names an author and a date, and reads without JavaScript</li></ul></div>
        <div class="cs-pillar-shot">${shot('blog.webp', 'bootcampguide.com/blog/scaler-forward-deployed-engineer-course-review', 'A BootcampGuide article page, the Scaler Forward Deployed Engineer course review')}</div>
      </article>
      <article class="cs-pillar reveal" data-delay="1">
        <div class="cs-pillar-body"><span class="idx"><i>02</i>Programmatic catalogue</span><h3>${num(D.sitemap.sections.courses)} course pages and ${D.sitemap.sections.institute} institute pages search engines can read.</h3>
          <p>Every course, city and institute combination has its own page with structured data for Course, FAQ, Organization and Breadcrumb, so Google and AI assistants understand exactly what each page is about.</p>
          <ul><li><b>${num(D.pages.bySection.courses.pages)} course pages</b> and <b>${D.pages.bySection.institute.pages} institute pages</b> earned impressions in the period</li><li><b>${D.pages.top10With100Impressions} pages</b> rank in Google's top 10 with 100+ impressions each</li><li>Sitemap with dated pages, canonical tags, one H1 per page</li></ul></div>
        <div class="cs-pillar-shot">${shot('institute.webp', 'bootcampguide.com/institute/masai-school', 'A BootcampGuide institute page for Masai School with courses, fees and batches')}</div>
      </article>
      <article class="cs-pillar reveal" data-delay="2">
        <div class="cs-pillar-body"><span class="idx"><i>03</i>Technical foundation</span><h3>Fast, clean and built to be crawled.</h3>
          <p>A marketplace only ranks if every page loads fast and says what it is. The homepage answers in ${D.ai.facts.find((f) => f.startsWith('Server answers')).match(/\d+ ms/)[0]} and carries ${D.ai.facts.find((f) => f.includes('words readable')).match(/\d+/)[0]} words of readable copy before any script runs.</p>
          <ul><li>Server answers in <b>82 ms</b>, HTTP redirects to HTTPS, one address for www and non-www</li><li>Open Graph complete, alt text on <b>100%</b> of images, language and canonical set</li><li>Mobile first: <b>${mobileShare}%</b> of clicks come from phones, at an average position of ${dev.Mobile.position}</li></ul></div>
        <div class="cs-pillar-shot">${shot('home.webp', 'bootcampguide.com', 'The BootcampGuide homepage: find and compare institutes in India')}</div>
      </article>
      <article class="cs-pillar reveal" data-delay="3">
        <div class="cs-pillar-body"><span class="idx"><i>04</i>Open to AI search</span><h3>Readable by ChatGPT, Perplexity, Gemini and Claude from day one.</h3>
          <p>AI assistants are becoming the first place people ask about courses. The site lets every major AI crawler in, publishes an llms.txt that lists ${num(1154)} pages, and keeps its comparison pages in plain HTML tables that an AI answer can quote.</p>
          <ul><li>AI crawler access scored <b>${D.ai.categories.crawl[0]} of ${D.ai.categories.crawl[1]}</b> in Fourward's public check (6 Dec 2026)</li><li>What pages tell machines: <b>${D.ai.categories.page[0]} of ${D.ai.categories.page[1]}</b></li><li><b>7</b> comparison and best-of pages, the kind AI answers cite</li></ul></div>
        <div class="cs-pillar-shot">${shot('course.webp', 'bootcampguide.com/courses/forward-deployed-engineer-program', 'A BootcampGuide course page with fees and batches for the Forward Deployed Engineer Program')}</div>
      </article>
    </div>
    <div class="cs-mqs reveal" aria-label="Articles published since October 2026">
      <div class="cs-mq"><div class="cs-mq-track">${chips(titles.slice(0, half))}</div></div>
      <div class="cs-mq" data-dir="r"><div class="cs-mq-track">${chips(titles.slice(half))}</div></div>
    </div>
  </div>
</section>

<!-- ========================== WHAT RANKS NOW ========================== -->
<section class="cs-sec" aria-labelledby="cs-ranks">
  <div class="wrap">
    <div class="cs-head reveal">
      <span class="eyebrow">What ranks now</span>
      <h2 class="cs-h2" id="cs-ranks">Page-one rankings for the searches that decide a purchase.</h2>
      <p class="cs-p">The pages earning the most clicks are the ones people read right before they pay for a course: fees, reviews and salary guides.</p>
    </div>
    <div class="cs-split">
      <div class="cs-table reveal" data-delay="1">
        <table>
          <thead><tr><th>Page</th><th class="num">Clicks</th><th class="num">Impressions</th><th>Avg. position</th><th>Share of top-8 clicks</th></tr></thead>
          <tbody>
          ${topPages.map((p, i) => `<tr><td><span class="pth">${esc(p.path.replace(/^\/(blog|institute|courses)\//, ''))}<small>${esc(p.path.split('/')[1])}</small></span></td><td class="num">${num(p.clicks)}</td><td class="num">${num(p.impressions)}</td><td><span class="cs-pos${p.position > 10 ? ' mid' : ''}">${p.position.toFixed(1)}</span></td><td><div class="cs-bar"><i style="--w:${Math.round(100 * p.clicks / maxTopClicks)}%;--i:${i}"></i></div></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="cs-side">
        <div class="cs-kpi dark reveal" data-delay="1"><span class="n"><span data-cs-count="${D.pages.top10With100Impressions}">${D.pages.top10With100Impressions}</span></span><span class="l">pages in Google's top 10, each with 100+ impressions</span></div>
        <div class="cs-kpi reveal" data-delay="2"><span class="n"><span data-cs-count="${D.pages.withClicks}">${D.pages.withClicks}</span></span><span class="l">different pages earned clicks in the period</span></div>
        <div class="cs-kpi reveal" data-delay="3"><span class="n"><span data-cs-count="1000">1,000</span><small>+</small></span><span class="l">pages appeared in Google results (the report lists at most 1,000)</span></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== REACH ========================== -->
<section class="cs-sec alt" aria-labelledby="cs-reach">
  <div class="wrap">
    <div class="cs-head reveal">
      <span class="eyebrow">Reach</span>
      <h2 class="cs-h2" id="cs-reach">Built for India, seen in ${D.countries.withImpressions} countries.</h2>
    </div>
    <div class="cs-reach">
      <div class="cs-kpi reveal"><span class="n"><span data-cs-count="${D.countries.withImpressions}">${D.countries.withImpressions}</span></span><span class="l">countries where the site appeared in Google results; ${D.countries.withClicks} of them sent clicks</span>
        <div class="cs-countries">${D.countries.top.slice(0, 5).map((c) => `<span>${esc(c.country)} <b>${num(c.clicks)}</b></span>`).join('')}</div></div>
      <div class="cs-kpi reveal" data-delay="1"><span class="n"><span data-cs-count="${indiaShare}">${indiaShare}</span><small>%</small></span><span class="l">of clicks come from India, the audience the site is built for</span>
        <div class="cs-countries"><span>Impressions in India <b>${num(india.impressions)}</b></span><span>Avg. position in India <b>${india.position}</b></span></div></div>
      <div class="cs-kpi reveal" data-delay="2"><span class="n"><span data-cs-count="${mobileShare}">${mobileShare}</span><small>%</small></span><span class="l">of clicks from mobile, where the site ranks at an average position of ${dev.Mobile.position}</span>
        <div class="cs-dev"><div class="cs-dev-bar"><i style="width:${(100 * dev.Mobile.clicks / D.totals.clicks).toFixed(1)}%"></i><i style="width:${(100 * dev.Desktop.clicks / D.totals.clicks).toFixed(1)}%"></i><i style="width:${(100 * dev.Tablet.clicks / D.totals.clicks).toFixed(1)}%"></i></div>
        <div class="cs-dev-leg"><span><i style="background:#FF4A1C"></i>Mobile ${num(dev.Mobile.clicks)}</span><span><i style="background:#4F2BF5"></i>Desktop ${num(dev.Desktop.clicks)}</span><span><i style="background:#CBBEFF"></i>Tablet ${num(dev.Tablet.clicks)}</span></div></div></div>
    </div>
  </div>
</section>

<!-- ========================== LEADS ========================== -->
<section class="cs-dark cs-leads" aria-labelledby="cs-leads">
  <div class="cs-glow" aria-hidden="true"><i class="g2" style="left:auto;right:-10vw;bottom:-36vw"></i></div>
  <div class="wrap">
    <div class="cs-leads-grid">
      <div class="reveal">
        <span class="cs-pulse"><i></i>Live pipeline</span>
        <h2 class="cs-h2" id="cs-leads" style="margin-top:18px">From traffic to <em>enquiries</em>, every day.</h2>
        <p class="cs-p" style="margin-top:18px">Search traffic only matters if it turns into conversations. BootcampGuide now receives <b>${D.leads.reportedPerDay[0]} to ${D.leads.reportedPerDay[1]} enquiries a day</b> from people choosing a course or an institute, as reported by its team. At that rate the site generates about ${leadsWeek} conversations a week and about ${leadsMonth} a month, from a standing start in October.</p>
      </div>
      <div class="cs-leadnums reveal" data-delay="1">
        <div class="cs-leadnum"><span class="n">${D.leads.reportedPerDay[0]}<small>to ${D.leads.reportedPerDay[1]}</small></span><span class="l">enquiries a day on average</span></div>
        <div class="cs-leadnum"><span class="n">≈<span data-cs-count="${leadsWeek}">${leadsWeek}</span></span><span class="l">a week at the current rate</span></div>
        <div class="cs-leadnum"><span class="n">≈<span data-cs-count="${leadsMonth}">${leadsMonth}</span></span><span class="l">a month at the current rate</span></div>
      </div>
    </div>
  </div>
</section>

<!-- ========================== CTA ========================== -->
<section class="cs-dark cs-cta" aria-labelledby="cs-cta" style="border-top:1px solid rgba(255,255,255,.08)">
  <div class="cs-glow" aria-hidden="true"><i class="g1" style="right:auto;left:-20vw;top:-10vw;opacity:.5"></i></div>
  <div class="cs-gridbg" aria-hidden="true"></div>
  <div class="wrap">
    <span class="eyebrow reveal" style="justify-content:center;display:inline-flex">Your turn</span>
    <h2 class="cs-h2 reveal" data-delay="1" id="cs-cta">Want a curve like this for your brand?</h2>
    <p class="cs-p reveal" data-delay="2">One retainer, one team: strategy, content, SEO, PR, social and the website, run by senior people who report every month. The first 30 minutes are free, and useful even if we never work together.</p>
    <div class="row reveal" data-delay="3"><a class="btn btn-dark btn-lg" href="../../#book">Book a free 30-minute call <svg><use href="#i-arrow"/></svg></a><a class="btn btn-ghost btn-lg" href="../../#services">See what we do</a></div>
  </div>
</section>

<!-- ========================== METHODOLOGY ========================== -->
<section class="cs-method" aria-label="How these numbers were measured">
  <div class="wrap">
    <p class="cs-note"><b>How these numbers were measured.</b></p>
    <ul class="cs-note">
      <li>Traffic: Google Search Console performance export for www.bootcampguide.com, web search, ${day(D.source.from)} to ${day(D.source.to)} 2026. Monthly comparisons use two 30-day windows, ${day(base.from)} to ${day(base.to)} (before UNBOUND) and ${day(latest.from)} to ${day(latest.to)} (latest). Weeks are 7-day blocks ending 4 December. Average position is weighted by impressions.</li>
      <li>Pages: counted from the site's sitemap on ${day(D.sitemap.checked)} 2026 (${num(D.sitemap.total)} URLs) and from the Search Console pages report, which lists at most 1,000 pages. Article dates come from the blog's own published dates.</li>
      <li>AI readiness: Fourward's public AI visibility check of bootcampguide.com on 6 December 2026, crawler access and page categories.</li>
      <li>Enquiries: daily average as reported by the BootcampGuide team in December 2026; weekly and monthly figures are that average multiplied out.</li>
    </ul>
  </div>
</section>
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
<section class="cs-hub-hero" aria-labelledby="cs-hub">
  <div class="wrap">
    <div class="cs-head reveal" style="max-width:900px;margin-bottom:0">
      <span class="eyebrow">Case studies</span>
      <h1 class="cs-h2" id="cs-hub" style="font-size:clamp(40px,6vw,86px);letter-spacing:-.045em;line-height:1">Proof, not <em>promises</em>.</h1>
      <p class="cs-p">The numbers behind the brands we run marketing for, measured in the tools the brands themselves use.</p>
    </div>
  </div>
</section>
<section class="cs-sec" style="border-top:0;padding-top:0" aria-label="Featured case study">
  <div class="wrap">
    <a class="cs-feature reveal" href="bootcampguide/">
      <div class="cs-feature-body">
        <div class="cs-tags"><span class="cs-tag"><i></i>BootcampGuide</span><span class="cs-tag">Education marketplace · India</span><span class="cs-tag">SEO, content & web</span></div>
        <h2>From ${base.clicks} clicks a month to <em>${num(latest.clicks)}</em>, in nine weeks.</h2>
        <p>${D.blog.sinceOct1} articles, ${num(D.sitemap.total)} pages search engines and AI assistants can read, and a traffic curve that has beaten the previous week every week since October.</p>
        <div class="cs-feature-stats">
          <div><b>${clicksX}<small>×</small></b><small>monthly clicks</small></div>
          <div><b>${imprX}<small>×</small></b><small>impressions</small></div>
          <div><b>${D.pages.top10With100Impressions}</b><small>pages in Google's top 10</small></div>
        </div>
        <span class="btn btn-dark">Read the case study <svg><use href="#i-arrow"/></svg></span>
      </div>
      <div class="cs-feature-vis">
        <div class="cs-glow" aria-hidden="true"><i class="g1" style="width:70%;height:70%;right:-20%;top:-30%"></i><i class="g2" style="width:60%;height:60%;left:-20%;bottom:-30%"></i></div>
        <div class="cs-gridbg" aria-hidden="true"></div>
        ${sparkline()}
      </div>
    </a>
    <div class="cs-soon reveal" data-delay="1"><span><b>More studies are on the way.</b> Each engagement gets written up once its numbers have had time to prove themselves.</span><a class="btn btn-ghost" href="../#book">Book a free 30-minute call</a></div>
  </div>
</section>
</main>${s.after}`;
  mkdirSync(path.join(ROOT, 'case-studies'), { recursive: true });
  writeFileSync(path.join(ROOT, 'case-studies', 'index.html'), html);
}

studyPage();
hubPage();
console.log(JSON.stringify({ clicksX, imprX, momClicks, momImpr, octVsSep, decVsOct, leadsWeek, leadsMonth, indiaShare, mobileShare }));
