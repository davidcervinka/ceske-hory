import { json } from '../cache.ts';
import { loadStatus } from '../stav.ts';
import { slugOf } from '../strediska/index.ts';
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug) return json({ error: 'Takové středisko neznáme.' }, 0, 404);
  // když se výstrahy nestihly, ať se CDN zeptá znovu brzy, ne až za pět minut
  const s = await loadStatus(slug); return json(s, s.sources.some((x) => x.id === 'vystrahy' && !x.ok) ? 45 : 300);
}
