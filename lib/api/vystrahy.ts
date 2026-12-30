import { json } from '../cache.ts';
import { loadWind } from '../vystrahy.ts';
/** Výstrahy před větrem pro celé Česko, zmenšené z 1,7 MB na pár kB. Ptá se na ně hlavně naše vlastní funkce, viz windSoon. */
export async function GET(): Promise<Response> {
  try { const { value, fetchedAt } = await loadWind(); return json({ fetchedAt, wind: value }, 1200, 200, 6 * 3600); }
  catch (e) { return json({ error: (e as Error).message }, 0, 503); }
}
