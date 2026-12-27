import { STREDISKA } from '../../src/strediska/index.ts';
import { cached, json } from '../cache.ts';
import { fetchGroomers, fetchNews, fetchSections, place } from '../bezky.ts';
import { fetchPosts, PAGE } from '../facebook.ts';
import { deska } from '../geo.ts';
import { slugOf } from '../strediska/index.ts';
import type { Nordic } from '../../src/shared/types.ts';

const msg = (r: PromiseRejectedResult) => (r.reason instanceof Error ? r.reason.message : String(r.reason));

/** Stopy, rolby a zprávy dohromady; každý zdroj může spadnout sám za sebe. */
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug || !STREDISKA[slug].nordic || STREDISKA[slug].nordic.report) return json({ error: 'Běžecké stopy tu nesledujeme.' }, 0, 404);
  const local = slug === 'destne';   // stránka Běžky Deštné píše jen o svém okolí
  const [sec, news, grm, fb] = await Promise.allSettled([
    cached(`bezky:useky:${slug}`, 120_000, () => fetchSections(slug)),
    cached('bezky:zpravy', 300_000, () => fetchNews()),
    cached('bezky:rolby', 15_000, () => fetchGroomers()),
    local ? cached('bezky:facebook', 600_000, () => fetchPosts()) : null,
  ]);
  const s = sec.status === 'fulfilled' ? sec.value : null, f = fb.status === 'fulfilled' ? fb.value : null;
  const all = [...(news.status === 'fulfilled' ? news.value.value : []), ...(f?.value.posts ?? [])].sort((a, b) => b.at - a.at).slice(0, 8);
  const body: Nordic = {
    generatedAt: Date.now(),
    sections: s?.value.sections ?? [],
    summary: s?.value.summary ?? { totalKm: 0, km24h: 0, km72h: 0, lastGroomedAt: null },
    groomers: grm.status === 'fulfilled' ? place(grm.value.value, deska(STREDISKA[slug]), Date.now()) : [],
    news: all,
    sources: [
      { id: 'bezky', name: 'Běžky v Orlických horách', url: 'https://bezkyorlickehory.cz', ok: !!s && !s.error, fetchedAt: s?.fetchedAt ?? null, dataAt: s?.value.summary.lastGroomedAt ?? null, ...(sec.status === 'rejected' ? { error: msg(sec) } : s?.error ? { error: s.error } : {}) },
      ...(local ? [{ id: 'facebook' as const, name: 'Facebook Běžky Deštné', url: PAGE, ok: !!f?.value.live && !f.error, fetchedAt: f?.fetchedAt ?? null, dataAt: f?.value.posts[0]?.at ?? null,
        ...(fb.status === 'rejected' ? { error: msg(fb) } : f?.error ? { error: f.error } : f && !f.value.live ? { error: 'Uložené příspěvky, automatické stahování zatím není zapnuté' } : {}) }] : []),
    ],
  };
  return json(body, 60);
}
