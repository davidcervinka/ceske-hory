import { STREDISKA } from '../../src/strediska/index.ts';
import { fetchGroomers, place } from '../bezky.ts';
import { cached, json } from '../cache.ts';
import { deska } from '../geo.ts';
import { slugOf } from '../strediska/index.ts';

/** Jen polohy roleb, pro časté dotazy při zapnuté vrstvě Běžky. */
export async function GET(request: Request): Promise<Response> {
  const slug = slugOf(request); if (!slug || !STREDISKA[slug].nordic || STREDISKA[slug].nordic.report) return json({ error: 'Tady rolby nesledujeme.' }, 0, 404);
  try { return json(place((await cached('bezky:rolby', 15_000, () => fetchGroomers())).value, deska(STREDISKA[slug]), Date.now()), 15); }
  catch (e) { return json({ error: (e as Error).message }, 0, 502); }
}
