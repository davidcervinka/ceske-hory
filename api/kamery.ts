import { json } from '../lib/cache.ts';
import { loadCameras } from '../lib/kamery.ts';
export async function GET(_request: Request): Promise<Response> {
  return json(await loadCameras(), 900);
}
