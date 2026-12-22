/** /write/lib/site.mjs is two folders below the root, as writing/lib/site.mjs is on a computer. */
export const fileURLToPath = u => decodeURIComponent(new URL(u).pathname);
