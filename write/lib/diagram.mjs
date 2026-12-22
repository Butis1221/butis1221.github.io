// Draws a ```diagram block as a printed picture: three flat inks laid over each other, like every drawing on the site.
// The writer only names things and draws arrows between them. Places, sizes and colours are decided here,
// so every diagram looks the same. Each one is drawn twice, for a wide column and for a phone.
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const N = v => +v.toFixed(1);

/* ---------- reading ---------- */
export const KINDS = ['service', 'database', 'queue', 'cache', 'message', 'person', 'bank', 'web', 'cloud', 'worker', 'time', 'ok', 'stop'];
const GUESS = [
  ['worker', /\b(worker|job|consumer|crawler)s?$/i], ['service', /\b(service|api|server|handler|controller)$/i],
  ['database', /\b(postgres\w*|mysql|mongo\w*|sqlite|database|db|replica|primary|table|warehouse|s3|storage)\b/i], ['queue', /\b(queue|rabbitmq|bullmq|kafka|sqs|exchange|broker|outbox)\b/i], ['cache', /\b(cache|redis|memcached)\b/i],
  ['message', /\b(event|message|webhook|email|e-mail|notification|mail)\b(?!\s*(api|service|server|handler|worker|controller))/i], ['person', /khách|người|nhân viên/i], ['queue', /hàng đợi/i], ['bank', /ngân hàng/i], ['bank', /\bbank\b(?!\s*(api|service|webhook))/i], ['person', /\b(user|customer|client|person|admin|brand|koc|buyer|qa|reader|developer|agent)s?\b(?!\s*(api|service|app))/i],
  ['web', /\b(browser|frontend|web|website|page|app|dashboard|screen)\b/i], ['cloud', /\b(cloud\w*|aws|cdn|internet|provider|third party)\b/i], ['worker', /\b(worker|job|consumer|crawler|cron\s*job)s?\b/i], ['time', /\b(timer|cron|schedule\w*|delay|timeout|wait\w*|pending)\b/i],
  ['ok', /^(paid|active|done|success\w*|completed|delivered|ok|renewed)$/i], ['stop', /^(expired|failed|error|cancell?ed|rejected|dead letter\w*|stopped|refused)$/i],
];
const MAX = { nodes: 12, side: 3, name: 34, note: 60, label: 48 };

export function readDiagram(src, line, issue) {
  const nodes = new Map(), edges = [];
  const node = (raw, at) => {
    let name = raw.trim(), kind = null; const m = name.match(/^(.*\S)\s*\(([^()]+)\)$/);
    if (m) { const k = m[2].trim().toLowerCase(); if (KINDS.includes(k)) { name = m[1]; kind = k; } else issue('tip', at, `Không có hình “${m[2]}”. Các hình có sẵn: ${KINDS.join(', ')}.`); }
    if (!name) { issue('error', at, 'Mũi tên cần tên ở cả hai đầu, ví dụ Bank -> API.'); return null; }
    if (!nodes.has(name)) { nodes.set(name, { name, kind: null, note: '', order: nodes.size }); if (name.length > MAX.name) issue('tip', at, `Tên “${name.slice(0, 20)}…” dài, nên dưới ${MAX.name} ký tự.`); }
    const n = nodes.get(name); if (kind) n.kind = kind; return n;
  };
  src.split('\n').forEach((raw, i) => {
    const s = raw.trim(), at = line + 1 + i; if (!s) return;
    const c = s.search(/:(\s|$)/), head = (c < 0 ? s : s.slice(0, c)).trim(), rest = c < 0 ? '' : s.slice(c + 1).trim();
    const parts = head.replace(/→/g, '->').split(/\s*(-->|->)\s*/);
    if (parts.length === 1) { const n = node(head, at); if (n && rest) { n.note = rest; if (rest.length > MAX.note) issue('tip', at, `Chú thích “${rest.slice(0, 20)}…” dài, nên dưới ${MAX.note} ký tự.`); } return; }
    for (let k = 0; k + 2 < parts.length; k += 2) {
      const a = node(parts[k], at), b = node(parts[k + 2], at); if (!a || !b) return;
      const label = k + 4 > parts.length ? rest : ''; if (label.length > MAX.label) issue('tip', at, `Chữ trên mũi tên dài, nên dưới ${MAX.label} ký tự.`);
      edges.push({ a, b, label, later: parts[k + 1] === '-->' });
    }
  });
  const list = [...nodes.values()]; for (const n of list) n.kind ||= GUESS.find(([, re]) => re.test(n.name))?.[0] || 'service';
  if (!edges.length) issue('error', line, 'Sơ đồ cần ít nhất một mũi tên, ví dụ Bank -> API: gửi webhook.');
  if (list.length > MAX.nodes) issue('error', line, `Sơ đồ có ${list.length} khối, tối đa ${MAX.nodes}. Hãy tách thành hai sơ đồ.`);
  return { nodes: list, edges, line };
}

