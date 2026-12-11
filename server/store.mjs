// Tiny persistent cache: in-memory map mirrored to JSON files under server/.data
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '.data');
fs.mkdirSync(path.join(DIR, 'ticks'), { recursive: true });

const mem = new Map();
const file = (key) => path.join(DIR, `${key.replace(/[^a-z0-9.-]/gi, '_')}.json`);

export function cacheGet(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const v = JSON.parse(fs.readFileSync(file(key), 'utf8'));
    mem.set(key, v);
    return v;
  } catch {
    return null;
  }
}

export function cacheSet(key, value) {
  mem.set(key, value);
  fs.writeFile(file(key), JSON.stringify(value), () => {});
}

/** Union of all GMP ticks ever seen for an IPO, keyed by timestamp. */
export function mergeTicks(id, ticks) {
  const f = path.join(DIR, 'ticks', `${id}.json`);
  let old = [];
  try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* first time */ }
  const map = new Map(old.map((t) => [t.t, t.gmp]));
  for (const t of ticks) map.set(t.t, t.gmp);
  const merged = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([t, gmp]) => ({ t, gmp }));
  fs.writeFileSync(f, JSON.stringify(merged));
  return merged;
}
