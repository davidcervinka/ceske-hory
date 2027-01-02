import { STREDISKA } from '../../src/strediska/index.ts';
import { cached, json } from '../cache.ts';
import { renderOg } from '../og.ts';
import { atHand, renderHome } from '../og-uvod.ts';
import { loadForecast } from '../predpoved.ts';
import { loadStatus } from '../stav.ts';
import { loadTrails } from '../stopy.ts';
import { slugOf } from '../strediska/index.ts';
const image = (x: Buffer) => new Response(new Uint8Array(x), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600' } });
/** ?misto=ricky → obrázek střediska, bez parametru Deštné (starší odkazy), ?stranka=uvod → úvodní stránka */
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request), page = new URL(request.url).searchParams.get('stranka'); if (!slug) return json({ error: 'Takové středisko neznáme.' }, 0, 404); if (page && page !== 'uvod') return json({ error: 'Takovou stránku neznáme.' }, 0, 404);
  try {
    if (page) return image((await cached('og:uvod', 5 * 60_000, async () => renderHome(await atHand(Date.now())))).value);
    const { value } = await cached(`og:${slug}`, 5 * 60_000, async () => { const [s, f, n] = await Promise.all([loadStatus(slug), loadForecast(slug).catch(() => null), STREDISKA[slug].trailsOnly ? loadTrails(slug) : null]); return renderOg(s, STREDISKA[slug], Date.now(), f, n); });
    return image(value);
  } catch (e) { return json({ error: (e as Error).message }, 0, 500); }
}
