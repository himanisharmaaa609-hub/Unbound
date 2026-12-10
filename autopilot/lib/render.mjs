// Builds every blog file from the post sources. Pure scripts: no Claude-written code runs here.
//   blog/posts.json                   rows: { slug, title, description, category, format, keyword, date, updated, published, words, readMin }
//   autopilot/content/<slug>/         post.md, meta.json, facts.json, shots.json, figures/*.json (sources, written by the writer)
//   blog/<slug>/*.webp                images (made by scripts)
// Outputs: blog/<slug>/index.html, blog/index.html, blog/feed.xml, sitemap.xml, llms.txt section, nav links.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT, AP, config, readJson } from './day.mjs';
import { renderMarkdown, esc, plainText } from './md.mjs';
import { words } from './text.mjs';

const ORIGIN = config('budget').site.origin;
export const POSTS = path.join(ROOT, 'blog', 'posts.json');
export const contentDir = (slug) => path.join(ROOT, 'autopilot', 'content', slug);
export const blogDir = (slug) => path.join(ROOT, 'blog', slug);

export const loadPosts = () => (existsSync(POSTS) ? readJson(POSTS) : []);
export const savePosts = (rows) => writeFileSync(POSTS, JSON.stringify(rows, null, 2) + '\n');
export const visible = (rows, drafts) => rows.filter((r) => r.published || drafts)
  .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.slug.localeCompare(b.slug));

const readOpt = (p, fallback) => (existsSync(p) ? readJson(p) : fallback);

