import { json } from '../cache.ts';
import { loadStatus } from '../stav.ts';
export async function GET(_request: Request): Promise<Response> {
  return json(await loadStatus(), 300);
}
