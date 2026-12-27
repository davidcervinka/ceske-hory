/**
 * Příspěvky ze stránky facebook.com/bezky.destne přes Apify.
 * Web scraper NIKDY nespouští sám (návštěvnost by pak utrácela kredity): plánovaná Apify úloha běží třeba každou hodinu
 * a tady se jen čte výsledek jejího posledního úspěšného běhu.
 *   APIFY_TOKEN = klíč, APIFY_TASK = id nebo uživatel~název úlohy
 * Bez nich se použije místní snímek .cache/facebook.json, pokud existuje.
 */
import { readFile } from 'node:fs/promises';
import type { NordicNews } from '../src/shared/types.ts';

export const PAGE = 'https://www.facebook.com/bezky.destne';

export function parsePosts(raw: unknown): NordicNews[] {
  if (!Array.isArray(raw)) throw new Error('Apify vrátil neočekávaný tvar');
  return (raw as { time?: string; text?: string; url?: string; pageName?: string }[])
    .filter(p => p.text && p.time && p.pageName === 'bezky.destne')
    .map(p => ({ id: `f${p.url!.split('/').pop()!.slice(-14)}`, text: p.text!.replace(/https?:\/\/\S+/g, '').trim(), at: Date.parse(p.time!), source: 'Facebook' as const, url: p.url ?? PAGE }))
    .sort((a, b) => b.at - a.at);
}

export async function fetchPosts(): Promise<{ posts: NordicNews[]; live: boolean }> {
  const token = process.env.APIFY_TOKEN, task = process.env.APIFY_TASK;
  if (token && task) {
    const r = await fetch(`https://api.apify.com/v2/actor-tasks/${encodeURIComponent(task)}/runs/last/dataset/items?status=SUCCEEDED&clean=true&limit=8&fields=time,text,url,pageName`,
      { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error(`Apify odpovědělo ${r.status}`);
    return { posts: parsePosts(await r.json()), live: true };
  }
  try { return { posts: parsePosts(JSON.parse(await readFile('.cache/facebook.json', 'utf8'))), live: false }; }
  catch { throw new Error('Facebook zatím není připojený (chybí APIFY_TOKEN a APIFY_TASK)'); }
}
