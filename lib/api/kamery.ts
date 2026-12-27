import { json } from '../cache.ts';
import { loadCameras } from '../kamery.ts';
export async function GET(_request: Request): Promise<Response> {
  return json(await loadCameras(), 900);
}
