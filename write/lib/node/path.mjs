// The few path functions the article code uses, for the browser.
const tidy = p => { const out = []; for (const s of p.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return (p[0] === '/' ? '/' : '') + out.join('/'); };
const join = (...a) => tidy(a.filter(Boolean).join('/')), basename = (p, ext) => { const b = p.split('/').pop(); return ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; };
export default { join, basename, sep: '/', dirname: p => tidy(p.replace(/\/[^/]*$/, '') || '/'), resolve: (...a) => a.reduce((x, y) => y[0] === '/' ? tidy(y) : join(x, y)) };
