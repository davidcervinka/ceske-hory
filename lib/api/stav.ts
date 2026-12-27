import { json } from '../cache.ts';
import { loadStatus } from '../stav.ts';
import { slugOf } from '../strediska/index.ts';
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug) return json({ error: 'Takové středisko neznáme.' }, 0, 404);
  return json(await loadStatus(slug), 300);
}
