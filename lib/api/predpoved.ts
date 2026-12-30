import { json } from '../cache.ts';
import { loadForecast } from '../predpoved.ts';
import { slugOf } from '../strediska/index.ts';
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug) return json({ error: 'Takové středisko neznáme.' }, 0, 404);
  try { return json(await loadForecast(slug), 1800, 200, 3600); }
  catch (e) { return json({ error: (e as Error).message }, 0, 503); }
}
