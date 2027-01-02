import { json } from '../cache.ts';
import { canShow, loadSnapshot } from '../kamery.ts';
import { slugOf } from '../strediska/index.ts';
export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams, id = q.get('id') ?? '', slug = slugOf(request);
  if (!slug || !canShow(slug, id)) return json({ error: 'Takovou kameru neznáme.' }, 0, 404);
  try {
    const s = await loadSnapshot(slug, id, Number(q.get('w')) || 400);
    return new Response(s.body, { headers: { 'content-type': s.type ?? 'image/jpeg', 'cache-control': 'public, max-age=15, s-maxage=50, stale-while-revalidate=60', 'x-snapshot-at': String(s.at) } });
  } catch (e) { return json({ error: (e as Error).message }, 0, 502); }
}