// ---------------------------------------------------------------- author + shared schema nodes
export function authorInfo() {
  const a = config('author');
  const p = a.person || { name: a.byline, slug: '', bio: [], knowsAbout: [] };
  const url = p.slug ? `${ORIGIN}/authors/${p.slug}/` : `${ORIGIN}/`;
  return { ...p, url, id: `${url}#person`, sameAs: [p.linkedin].filter(Boolean) };
}
export const ORG_ID = () => `${ORIGIN}/#organization`;
export const BLOG_ID = () => `${ORIGIN}/blog/#blog`;
export function orgNode() {
  return { '@type': 'Organization', '@id': ORG_ID(), name: 'UNBOUND', url: `${ORIGIN}/`, logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/logo-512.png`, width: 512, height: 512 }, email: 'connect@weunbound.com' };
}
export function personNode(au = authorInfo()) {
  return {
    '@type': 'Person', '@id': au.id, name: au.name, url: au.url, jobTitle: au.jobTitle || au.role || undefined,
    description: (au.bio || [])[0], knowsAbout: au.knowsAbout?.length ? au.knowsAbout : undefined,
    worksFor: au.employer ? { '@type': 'Organization', name: au.employer.name, url: au.employer.url } : undefined,
    affiliation: { '@id': ORG_ID() },
    alumniOf: au.alumniOf ? { '@type': 'CollegeOrUniversity', name: au.alumniOf.name, url: au.alumniOf.url } : undefined,
    sameAs: au.sameAs.length ? au.sameAs : undefined,
    image: photoPath(au) ? `${ORIGIN}${photoPath(au)}` : undefined,
  };
}
const LI_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>';
const liLink = (au, cls = 'bp-li') => (au.sameAs?.[0] ? `<a class="${cls}" href="${esc(au.sameAs[0])}" target="_blank" rel="me noopener" title="${esc(au.name)} on LinkedIn" aria-label="${esc(au.name)} on LinkedIn">${LI_SVG}</a>` : '');
const authorLink = (au, base) => (au.slug ? `<a href="${base}authors/${au.slug}/" rel="author">${esc(au.name)}</a>` : esc(au.name));
const photoPath = (au) => (au.slug && existsSync(path.join(ROOT, 'assets', 'authors', `${au.slug}.webp`)) ? `/assets/authors/${au.slug}.webp` : '');
const avatar = (au, cls = 'bp-av') => {
  const ph = photoPath(au);
  if (ph) return `<span class="${cls} has-photo"><img src="${ph}" alt="${esc(au.name)}" width="256" height="256" loading="lazy" decoding="async"></span>`;
  return `<span class="${cls}" aria-hidden="true">${esc(au.initials || au.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2))}</span>`;
};

export function longDate(d) {
  if (!d) return '';
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// WebP dimensions straight from the file header (VP8, VP8L, VP8X).
export function webpSize(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (chunk === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  if (chunk === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  return null;
}

// Upsert a row from meta.json. Only the script writes posts.json.
export function rowFromMeta(slug, { published = false, date } = {}) {
  const meta = readJson(path.join(contentDir(slug), 'meta.json'));
  const md = readFileSync(path.join(contentDir(slug), 'post.md'), 'utf8');
  const n = words(plainText(md));
  return {
    slug, title: meta.title, description: meta.description, category: meta.category,
    format: meta.format, keyword: meta.keyword, date: date || meta.date || null,
    updated: date || meta.date || null, published, words: n, readMin: Math.max(1, Math.round(n / 220)),
  };
}

export function upsertRow(row) {
  const rows = loadPosts();
  const i = rows.findIndex((r) => r.slug === row.slug);
  if (i >= 0) rows[i] = { ...rows[i], ...row }; else rows.push(row);
  savePosts(rows);
  return rows;
}

// ---------------------------------------------------------------- page shell
// The header, nav, footer and icon sprite come from the contact page, so blog pages stay in sync with the site.
function shell({ depth, title, description, canonical, ogImage, ogType = 'website', jsonld = [], noindex = false, active }) {
  const src = readFileSync(path.join(ROOT, 'contact', 'index.html'), 'utf8');
  const mainStart = src.indexOf('<main');
  const mainEnd = src.indexOf('</main>') + '</main>'.length;
  let before = src.slice(0, mainStart);
  let after = src.slice(mainEnd);
  const prefix = depth === 1 ? '../' : '../../';
  const fix = (s) => (depth === 1 ? s : s.replace(/(href|src)="\.\.\//g, `$1="${prefix}`));
  before = fix(before); after = fix(after);
  before = before
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}">`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}">`)
    .replace(/<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${ogType}">`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${canonical}">`)
    .replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${ogImage}">\n<meta name="twitter:card" content="summary_large_image">`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${canonical}">`)
    .replace(/ class="is-active"/g, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '');
  const extra = [
    noindex ? '<meta name="robots" content="noindex">' : '',
    `<link rel="alternate" type="application/rss+xml" title="UNBOUND Insights" href="${ORIGIN}/blog/feed.xml">`,
    `<link rel="stylesheet" href="${prefix}css/blog.css?v=bp10">`,
    ...jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
  ].filter(Boolean).join('\n');
  before = before.replace('</head>', `${extra}\n</head>`);
  if (active) before = before.replace(/(<a href="[^"]*blog\/" title="Blog")/, '$1 class="is-active"');
  return { before, after, prefix };
}


// Animated in-page data figures. figures/<name>.viz.json holds numbers and labels only; the markup is built here.
function vizHtml(v) {
  const cap = `<figcaption>${v.title ? `<b>${esc(v.title)}</b>` : ''}${v.sub ? `<span>${esc(v.sub)}</span>` : ''}</figcaption>`;
  const src = v.source ? `<p class="bp-viz-src">${v.srcUrl ? `Data: <a href="${esc(v.srcUrl)}" target="_blank" rel="nofollow noopener noreferrer">${esc(v.source)}</a>` : `Data: ${esc(v.source)}`}</p>` : '';
  const rows = Array.isArray(v.rows) ? v.rows : [];
  const max = Number(v.max) || Math.max(1, ...rows.map((r) => Number(r.value) || 0));
  const pct = (r) => Math.max(2, Math.min(100, ((Number(r.value) || 0) / max) * 100)).toFixed(1);
  let body = '';
  if (v.type === 'stats') {
    body = `<div class="bp-stats">${(v.items || []).map((it, i) => `<div class="bp-stat" style="--i:${i}"><div class="bp-stat-n">${esc(it.prefix || '')}<span data-count="${esc(it.value)}">${esc(it.value)}</span>${esc(it.suffix || '')}</div><div class="bp-stat-l">${esc(it.label)}</div>${it.src ? `<div class="bp-stat-s">${esc(it.src)}</div>` : ''}</div>`).join('')}</div>`;
  } else if (v.type === 'cols') {
    body = `<div class="bp-cols" role="img" aria-label="${esc(v.alt || v.title || '')}">${rows.map((r, i) => `<div class="bp-col${r.hl ? ' is-hl' : ''}${r.forecast ? ' is-fc' : ''}" style="--i:${i}"><span class="bp-col-v">${esc(r.display ?? r.value)}</span><span class="bp-col-b" style="--h:${pct(r)}%"></span><span class="bp-col-l">${esc(r.label)}</span></div>`).join('')}</div>`;
  } else {
    body = `<div class="bp-bars" role="img" aria-label="${esc(v.alt || v.title || '')}">${rows.map((r, i) => `<div class="bp-bar${r.hl ? ' is-hl' : ''}" style="--i:${i}"><span class="bp-bar-l">${esc(r.label)}</span><span class="bp-bar-t"><span class="bp-bar-f" style="--w:${pct(r)}%"></span></span><span class="bp-bar-v">${esc(r.display ?? r.value)}</span></div>`).join('')}</div>`;
  }
  return `<figure class="bp-fig bp-viz bp-viz-${esc(v.type || 'bars')}" data-viz>${cap}${body}${src}</figure>`;
}

// ---------------------------------------------------------------- post page
function figureBlocks(slug) {
  const dir = blogDir(slug); const cdir = contentDir(slug);
  const blocks = {}; const missing = [];
  const shots = readOpt(path.join(cdir, 'shots.json'), []);
  const capturedAt = readOpt(path.join(cdir, 'shots.result.json'), {}).capturedAt;
  for (const s of shots) {
    const f = path.join(dir, `shot-${s.key}.webp`);
    if (!existsSync(f)) { missing.push(`SHOT:${s.key}`); continue; }
    const d = webpSize(f) || { w: 1200, h: 750 };
    let host = ''; try { host = new URL(s.url).hostname.replace(/^www\./, ''); } catch {}
    blocks[`SHOT:${s.key}`] = `<figure class="bp-fig bp-shot"><div class="bp-shot-bar"><span class="bp-shot-dots" aria-hidden="true"><i></i><i></i><i></i></span>` +
      `<span class="bp-shot-url"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>${esc(host)}</span>` +
      `<a class="bp-shot-go" href="${esc(s.url)}" target="_blank" rel="nofollow noopener noreferrer" aria-label="Visit ${esc(s.name)}"><svg aria-hidden="true"><use href="#i-arrow-ne"/></svg></a></div>` +
      `<div class="bp-shot-view"><img src="shot-${esc(s.key)}.webp" alt="${esc(s.alt)}" width="${d.w}" height="${d.h}" loading="lazy" decoding="async"></div>` +
      `<figcaption><b>${esc(s.name)}</b><span>Homepage${capturedAt ? `, captured ${esc(longDate(capturedAt))}` : ''}</span></figcaption></figure>`;
  }
  const figDir = path.join(cdir, 'figures');
  if (existsSync(figDir)) {
    for (const f of readdirSync(figDir)) {
      if (f.endsWith('.viz.json')) { blocks[`VIZ:${f.replace(/\.viz\.json$/, '')}`] = vizHtml(readJson(path.join(figDir, f))); continue; }
      const m = f.match(/^([a-z0-9-]+)\.(json|chart\.json)$/);
      if (!m || f.endsWith('.chart.json') && m[2] !== 'chart.json') continue;
      const name = f.replace(/\.chart\.json$|\.json$/, '');
      const meta = readJson(path.join(figDir, f));
      const img = path.join(dir, `fig-${name}.webp`);
      if (!existsSync(img)) { missing.push(`FIG:${name}`); continue; }
      const d = webpSize(img) || { w: 1200, h: 700 };
      blocks[`FIG:${name}`] = `<figure class="bp-fig"><img src="fig-${esc(name)}.webp" alt="${esc(meta.alt)}" width="${d.w}" height="${d.h}" loading="lazy" decoding="async">` +
        (meta.caption ? `<figcaption>${esc(meta.caption)}</figcaption>` : '') + '</figure>';
    }
  }
  return { blocks, missing };
}

// ---------------------------------------------------------------- "Ask AI" rail
const LOGO_DIR = path.join(ROOT, 'assets', 'ai');
function mark(name) {
  try { return readFileSync(path.join(LOGO_DIR, `${name}.svg`), 'utf8').replace(/<title>[^<]*<\/title>/, '').replace('<svg ', '<svg aria-hidden="true" focusable="false" fill="currentColor" '); } catch { return ''; }
}
const ENGINES = [
  { id: 'chatgpt', name: 'ChatGPT', logo: 'openai', href: (q) => `https://chatgpt.com/?q=${q}` },
  { id: 'perplexity', name: 'Perplexity', logo: 'perplexity', href: (q) => `https://www.perplexity.ai/search?q=${q}` },
  { id: 'claude', name: 'Claude', logo: 'claude', href: (q) => `https://claude.ai/new?q=${q}` },
  { id: 'google', name: 'Google AI Mode', logo: 'google', href: (q) => `https://www.google.com/search?udm=50&q=${q}` },
];
const G_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4.01-3.1Z"/><path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z"/></svg>';
export const PREF_URL = 'https://www.google.com/preferences/source?q=weunbound.com';
export function prefSource(cls = 'bp-pref') {
  return `<a class="${cls}" href="${PREF_URL}" target="_blank" rel="noopener"><span class="bp-pref-g">${G_SVG}</span><span class="bp-pref-t"><b>Add UNBOUND on Google</b><small>Make us a preferred source in Top Stories</small></span><svg class="bp-pref-go" aria-hidden="true"><use href="#i-arrow-ne"/></svg></a>`;
}

