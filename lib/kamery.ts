import type { CameraInfo } from '../src/shared/types.ts';
import { cached, get, getText } from './cache.ts';
import { DESTNE, parseYoutube } from './destne.ts';
import { SERLICH } from './serlich.ts';

const CAMERAS: { id: string; name: string; place: string }[] = [
  { id: '0', name: 'Kikirikiii, dolní stanice', place: 'Skicentrum Deštné' },
  { id: '1', name: 'Kikirikiii, horní stanice', place: 'Skicentrum Deštné' },
  { id: '4', name: 'Marta, dolní stanice', place: 'Skicentrum Deštné' },
  { id: '6', name: 'Marta, sjezdovka', place: 'Skicentrum Deštné' },
  { id: '7', name: 'Marta, snowpark', place: 'Skicentrum Deštné' },
  { id: 'serlich', name: 'Šerlišský mlýn, sjezdovka', place: 'Skiareál Šerlišský mlýn' },
];
export const isCamera = (id: string): boolean => CAMERAS.some((c) => c.id === id);

/** Kamery včetně aktuálního YouTube přenosu; id přenosu se mění, proto ho čteme z webu areálu. */
export async function loadCameras(): Promise<CameraInfo[]> {
  return Promise.all(CAMERAS.map(async (c): Promise<CameraInfo> => {
    if (c.id === 'serlich') return { ...c, youtube: null, pageUrl: `${SERLICH}/webkamera/` };
    const youtube = await cached(`yt:${c.id}`, 30 * 60_000, async () => {
      const id = parseYoutube(await getText(`${DESTNE}/mapa/_modal/webkamera?id=${c.id}`));
      if (!id) throw new Error('destne.cz: u kamery chybí přenos');
      return id;
    }).then((r) => r.value, () => null);
    return { ...c, youtube, pageUrl: `${DESTNE}/webcams?webcamid=${c.id}` };
  }));
}

export interface Snapshot { body: ArrayBuffer; at: number }
const MAX_AGE = 10 * 60_000;
/** destne.cz umí jen náhled 400 px, nebo originál ve 4K (1,2 MB); jiné šířky vrací originál. */
export async function loadSnapshot(id: string, width: number): Promise<Snapshot> {
  const thumb = width <= 400;
  // bez parametru vrací jejich CDN snímek starý i desítky minut
  const url = id === 'serlich' ? `${SERLICH}/kamery/webkamera1/latest.jpg?t=${Math.floor(Date.now() / 45_000)}` : `${DESTNE}/webcams/img/${id}?width=${thumb ? 400 : 1920}`;
  const c = await cached(`cam:${id}:${id === 'serlich' ? '' : thumb}`, 45_000, async (): Promise<Snapshot> => {
    const r = await get(url);
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error(`kamera ${id} vrátila ${r.status}`);
    const mod = Date.parse(r.headers.get('last-modified') ?? '');
    return { body: await r.arrayBuffer(), at: Number.isFinite(mod) ? mod : Date.now() };
  });
  // starý snímek se nesmí tvářit jako živý
  if (c.error && Date.now() - c.fetchedAt > MAX_AGE) throw new Error(c.error);
  return c.value;
}
