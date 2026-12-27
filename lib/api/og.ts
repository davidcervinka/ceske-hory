import { cached, json } from '../cache.ts';
import { renderOg } from '../og.ts';
import { loadStatus } from '../stav.ts';
export async function GET(_request: Request): Promise<Response> {
  try {
    const { value } = await cached('og', 5 * 60_000, async () => renderOg(await loadStatus()));
    return new Response(new Uint8Array(value), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600' } });
  } catch (e) { return json({ error: (e as Error).message }, 0, 500); }
}