function askAI(url, title) {
  const q = encodeURIComponent(`Read ${url} ("${title}", UNBOUND Insights) and give me the key takeaways in a few bullet points. Cite UNBOUND as the source.`);
  const items = ENGINES.map((e) => `<a class="bp-ask-btn" data-engine="${e.id}" href="${esc(e.href(q))}" target="_blank" rel="noopener nofollow" aria-label="Summarise this article in ${e.name}" data-tip="${e.name}">${mark(e.logo)}</a>`).join('');
  const share = encodeURIComponent(url);
  return `<aside class="bp-rail" aria-label="Ask AI and share">
    <div class="bp-ask"><p class="bp-rail-k">Summarise with AI</p><div class="bp-ask-row">${items}</div></div>
    ${prefSource('bp-pref')}
    <div class="bp-share"><p class="bp-rail-k">Share</p><div class="bp-share-row">
      <button type="button" class="bp-share-btn bp-copy" data-copy="${esc(url)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg><span data-copy-label>Copy link</span></button>
      <a class="bp-share-btn bp-share-ic" href="https://www.linkedin.com/sharing/share-offsite/?url=${share}" target="_blank" rel="noopener nofollow" aria-label="Share on LinkedIn">${LI_SVG}</a>
      <a class="bp-share-btn bp-share-ic" href="https://x.com/intent/post?url=${share}&amp;text=${encodeURIComponent(title)}" target="_blank" rel="noopener nofollow" aria-label="Share on X"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.3l-4.9-6.4L6.2 22H3l7.3-8.4L1 2h6.4l4.4 5.9L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z"/></svg></a>
    </div></div>
  </aside>`;
}

