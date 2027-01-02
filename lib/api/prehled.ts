import { json } from '../cache.ts';
import { overview, soFar } from '../prehled.ts';
/**
 * Všechna střediska najednou. CDN odpověď drží deset minut a starou podává celý den dál, než se na pozadí složí nová: kdo přijde první po ránu, nečeká, a stránka si čerstvou za chvíli vezme sama.
 * ?cast=1 vrátí hned to, co je zrovna hotové; stránka se tak ptá, jen když CDN nemá nic a první skládání trvá.
 */
export async function GET(request: Request): Promise<Response> {
  if (new URL(request.url).searchParams.has('cast')) return new Response(JSON.stringify(soFar()), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  const o = await overview(), down = o.missing.length + o.places.filter((p) => p.at === null).length;
  // výpadek jednoho dvou webů je běžný, víc najednou bývá naše síť: ať se CDN zeptá znovu brzy
  return json(o, down > 4 ? 60 : 600, 200, 24 * 3600);
}
