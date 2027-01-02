/** Kdy se upravovaly stopy, bez poloh roleb a zpráv: stačí pro sdílený obrázek a přehled středisek. */
import type { Nordic } from '../src/shared/types.ts';
import { STREDISKA } from '../src/strediska/index.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { fetchSections } from './bezky.ts';
import { loadReport } from './uprava.ts';

const none = { groomers: [], news: [], sources: [] };
/** null = o úpravě tu nevíme, nebo to teď nejde zjistit */
export async function loadTrails(slug: Slug): Promise<Nordic | null> {
  const nordic = STREDISKA[slug].nordic, by = nordic?.report; if (!nordic || (by && !by.live)) return null;
  try { const x = by ? { sections: [], summary: { totalKm: 0, km24h: 0, km72h: 0, lastGroomedAt: null }, report: (await loadReport(slug)).value } : await fetchSections(slug); return { ...x, ...none, generatedAt: Date.now() }; } catch { return null; }
}