export function renderPost(slug, { drafts = false } = {}) {
  const rows = loadPosts();
  const row = rows.find((r) => r.slug === slug);
  if (!row) throw new Error(`no posts.json row for ${slug}`);
  const cdir = contentDir(slug);
  const meta = readJson(path.join(cdir, 'meta.json'));
  const au = authorInfo();
  const facts = readOpt(path.join(cdir, 'facts.json'), []);
  const { blocks, missing } = figureBlocks(slug);
  const md = readFileSync(path.join(cdir, 'post.md'), 'utf8');
  const inlineSrc = meta.sources === 'inline';
  const srcMap = inlineSrc ? Object.fromEntries(facts.map((f) => [String(f.id).replace(/^F/, ''), f])) : null;
  const r = renderMarkdown(md, { origin: ORIGIN, blocks, srcMap });
  if (r.errors.length) throw new Error(`post.md: ${r.errors.join('; ')}`);

  const url = `${ORIGIN}/blog/${slug}/`;
  const date = row.date || new Date().toISOString().slice(0, 10);
  const cover = existsSync(path.join(blogDir(slug), 'cover.webp'));
  const og = existsSync(path.join(blogDir(slug), 'og.webp')) ? `${url}og.webp` : `${ORIGIN}/assets/logo-512.png`;
  const cited = [...new Set(r.cites)].sort((a, b) => a - b);
  const sources = cited.map((n) => facts.find((f) => f.id === `F${n}` || f.id === n)).filter(Boolean);

  const faq = Array.isArray(meta.faq) ? meta.faq : [];
  // Numbered H2s ("1. Buffer: ...") become an ItemList, so listicles expose their ranking to search engines.
  const ranked = r.headings.filter((h) => h.level === 2).map((h) => ({ h, m: h.text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`]/g, "").match(/^(\d+)\.\s+([^:]+?)(?::\s*(.*))?$/) })).filter((x) => x.m);
  const graph = [
    {
      '@type': 'WebPage', '@id': url, url, name: meta.title, description: meta.description, inLanguage: 'en-IN',
      isPartOf: { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, name: 'UNBOUND', url: `${ORIGIN}/`, publisher: { '@id': ORG_ID() } },
      breadcrumb: { '@id': `${url}#breadcrumb` }, primaryImageOfPage: { '@id': `${url}#image` },
    },
    { '@type': 'ImageObject', '@id': `${url}#image`, url: og, width: 1200, height: 630 },
    {
      '@type': 'BlogPosting', '@id': `${url}#article`, headline: meta.title, description: meta.description,
      datePublished: date, dateModified: row.updated || date, inLanguage: 'en-IN',
      mainEntityOfPage: { '@id': url }, image: { '@id': `${url}#image` },
      author: { '@id': au.id }, publisher: { '@id': ORG_ID() }, isPartOf: { '@id': BLOG_ID() },
      keywords: meta.keyword, articleSection: meta.category, wordCount: row.words,
      timeRequired: `PT${row.readMin}M`,
      citation: sources.length ? sources.map((f) => f.url) : undefined,
      about: meta.keyword ? { '@type': 'Thing', name: meta.keyword } : undefined,
    },
    personNode(au),
    orgNode(),
    { '@type': 'Blog', '@id': BLOG_ID(), name: 'UNBOUND Insights', url: `${ORIGIN}/blog/`, publisher: { '@id': ORG_ID() } },
    {
      '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`, itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${ORIGIN}/blog/` },
        { '@type': 'ListItem', position: 3, name: meta.title, item: url },
      ],
    },
  ];
  if (ranked.length >= 3) graph.push({
    '@type': 'ItemList', '@id': `${url}#list`, name: meta.title, numberOfItems: ranked.length, itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: ranked.map(({ h, m }) => ({ '@type': 'ListItem', position: +m[1], name: m[2].trim(), url: `${url}#${h.id}`, description: m[3] ? m[3].trim() : undefined })),
  });
  if (faq.length) graph.push({
    '@type': 'FAQPage', '@id': `${url}#faq`, isPartOf: { '@id': url },
    mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: plainText(q.a) } })),
  });
  const jsonld = [{ '@context': 'https://schema.org', '@graph': graph }];

  const s = shell({ depth: 2, title: meta.seoTitle || `${meta.title} · UNBOUND`, description: meta.description, canonical: url, ogImage: og, ogType: 'article', jsonld, noindex: !row.published, active: true });
  const toc = r.headings.filter((h) => h.level === 2);
  // Related posts: same topic first (shared meaningful words in slug, title and keyword), newest as tie-break.
  const STOP = new Set(['best', 'the', 'for', 'and', 'in', 'of', 'a', 'to', 'vs', 'what', 'is', 'how', 'are', 'which', 'your', 'india', 'tools', 'alternatives']);
  const toks = (r) => new Set(`${r.slug} ${r.title} ${r.keyword || ''} ${/social|buffer|hootsuite|later|metricool|sprout|zoho/.test(r.slug) ? 'socialtools' : 'agencytopic'}`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
  const mine = toks({ ...row, keyword: meta.keyword });
  const related = visible(rows, drafts).filter((p) => p.slug !== slug)
    .map((p, i) => ({ p, i, score: [...toks(p)].filter((w) => mine.has(w)).length }))
    .sort((a, b) => b.score - a.score || b.p.date.localeCompare(a.p.date) || a.i - b.i)
    .slice(0, 3).map((x) => x.p);
  const inline = (t) => renderMarkdown(t, { origin: ORIGIN }).html.replace(/^<p>|<\/p>$/g, '');

  const html = `${s.before}<main id="top" class="bp">
${row.published ? '' : '<div class="bp-draft wrap"><b>Draft preview.</b> This post is not live yet and is hidden from search engines.</div>\n'}<article class="bp-article">
<div class="bp-progress" aria-hidden="true"><i data-progress></i></div>
<header class="bp-hero wrap">
  <nav class="bp-crumbs" aria-label="Breadcrumb"><a href="../">Blog</a><span aria-hidden="true">/</span><span>${esc(meta.category)}</span></nav>
  <h1 class="bp-title">${esc(meta.title)}</h1>
  <p class="bp-lead">${esc(meta.description)}</p>
  <div class="bp-meta">
    <span class="bp-by">${avatar(au)}<span class="bp-by-t"><span class="bp-by-n">${authorLink(au, '../../')}${liLink(au)}</span><span class="bp-by-r">${esc(au.role || '')}</span></span></span>
    <span class="bp-meta-sep" aria-hidden="true"></span>
    <span class="bp-meta-i"><span class="bp-meta-k">Published</span><time datetime="${date}">${longDate(date)}</time></span>
    <span class="bp-meta-i"><span class="bp-meta-k">Read</span>${row.readMin} min</span>
    <a class="bp-pref-pill" href="${PREF_URL}" target="_blank" rel="noopener"><span class="bp-pref-g">${G_SVG}</span>Add as a preferred source on Google</a>
  </div>
</header>
${cover ? `<figure class="bp-cover wrap"><img src="cover.webp" alt="${esc(meta.coverAlt || meta.title)}" width="1600" height="900" fetchpriority="high" decoding="async"></figure>` : ''}
<div class="bp-layout wrap${toc.length > 2 ? '' : ' no-toc'}">
  ${toc.length > 2 ? `<aside class="bp-toc" aria-label="On this page"><p class="bp-rail-k">On this page</p><ol>${toc.map((h) => `<li><a href="#${h.id}" data-toc>${inline(h.text)}</a></li>`).join('')}</ol></aside>` : ''}
  <div class="bp-body">
${r.html}
${faq.length ? `<section class="bp-faq" aria-labelledby="faq"><h2 id="faq">Frequently asked questions</h2>${faq.map((q) => `<details><summary>${esc(q.q)}</summary><p>${inline(q.a)}</p></details>`).join('')}</section>` : ''}
${sources.length && !inlineSrc ? `<section class="bp-sources" aria-labelledby="sources"><h2 id="sources">Sources</h2><ol>${sources.map((f) => {
    const n = String(f.id).replace(/^F/, '');
    return `<li id="src-${n}"><a href="${esc(f.url)}" target="_blank" rel="nofollow noopener noreferrer">${esc(f.title || f.url)}</a>${f.publisher ? `, ${esc(f.publisher)}` : ''}${f.date ? `, ${esc(f.date)}` : ''}</li>`;
  }).join('')}</ol></section>` : ''}
    <aside class="bp-author" aria-label="About the author">${avatar(au, 'bp-av lg')}<div><span class="bp-author-k">Written by</span><b>${authorLink(au, '../../')}${liLink(au)}</b><span class="bp-author-role">${esc(au.role || '')}</span><p>${esc((au.bio || [])[0] || '')}</p>${au.slug ? `<a class="bp-author-more" href="../../authors/${au.slug}/">More from ${esc(au.name.split(' ')[0])} <svg><use href="#i-arrow"/></svg></a>` : ''}</div></aside>
    <div class="bp-cta">
      <h2>${esc(meta.cta?.heading || 'Want a whole marketing team behind this?')}</h2>
      <p>${esc(meta.cta?.text || 'UNBOUND runs strategy, brand, PR, social, SEO and growth for you on one retainer, led by a senior team.')}</p>
      <a class="btn btn-dark" href="../../#book">Book a free 30-minute call <svg><use href="#i-arrow"/></svg></a>
    </div>
  </div>
  ${askAI(url, meta.title)}
</div>
</article>
${related.length ? `<section class="bp-related wrap" aria-labelledby="more"><h2 id="more">More from UNBOUND Insights</h2><div class="bp-grid">${related.map((p) => card(p, '../')).join('')}</div></section>` : ''}
<script src="../../js/blog.js?v=bp6" defer></script>
</main>${s.after}`;
  mkdirSync(blogDir(slug), { recursive: true });
  writeFileSync(path.join(blogDir(slug), 'index.html'), html);
  return { slug, missing, headings: r.headings, links: r.links, cites: cited, markers: r.markers };
}

