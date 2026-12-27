import type { Status } from '../src/shared/types.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { loadStations } from './chmu.ts';
import { loadSnapshot } from './kamery.ts';
import { fogFrom } from './mlha.ts';
import { AREALY } from './strediska/index.ts';

export async function loadStatus(slug: Slug, now = Date.now()): Promise<Status> {
  const areal = AREALY[slug];
  const [r, chmu] = await Promise.all([areal.load(now), loadStations(areal.stations, now)]);
  // vlastní čidla areálu doplní místa, kde ČHMÚ nemá stanici nebo teď mlčí
  const stations = chmu.stations.filter((s) => s.at !== null || !r.stations?.some((o) => o.id === s.id));
  for (const s of r.stations ?? []) if (!stations.some((x) => x.id === s.id)) stations.push(s);
  const wet = stations.filter((s) => s.at !== null && s.humidity !== null && now - s.at < 3 * 3600_000).map((s) => s.humidity!);
  const cams = areal.cameras.filter((c) => c.allowed && c.snapshot && c.fogAt !== undefined);
  const fog = await fogFrom(cams.map((c) => ({ id: c.id, elevation: c.fogAt!, load: () => loadSnapshot(slug, c.id, 400) })), wet.length ? Math.max(...wet) : null, now);
  return {
    generatedAt: now, resort: r.resort, serlich: r.serlich ?? null, stations, fog,
    sources: [...r.sources, ...(areal.stations.length ? [{ id: 'chmu' as const, name: 'ČHMÚ, automatické stanice', url: 'https://opendata.chmi.cz', ok: chmu.ok, fetchedAt: chmu.fetchedAt, dataAt: chmu.dataAt, ...(chmu.error ? { error: chmu.error } : {}) }] : [])],
  };
}
