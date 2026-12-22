// Files kept in memory. online.mjs fills them from GitHub and sends the changed ones back.
export const files = new Map();   // path -> text, bytes, or null when it is known to exist but has not been read
const enc = new TextEncoder();
class Bytes extends Uint8Array {
  view() { return new DataView(this.buffer, this.byteOffset, this.byteLength); }
  readUInt32BE(i) { return this.view().getUint32(i); } readUInt32LE(i) { return this.view().getUint32(i, true); }
  readUInt16BE(i) { return this.view().getUint16(i); } readUInt16LE(i) { return this.view().getUint16(i, true); }
  readUIntLE(i, n) { let v = 0; while (n--) v = v * 256 + this[i + n]; return v; }
  toString(code, a = 0, b = this.length) { const part = Uint8Array.from(this.subarray(a, b)); return code === 'latin1' ? String.fromCharCode(...part) : new TextDecoder().decode(part); }
}
const need = f => { const v = files.get(f); if (v === undefined || v === null) throw new Error('Chưa tải được file ' + f); return v; };
export default {
  existsSync: f => files.has(f) || [...files.keys()].some(k => k.startsWith(f.replace(/\/?$/, '/'))),
  readFileSync(f, code) { const v = need(f); if (code) return typeof v === 'string' ? v : new TextDecoder().decode(v); return new Bytes(typeof v === 'string' ? enc.encode(v) : v); },
  readdirSync(d) { const at = d.replace(/\/?$/, '/'); return [...new Set([...files.keys()].filter(k => k.startsWith(at)).map(k => k.slice(at.length).split('/')[0]))]; },
  writeFileSync: (f, data) => { files.set(f, data); }, mkdirSync() {},
};