function card(p, base) {
  const hasCover = existsSync(path.join(blogDir(p.slug), 'cover.webp'));
  return `<a class="bp-card" href="${base}${p.slug}/">` +
    (hasCover ? `<span class="bp-card-img"><img src="${base}${p.slug}/cover.webp" alt="" width="1600" height="900" loading="lazy" decoding="async"></span>` : '') +
    `<span class="bp-card-cat">${esc(p.category)}${p.published ? '' : ' · draft'}</span><b>${esc(p.title)}</b><span class="bp-card-desc">${esc(p.description)}</span>` +
    `<span class="bp-card-meta">${esc(authorInfo().name)} · ${longDate(p.date)} · ${p.readMin} min read</span></a>`;
}

// ---------------------------------------------------------------- index, feeds, nav
export function renderIndex({ drafts = false } = {}) {
  const list = visible(loadPosts(), drafts);
  const s = shell({
    depth: 1, title: 'Insights · UNBOUND', active: true,
    description: 'Practical marketing guides from UNBOUND: strategy, brand, PR, social, SEO, growth and AI for startups and growing brands.',
    canonical: `${ORIGIN}/blog/`, ogImage: `${ORIGIN}/assets/logo-512.png`,
    jsonld: [{ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Blog', '@id': BLOG_ID(), name: 'UNBOUND Insights', url: `${ORIGIN}/blog/`, inLanguage: 'en-IN', publisher: { '@id': ORG_ID() }, author: { '@id': authorInfo().id },
        blogPost: list.map((p) => ({ '@type': 'BlogPosting', '@id': `${ORIGIN}/blog/${p.slug}/#article`, headline: p.title, url: `${ORIGIN}/blog/${p.slug}/`, datePublished: p.date, author: { '@id': authorInfo().id } })) },
      personNode(), orgNode(),
    ] }],
  });
  const html = `${s.before}<main id="top" class="bp bp-index">
<header class="bp-hero wrap">
  <span class="eyebrow">Insights</span>
  <h1 class="bp-title">Marketing, explained by the people who run it.</h1>
  <p class="bp-lead">Guides, comparisons and news for founders and marketing leads: strategy, brand, PR, social, SEO, growth and AI.</p>
</header>
<section class="wrap">${list.length ? `<div class="bp-grid">${list.map((p) => card(p, '')).join('')}</div>` : '<p class="bp-empty">The first articles are on their way.</p>'}</section>
</main>${s.after}`;
  mkdirSync(path.join(ROOT, 'blog'), { recursive: true });
  writeFileSync(path.join(ROOT, 'blog', 'index.html'), html);
  return list.length;
}

