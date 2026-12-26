/* The writing screen on the web. There is no server: articles live in a private GitHub repository, the site in a public one,
   and the owner's own access token opens both. The token goes to api.github.com and nowhere else. */
import { files } from './lib/node/fs.mjs';
import * as desk from './lib/desk.mjs';

const OWNER = 'Butis1221', SITE = 'butis1221.github.io', DESK = 'portfolio-writing', BRANCH = 'main';
const $ = s => document.querySelector(s), KEY = 'writing.key', KEPT = 'writing.kept.', { fail } = desk;
let shipped = 0, token = '', me = null, line = Promise.resolve(); const blobs = new Map(), urls = new Map(), shas = new Map(), past = new Set(), mine = new Set();

/* ---------- GitHub ---------- */
const why = (code, repo, text) => code === 401 ? 'Khoá không đúng hoặc đã hết hạn.' : code === 403 || code === 429 ? (/rate limit/i.test(text) ? 'GitHub đang giới hạn số lần gọi. Đợi vài phút rồi thử lại.' : `Khoá chưa có quyền ghi vào ${repo}. Quyền Contents cần là Read and write.`) : code === 404 ? `Khoá này chưa mở được ${repo}.` : `GitHub báo lỗi ${code}.`;
async function gh(method, repo, path, data) {
  let r; try { r = await fetch('https://api.github.com' + (repo ? `/repos/${OWNER}/${repo}/${path}`.replace(/\/$/, '') : path), { method, cache: 'no-store', headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }, body: data && JSON.stringify(data) }); }
  catch { throw fail(0, 'Mất kết nối mạng.'); }
  if (r.ok) return r.json(); throw fail(r.status, why(r.status, repo, await r.text()));
}
const to64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }, from64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
const text64 = t => to64(new TextEncoder().encode(t)), isText = f => /\.(md|txt|html|js)$/.test(f);
const by = () => ({ name: me.name || me.login, email: `${me.id}+${me.login}@users.noreply.github.com` });
const wait = ms => new Promise(ok => setTimeout(ok, ms));
/** One change at a time, so two saves never race for the same branch. */
const inLine = job => { const p = line.then(job, job); line = p.catch(() => {}); return p; };

/* ---------- files in memory ---------- */
const HERE = [['posts/', '/writing/posts/'], ['images/', '/assets/images/posts/']];
const local = f => { const m = HERE.find(([a]) => f.startsWith(a)); return m && m[1] + f.slice(m[0].length); }, remote = f => { const m = HERE.find(([, b]) => f.startsWith(b)); return m[0] + f.slice(m[1].length); };
const tree = async repo => (await gh('GET', repo, `git/trees/${BRANCH}?recursive=1`)).tree.filter(e => e.type === 'blob');
async function blob(repo, f, sha) { if (!blobs.has(sha)) { const b = from64((await gh('GET', repo, `git/blobs/${sha}`)).content); blobs.set(sha, isText(f) ? new TextDecoder().decode(b) : b); } return blobs.get(sha); }
async function each(list, job) { const todo = [...list]; await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) await job(todo.shift()); })); }
/** Articles and pictures from the private repository. GitHub can answer with a slightly old list right after a save, so versions already replaced here are skipped. */
async function syncDesk() {
  const list = (await tree(DESK)).map(e => ({ ...e, at: local(e.path) })).filter(e => e.at), seen = new Set(list.map(e => e.at));
  await each(list.filter(e => shas.get(e.at) !== e.sha && !past.has(e.at + e.sha)), async e => { const v = await blob(DESK, e.path, e.sha); files.set(e.at, v); shas.set(e.at, e.sha); });
  for (const f of [...shas.keys()]) if (!seen.has(f) && !mine.has(f)) { shas.delete(f); files.delete(f); }
}
async function syncSite(everything) {
  const list = await tree(SITE), read = f => f === 'blog.html' || (everything && /^(index\.html|assets\/js\/search-index\.js|articles\/[^/]+\.html)$/.test(f));
  for (const e of list) if (!files.has('/' + e.path)) files.set('/' + e.path, null);
  if (everything) for (const f of [...files.keys()]) if (/^\/articles\/[^/]+\.html$/.test(f) && !list.some(e => '/' + e.path === f)) files.delete(f);   // left from an update that did not go through
  await each(list.filter(e => read(e.path)), async e => { files.set('/' + e.path, await blob(SITE, e.path, e.sha)); }); return new Map(list.map(e => [e.path, e.sha]));
}
const placed = (f, sha, data) => { const old = shas.get(f); if (old && old !== sha) past.add(f + old); past.delete(f + sha); shas.set(f, sha); files.set(f, data); blobs.set(sha, data); };
const shaNow = async f => (await gh('GET', DESK, `contents/${remote(f)}?ref=${BRANCH}`)).sha;
/** Saves one file. base: the version it was written on, so work from another computer is never overwritten in silence. */
function put(f, data, base, note) {
  return inLine(async () => {
    for (let n = 0; ; n++) {
      try { const r = await gh('PUT', DESK, `contents/${remote(f)}`, { message: note, branch: BRANCH, sha: base, content: typeof data === 'string' ? text64(data) : to64(data), author: by(), committer: by() }); placed(f, r.content.sha, data); return r.content.sha; }
      catch (e) {
        if (e.code !== 409 && e.code !== 422) throw e;
        const now = await shaNow(f).catch(x => { if (x.code === 404) return undefined; throw x; });
        if (now !== base && !(now && past.has(f + now))) throw fail(409, base ? 'Bài đã được sửa ở nơi khác.' : 'Đã có file với tên này.');
        if (n > 3) throw fail(503, 'GitHub đang bận. Hãy thử lại sau ít phút.'); await wait(400 * (n + 1));
      }
    }
  });
}

