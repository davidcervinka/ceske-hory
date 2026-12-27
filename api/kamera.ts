import { json } from '../lib/cache.ts';
import { isCamera, loadSnapshot } from '../lib/kamery.ts';
export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams, id = q.get('id') ?? '';
  if (!isCamera(id)) return json({ error: 'Takovou kameru neznáme.' }, 0, 404);
  try {
    const s = await loadSnapshot(id, Number(q.get('w')) || 400);
    return new Response(s.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=15, s-maxage=25, stale-while-revalidate=30', 'x-snapshot-at': String(s.at) } });
  } catch (e) { return json({ error: (e as Error).message }, 0, 502); }
}
