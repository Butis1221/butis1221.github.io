// House rules. "error" stops an article from being published, "tip" is advice.
import { tagsOf, plain } from './markdown.mjs';
const words = s => s.trim().split(/\s+/).filter(Boolean).length;

export function check({ meta, doc, categories, pictureExists, linkExists, status }) {
  const out = [...doc.issues], add = (level, msg, at = {}) => out.push({ level, msg, ...at });
  const need = (f, name) => { if (!meta[f]) add('error', `Thiếu ${name}.`, { field: f }); return !!meta[f]; };

  if (need('title', 'tiêu đề') && meta.title.length > 70) add('tip', `Tiêu đề dài ${meta.title.length} ký tự, nên dưới 70 để vừa thẻ bài viết.`, { field: 'title' });
  if (need('summary', 'tóm tắt')) { const n = meta.summary.length; if (n > 170) add('tip', `Tóm tắt dài ${n} ký tự, Google thường cắt sau khoảng 160.`, { field: 'summary' }); else if (n < 50) add('tip', 'Tóm tắt hơi ngắn. Một câu 50 đến 160 ký tự là vừa.', { field: 'summary' }); }
  if (need('date', 'ngày đăng')) { const d = new Date(meta.date + 'T00:00Z'); if (!/^\d{4}-\d\d-\d\d$/.test(meta.date) || isNaN(d) || d.toISOString().slice(0, 10) !== meta.date) add('error', 'Ngày phải có dạng 2026-12-22.', { field: 'date' }); }
  if (need('category', 'chuyên mục') && !categories.includes(meta.category)) add('error', `Chuyên mục “${meta.category}” không có trong categories.txt.`, { field: 'category' });
  if (need('cover', 'tranh bìa') && !pictureExists(meta.cover)) add('error', `Không tìm thấy tranh bìa “${meta.cover}”.`, { field: 'cover' });
  const tags = tagsOf(meta); if (!tags.length) add('tip', 'Thêm 1 đến 4 thẻ để gợi ý bài liên quan.', { field: 'tags' }); else if (tags.length > 4) add('tip', `Có ${tags.length} thẻ, nên giữ tối đa 4.`, { field: 'tags' });
  if (!['draft', 'outline', 'published'].includes(status)) add('error', `Trạng thái “${status}” không hợp lệ. Dùng draft, outline hoặc published.`, { field: 'status' });
  for (const l of doc.links) if (/^[\w./-]+/.test(l.url) && !/^(https?:|mailto:)/.test(l.url) && !linkExists(l.url)) add('error', `Liên kết tới trang không tồn tại: ${l.url}`, { line: l.line });

  if (!doc.sections.length) add('error', 'Bài chưa có mục nào. Bắt đầu bằng ## Tên mục.', { line: 1 });
  if (status === 'outline') return out;

  for (const s of doc.sections) {
    const inside = s.blocks.filter(b => b.type !== 'h2');
    if (inside.every(b => b.type === 'h3')) { add('error', `Mục “${s.title}” chưa có nội dung.`, { line: s.line }); continue; }
    inside.forEach((b, i) => { if (b.type === 'h3' && (!inside[i + 1] || inside[i + 1].type === 'h3')) add('error', `Mục nhỏ “${plain(b.text)}” chưa có nội dung.`, { line: b.line }); });
    if (s.title.length > 60) add('tip', `Tên mục “${s.title.slice(0, 30)}…” dài, mục lục sẽ xuống dòng.`, { line: s.line });
    if (s.words > 350 && !inside.some(b => b.type === 'h3')) add('tip', `Mục “${s.title}” dài ${s.words} từ. Tách bằng mục nhỏ ###.`, { line: s.line });
    if (inside[0].type === 'code' || inside[0].type === 'table') add('tip', `Mục “${s.title}” mở đầu bằng ${inside[0].type === 'code' ? 'code' : 'bảng'}. Thêm một câu dẫn trước.`, { line: inside[0].line });
    inside.forEach((b, i) => {
      if (b.type === 'p' && words(plain(b.text)) > 100) add('tip', `Đoạn văn ${words(plain(b.text))} từ. Dưới 100 từ sẽ dễ đọc hơn.`, { line: b.line });
      if (b.type === 'code' && b.size > 45) add('tip', `Khối code ${b.size} dòng. Chỉ giữ phần cần đọc.`, { line: b.line });
      if (b.type === 'code' && inside[i - 1]?.type === 'code') add('tip', 'Hai khối code liền nhau. Thêm một câu nối ở giữa.', { line: b.line });
    });
  }
  const n = doc.sections.length;
  if (n && n < 3) add('tip', `Bài có ${n} mục. Các bài thường có 3 đến 8 mục.`, { line: 1 });
  if (n > 9) add('tip', `Bài có ${n} mục, mục lục sẽ rất dài. Cân nhắc tách thành hai bài.`, { line: 1 });
  return out;
}
