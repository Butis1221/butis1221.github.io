// Reads writing/posts, draws every page part that lists or shows an article, and writes them into the site.
import fs from './node/fs.mjs'; import path from './node/path.mjs'; import { fileURLToPath } from './node/url.mjs';
import { split, parse, tagsOf, esc, plain, VI } from './markdown.mjs'; import { check } from './check.mjs';

export const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const POSTS = path.join(SITE, 'writing/posts'), COVERS = path.join(SITE, 'writing/covers'), IMAGES = path.join(SITE, 'assets/images/posts');
const ARTICLES = 'articles', AUTHOR = 'Luu Hoai Vu', PER_PAGE = 6;
const read = f => fs.readFileSync(f, 'utf8');
export const categories = () => read(path.join(POSTS, 'categories.txt')).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));

/* ---------- pictures ---------- */
let serial = 0;
const drawn = (name, wide) => { if (!/^[a-z0-9-]+$/.test(name || '')) return null; for (const f of wide ? [`${name}.wide.svg`, `${name}.svg`] : [`${name}.svg`]) if (fs.existsSync(path.join(COVERS, f))) return path.join(COVERS, f); return null; };
const upload = name => { const f = path.join(IMAGES, path.basename(name || '')); return name && path.basename(name) === name && /\.(png|jpe?g|webp|gif|svg)$/i.test(name) && fs.existsSync(f) ? f : null; };
export const pictureExists = n => !!(drawn(n) || upload(n));
/** Size from the file header, so the page keeps the right space before the picture loads. */
export function size(file) {
  const b = fs.readFileSync(file);
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length > 30 && b.toString('latin1', 8, 12) === 'WEBP') { const k = b.toString('latin1', 12, 16); if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; if (m === 1 || (m >= 0xd0 && m <= 0xd9)) { i += 2; continue; } i += 2 + b.readUInt16BE(i + 2); }
  const v = b.toString('utf8', 0, 2000).match(/viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/); return v ? [+v[1], +v[2]] : [4, 3];
}
/** ratio: "4/3" and so on crops to that shape, null keeps the picture's own. label: spoken description, empty when decorative. */
export function picture(name, { ratio, label = '', wide = false, root = '', own = false } = {}) {
  const d = drawn(name, wide);
  if (d) {
    const p = `p${(serial++).toString(36)}_`; let svg = read(d).trim(); const text = own ? svg.match(/data-label="([^"]*)"/)?.[1] || '' : esc(label);
    svg = svg.replace(/id="a/g, `id="${p}a`).replace(/url\(#a/g, `url(#${p}a`).replace(/ data-label="[^"]*"/, text ? ` role="img" aria-label="${text}"` : ' aria-hidden="true"');
    return `<div class="art"${ratio ? ` style="--ar:${ratio}"` : ''}>${svg}</div>`;
  }
  const u = upload(name); if (!u) return null; const [w, h] = size(u);
  return `<div class="art" style="--ar:${ratio || (own || wide ? '4/3' : `${w}/${h}`)}"><img src="${root}assets/images/posts/${encodeURIComponent(path.basename(u))}" width="${w}" height="${h}" alt="${esc(label)}" loading="lazy"></div>`;
}

/* ---------- posts ---------- */
const linkExists = u => { const f = u.replace(/[?#].*$/, ''); return !f || fs.existsSync(path.join(SITE, f)) || (f.startsWith(ARTICLES + '/') && fs.existsSync(path.join(POSTS, path.basename(f, '.html') + '.md'))); };
export function load(slug, source, { lines = false } = {}) {
  const { meta, body, offset } = split(source), root = '../';
  const doc = parse(body, { root, lines, picture: (n, alt) => picture(n, { label: alt, root, ratio: drawn(n) ? '4/3' : null }) });
  const status = meta.status || 'draft';
  const issues = check({ meta, doc, categories: categories(), pictureExists, linkExists, status });
  return { slug, meta, body, offset, doc, status, issues, tags: tagsOf(meta), sample: meta.sample === 'yes' || meta.sample === 'true', url: status === 'published' ? `${ARTICLES}/${slug}.html` : `blog.html#${slug}`, vi: VI.test(body) };
}
export function all() {
  return fs.readdirSync(POSTS).filter(f => f.endsWith('.md')).map(f => load(f.slice(0, -3), read(path.join(POSTS, f)))).sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || '') || a.slug.localeCompare(b.slug));
}

/* ---------- parts ---------- */
const SAMPLE = '<span class="sample">Sample</span>';
const when = d => { const t = new Date(d + 'T00:00Z'); return isNaN(t) ? '' : `<time datetime="${d}">${t.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</time>`; };
const mark = p => p.sample ? ` ${SAMPLE}` : '';
const more = (h, t) => `<p class="more"><a href="${h}">${t}<svg viewBox="0 0 10 16" aria-hidden="true"><path d="m2 2 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg></a></p>`;
/** Sections, with the smaller headings inside them one step in. */
const toc = sections => sections.filter(s => !s.loose).map(s => { const sub = s.blocks.filter(b => b.type === 'h3'); return `<li><a href="#${s.id}">${esc(s.title)}</a>${sub.length ? `<ol>${sub.map(b => `<li><a href="#${b.id}">${esc(plain(b.text))}</a></li>`).join('')}</ol>` : ''}</li>`; }).join('');
const small = (p, root = '') => `<a class="card" href="${root}${p.url}">${picture(p.meta.cover, { root })}<p class="date">${when(p.meta.date)}${mark(p)}</p><h3>${esc(p.meta.title)}</h3></a>`;
const hay = p => esc([p.meta.title, p.meta.summary, p.meta.category, ...p.tags].join(' ').toLowerCase());
function card(p) {
  const top = `${picture(p.meta.cover)}<p class="date">${when(p.meta.date)}</p><h2>${esc(p.meta.title)}</h2><p>${esc(p.meta.summary)}</p><p class="date">${esc(p.meta.category)}, ${p.status === 'published' ? `${p.doc.minutes} min` : 'outline'}${mark(p)}</p>`;
  const at = `class="card post" id="${p.slug}" data-cat="${esc(p.meta.category)}" data-text="${hay(p)}"`;
  if (p.status === 'published') return `<a ${at} href="${p.url}">${top}</a>`;
  return `<details ${at}><summary>${top}</summary><div class="outline"><p>No full text yet. The outline:</p><ul>${p.doc.sections.map(s => `<li>${esc(s.title)}</li>`).join('')}</ul><p>${p.tags.map(t => `<button type="button" class="ink" data-tag="${esc(t)}">${esc(t)}</button>`).join(' ')}</p></div></details>`;
}
function home(posts) { return posts.length ? `<section class="wrap sec"><h2 class="vh">Writing</h2><div class="cards">${posts.slice(0, 3).map(p => small(p)).join('')}</div>${more('blog.html', 'All stories')}</section>` : ''; }
function blog(posts) {
  if (!posts.length) return '<div class="lead-post"><h2 class="disp">Nothing here yet.</h2><p>The first story is still being written.</p></div>';
  const lead = posts.find(p => p.status === 'published'), list = lead ? [lead, ...posts.filter(p => p !== lead)] : posts, cats = categories().filter(c => posts.some(p => p.meta.category === c));
  const top = lead ? `<a class="lead-post feat" href="${lead.url}">${picture(lead.meta.cover, { wide: true, ratio: '16/7' })}<p class="date">${when(lead.meta.date)}${mark(lead)}</p><h2 class="disp">${esc(lead.meta.title)}</h2><p>${esc(lead.meta.summary)}</p></a>` : '', note = posts.some(p => p.sample) ? `<p class="todo">${SAMPLE} marks a design sample, not a published article.</p>` : '';
  if (lead && posts.length === 1) return `${top}\n  ${note}`;   // nothing to search or filter yet
  return `${top}
  <div class="blog-tools"><div><label class="vh" for="q">Search articles</label><input class="field" id="q" type="search" placeholder="Search articles"></div><div class="filters" role="group" aria-label="Filter by category" data-filter="post"><button type="button" data-cat="" aria-pressed="true">All</button>${cats.map(c => `<button type="button" data-cat="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div></div>
  <div class="cards wide" data-list="${PER_PAGE}"${lead ? ' data-lead' : ''}>${list.map(card).join('')}</div>
  <div class="blog-end"><p data-count aria-live="polite"></p><button class="btn" type="button" data-more hidden>Load more</button><button class="btn plain" type="button" data-clear hidden>Clear search and filters</button></div>
  ${note}`;
}
/** Same category and shared tags first, then the newest. The neighbours already have links of their own. */
function related(p, posts) {
  const i = posts.indexOf(p), near = [posts[i - 1], posts[i + 1]], score = q => (q.meta.category === p.meta.category ? 2 : 0) + q.tags.filter(t => p.tags.includes(t)).length;
  const pool = posts.filter(q => q !== p), rank = l => [...l].sort((a, b) => score(b) - score(a));
  return [...rank(pool.filter(q => !near.includes(q))), ...rank(pool.filter(q => near.includes(q)))].slice(0, 3);
}
export function articleMain(p, posts) {
  const r = '../', i = posts.findIndex(q => q.slug === p.slug), older = posts[i + 1], newer = i > 0 ? posts[i - 1] : null, rel = related(posts[i] || p, posts);
  const step = (q, label) => `<a href="${r}${q.url}"><span class="date">${label}</span><b>${esc(q.meta.title)}</b></a>`, back = t => `<a href="${r}blog.html"><span class="date">${t}</span><b>Back to all stories</b></a>`;
  return `
<div class="progress" data-progress aria-hidden="true"></div>
<article class="wrap"${p.vi ? ' lang="vi"' : ''}>
  <header class="lead-post">${picture(p.meta.cover, { wide: true, ratio: '16/7', own: true, root: r }) || '<div class="art" style="--ar:16/7"></div>'}<p class="date">${when(p.meta.date || '')}${mark(p)}</p><h1>${esc(p.meta.title || '')}</h1><p class="stand">${esc(p.meta.summary || '')}</p><p class="date">By ${AUTHOR}, ${p.doc.minutes} min read, <a class="ink" href="${r}blog.html">${esc(p.meta.category || '')}</a></p></header>
  <div class="read"><nav class="toc" aria-label="On this page"><details open><summary>On this page</summary><ol>${toc(p.doc.sections)}</ol></details></nav>
  <div class="body">${p.sample ? '<p class="todo">Written to test the reading design. It describes a general pattern, not ZZP’s code.</p>' : ''}${p.doc.html}
  <p class="tags">${p.tags.map(t => `<a class="ink" href="${r}blog.html?tag=${encodeURIComponent(t)}">${esc(t)}</a>`).join(' ')}</p><p class="who"><b>${AUTHOR}</b> is a backend engineer in Vietnam who works on payments, subscriptions and CRM at ZZP. <a class="ink" href="${r}about.html">More about Vu</a></p></div></div>
  <nav class="pn" aria-label="More articles">${older ? step(older, 'Previous') : back('This is the first')}${newer ? step(newer, 'Next') : older ? back('This is the latest') : ''}</nav>
  ${rel.length ? `<section class="sec"><h2 class="rel">Related</h2><div class="cards">${rel.map(q => small(q, r)).join('')}</div>${more(r + 'blog.html', 'All stories')}</section>` : ''}
</article>`;
}
/** Header, footer and search come from blog.html, so an article always matches the rest of the site. */
export function articlePage(p, posts) {
  const set = (h, re, v) => { if (!re.test(h)) throw new Error(`blog.html thiếu phần ${re}`); return h.replace(re, (_, a, b = '') => a + v + b); };
  let h = read(path.join(SITE, 'blog.html')); const title = esc(`${p.meta.title}, ${AUTHOR}`), desc = esc(p.meta.summary || '');
  h = h.replace(/(<main[^>]*>)[\s\S]*(<\/main>)/, (_, a, b) => `${a}\u0000${b}`);
  h = set(h, /(<title>)[^<]*(<\/title>)/, title); h = set(h, /(<meta name="description" content=")[^"]*(")/, desc); h = set(h, /(<meta property="og:title" content=")[^"]*(")/, title); h = set(h, /(<meta property="og:description" content=")[^"]*(")/, desc);
  h = set(h, /(<meta property="og:type" content=")[^"]*(")/, 'article'); h = set(h, /(<body class=")[^"]*(")/, 'p-article');
  h = h.replace(/\b(href|src|content)="(?!https?:|mailto:|tel:|#|data:|\/)([\w-]+\.html|assets\/)/g, '$1="../$2');
  h = h.replace('</title>', `</title>\n<meta property="article:published_time" content="${esc(p.meta.date || '')}">`).replace(/<!doctype html>\n/i, m => `${m}<!-- Made from writing/posts/${p.slug}.md. Edit that file, not this one. -->\n`);
  return h.replace('\u0000', () => articleMain(p, posts) + '\n');
}

/* ---------- is the site up to date with this article? ---------- */
const between = (h, a, b) => { const i = h.indexOf(a), j = h.indexOf(b, i); return i < 0 ? '' : h.slice(i, j < 0 ? undefined : j).replace(/\bp[0-9a-z]+_(?=a)/g, 'p_'); };   // drawings are numbered per page, which is not a difference
/** 'off': not on the site. 'on': the site shows exactly this. 'old': the site shows something else, or still shows an article that should be gone. */
export function standing(p) {
  const f = path.join(SITE, ARTICLES, p.slug + '.html'), text = fs.existsSync(f) ? read(f) : '', page = text.includes('<!-- Made from writing/posts/') ? text : '';
  const card_ = `<details class="card post" id="${p.slug}"`, blog_ = page && p.status === 'published' ? '' : read(path.join(SITE, 'blog.html')), listed = blog_.includes(card_);
  if (p.status === 'published') return !page ? 'off' : between(page, '<article ', '<nav class="pn"') === between(articleMain(p, [p]), '<article ', '<nav class="pn"') ? 'on' : 'old';
  if (p.status === 'outline') return page ? 'old' : !listed ? 'off' : between(blog_, card_, '</details>') === between(card(p), card_, '</details>') ? 'on' : 'old';
  return page || listed ? 'old' : 'off';
}

/* ---------- build ---------- */
const MOVED = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Article not available</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=../blog.html"></head><body><p>This article is not available. <a href="../blog.html">See all stories</a></p></body></html>\n`;
const region = (html, name, inner) => { const re = new RegExp(`(<!-- posts:${name} -->)[\\s\\S]*?(<!-- /posts:${name} -->)`); if (!re.test(html)) throw new Error(`Không tìm thấy đánh dấu posts:${name}`); return html.replace(re, (_, a, b) => `${a}\n${inner}\n${b}`); };
export function build() {
  serial = 0; const every = all(), posts = every.filter(p => p.status !== 'draft'), bad = posts.filter(p => p.issues.some(i => i.level === 'error'));
  if (bad.length) return { ok: false, bad, every };
  /* Everything is prepared first and written last, so a mistake never leaves the site half updated. */
  const files = {}, at = f => path.join(SITE, f);
  files['index.html'] = region(read(at('index.html')), 'home', home(posts)); serial = 0;
  files['blog.html'] = region(read(at('blog.html')), 'blog', blog(posts));
  for (const p of posts.filter(p => p.status === 'published')) { serial = 0; files[`${ARTICLES}/${p.slug}.html`] = articlePage(p, posts); }
  const js = read(at('assets/js/search-index.js')), list = JSON.parse(js.slice(js.indexOf('['), js.lastIndexOf(']') + 1)).filter(e => !e.k.startsWith('Article')), k = list.findIndex(e => e.k === 'Page');
  list.splice(k < 0 ? list.length : k, 0, ...posts.map(p => ({ k: p.sample ? 'Article (sample)' : 'Article', t: p.meta.title, d: p.meta.summary, u: p.url, x: [p.meta.category, ...p.tags].join(' ') })));
  files['assets/js/search-index.js'] = js.slice(0, js.indexOf('[')) + JSON.stringify(list, null, 1) + ';\n';

  fs.mkdirSync(at(ARTICLES), { recursive: true }); const changed = [], removed = [];
  for (const [f, text] of Object.entries(files)) if (!fs.existsSync(at(f)) || read(at(f)) !== text) { fs.writeFileSync(at(f), text); changed.push(f); }
  /* An article that is gone, or is a draft again, leaves a page that sends readers to the blog. Nothing is deleted. */
  for (const f of fs.readdirSync(at(ARTICLES))) if (f.endsWith('.html') && !files[`${ARTICLES}/${f}`] && read(at(`${ARTICLES}/${f}`)).includes('<!-- Made from writing/posts/')) { fs.writeFileSync(at(`${ARTICLES}/${f}`), MOVED); removed.push(`${ARTICLES}/${f}`); }
  return { ok: true, every, posts, changed, removed };
}