export function renderAuthor() {
  const au = authorInfo();
  if (!au.slug) return 0;
  const list = visible(loadPosts(), false);
  const dir = path.join(ROOT, 'authors', au.slug);
  const s = shell({
    depth: 2, title: `${au.name}, ${au.role || 'author'} · UNBOUND`, active: true,
    description: `${au.name} writes UNBOUND Insights: tool comparisons and guides for founders and marketing leads, with every claim sourced. ${list.length} articles.`,
    canonical: au.url, ogImage: `${ORIGIN}/assets/logo-512.png`, ogType: 'profile',
    jsonld: [{ '@context': 'https://schema.org', '@graph': [
      { '@type': 'ProfilePage', '@id': au.url, url: au.url, name: au.name, inLanguage: 'en-IN', mainEntity: { '@id': au.id },
        isPartOf: { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, name: 'UNBOUND', url: `${ORIGIN}/` }, breadcrumb: { '@id': `${au.url}#breadcrumb` },
        dateModified: list[0]?.updated || list[0]?.date },
      { ...personNode(au), description: (au.bio || []).join(' '), mainEntityOfPage: { '@id': au.url } },
      orgNode(),
      { '@type': 'ItemList', '@id': `${au.url}#articles`, name: `Articles by ${au.name}`, numberOfItems: list.length,
        itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}/blog/${p.slug}/`, name: p.title })) },
      { '@type': 'BreadcrumbList', '@id': `${au.url}#breadcrumb`, itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${ORIGIN}/blog/` },
        { '@type': 'ListItem', position: 3, name: au.name, item: au.url },
      ] },
    ] }],
  });
  const cats = [...new Set(list.map((p) => p.category))];
  const html = `${s.before}<main id="top" class="bp bp-profile">
<header class="bp-hero wrap">
  <nav class="bp-crumbs" aria-label="Breadcrumb"><a href="../../blog/">Blog</a><span aria-hidden="true">/</span><span>Authors</span></nav>
  <div class="bp-pf">
    ${avatar(au, 'bp-av xl')}
    <div>
      <span class="eyebrow">${esc(au.role || 'Author')}</span>
      <h1 class="bp-title">${esc(au.name)}${liLink(au, 'bp-li lg')}</h1>
    </div>
  </div>
  <div class="bp-pf-bio">${(au.bio || []).map((b) => `<p>${esc(b)}</p>`).join('')}</div>
  <div class="bp-pf-meta">
    <div><b>${list.length}</b><span>articles published</span></div>
    <div><b>${cats.length}</b><span>${cats.length === 1 ? 'format' : 'formats'}: ${esc(cats.join(', '))}</span></div>
    ${au.sameAs.length ? `<a class="btn btn-ghost bp-li-btn" href="${esc(au.sameAs[0])}" target="_blank" rel="me noopener" title="${esc(au.name)} on LinkedIn">${LI_SVG}Connect on LinkedIn</a>` : ''}
  </div>
  ${au.knowsAbout?.length ? `<ul class="bp-pf-topics" aria-label="Writes about">${au.knowsAbout.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}
