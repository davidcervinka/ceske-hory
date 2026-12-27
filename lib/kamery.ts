import type { CameraInfo } from '../src/shared/types.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { cached, get } from './cache.ts';
import { AREALY } from './strediska/index.ts';

const find = (slug: Slug, id: string) => AREALY[slug].cameras.find((c) => c.id === id);
/** máme takovou kameru a smíme z ní ukazovat snímky? */
export const canShow = (slug: Slug, id: string): boolean => { const c = find(slug, id); return !!c?.allowed && !!c.snapshot; };

export async function loadCameras(slug: Slug): Promise<CameraInfo[]> {
  return Promise.all(AREALY[slug].cameras.map(async (c): Promise<CameraInfo> => {
    const youtube = c.youtube && c.allowed ? await cached(`yt:${slug}:${c.id}`, 30 * 60_000, async () => {
      const id = await c.youtube!();
      if (!id) throw new Error('u kamery chybí přenos');
      return id;
    }).then((r) => r.value, () => null) : null;
    return { id: c.id, name: c.name, place: c.place, pageUrl: c.pageUrl, youtube, image: c.allowed && !!c.snapshot };
  }));
}

export interface Snapshot { body: ArrayBuffer; at: number }
const MAX_AGE = 10 * 60_000;
export async function loadSnapshot(slug: Slug, id: string, width: number): Promise<Snapshot> {
  if (!canShow(slug, id)) throw new Error(`kamera ${id} se tu neukazuje`);
  const size = width <= 400 ? 400 : 1920, make = find(slug, id)!.snapshot!;
  // stejná adresa pro obě velikosti = jeden společný snímek
  const key = make(400) === make(1920) ? '' : size;
  const c = await cached(`cam:${slug}:${id}:${key}`, 45_000, async (): Promise<Snapshot> => {
    const r = await get(make(size));
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error(`kamera ${id} vrátila ${r.status}`);
    const mod = Date.parse(r.headers.get('last-modified') ?? '');
    return { body: await r.arrayBuffer(), at: Number.isFinite(mod) ? mod : Date.now() };
  });
  // starý snímek se nesmí tvářit jako živý
  if (c.error && Date.now() - c.fetchedAt > MAX_AGE) throw new Error(c.error);
  return c.value;
}