/* ---------- publish: every changed page goes up in one step ---------- */
async function publish(again) {
  await Promise.all([syncDesk(), gh('GET', SITE, `git/ref/heads/${BRANCH}`)]).then(async ([, ref]) => { publish.on = ref.object.sha; });
  const on = publish.on, there = await syncSite(true), r = desk.publish(); if (!r.ok) return r;
  const out = [...r.changed, ...r.removed], pages = [...files].filter(([f, v]) => typeof v === 'string' && /^\/(index|blog|articles\/[^/]+)\.html$/.test(f)).map(([, v]) => v).join('\n');
  const pics = [...shas].filter(([f, sha]) => f.startsWith('/assets/images/posts/') && there.get(f.slice(1)) !== sha && pages.includes('assets/images/posts/' + encodeURIComponent(f.split('/').pop())));
  if (!out.length && !pics.length) return r;
  const list = out.map(f => ({ path: f, mode: '100644', type: 'blob', content: files.get('/' + f) }));
  for (const [f] of pics) list.push({ path: f.slice(1), mode: '100644', type: 'blob', sha: (await gh('POST', SITE, 'git/blobs', { encoding: 'base64', content: to64(typeof files.get(f) === 'string' ? new TextEncoder().encode(files.get(f)) : files.get(f)) })).sha });
  const base = (await gh('GET', SITE, `git/commits/${on}`)).tree.sha, next = await gh('POST', SITE, 'git/trees', { base_tree: base, tree: list });
  const c = await gh('POST', SITE, 'git/commits', { message: 'Update articles', tree: next.sha, parents: [on], author: by(), committer: by() });
  try { await gh('PATCH', SITE, `git/refs/heads/${BRANCH}`, { sha: c.sha, force: false }); }
  catch (e) { if ((e.code === 422 || e.code === 409) && !again) return publish(true); throw e; }
  shipped = Date.now(); if (pics.length && !r.changed.length) r.changed.push(...pics.map(([f]) => f)); return r;
}

/** GitHub needs about a minute to put new pages online. True as soon as readers get this version of the page. */
async function arrived(f, every = 5000) {
  const want = files.get('/' + f); for (let n = 0; n < 48; n++) { try { const r = await fetch(`/${f}?t=${Date.now()}`, { cache: 'no-store' }); if (r.ok && await r.text() === want) return true; } catch { /* offline for a moment */ } await wait(every); } return false;
}