/* ---------- type ---------- */
/* Widths of Inter at 100px, characters 32 to 126. Accents do not change them. */
const W4 = '25 22 40 60 61 84 61 25 30 30 47 63 22 43 22 33 61 36 56 60 62 58 58 52 58 58 22 22 63 63 63 52 97 65 64 72 69 58 55 73 71 23 53 63 54 86 71 75 61 75 63 61 61 70 65 95 65 64 61 30 33 30 44 45 24 52 57 52 57 54 31 57 55 21 21 51 21 84 55 55 57 57 32 47 31 55 51 75 51 51 48 38 30 38 63'.split(' ').map(Number);
const W6 = '23 24 45 62 64 91 63 27 32 32 51 65 24 44 24 35 64 38 59 61 64 59 61 54 60 61 24 24 65 65 65 55 100 69 64 72 70 60 57 73 71 25 55 67 55 88 72 75 62 75 64 64 63 70 69 98 68 67 63 32 35 32 45 47 28 54 59 54 59 55 35 59 57 23 23 54 23 87 57 57 59 59 36 50 35 57 54 80 53 54 51 42 33 42 65'.split(' ').map(Number);
const wide = (s, px, bold) => { let w = 0; for (const ch of s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) w += (bold ? W6 : W4)[ch.charCodeAt(0) - 32] ?? 62; return w * px / 100; };
function wrap(s, px, bold, max) {
  if (!s) return []; const out = []; let cur = '';
  for (let word of s.split(/\s+/)) {
    while (wide(word, px, bold) > max) { let k = word.length - 1; while (k > 1 && wide(word.slice(0, k) + '-', px, bold) > max) k--; if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, k) + '-'); word = word.slice(k); }
    if (cur && wide(`${cur} ${word}`, px, bold) > max) { out.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur); return out;
}
const widest = (l, px, bold) => Math.max(0, ...l.map(s => wide(s, px, bold)));

