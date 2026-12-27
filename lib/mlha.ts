/** Mlha podle kamer. Model ji umí jen odhadnout po hodinách, na snímku je vidět hned: v mlze zmizí skoro všechny obrysy. */
import { decode } from 'jpeg-js';
import type { CameraFog } from '../src/shared/types.ts';
import type { Snapshot } from './kamery.ts';

const BLOCK = 16, WIDTH = 400;
/** outlines = podíl dílků obrazu, ve kterých je něco vidět (0..1), light = průměrný jas 0..255 */
export function measure(jpeg: ArrayBuffer): { outlines: number; light: number } {
  const im = decode(new Uint8Array(jpeg), { useTArray: true, maxMemoryUsageInMB: 256 }), k = Math.max(1, Math.round(im.width / WIDTH));
  const nx = Math.floor(im.width / k / BLOCK), ny = Math.floor(im.height / k / BLOCK);
  let seen = 0, all = 0, sum = 0;
  // horní a dolní okraj vynecháme, bývá tam čas a název kamery
  for (let by = 1 + Math.floor(ny * 0.06); by < Math.floor(ny * 0.95); by++) for (let bx = 0; bx < nx; bx++) {
    let s = 0, q = 0;
    for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) {
      const i = ((by * BLOCK + y) * k * im.width + (bx * BLOCK + x) * k) * 4, v = im.data[i] * 0.3 + im.data[i + 1] * 0.59 + im.data[i + 2] * 0.11;
      s += v; q += v * v;
    }
    const n = BLOCK * BLOCK, mean = s / n; all++; sum += mean; if (q / n - mean * mean > 64) seen++;
  }
  return { outlines: all ? seen / all : 1, light: all ? sum / all : 0 };
}
/** true = mlha, false = je vidět, null = tma nebo něco mezi; radši nevíme, než si vymýšlet */
export function isFoggy(m: { outlines: number; light: number }): boolean | null {
  if (m.light < 55) return null;
  return m.outlines < 0.13 ? true : m.outlines > 0.24 ? false : null;
}

const FRESH = 15 * 60_000;
/** humidity = nejvyšší vlhkost ze stanic; v suchém vzduchu mlha není, to je jen zasněžený objektiv */
export async function fogFrom(cams: { id: string; elevation: number; load: () => Promise<Snapshot> }[], humidity: number | null, now: number): Promise<CameraFog | null> {
  if (humidity !== null && humidity < 88) return null;
  const seen = (await Promise.all(cams.map(async ({ id, elevation, load }) => {
    try {
      const s = await load(), foggy = now - s.at < FRESH ? isFoggy(measure(s.body)) : null;
      return foggy === null ? null : { at: s.at, id, elevation, foggy };
    } catch { return null; }
  }))).filter((x) => x !== null);
  return seen.length ? { at: Math.min(...seen.map((x) => x.at)), seen: seen.map(({ id, elevation, foggy }) => ({ id, elevation, foggy })).sort((a, b) => a.elevation - b.elevation) } : null;
}
