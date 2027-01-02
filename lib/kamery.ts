import { decode, encode } from 'jpeg-js';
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
    return { id: c.id, name: c.name, place: c.place, pageUrl: c.pageUrl, youtube, image: c.allowed && !!c.snapshot, player: (c.allowed && c.player) || null, fog: c.fogAt !== undefined };
  }));
}

export interface Snapshot { body: ArrayBuffer; at: number; type?: string }
const MAX_AGE = 10 * 60_000, OLD = 3 * 36e5, SMALL = 480;
/** obrázek z jedné adresy bývá až megabajt, do náhledu stačí zlomek */
const HEAVY = 90_000;

/** zmenší JPEG na šířku náhledu; průměruje celé čtverce bodů, takže hrany nezubatí */
export function shrink(jpeg: ArrayBuffer, width = SMALL): ArrayBuffer {
  const im = decode(new Uint8Array(jpeg), { useTArray: true, maxMemoryUsageInMB: 256 }), k = Math.max(1, Math.floor(im.width / width));
  const w = Math.floor(im.width / k), h = Math.floor(im.height / k), data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += im.data[((y * k + j) * im.width + x * k + i) * 4 + c];
    data[(y * w + x) * 4 + c] = s / (k * k);
  }
  const out = encode({ data, width: w, height: h }, 72).data;
  return out.byteLength < jpeg.byteLength ? new Uint8Array(out).buffer : jpeg;
}

async function download(id: string, url: string): Promise<Snapshot> {
  const r = await get(url);
  const type = (r.headers.get('content-type') ?? '').split(';')[0].trim().replace('image/jpg', 'image/jpeg');
  if (!r.ok || !/^image\/(jpeg|webp)$/.test(type)) throw new Error(`kamera ${id} vrátila ${r.ok ? type || 'neznámý soubor' : r.status}`);
  const mod = Date.parse(r.headers.get('last-modified') ?? ''), at = Number.isFinite(mod) ? mod : Date.now();
  // kamera, která se zasekla, nesmí ukazovat ráno jako odpoledne
  if (Date.now() - at > OLD) throw new Error(`kamera ${id} neposílá nové snímky`);
  return { body: await r.arrayBuffer(), at, type };
}

export async function loadSnapshot(slug: Slug, id: string, width: number): Promise<Snapshot> {
  if (!canShow(slug, id)) throw new Error(`kamera ${id} se tu neukazuje`);
  const size = width <= 400 ? 400 : 1920, make = find(slug, id)!.snapshot!;
  // stejná adresa pro obě velikosti = jeden společný snímek
  const one = make(400) === make(1920), key = one ? '' : size;
  const c = await cached(`cam:${slug}:${id}:${key}`, 45_000, () => download(id, make(size)));
  // starý snímek se nesmí tvářit jako živý
  if (c.error && Date.now() - c.fetchedAt > MAX_AGE) throw new Error(c.error);
  const s = c.value; if (!one || size === 1920 || s.type !== 'image/jpeg' || s.body.byteLength < HEAVY) return s;
  return (await cached(`cam:${slug}:${id}:nahled`, 45_000, async () => { try { return { ...s, body: shrink(s.body) }; } catch { return s; } })).value;
}
