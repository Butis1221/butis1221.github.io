// What both writing screens can do with the articles: the one on this computer (write.mjs) and the one on the web (online/online.mjs).
import fs from './node/fs.mjs'; import path from './node/path.mjs';
import { SITE, POSTS, COVERS, IMAGES, all, load, build, articlePage, categories, standing } from './site.mjs';
import { join, split, slugify, langs } from './markdown.mjs';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const fail = (code, msg) => Object.assign(new Error(msg), { code });
export const file = slug => { if (!NAME.test(slug || '')) throw fail(400, 'Tên bài không hợp lệ.'); return path.join(POSTS, slug + '.md'); };
export const drawings = () => fs.readdirSync(COVERS).filter(f => f.endsWith('.svg') && !f.includes('.wide.')).map(f => f.slice(0, -4)).sort();
const uploads = () => fs.existsSync(IMAGES) ? fs.readdirSync(IMAGES).filter(f => /\.(png|jpe?g|webp|gif|svg)$/i.test(f)).sort() : [];
const brief = p => ({ slug: p.slug, title: p.meta.title || p.slug, date: p.meta.date || '', status: p.status, category: p.meta.category || '', live: standing(p), errors: p.issues.filter(i => i.level === 'error').length });
const SKELETONS = { blank: '', research: `## Vấn đề và kết quả chính

<!-- Ba câu đầu: bạn tìm ra điều gì, vì sao cần tìm, ai được lợi. Nói kết quả ngay, đừng để dành tới cuối. -->

<!-- Sau đó là câu hỏi cụ thể mà bài này trả lời, và phần đóng góp của riêng bạn. -->

## Những gì đã biết

<!-- Người khác đã làm gì? Còn thiếu chỗ nào? Dẫn nguồn cho từng ý. -->

## Cách làm

<!-- Vì sao chọn cách này mà không chọn cách khác? -->

### Môi trường thử

<!-- Phiên bản, cấu hình, dữ liệu. Đủ để người khác làm lại. -->

### Các bước

<!-- Một sơ đồ hoặc danh sách đánh số. -->

## Kết quả

<!-- Kết quả quan trọng nhất đứng trước. Mỗi mục nhỏ ### là một kết quả, có bảng, hình hoặc số đo đi kèm. Bỏ phần kể lại quá trình vất vả. -->

## Thảo luận

<!-- Kết quả trả lời câu hỏi ban đầu ra sao? Giống hay khác những gì đã biết? Ai có thể phản bác, và vì sao? -->

### Giới hạn

<!-- Kết quả này không đúng trong trường hợp nào? Còn điều gì chưa kiểm chứng? -->

## Kết luận

<!-- Không chép lại tóm tắt. Điều này có ý nghĩa gì, và nên làm gì tiếp? -->

## Tài liệu tham khảo

<!-- Danh sách đánh số: tác giả, tên bài, năm, liên kết. -->
`, note: `## The idea

<!-- Một ý duy nhất, nói thẳng trong đoạn đầu. Dòng ghi chú này không hiện trên web. -->

## An example

<!-- Một ví dụ thật: đoạn code, con số, hoặc chuyện đã xảy ra. -->

## When not to use it

<!-- Trường hợp nào thì lời khuyên này sai? -->
`, tech: `## The problem

<!-- Chuyện gì xảy ra, và với ai? Kể một tình huống cụ thể. Dòng ghi chú này không hiện trên web. -->

## How it works

<!-- Giải thích cách hoạt động. Một bảng hoặc một hình thường rõ hơn ba đoạn chữ. -->

## The part that matters

<!-- Đoạn code quan trọng nhất. Mở đầu bằng một câu cho biết nên nhìn vào đâu. -->

## What to watch for

<!-- Chỗ nào dễ sai? Bạn đã gặp lỗi gì? -->

## A short checklist

<!-- 3 đến 6 ý người đọc có thể làm theo. -->
` };

export function lists() {
  const every = all(), tags = new Map(); for (const p of every) for (const t of p.tags) tags.set(t, (tags.get(t) || 0) + 1);
  return { posts: every.map(brief), categories: categories(), tags: [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(t => t[0]), drawings: drawings(), uploads: uploads(), langs };
}
export function read(slug) { const f = file(slug); if (!fs.existsSync(f)) throw fail(404, 'Không tìm thấy bài này.'); const { meta, body } = split(fs.readFileSync(f, 'utf8')); return { slug, meta, body: body.replace(/^\n+/, '') }; }
export const compose = d => join(d.meta, d.body);
export function render(d) {
  file(d.slug); const p = load(d.slug, join(d.meta, '').trimEnd() + '\n' + d.body, { lines: true });
  const posts = [...all().filter(x => x.status !== 'draft' && x.slug !== d.slug), p].sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || '') || a.slug.localeCompare(b.slug));
  const html = articlePage(p, posts).replace(/<script\b[\s\S]*?<\/script>\s*/g, '').replace('<head>', '<head><base href="/articles/">');
  return { html, live: standing(load(d.slug, join(d.meta, d.body))), issues: p.issues, words: p.doc.words, minutes: p.doc.minutes, sections: p.doc.sections.map(s => ({ id: s.id, title: s.title, line: s.line, words: s.words, empty: s.blocks.every(b => b.type === 'h2' || b.type === 'h3') })) };
}
export function fresh(given, kind) {
  const title = String(given || '').replace(/\s+/g, ' ').trim(), slug = slugify(title); if (!slug) throw fail(400, 'Hãy nhập tiêu đề có chữ hoặc số.');
  const f = file(slug); if (fs.existsSync(f)) throw fail(409, 'Đã có bài với tên này. Hãy đổi tiêu đề.');
  const used = new Set(all().map(p => p.meta.cover)), cover = drawings().find(n => !used.has(n)) || drawings()[0], t = new Date(), date = [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return { slug, file: f, text: join({ title, date, category: categories()[0], cover, status: 'draft' }, Object.hasOwn(SKELETONS, kind || '') ? SKELETONS[kind] : SKELETONS.tech) };
}
export function category(given) {
  const name = String(given || '').replace(/\s+/g, ' ').trim(), f = path.join(POSTS, 'categories.txt'); if (!name || name.startsWith('#')) throw fail(400, 'Hãy nhập tên chuyên mục.');
  if (name.length > 32) throw fail(400, 'Tên chuyên mục nên dưới 32 ký tự để vừa bộ lọc trên Blog.');
  if (categories().some(c => c.toLowerCase() === name.toLowerCase())) throw fail(400, 'Đã có chuyên mục này.'); return { name, file: f, text: fs.readFileSync(f, 'utf8').replace(/\s*$/, '\n') + name + '\n' };
}
/** Only an article that readers cannot see may be deleted. */
export function removable(slug) {
  const f = file(slug), p = all().find(x => x.slug === slug); if (!p) throw fail(404, 'Không tìm thấy bài này.');
  if (standing(p) !== 'off') throw fail(400, 'Bài này đang hiện trên web. Đổi về Nháp và bấm Gỡ khỏi web trước, rồi mới xoá.'); return f;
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
