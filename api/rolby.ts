import { cached, json } from '../lib/cache.ts';
import { fetchGroomers } from '../lib/bezky.ts';

/** Jen polohy roleb, pro časté dotazy při zapnuté vrstvě Běžky. */
export async function GET(): Promise<Response> {
  try { return json((await cached('bezky:rolby', 15_000, () => fetchGroomers())).value, 15); }
  catch (e) { return json({ error: (e as Error).message }, 0, 502); }
}
