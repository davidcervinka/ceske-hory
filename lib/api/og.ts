import type { Nordic } from '../../src/shared/types.ts';
import { fetchSections } from '../bezky.ts';
import { STREDISKA } from '../../src/strediska/index.ts';
import { cached, json } from '../cache.ts';
import { renderOg } from '../og.ts';
import { loadForecast } from '../predpoved.ts';
import { loadStatus } from '../stav.ts';
import { loadReport } from '../uprava.ts';
import type { Slug } from '../../src/strediska/typy.ts';
import { slugOf } from '../strediska/index.ts';
/** stopy pro stránku, kde místo provozu mluvíme o rolbě */
const none = { groomers: [], news: [], sources: [] };
const trails = (slug: Slug): Promise<Nordic | null> => {
  const by = STREDISKA[slug].nordic?.report; if (by && !by.live) return Promise.resolve(null);
  return (by ? loadReport(slug).then((x) => ({ sections: [], summary: { totalKm: 0, km24h: 0, km72h: 0, lastGroomedAt: null }, report: x.value })) : fetchSections(slug)).then((x) => ({ ...x, ...none, generatedAt: Date.now() }), () => null);
};
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug) return json({ error: 'Takové středisko neznáme.' }, 0, 404);
  try {
    const { value } = await cached(`og:${slug}`, 5 * 60_000, async () => { const [s, f, n] = await Promise.all([loadStatus(slug), loadForecast(slug).catch(() => null), STREDISKA[slug].trailsOnly ? trails(slug) : null]); return renderOg(s, STREDISKA[slug], Date.now(), f, n); });
    return new Response(new Uint8Array(value), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600' } });
  } catch (e) { return json({ error: (e as Error).message }, 0, 500); }
}