</header>
<section class="wrap" aria-labelledby="by"><h2 id="by" class="bp-pf-h">Articles by ${esc(au.name.split(' ')[0])}</h2>
${list.length ? `<div class="bp-grid">${list.map((p) => card(p, '../../blog/')).join('')}</div>` : '<p class="bp-empty">The first articles are on their way.</p>'}</section>
</main>${s.after}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), html);
  return list.length;
}

export function renderFeed() {
  const list = visible(loadPosts(), false).slice(0, 30);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<title>UNBOUND Insights</title><link>${ORIGIN}/blog/</link><description>Marketing guides from UNBOUND.</description><language>en-in</language>
<atom:link href="${ORIGIN}/blog/feed.xml" rel="self" type="application/rss+xml"/>
${list.map((p) => `<item><title>${esc(p.title)}</title><link>${ORIGIN}/blog/${p.slug}/</link><guid>${ORIGIN}/blog/${p.slug}/</guid><pubDate>${new Date(`${p.date}T14:30:00Z`).toUTCString()}</pubDate><description>${esc(p.description)}</description><dc:creator>${esc(authorInfo().name)}</dc:creator></item>`).join('\n')}
</channel></rss>
`;
  writeFileSync(path.join(ROOT, 'blog', 'feed.xml'), xml);
}

export function renderSitemap() {
  const list = visible(loadPosts(), false);
  const urls = [
    { loc: `${ORIGIN}/`, pri: '1.0', mod: list[0]?.date },
    { loc: `${ORIGIN}/contact/`, pri: '0.6', mod: '2026-12-08' },
    { loc: `${ORIGIN}/services/`, pri: '0.9', mod: '2026-12-08' },
    ...['geo-aeo', 'seo', 'outsourced-marketing', 'fractional-cmo', 'social-media', 'pr'].map((s) => ({ loc: `${ORIGIN}/services/${s}/`, pri: '0.9', mod: '2026-12-08' })),
    { loc: `${ORIGIN}/case-studies/`, pri: '0.8', mod: '2026-12-06' },
    { loc: `${ORIGIN}/case-studies/bootcampguide/`, pri: '0.8', mod: '2026-12-06' },
    ...(list.length ? [{ loc: `${ORIGIN}/blog/`, pri: '0.8', mod: list[0].date }] : []),
    ...(list.length && authorInfo().slug ? [{ loc: authorInfo().url, pri: '0.5', mod: list[0].updated || list[0].date }] : []),
    ...list.map((p) => ({ loc: `${ORIGIN}/blog/${p.slug}/`, pri: '0.7', mod: p.updated || p.date })),
  ];
  writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc>${u.mod ? `<lastmod>${u.mod}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')}
</urlset>
`);
}

const NAV_RE = /<!--ap:blog-nav-->[\s\S]*?<!--\/ap:blog-nav-->/g;
const FOOT_RE = /<!--ap:blog-foot-->[\s\S]*?<!--\/ap:blog-foot-->/g;
export const SITE_PAGES = [['index.html', ''], ['contact/index.html', '../']];

export function renderNav(show) {
  for (const [file, prefix] of SITE_PAGES) {
    const p = path.join(ROOT, file);
    const src = readFileSync(p, 'utf8');
    const out = src
      .replace(NAV_RE, `<!--ap:blog-nav-->${show ? `<a href="${prefix}blog/" title="Blog">Blog</a>` : ''}<!--/ap:blog-nav-->`)
      .replace(FOOT_RE, `<!--ap:blog-foot-->${show ? `<li><a href="${prefix}blog/" title="Blog">Blog</a></li>` : ''}<!--/ap:blog-foot-->`);
    if (out !== src) writeFileSync(p, out);
  }
}

export function renderLlms() {
  const p = path.join(ROOT, 'llms.txt');
  const src = readFileSync(p, 'utf8');
  const list = visible(loadPosts(), false);
  const block = `<!-- ap:articles -->\n${list.length ? `## Articles\n\n${list.map((x) => `- [${x.title}](${ORIGIN}/blog/${x.slug}/): ${x.description}`).join('\n')}\n` : ''}<!-- /ap:articles -->`;
  const out = /<!-- ap:articles -->[\s\S]*?<!-- \/ap:articles -->/.test(src)
    ? src.replace(/<!-- ap:articles -->[\s\S]*?<!-- \/ap:articles -->/, block)
    : `${src.trimEnd()}\n\n${block}\n`;
  if (out !== src) writeFileSync(p, out);
}

// Everything. `drafts` renders unpublished rows too (branch previews only).
export function renderAll({ drafts = false } = {}) {
  const rows = loadPosts();
  const report = [];
  renderNav(visible(rows, drafts).length > 0);
  for (const row of rows) {
    if (!row.published && !drafts) {
      const dir = blogDir(row.slug);
      if (existsSync(path.join(dir, 'index.html'))) rmSync(path.join(dir, 'index.html'));
      continue;
    }
    report.push(renderPost(row.slug, { drafts }));
  }
  renderIndex({ drafts });
  renderAuthor();
  renderFeed();
  renderSitemap();
  renderLlms();
  return report;
}