/* ---------- what the writing screen asks for ---------- */
const keep = (slug, data) => { try { if (!data) localStorage.removeItem(KEPT + slug); else localStorage.setItem(KEPT + slug, JSON.stringify(data)); } catch { /* storage is full or off: the save to GitHub still runs */ } }, kept = slug => { try { return JSON.parse(localStorage.getItem(KEPT + slug)); } catch { return null; } };
const link = (id, data, type) => { if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([data], { type }))); return urls.get(id); };
const KIND = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const picUrl = n => { if (!n) return ''; if (!/\./.test(n)) { try { return link('d:' + n, desk.drawing(n), KIND.svg); } catch { return ''; } } const f = '/assets/images/posts/' + n, v = files.get(f); return v ? link(shas.get(f) || f, v, KIND[n.split('.').pop().toLowerCase()]) : ''; };
const api = {
  'GET posts': async () => { if (api.ready) await Promise.all([syncDesk(), Date.now() - shipped > 90000 && syncSite(true)]); api.ready = true;   /* GitHub's list can lag right after an update made here */ return desk.lists(); },
  'GET post': async q => {
    const slug = q.get('slug'), f = desk.file(slug); if (api.opened && !kept(slug)) await syncDesk().catch(e => { if (e.code) throw e; }); api.opened = true;
    const p = { ...desk.read(slug), stamp: shas.get(f) }, k = kept(slug); if (!k) return p;
    if (desk.compose(k) === desk.compose(p)) { localStorage.removeItem(KEPT + slug); return p; } return { ...p, ...k, slug, restored: true };
  },
  'GET stamp': async q => { const f = desk.file(q.get('slug')), now = await shaNow(f); return { stamp: past.has(f + now) ? shas.get(f) : now }; },
  'POST render': async (_, d) => { const r = desk.render(d); r.html = r.html.replace(/\.\.\/assets\/images\/posts\/([^"]+)/g, (m, n) => picUrl(decodeURIComponent(n)) || m); return r; },
  'POST save': async (_, d) => {
    const f = desk.file(d.slug), text = desk.compose(d); keep(d.slug, { meta: d.meta, body: d.body, stamp: d.stamp });
    const stamp = files.get(f) === text && shas.get(f) === d.stamp ? d.stamp : await put(f, text, d.force ? await shaNow(f) : d.stamp, `Save ${d.slug}`);
    const k = kept(d.slug); if (k && desk.compose(k) === text) localStorage.removeItem(KEPT + d.slug); return { stamp };
  },
  'POST new': async (_, d) => { await syncDesk(); const n = desk.fresh(d.title, d.kind); mine.add(n.file); try { await put(n.file, n.text, undefined, `New ${n.slug}`); } catch (e) { mine.delete(n.file); throw e; } return { slug: n.slug }; },
  'POST category': async (_, d) => { await syncDesk(); const c = desk.category(d.name); await put(c.file, c.text, shas.get(c.file), `Add category ${c.name}`); return { name: c.name }; },
  /* The file leaves the list, and stays in the history of the private repository. */
  'POST remove': async (_, d) => {
    const f = desk.removable(d.slug); await inLine(async () => gh('DELETE', DESK, `contents/${remote(f)}`, { message: `Remove ${d.slug}`, sha: await shaNow(f), branch: BRANCH, author: by(), committer: by() }));
    past.add(f + shas.get(f)); shas.delete(f); files.delete(f); mine.delete(f); keep(d.slug, null); return {};
  },
  'POST build': () => inLine(() => publish()),
  'POST image': async (q, file) => { desk.imageName(q.get('name')); if (file.size > 10 * 1024 * 1024) throw fail(413, 'File quá lớn, tối đa 10 MB.'); const name = desk.imageName(q.get('name')), f = desk.IMAGES + '/' + name; mine.add(f); await put(f, new Uint8Array(await file.arrayBuffer()), undefined, `Add ${name}`); return { name }; },
};
const call = (method, path, data) => { const u = new URL(path, 'https://x/'); return Promise.resolve().then(() => api[`${method} ${u.pathname.slice(1)}`](u.searchParams, data)).catch(e => { if (!e.code && e.code !== 0) console.error(e); throw e.code || e.code === 0 ? e : new Error('Có lỗi: ' + e.message); }); };

/* ---------- the lock ---------- */
const box = () => { try { return localStorage.getItem(KEY) ? localStorage : sessionStorage; } catch { return sessionStorage; } };
const say = t => { $('#gate-say').textContent = t; };
async function unlock(key, stay) {
  token = key; const b = $('#gate-go'); b.disabled = true; $('#gate-err').textContent = ''; say('Đang mở…');
  try {
    me = await gh('GET', '', '/user'); if (me.login.toLowerCase() !== OWNER.toLowerCase()) throw fail(403, `Khoá này thuộc tài khoản ${me.login}. Trang chỉ mở bằng khoá của ${OWNER}.`);
    const covers = await (await fetch('covers.json')).json(); for (const [f, svg] of Object.entries(covers)) files.set('/writing/covers/' + f, svg);
    say('Đang tải bài viết…'); await syncDesk(); await syncSite(true);
    if (stay !== undefined) { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); (stay ? localStorage : sessionStorage).setItem(KEY, key); }
  } catch (e) { token = ''; if (e.code === 401) box().removeItem(KEY); $('#gate-err').textContent = e.message; say(''); b.disabled = false; document.body.classList.remove('opening'); $('#key').focus(); return; }
  window.WRITING = { call, picUrl, keep, arrived, pause: 3000, poll: 30000, lock }; $('#gate').remove(); document.querySelectorAll('.top, main').forEach(n => { n.hidden = false; });
  document.body.classList.remove('opening', 'locked'); for (const f of ['paste.js', 'code.js', 'app.js']) { const s = document.createElement('script'); s.async = false; s.src = f; document.body.append(s); }
}
function lock() { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); location.reload(); }
$('#gate form').addEventListener('submit', e => { e.preventDefault(); const k = $('#key').value.trim(); if (!k) { $('#gate-err').textContent = 'Hãy dán khoá vào ô này.'; $('#key').focus(); return; } unlock(k, $('#stay').checked); });
const had = box().getItem(KEY); if (had) unlock(had); else document.body.classList.remove('opening');
