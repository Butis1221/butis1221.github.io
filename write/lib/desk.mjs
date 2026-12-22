// What both writing screens can do with the articles: the one on this computer (write.mjs) and the one on the web (online/online.mjs).
import fs from './node/fs.mjs'; import path from './node/path.mjs';
import { SITE, POSTS, COVERS, IMAGES, all, load, build, articlePage, categories } from './site.mjs';
import { join, split, slugify, langs } from './markdown.mjs';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const fail = (code, msg) => Object.assign(new Error(msg), { code });
export const file = slug => { if (!NAME.test(slug || '')) throw fail(400, 'Tên bài không hợp lệ.'); return path.join(POSTS, slug + '.md'); };
export const drawings = () => fs.readdirSync(COVERS).filter(f => f.endsWith('.svg') && !f.includes('.wide.')).map(f => f.slice(0, -4)).sort();
const uploads = () => fs.existsSync(IMAGES) ? fs.readdirSync(IMAGES).filter(f => /\.(png|jpe?g|webp|gif|svg)$/i.test(f)).sort() : [];
const brief = p => ({ slug: p.slug, title: p.meta.title || p.slug, date: p.meta.date || '', status: p.status, errors: p.issues.filter(i => i.level === 'error').length });
const SKELETON = `## The problem

<!-- Chuyện gì xảy ra, và với ai? Kể một tình huống cụ thể. Dòng ghi chú này không hiện trên web. -->

## How it works

<!-- Giải thích cách hoạt động. Một bảng hoặc một hình thường rõ hơn ba đoạn chữ. -->

## The part that matters

<!-- Đoạn code quan trọng nhất. Mở đầu bằng một câu cho biết nên nhìn vào đâu. -->

## What to watch for

<!-- Chỗ nào dễ sai? Bạn đã gặp lỗi gì? -->

## A short checklist

<!-- 3 đến 6 ý người đọc có thể làm theo. -->
`;

export const lists = () => ({ posts: all().map(brief), categories: categories(), drawings: drawings(), uploads: uploads(), langs });
export function read(slug) { const f = file(slug); if (!fs.existsSync(f)) throw fail(404, 'Không tìm thấy bài này.'); const { meta, body } = split(fs.readFileSync(f, 'utf8')); return { slug, meta, body: body.replace(/^\n+/, '') }; }
export const compose = d => join(d.meta, d.body);
export function render(d) {
  file(d.slug); const p = load(d.slug, join(d.meta, '').trimEnd() + '\n' + d.body, { lines: true });
  const posts = [...all().filter(x => x.status !== 'draft' && x.slug !== d.slug), p].sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || '') || a.slug.localeCompare(b.slug));
  const html = articlePage(p, posts).replace(/<script\b[\s\S]*?<\/script>\s*/g, '').replace('<head>', '<head><base href="/articles/">');
  return { html, issues: p.issues, words: p.doc.words, minutes: p.doc.minutes, sections: p.doc.sections.map(s => ({ id: s.id, title: s.title, line: s.line, words: s.words, empty: s.blocks.every(b => b.type === 'h2') })) };
}
export function fresh(given) {
  const title = String(given || '').replace(/\s+/g, ' ').trim(), slug = slugify(title); if (!slug) throw fail(400, 'Hãy nhập tiêu đề có chữ hoặc số.');
  const f = file(slug); if (fs.existsSync(f)) throw fail(409, 'Đã có bài với tên này. Hãy đổi tiêu đề.');
  const used = new Set(all().map(p => p.meta.cover)), cover = drawings().find(n => !used.has(n)) || drawings()[0], t = new Date(), date = [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return { slug, file: f, text: join({ title, date, category: categories()[0], cover, status: 'draft' }, SKELETON) };
}
export function publish() { const r = build(); return r.ok ? { ok: true, changed: r.changed, removed: r.removed } : { ok: false, bad: r.bad.map(p => ({ ...brief(p), first: p.issues.find(i => i.level === 'error').msg })) }; }
export function imageName(given) {
  const ext = (given || '').toLowerCase().match(/\.(png|jpe?g|webp|gif|svg)$/)?.[1]; if (!ext) throw fail(400, 'Chỉ nhận ảnh PNG, JPG, WebP, GIF hoặc SVG.');
  const stem = slugify(given.replace(/\.[^.]+$/, '')) || 'image'; let name = `${stem}.${ext}`, k = 2; while (fs.existsSync(path.join(IMAGES, name))) name = `${stem}-${k++}.${ext}`; return name;
}
/** The drawings are made for use inside a page. On their own they need a namespace, a size and the ink blending. */
export function drawing(name) {
  const f = path.join(COVERS, path.basename(name) + '.svg'); if (!fs.existsSync(f)) throw fail(404, 'Không tìm thấy.');
  return fs.readFileSync(f, 'utf8').replace(/<svg[^>]*?viewBox="0 0 (\d+) (\d+)"[^>]*>/, (_, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>.pl{mix-blend-mode:multiply}.press{isolation:isolate}</style>`);
}
export { SITE, POSTS, COVERS, IMAGES };
