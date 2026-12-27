import { json } from '../lib/cache.ts';
import { loadForecast } from '../lib/predpoved.ts';
export async function GET(_request: Request): Promise<Response> {
  try { return json(await loadForecast(), 900); }
  catch (e) { return json({ error: (e as Error).message }, 0, 503); }
}