/* ---------- printing ---------- */
const INK = { y: '#ffe800', p: '#ff48b0', b: '#0078bf' }, PLATES = ['y', 'p', 'b'], NAVY = 'pb', GROUND = 'y';
/** Every shape is cut out of all three plates, then inked on the ones named. Two inks on one shape make a third colour. */
function press() {
  const out = { y: '', p: '', b: '' };
  const put = f => PLATES.forEach(k => { out[k] += f(k); });
  const fill = (d, ink) => put(k => `<path d="${d}" fill="${ink.includes(k) ? INK[k] : '#fff'}"/>`);
  const line = (d, ink, w, dash) => put(k => `<path d="${d}" fill="none" stroke="${ink.includes(k) ? INK[k] : '#fff'}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  const at = (x, y, s, f) => { put(() => `<g transform="translate(${N(x)} ${N(y)}) scale(${s})">`); f(); put(() => '</g>'); };
  return { fill, line, at, out };
}
const box = (x, y, w, h) => `M${N(x)} ${N(y)}h${N(w)}v${N(h)}h${N(-w)}Z`;
const dot = (x, y, r, ry = r) => `M${N(x - r)} ${N(y)}a${r} ${ry} 0 1 0 ${N(2 * r)} 0a${r} ${ry} 0 1 0 ${N(-2 * r)} 0Z`;
/* Characters, 60 by 60, centred on 0 0. */
function face(p, y = 0, gap = 9, white = true) {
  for (const x of [-gap, gap]) { if (white) p.fill(dot(x, y, 5.6), ''); p.fill(dot(x + 1, y + .5, white ? 2.8 : 2.4), NAVY); }
  p.line(`M-5 ${y + 9}q5 5 10 0`, NAVY, 2.6);
}
const DRAW = {
  service(p) { p.fill(box(-25, -19, 50, 42), 'b'); p.fill(box(-25, -28, 50, 9), NAVY); p.fill(dot(-19, -23.5, 2), ''); p.fill(dot(-12, -23.5, 2), 'y'); face(p, -4); },
  database(p) { p.fill('M-24 -20V20C-24 30 24 30 24 20V-20Z', 'b'); p.fill(dot(0, -20, 24, 8.5), ''); p.line(dot(0, -20, 24, 8.5), NAVY, 2.6); p.line('M-24 13c0 10 48 10 48 0', NAVY, 2.6); face(p, -1); },
  queue(p) { p.fill(box(-29, -18, 25, 26), 'p'); p.fill(box(3, -18, 25, 26), 'b'); p.fill(box(-20, -18, 7, 8), 'y'); p.fill(box(12, -18, 7, 8), 'y'); for (const x of [-16.5, 15.5]) { p.fill(dot(x - 4, -2, 1.9), NAVY); p.fill(dot(x + 4, -2, 1.9), NAVY); } p.fill(box(-30, 8, 60, 14), NAVY); for (const x of [-21, -7, 7, 21]) p.fill(dot(x, 15, 3.6), ''); },
  cache(p) { p.fill(box(-24, -24, 48, 48), 'p'); p.line(box(-24, -24, 48, 48), NAVY, 2.6); p.fill('M5 -19L-13 4H-2L-6 19L13 -5H2Z', 'y'); p.line('M5 -19L-13 4H-2L-6 19L13 -5H2Z', NAVY, 2); },
  message(p) { p.fill(box(-28, -18, 56, 38), 'b'); p.fill('M-28 -18L0 6L28 -18Z', 'p'); p.line('M-28 -18L0 6L28 -18', NAVY, 2.8); p.fill(dot(-8, 11, 2.2), ''); p.fill(dot(8, 11, 2.2), ''); },
  person(p) { p.fill('M-26 28C-26 10 26 10 26 28Z', 'b'); p.fill(dot(0, -6, 18), 'p'); p.fill('M-19 -8C-20 -34 20 -34 19 -8C12 -8 8 -15 4 -17C-2 -11 -10 -8 -19 -8Z', NAVY); face(p, -2, 7, false); },
  bank(p) { p.fill('M-29 -9L0 -28L29 -9Z', 'b'); p.fill(dot(0, -15, 4), 'y'); p.fill(box(-25, -9, 50, 29), 'p'); for (const x of [-20, -4, 12]) p.fill(box(x, -5, 8, 22), ''); p.fill(box(-29, 19, 58, 7), NAVY); },
  web(p) { p.fill(box(-28, -22, 56, 44), ''); p.fill(box(-28, -22, 56, 11), 'p'); for (const x of [-22, -15, -8]) p.fill(dot(x, -16.5, 2), ''); p.line(box(-28, -22, 56, 44), NAVY, 2.6); face(p, 1, 8, false); },
  cloud(p) { p.fill('M-18 20C-34 20 -34 0 -19 -1C-19 -22 8 -26 13 -9C32 -13 36 20 18 20Z', 'b'); face(p, 1, 8); },
  worker(p) { let d = ''; for (let i = 0; i < 32; i++) { const r = i % 4 < 2 ? 28 : 21.5, a = (i - .5) / 32 * Math.PI * 2; d += `${i ? 'L' : 'M'}${N(r * Math.cos(a))} ${N(r * Math.sin(a))}`; } p.fill(d + 'Z', 'b'); face(p, -3, 8); },
  time(p) { p.fill(dot(0, 0, 26), 'p'); p.fill(dot(0, 0, 19), ''); p.line('M0 -13V0L9 7', NAVY, 4); p.fill(dot(0, 0, 3), NAVY); },
  ok(p) { p.fill(dot(0, 0, 26), 'b'); p.line('M-12 0L-3 9L13 -9', '', 7); },
  stop(p) { p.fill('M-11 -26H11L26 -11V11L11 26H-11L-26 11V-11Z', 'p'); p.line('M-9 -9L9 9M9 -9L-9 9', '', 7); },
};

/* ---------- places ---------- */
/** Layers from the direction of the arrows. An arrow that goes back is kept aside and drawn around the outside. */
function layers({ nodes, edges }) {
  const out = new Map(nodes.map(n => [n, []])), seen = new Map(), back = new Set(), rank = new Map(nodes.map(n => [n, 0]));
  edges.forEach(e => out.get(e.a).push(e));
  const visit = n => { seen.set(n, 1); for (const e of out.get(n)) { if (seen.get(e.b) === 1) back.add(e); else if (!seen.has(e.b)) visit(e.b); } seen.set(n, 2); };
  const start = nodes.filter(n => !edges.some(e => e.b === n && e.a !== n)); [...start, ...nodes].forEach(n => seen.has(n) || visit(n));
  const fwd = edges.filter(e => !back.has(e)); for (let i = 0; i < nodes.length; i++) for (const e of fwd) rank.set(e.b, Math.max(rank.get(e.b), rank.get(e.a) + 1));
  const L = Array.from({ length: Math.max(...rank.values()) + 1 }, () => []), cell = new Map();
  for (const n of nodes) { const c = { n, r: rank.get(n), up: [], down: [], rail: false }; cell.set(n, c); L[c.r].push(c); }
  const segs = [];
  for (const e of fwd) { let a = cell.get(e.a); const end = cell.get(e.b), path = []; for (let r = a.r + 1; r <= end.r; r++) { const c = r === end.r ? end : { r, up: [], down: [], pass: true }; if (c.pass) L[r].push(c); const s = { a, b: c, e, r: r - 1 }; a.down.push(s); c.up.push(s); path.push(s); segs.push(s); a = c; } e.path = path; }
  const loops = [...back].map(e => { const a = cell.get(e.a), b = cell.get(e.b); a.rail = b.rail = true; return { e, a, b }; });
  /* Neighbours pull each other into line, which removes most crossings. */
  const sort = (row, side) => { const key = new Map(row.map((c, i) => { const s = c[side]; return [c, s.length ? s.reduce((t, x) => { const o = side === 'up' ? x.a : x.b; return t + L[o.r].indexOf(o) / Math.max(1, L[o.r].length - 1 || 1); }, 0) / s.length : i / Math.max(1, row.length - 1)]; })); row.sort((a, b) => key.get(a) - key.get(b)); };
  for (let k = 0; k < 4; k++) { for (let r = 1; r < L.length; r++) sort(L[r], 'up'); if (k < 3) for (let r = L.length - 2; r >= 0; r--) sort(L[r], 'down'); }
  for (const row of L) row.sort((a, b) => !!a.rail - !!b.rail);
  return { L, segs, loops, side: Math.max(...L.map(r => r.filter(c => !c.pass).length)) };
}

/** Fits the words of one card, and says whether a word had to be broken. */
function measure(c, cw, flat, F, LH) {
  const inner = flat ? cw - 14 - 60 - 12 - 12 : cw - 16; let fs = F.name; while (fs > 12.5 && Math.max(...c.n.name.split(/\s+/).map(w => wide(w, fs, true))) > inner) fs -= .5;
  c.fs = fs; c.name = wrap(c.n.name, fs, true, inner); c.note = wrap(c.n.note, F.small, false, inner);
  c.text = c.name.length * LH.name + (c.note.length ? 3 + c.note.length * LH.small : 0); c.w = cw; c.h = flat ? Math.max(60, c.text) + 22 : 12 + 60 + 6 + c.text + 12;
  return c.name.some(l => l.endsWith('-') && !c.n.name.includes(l));
}
/** A plain chain of steps, laid out in rows like the panels of a comic. */
function comic(g, W) {
  const cells = g.L.map(r => r[0]), n = cells.length, per = n === 4 ? 2 : 3, F = { name: 16, small: 14 }, LH = { name: 20, small: 18.9 }, AR = 13, pad = 30, labelled = g.segs.some(s => s.e.label), G = labelled ? 112 : 60;
  const cw = Math.floor((W - 2 * pad - G * (per - 1)) / per), flat = cw >= 190; let tight = false; for (const c of cells) tight = measure(c, cw, flat, F, LH) || tight;
  const h = Math.max(...cells.map(c => c.h)), labels = [], arrows = []; let y = pad, H = 0;
  cells.forEach((c, i) => {
    c.h = h; const k = i % per; c.cx = pad + k * (cw + G) + cw / 2; c.cy = y + h / 2; H = y + h + pad; const s = c.down[0]; if (!s) return;
    if (k < per - 1) { const x0 = c.cx + cw / 2, lines = wrap(s.e.label, F.small, false, G - 14 - AR), lh = lines.length * LH.small; arrows.push({ pts: [[x0, c.cy], [x0 + G, c.cy]], later: s.e.later }); if (lines.length) labels.push({ x: x0 + (G - AR) / 2, y: c.cy - 9 - lh / 2, w: widest(lines, F.small), h: lh, lines }); return; }
    const lines = wrap(s.e.label, F.small, false, 260), lh = lines.length * LH.small, mid = y + h + Math.max(26, 12 + lh / 2), next = mid + Math.max(34, 14 + lh / 2 + AR), x1 = pad + cw / 2;
    arrows.push({ pts: [[c.cx, y + h], [c.cx, mid], [x1, mid], [x1, next]], later: s.e.later }); if (lines.length) labels.push({ x: (c.cx + x1) / 2, y: mid, w: widest(lines, F.small), h: lh, lines, on: true }); y = next;
  });
  return { W, H: Math.ceil(H), cells, labels, arrows, flat, F, LH, AR, tight, hit: false };
}
/** down: true reads top to bottom, false reads left to right. x and y below are across and along the reading direction. */
function place(g, W, down, narrow) {
  const { L, segs, loops, side } = g, F = { name: narrow && side > 2 ? 13 : narrow ? 15 : 16, small: narrow ? 13 : 14 }, LH = { name: F.name * 1.25, small: F.small * 1.35 };
  const pad = narrow ? 16 : 30, gapAcross = narrow ? 12 : 26, PASS = 22;
  const labelled = segs.some(s => s.e.label), railText = 84;
  const railW = down && loops.length ? 18 + loops.length * 16 + (loops.some(l => l.e.label) ? railText / 2 + 8 : 0) : 0;
  const G = labelled ? 112 : 54;
  for (const e of new Set(segs.map(s => s.e))) if (e.label && e.path.length > 1 && e.path[e.path.length - 1].b.up.length > 1) { const c = e.path[e.path.length - 2].b; c.tag = wrap(e.label, F.small, false, narrow ? 62 : 110); c.w = Math.ceil(widest(c.tag, F.small)) + 10; }
  for (const c of L.flat()) if (c.pass) c.w ||= PASS;
  let cw = down ? Math.min(narrow ? 236 : 290, ...L.map(r => { const n = r.filter(c => !c.pass).length; return n ? (W - 2 * pad - railW - gapAcross * (r.length - 1) - r.reduce((t, c) => t + (c.pass ? c.w : 0), 0)) / n : 999; })) : (W - 2 * pad - G * (L.length - 1)) / L.length;
  cw = Math.floor(cw); const flat = down && cw >= 190;
  let tight = false;
  for (const row of L) for (const c of row) { if (c.pass) c.h = PASS; else tight = measure(c, cw, flat, F, LH) || tight; }
  for (const row of L) { const h = Math.max(...row.filter(c => !c.pass).map(c => c.h), PASS); row.forEach(c => { if (!c.pass) c.h = h; }); row.h = h; }
  if (!down) { const h = Math.max(...L.map(r => r.h)); for (const row of L) { row.h = h; row.forEach(c => { if (!c.pass) c.h = h; }); } }
  const across = c => down ? c.w : c.h, gapA = down ? gapAcross : 28;
  /* across: start centred, then move towards the neighbours without touching */
  const spread = (row, want) => { const x = row.map(want), half = row.map(c => across(c) / 2); for (let k = 0; k < 40; k++) for (let i = 1; i < row.length; i++) { const d = half[i - 1] + half[i] + gapA - (x[i] - x[i - 1]); if (d > .01) { x[i - 1] -= d / 2; x[i] += d / 2; } } row.forEach((c, i) => { c.x = x[i]; }); };
  for (const row of L) spread(row, () => 0);
  const pull = (row, s) => spread(row, c => { const l = c[s]; return l.length ? l.reduce((t, q) => t + (s === 'up' ? q.a : q.b).x, 0) / l.length : c.x; });
  for (let k = 0; k < 6; k++) { for (let r = 1; r < L.length; r++) pull(L[r], 'up'); for (let r = L.length - 2; r >= 0; r--) pull(L[r], 'down'); }
  const all = L.flat(), lo = () => Math.min(...all.map(c => c.x - across(c) / 2)), hi = () => Math.max(...all.map(c => c.x + across(c) / 2));
  if (down && hi() - lo() > W - 2 * pad - railW + 1) for (const row of L) { spread(row, () => 0); const z = row.length - 1, mid = (row[0].x - across(row[0]) / 2 + row[z].x + across(row[z]) / 2) / 2; row.forEach(c => { c.x -= mid; }); }
  for (const s of segs) if (Math.abs(s.a.x - s.b.x) < 5 && s.b.pass) s.b.x = s.a.x;
  const shift = down ? pad + (W - 2 * pad - railW - (hi() - lo())) / 2 - lo() : pad - lo(); all.forEach(c => { c.x += shift; });

  /* labels sit on the part of an arrow that belongs to it alone */
  for (const e of new Set(segs.map(s => s.e))) if (e.label && !(e.path.length > 1 && e.path[e.path.length - 2].b.tag)) { const first = e.path[0], last = e.path[e.path.length - 1], end = last.b.up.length === 1 || first.a.down.length > 1; const s = end ? last : first; s.label = end ? 'end' : 'start'; }
  let y = pad; const labels = [], arrows = [], AR = 13;
  L.forEach((row, r) => {
    row.y0 = y; row.forEach(c => { c.y = y + (down ? row.h : cw) / 2; }); const y1 = y + (down ? row.h : cw); row.y1 = y1; if (r === L.length - 1) { y = y1; return; }
    const here = segs.filter(s => s.r === r), bus = new Map(), key = s => here.filter(q => q.a === s.a).length > 1 ? s.a : s.b;
    for (const s of here) if (Math.abs(s.a.x - s.b.x) > 1) { const k = key(s); if (!bus.has(k)) bus.set(k, []); bus.get(k).push(s); }
    const tracks = [], order = [], left = [...bus.values()], same = (p, q) => Math.abs(p - q) < 6;
    /* A line leaving a card turns before a line arriving under that card, so two arrows never share a stretch. */
    while (left.length) { const i = left.findIndex(l => !left.some(o => o !== l && o.some(s => l.some(q => same(s.a.x, q.b.x) && !same(q.a.x, q.b.x) && s.a !== q.a)))); order.push(...left.splice(Math.max(0, i), 1)); }
    for (const l of order) { const a = Math.min(...l.flatMap(s => [s.a.x, s.b.x])), b = Math.max(...l.flatMap(s => [s.a.x, s.b.x])); const from = 1 + Math.max(-1, ...order.slice(0, order.indexOf(l)).filter(o => o.some(s => l.some(q => same(s.a.x, q.b.x)))).map(o => o[0].t)); let t = tracks.findIndex((q, k) => k >= from && q.every(([p, z]) => b < p - 6 || a > z + 6)); if (t < 0) t = tracks.push([]) - 1; tracks[t].push([a, b]); l.forEach(s => { s.t = t; }); }
    const n = tracks.length, room = down ? s => Math.min(narrow ? 150 : 200, s.a.down.length > 1 || s.b.up.length > 1 ? cw : 200) : () => G - 14 - AR - (n ? n * 12 + 6 : 0);
    for (const s of here) if (s.label) { s.lines = wrap(s.e.label, F.small, false, room(s)); if (s.lines.some(l => l.endsWith('-'))) tight = true; }
    const H = k => Math.max(0, ...here.filter(s => s.label === k).map(s => s.lines.length * LH.small + 12)), Hs = H('start'), He = H('end');
    const gap = down ? Math.max(narrow ? 40 : 46, 14 + Hs + n * 14 + (n && He ? 4 : 0) + He + AR + 14) : G, y2 = y1 + gap;
    for (const s of here) {
      const mid = down ? y1 + 14 + Hs + (s.t || 0) * 14 : Hs ? y2 - AR - 12 - (n - 1 - (s.t || 0)) * 12 : y1 + 14 + (s.t || 0) * 12; s.mid = mid; s.y1 = y1; s.y2 = y2;
      if (s.label) { const w = widest(s.lines, F.small), h = s.lines.length * LH.small; const straight = Math.abs(s.a.x - s.b.x) <= 1;
        if (down) { const c = s.label === 'end' ? (straight ? (y1 + (n ? 14 + Hs + (n - 1) * 14 : 0) + y2 - AR) / 2 : (mid + y2 - AR) / 2) : (straight ? (y1 + y2 - AR) / 2 : (y1 + mid) / 2); labels.push({ x: s.label === 'end' ? s.b.x : s.a.x, y: c, w, h, lines: s.lines, on: true }); }
        else { const a = s.label === 'end' ? (straight ? y1 : mid) : y1, b = s.label === 'end' ? y2 - AR : (straight ? y2 - AR : mid); labels.push({ x: (a + b) / 2, y: (s.label === 'end' ? s.b.x : s.a.x) - 9 - h / 2, w, h, lines: s.lines }); } }
    }
    y = y2;
  });
  for (const row of L) for (const c of row) if (c.tag) labels.push({ x: c.x, y: c.y, w: c.w - 10, h: c.tag.length * LH.small, lines: c.tag, on: true });
  /* one line per arrow, through every layer it crosses */
  const P = (x, q) => down ? [x, q] : [q, x];
  for (const e of new Set(segs.map(s => s.e))) {
    const pts = [P(e.path[0].a.x, e.path[0].y1)]; for (const s of e.path) { if (Math.abs(s.a.x - s.b.x) > .5) pts.push(P(s.a.x, s.mid), P(s.b.x, s.mid)); pts.push(P(s.b.x, s.b.pass ? s.y2 + (down ? L[s.b.r].h : cw) : s.y2)); }
    arrows.push({ pts, later: e.later });
  }
  let width = down ? W : y + pad, height = down ? y + pad : hi() + pad;
  loops.sort((a, b) => Math.abs(a.a.r - a.b.r) - Math.abs(b.a.r - b.b.r)).forEach((l, i) => {
    const at = hi() + 20 + i * 16, lines = wrap(l.e.label, F.small, false, down ? railText : 170), w = widest(lines, F.small), h = lines.length * LH.small, off = down ? Math.min(14, l.a.h / 4) : 16;
    const a = down ? [l.a.x + cw / 2, l.a.y + off] : [l.a.y - off, l.a.x + l.a.h / 2], b = down ? [l.b.x + cw / 2, l.b.y - (l.a === l.b ? off : 0)] : [l.b.y + (l.a === l.b ? off : 0), l.b.x + l.b.h / 2], rail = at + (down && lines.length ? w / 2 - 8 : 0);
    const sy = down ? a[1] : a[0], ey = down ? b[1] : b[0], pts = down ? [a, [rail, a[1]], [rail, b[1]], b] : [a, [a[0], rail], [b[0], rail], b]; arrows.push({ pts, later: l.e.later });
    if (lines.length) labels.push(down ? { x: rail, y: (sy + ey) / 2, w, h, lines, on: true } : { x: (sy + ey) / 2, y: rail, w, h, lines, on: true });
    if (!down) height = Math.max(height, rail + (lines.length ? h / 2 : 0) + pad);
  });
  const hit = labels.some((a, i) => labels.some((b, k) => k > i && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2)) || labels.some(l => l.x - l.w / 2 < 4 || l.x + l.w / 2 > width - 4);
  return { W: width, H: Math.ceil(height), cells: all.filter(c => !c.pass).map(c => ({ ...c, cx: down ? c.x : c.y, cy: down ? c.y : c.x })), labels, arrows, flat, F, LH, AR, tight, hit, cw };
}

/* ---------- drawing ---------- */
function paint(v, cls) {
  const p = press(), t = []; p.fill(box(0, 0, v.W, v.H), GROUND);
  for (const a of v.arrows) {
    const q = a.pts.filter((c, i, l) => !i || Math.hypot(c[0] - l[i - 1][0], c[1] - l[i - 1][1]) > .5), [x, y] = q[q.length - 1], [px, py] = q[q.length - 2], d = Math.hypot(x - px, y - py), ux = (x - px) / d, uy = (y - py) / d, tip = [x - ux * 3, y - uy * 3], base = [tip[0] - ux * v.AR, tip[1] - uy * v.AR];
    p.line('M' + [...q.slice(0, -1), [base[0] + ux * 2, base[1] + uy * 2]].map(c => c.map(N).join(' ')).join('L'), NAVY, 3.5, a.later ? '7 5' : '');
    p.fill(`M${N(tip[0])} ${N(tip[1])}L${N(base[0] - uy * 7.5)} ${N(base[1] + ux * 7.5)}L${N(base[0] + uy * 7.5)} ${N(base[1] - ux * 7.5)}Z`, NAVY);
  }
  const say = (lines, x, y, lh, fs, bold, anchor) => lines.forEach((l, i) => t.push(`<text x="${N(x)}" y="${N(y + lh * (i + .5) + fs * .36)}" font-size="${fs}"${bold ? ' font-weight="600"' : ''}${anchor ? ' text-anchor="middle"' : ''}>${esc(l)}</text>`));
  for (const l of v.labels) { if (l.on) p.fill(box(l.x - l.w / 2 - 8, l.y - l.h / 2 - 2, l.w + 16, l.h + 4), GROUND); say(l.lines, l.x, l.y - l.h / 2, v.LH.small, v.F.small, false, true); }
  for (const c of v.cells) {
    const x = c.cx - c.w / 2, y = c.cy - c.h / 2; p.fill(box(x + 5, y + 5, c.w, c.h), 'p'); p.fill(box(x, y, c.w, c.h), ''); p.line(box(x, y, c.w, c.h), NAVY, 2.6);
    if (v.flat) { p.at(x + 14 + 30, c.cy, 1, () => DRAW[c.n.kind](p)); const tx = x + 14 + 60 + 12, ty = c.cy - c.text / 2; say(c.name, tx, ty, v.LH.name, c.fs, true); say(c.note, tx, ty + c.name.length * v.LH.name + 3, v.LH.small, v.F.small); }
    else { const ty = y + 12 + 60 + 6; p.at(c.cx, y + 12 + 30, 1, () => DRAW[c.n.kind](p)); say(c.name, c.cx, ty, v.LH.name, c.fs, true, true); say(c.note, c.cx, ty + c.name.length * v.LH.name + 3, v.LH.small, v.F.small, false, true); }
  }
  const box4 = `viewBox="0 0 ${N(v.W)} ${v.H}"`;
  return `<div class="art dia ${cls}" style="--ar:${N(v.W)}/${v.H}" aria-hidden="true"><svg ${box4}><g class="press">${PLATES.map((k, i) => `<g class="pl pl${i}">${p.out[k]}</g>`).join('')}</g></svg><svg class="dia-text" ${box4}>${t.join('')}</svg></div>`;
}

export function drawDiagram(d, { vi = false, issue }) {
  if (!d.edges.length || d.nodes.length > MAX.nodes) return '';
  const g = () => layers(d), a = g();
  if (a.side > MAX.side) { issue('error', d.line, `Có ${a.side} khối đứng cạnh nhau, tối đa ${MAX.side} để vừa điện thoại. Gộp bớt hoặc tách thành hai sơ đồ.`); return ''; }
  const labelled = d.edges.some(e => e.label), across = a.side < 3 && a.L.length > 1 && a.L.length <= (labelled ? 3 : 4) && !(a.L.length === 2 && a.side > 1) && !a.segs.some(s => s.b.pass);
  const chain = !across && a.L.length > 3 && !a.loops.length && a.L.every(r => r.length === 1);
  const big = chain ? comic(a, 680) : place(a, 680, !across, false), small = place(g(), 340, true, true);
  if (small.cw < 84) { issue('error', d.line, 'Quá nhiều khối và mũi tên đi cạnh nhau, chữ sẽ không đọc được trên điện thoại. Tách thành hai sơ đồ.'); return ''; }
  if (big.tight || small.tight) issue('tip', d.line, 'Có từ quá dài nên bị ngắt trong sơ đồ. Rút gọn tên hoặc chữ trên mũi tên.');
  if (big.hit || small.hit) issue('tip', d.line, 'Chữ trên mũi tên đang sát nhau. Rút gọn hoặc bỏ bớt.');
  const said = d.edges.map(e => `<li>${esc(e.a.name)} ${vi ? 'tới' : 'to'} ${esc(e.b.name)}${e.label ? `: ${esc(e.label)}` : ''}${e.later ? (vi ? ' (sau đó)' : ' (later)') : ''}</li>`).join('');
  const notes = d.nodes.filter(n => n.note).map(n => `<li>${esc(n.name)}: ${esc(n.note)}</li>`).join('');
  return `${paint(big, 'dia-big')}${paint(small, 'dia-small')}<ul class="vh">${said}${notes}</ul>`;
}
