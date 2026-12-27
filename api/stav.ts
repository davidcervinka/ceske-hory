import { json } from '../lib/cache.ts';
import { loadStatus } from '../lib/stav.ts';
export async function GET(_request: Request): Promise<Response> {
  return json(await loadStatus(), 300);
}
