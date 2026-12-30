import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heights, treePart } from '../src/scene/format.ts';
import type { TerrainMeta } from '../src/shared/types.ts';
import { STREDISKA, type Slug } from '../src/strediska/index.ts';

const bytes = (slug: Slug, f: string) => new Uint8Array(readFileSync(`public/data/${slug}/${f}`));
it('výšky se složí zpátky z odchylek, i záporných a větších než bajt', () => {
  const h = [100, 130, 90, 400, 0, 65, 7, 9000, 12], n = 3, at = (z: number, x: number) => (x < 0 || z < 0 ? 0 : h[z * n + x]!), b = new Uint8Array(18);
  for (let i = 0; i < 9; i++) { const z = (i / n) | 0, x = i % n, d = at(z, x) - at(z, x - 1) - at(z - 1, x) + at(z - 1, x - 1), v = d < 0 ? -2 * d - 1 : 2 * d; b[i] = v & 255; b[i + 9] = v >> 8; }
  expect([...heights(b, n)]).toEqual(h); expect(() => heights(b, 4)).toThrow('výšky');
});
it('stromy: pásy od severu, dlouhé rozestupy, výška a druh', () => {
  const b = new Uint8Array(256 + 3 * 2 + 5), size = 16384; b[0] = 2; b[127 * 2] = 1; // dva stromy v prvním pásu, jeden v posledním
  b.set([5, 6, 127, 20 << 1, 31 << 1 | 1, 7 << 1, /* 10 */ 10, /* +510 */ 255, 255, 0, /* 3 */ 3], 256);
  const t = treePart(b, size), row = [0, 1, 2].map(i => [t.x[i]! + size / 2, t.z[i]! + size / 2, t.h[i], t.leaf[i]]).sort((p, q) => p[1]! - q[1]!);
  expect(row).toEqual([[10.5, 5.5, 10, 0], [520.5, 6.5, 15.5, 1], [3.5, 16383.5, 3.5, 0]]);
});
describe.each(Object.keys(STREDISKA) as Slug[])('mapa %s', slug => {
  const meta = JSON.parse(readFileSync(`public/data/${slug}/teren.json`, 'utf8')) as TerrainMeta;
  it('výšky sedí s rozsahem v teren.json', () => {
    let lo = 1e9, hi = -1e9; for (const v of heights(bytes(slug, 'vysky.bin'), meta.n)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    expect(lo * .05).toBeLessThanOrEqual(1); /* hMax je zaokrouhlené nahoru na metr a výšky na 5 cm */ expect(hi * .05).toBeGreaterThan(meta.hMax - meta.hMin - 1.03); expect(hi * .05).toBeLessThanOrEqual(meta.hMax - meta.hMin);
  });
  it('tři díly stromů dají dohromady celý les', () => {
    const parts = [1, 2, 3].map(i => treePart(bytes(slug, `stromy-${i}.bin`), meta.size)); expect(parts.reduce((s, p) => s + p.n, 0)).toBe(meta.trees);
    expect(parts.map(p => Math.round(p.n / meta.trees * 100))).toEqual([34, 26, 40]);
    for (const p of parts) { let out = 0, wrong = 0, mean = 0; for (let i = 0; i < p.n; i++) { if (Math.abs(p.x[i]!) > meta.size / 2 || Math.abs(p.z[i]!) > meta.size / 2) out++; if (p.h[i]! < 3 || p.h[i]! > 60) wrong++; if (i < 2000) mean += p.z[i]! / 2000; } expect([out, wrong]).toEqual([0, 0]); /* zamíchané: začátek dílu není jen severní okraj */ expect(Math.abs(mean)).toBeLessThan(meta.size * .2); }
  });
});
