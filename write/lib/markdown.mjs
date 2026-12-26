import { readDiagram, drawDiagram } from './diagram.mjs';
// Turns an article file into data and HTML. Only the blocks listed in HUONG-DAN.md exist,
// so every article is made of the same parts.
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc };

export const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
  .replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');

/* ---------- front matter ---------- */
export const FIELDS = ['title', 'date', 'category', 'tags', 'summary', 'cover', 'status', 'sample'];
export function split(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return { meta: {}, body: text, offset: 0, missing: true };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (k) meta[k[1]] = k[2].trim().replace(/^"(.*)"$/, '$1');
  }
  return { meta, body: text.slice(m[0].length), offset: m[0].split('\n').length - 1 };
}
export function join(meta, body) {
  const keys = [...FIELDS.filter(k => meta[k]), ...Object.keys(meta).filter(k => !FIELDS.includes(k) && meta[k])];
  return `---\n${keys.map(k => `${k}: ${String(meta[k]).replace(/\s*\n\s*/g, ' ').trim()}`).join('\n')}\n---\n\n${body.replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}
export const tagsOf = meta => (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean);

/* ---------- code ---------- */
const words = s => new Set(s.split(' '));
const JS = words('async await return const let if else for of while new import from export default class extends throw try catch finally switch case break function interface type enum implements private public readonly expect it describe this true false null undefined');
const LANG = {
  ts: { k: JS, c: '//' }, js: { k: JS, c: '//' },
  sql: { k: words('CREATE TABLE INDEX NOT NULL DEFAULT PRIMARY KEY INSERT INTO VALUES ON CONFLICT DO NOTHING RETURNING UPDATE SET WHERE AND OR FROM IS IN AS SELECT JOIN LEFT GROUP ORDER BY LIMIT HAVING DISTINCT DELETE ALTER ADD EXPLAIN ANALYZE WITH BEGIN COMMIT ROLLBACK UNIQUE REFERENCES FOREIGN CONSTRAINT CHECK EXISTS CASE WHEN THEN ELSE END UNION ALL INNER OUTER RIGHT USING LOCKED SKIP FOR'), c: '--' },
  go: { k: words('package import func return if else for range var const type struct interface map chan go defer select switch case default break continue nil true false error'), c: '//' },
  py: { k: words('def return if elif else for while in not and or import from as class with try except finally raise yield lambda async await pass True False None self'), c: '#' },
  sh: { k: words('if then fi for do done echo cd export sudo'), c: '#' },
  yaml: { k: words('true false null'), c: '#' }, json: { k: words('true false null') }, text: { k: new Set() },
};
const ALIAS = { typescript: 'ts', javascript: 'js', golang: 'go', python: 'py', bash: 'sh', shell: 'sh', yml: 'yaml', txt: 'text' };
export const langs = Object.keys(LANG);
export const lang = s => ALIAS[s] || (LANG[s] ? s : null);
export const LABEL = { ts: 'TypeScript', js: 'JavaScript', sql: 'SQL', go: 'Go', py: 'Python', sh: 'Shell', yaml: 'YAML', json: 'JSON', text: 'Text' };
const SQLTYPE = words('text bigint integer int smallint boolean timestamptz timestamp date uuid jsonb json numeric varchar serial bigserial');
/** One span per line, so numbers and marked lines are pure CSS and copying gives back exactly the source. */
function highlight(id, src, marked) {
  const L = LANG[id], out = [[]], push = (cls, t) => t.split('\n').forEach((part, i) => { if (i) out.push([]); if (part) out[out.length - 1].push(cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part)); });
  if (id === 'text') push('', src);
  else {
    const c = L.c ? L.c.replace(/[/]/g, '\\/') + '[^\\n]*' : '(?!)', block = L.c === '//' ? '|\\/\\*[\\s\\S]*?\\*\\/' : '';
    const re = new RegExp(`(${c}${block})|(\`[^\`]*\`|'(?:\\\\.|[^'\\\\\\n])*'|"(?:\\\\.|[^"\\\\\\n])*")|(\\b\\d[\\d_.]*\\b)|(@?[A-Za-z_$][\\w$]*)|([^A-Za-z_$@\\d'"\`/#-]+|[\\s\\S])`, 'g');
    for (const m of src.matchAll(re)) {
      /* SQL kept in a template string keeps its keywords visible */
      if (m[2]?.[0] === '`' && /^`\s*(SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER)\b/.test(m[2])) { for (const [q] of m[2].matchAll(/[A-Za-z_]+|[^A-Za-z_]+/g)) push(LANG.sql.k.has(q) ? 'k' : 's', q); continue; }
      const [t, cm, st, num, w] = m, next = src.slice(m.index + t.length).match(/^\s*(.)/)?.[1];
      push(cm ? 'c' : st ? (next === ':' && (id === 'json' || id === 'yaml') ? 'f' : 's') : num ? 'n' : !w ? '' : id === 'sql' && SQLTYPE.has(w.toLowerCase()) ? 't' : L.k.has(w) || w[0] === '@' ? 'k' : id === 'yaml' && next === ':' ? 'f' : next === '(' ? 'f' : id !== 'sql' && /^[A-Z][a-z]/.test(w) ? 't' : '', t);
    }
  }
  return out.map((l, i) => `<span class="ln${marked.has(i + 1) ? ' on' : ''}">${l.join('')}\n</span>`).join('').replace(/\n<\/span>$/, '</span>');
}

/* ---------- text inside a block ---------- */
function inline(src, ctx, line) {
  const keep = [], put = h => `\u0001${keep.push(h) - 1}\u0002`;
  let s = src.replace(/\\([\\`*_[\]|<>#])/g, (_, c) => put(esc(c)))
    .replace(/`([^`]+)`/g, (_, c) => put(`<code>${esc(c)}</code>`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
      ctx.links.push({ url: u, line });
      if (!/^(https?:\/\/|mailto:|#|[\w./-]+(\?|#|$))/.test(u)) { ctx.issue('error', line, `Liên kết không hợp lệ: ${u}`); return t; }
      const out = /^https?:/.test(u), href = out || /^(mailto:|#)/.test(u) ? u : ctx.root + u;
      return `${put(`<a class="ink" href="${esc(href)}"${out ? ' target="_blank" rel="noopener"' : ''}>`)}${t}${put('</a>')}`;
    });
  s = esc(s).replace(/&quot;/g, '"')
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, '$1<em>$2</em>');
  while (/\u0001\d+\u0002/.test(s)) s = s.replace(/\u0001(\d+)\u0002/g, (_, i) => keep[i]);
  return s;
}
export const plain = s => s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`_\\]/g, '');
const count = s => (s.match(/[\p{L}\p{N}][\p{L}\p{N}’'./-]*/gu) || []).length;

export const VI = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

/* ---------- blocks ---------- */
const START = /^(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s+|!\[|<!--|---+\s*$)/;
const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());
const isTable = (a, b) => a.includes('|') && b !== undefined && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(b) && b.includes('-');

/** options: root = path back to the site folder, picture(name) = markup for a picture, lines = add data-l for the writing screen */
export function parse(body, { root = '', picture = () => null, lines = false } = {}) {
  const L = body.split('\n'), blocks = [], issues = [], ids = new Set();
  const issue = (level, line, msg) => issues.push({ level, line, msg });
  const ctx = { root, links: [], issue };
  let i = 0;
  while (i < L.length) {
    const s = L[i], at = i + 1; let m;
    if (!s.trim()) { i++; continue; }
    if (/^<!--/.test(s)) { while (i < L.length && !L[i].includes('-->')) i++; if (i >= L.length) issue('error', at, 'Ghi chú riêng <!-- chưa được đóng bằng -->.'); i++; continue; }
    if ((m = s.match(/^```\s*(\S*)\s*(.*)$/))) {
      const src = []; i++; while (i < L.length && !/^```\s*$/.test(L[i])) src.push(L[i++]);
      if (i >= L.length) issue('error', at, 'Khối code chưa được đóng bằng ```.'); i++;
      if (m[1].toLowerCase() === 'diagram') {
        const caption = m[2].trim(), vi = VI.test(body), html = drawDiagram(readDiagram(src.join('\n'), at, issue), { vi, issue });
        if (!caption || caption === 'Câu chú thích') issue('tip', at, 'Thêm một câu chú thích sau chữ diagram để người đọc biết sơ đồ nói gì.');
        blocks.push({ type: 'diagram', line: at, end: i, html, caption }); continue;
      }
      const id = lang(m[1].toLowerCase());
      if (!m[1]) issue('error', at, 'Khối code cần tên ngôn ngữ, ví dụ ```sql schema.sql');
      else if (!id) issue('error', at, `Chưa hỗ trợ ngôn ngữ “${m[1]}”. Dùng: ${langs.join(', ')}, hoặc diagram để vẽ sơ đồ.`);
      const mark = m[2].match(/^(.*?)\s*\{([\d,\s-]+)\}\s*$/), marked = new Set(); if (mark) { m[2] = mark[1]; for (const part of mark[2].split(',')) { const [a, z = a] = part.split('-').map(Number); if (!a || z > src.length || z < a) issue('error', at, `Dòng cần nhấn {${mark[2]}} nằm ngoài khối code.`); else for (let k = a; k <= z; k++) marked.add(k); } }
      if (!m[2]) issue('tip', at, 'Thêm tên file sau ngôn ngữ để đầu khối code giống các bài khác.');
      blocks.push({ type: 'code', line: at, end: i, lang: id || 'text', name: m[2] || id || 'text', src: src.join('\n').replace(/^\n+|\s+$/g, ''), size: src.length, marked }); continue;
    }
    if ((m = s.match(/^(#{1,6})\s+(.+?)\s*#*$/))) {
      i++; const n = m[1].length;
      if (n === 1) issue('error', at, 'Tiêu đề bài lấy từ ô Tiêu đề. Trong bài, mục bắt đầu bằng ##.');
      if (n > 3) issue('error', at, 'Chỉ dùng ## cho mục và ### cho mục nhỏ.');
      const h2 = n < 3, base = slugify(plain(m[2])) || 'section'; let id = base, k = 2; while (ids.has(id)) id = `${base}-${k++}`; ids.add(id);
      blocks.push({ type: h2 ? 'h2' : 'h3', line: at, end: i, text: m[2], id }); continue;
    }
    if (/^---+\s*$/.test(s)) { issue('error', at, 'Không dùng đường kẻ ---. Hãy tách bằng mục ## mới.'); i++; continue; }
    if (isTable(s, L[i + 1])) {
      const head = cells(s), rows = []; i += 2; while (i < L.length && L[i].trim() && L[i].includes('|')) rows.push(cells(L[i++]));
      rows.forEach((r, k) => { if (r.length !== head.length) issue('error', at + 2 + k, `Hàng này có ${r.length} ô, đầu bảng có ${head.length} cột.`); });
      if (head.length > 4) issue('tip', at, 'Bảng trên 4 cột sẽ phải cuộn ngang.');
      blocks.push({ type: 'table', line: at, end: i, head, rows }); continue;
    }
    if (/^>/.test(s)) {
      const q = []; while (i < L.length && /^>/.test(L[i])) q.push(L[i++].replace(/^>\s?/, ''));
      const note = /^\[!\w+\]\s*$/.test(q[0]); if (note) q.shift();
      const paras = q.join('\n').split(/\n\s*\n/).map(p => p.replace(/\n/g, ' ').trim()).filter(Boolean);
      if (!paras.length) issue('error', at, 'Khối này đang trống.');
      if (!note && count(paras.join(' ')) > 40) issue('tip', at, 'Trích dẫn hiện chữ rất lớn, nên giữ dưới 40 từ.');
      blocks.push({ type: note ? 'note' : 'quote', line: at, end: i, paras }); continue;
    }
    if ((m = s.match(/^!\[(.*?)\]\((\S+?)(?:\s+"(.*)")?\)\s*$/))) {
      i++; if (!m[1].trim() || m[1] === 'Mô tả ảnh') issue('error', at, 'Ảnh cần mô tả trong [ ] cho người dùng trình đọc màn hình.');
      if (m[3] === 'Chú thích') issue('tip', at, 'Chú thích ảnh vẫn là chữ mẫu. Viết lại, hoặc xoá phần trong ngoặc kép.');
      const pic = picture(m[2], m[1]); if (!pic) issue('error', at, `Không tìm thấy ảnh “${m[2]}”.`);
      blocks.push({ type: 'image', line: at, end: i, html: pic, caption: m[3] || '' }); continue;
    }
    if ((m = s.match(/^(\s*)([-*]|\d+\.)\s+/))) {
      const ol = /\d/.test(m[2]), items = [];
      while (i < L.length && L[i].trim()) {
        const t = L[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (t) { if (/\d/.test(t[2]) !== ol && !t[1]) break; if (t[1].length > 1) issue('error', i + 1, 'Không dùng danh sách lồng nhau. Tách thành đoạn hoặc mục nhỏ ###.'); items.push(t[3]); }
        else if (/^\s/.test(L[i])) items[items.length - 1] += ' ' + L[i].trim(); else break;
        i++;
      }
      blocks.push({ type: ol ? 'ol' : 'ul', line: at, end: i, items }); continue;
    }
    const p = [s]; i++; while (i < L.length && L[i].trim() && !START.test(L[i]) && !isTable(L[i], L[i + 1])) p.push(L[i++]);
    if (/<\/?[a-z][^>]*>/i.test(p.join(' ').replace(/`[^`]*`/g, ''))) issue('tip', at, 'HTML không chạy trong bài, nó sẽ hiện ra như chữ thường.');
    blocks.push({ type: 'p', line: at, end: i, text: p.map(x => x.trim()).join(' ') });
  }

  /* sections */
  const sections = []; let cur = null, orphan = false;
  for (const b of blocks) {
    if (b.type === 'h2') { sections.push(cur = { id: b.id, title: plain(b.text), line: b.line, blocks: [b], words: 0 }); continue; }
    if (!cur) { if (!orphan) issue('error', b.line, 'Bài phải mở đầu bằng một mục ##. Phần dẫn đã có ở ô Tóm tắt.'); orphan = true; sections.push(cur = { id: 'start', title: '(chưa có tên mục)', line: b.line, blocks: [], words: 0, loose: true }); }
    cur.blocks.push(b);
    cur.words += count(plain([b.text, ...(b.items || []), ...(b.paras || []), ...(b.head || []), ...(b.rows || []).flat()].filter(Boolean).join(' ')));
  }

  /* html */
  const T = (s, b) => inline(s, ctx, b.line);
  const mk = b => {
    const a = lines ? ` data-l="${b.line}" data-e="${b.end}" data-k="${b.type}"` : '';
    switch (b.type) {
      case 'h2': return `<h2 id="${b.id}"${a}>${T(b.text, b)}</h2>`;
      case 'h3': return `<h3 id="${b.id}"${a}>${T(b.text, b)}</h3>`;
      case 'p': return `<p${a}>${T(b.text, b)}</p>`;
      case 'ul': case 'ol': return `<${b.type}${a}>${b.items.map(x => `<li>${T(x, b)}</li>`).join('')}</${b.type}>`;
      case 'quote': return `<blockquote${a}>${b.paras.map(x => `<p>${T(x, b)}</p>`).join('')}</blockquote>`;
      case 'note': return `<aside class="callout"${a}>${b.paras.map(x => `<p>${T(x, b)}</p>`).join('')}</aside>`;
      case 'code': return `<figure class="code"${a}><figcaption><span class="file">${esc(b.name)}</span><span class="lang">${LABEL[b.lang]}</span><button type="button" class="chip" data-copy-code>Copy</button></figcaption><pre tabindex="0" aria-label="${esc(b.name)}"><code>${highlight(b.lang, b.src, b.marked)}</code></pre></figure>`;
      case 'table': return `<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(b.head.map(plain).join(', '))}"${a}><table><thead><tr>${b.head.map(h => `<th scope="col">${T(h, b)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${T(c, b)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      case 'diagram': return `<figure class="dia-fig"${a}>${b.html}${b.caption ? `<figcaption class="fig-note">${T(b.caption, b)}</figcaption>` : ''}</figure>`;
      case 'image': return b.html ? `<figure class="art-fig"${a}>${b.html}${b.caption ? `<figcaption class="fig-note">${T(b.caption, b)}</figcaption>` : ''}</figure>` : '';
    }
  };
  const html = sections.map(s => `<section${s.loose ? '' : ` aria-labelledby="${s.id}"`}>${s.blocks.map(mk).join('\n')}</section>`).join('\n');
  const total = sections.reduce((n, s) => n + s.words + count(s.title), 0);
  const code = blocks.filter(b => b.type === 'code').reduce((n, b) => n + b.size, 0);
  return { blocks, sections, html, issues, links: ctx.links, words: total, minutes: Math.max(1, Math.round(total / 220 + code / 40)) };
}
