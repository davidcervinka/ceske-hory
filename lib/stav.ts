import type { Status } from '../src/shared/types.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { loadStations } from './chmu.ts';
import { AREALY } from './strediska/index.ts';

export async function loadStatus(slug: Slug, now = Date.now()): Promise<Status> {
  const areal = AREALY[slug];
  const [r, chmu] = await Promise.all([areal.load(now), loadStations(areal.stations, now)]);
  // vlastní čidla areálu doplní místa, kde ČHMÚ nemá stanici nebo teď mlčí
  const stations = chmu.stations.filter((s) => s.at !== null || !r.stations?.some((o) => o.id === s.id));
  for (const s of r.stations ?? []) if (!stations.some((x) => x.id === s.id)) stations.push(s);
  return {
    generatedAt: now, resort: r.resort, serlich: r.serlich ?? null, stations,
    sources: [...r.sources, ...(areal.stations.length ? [{ id: 'chmu' as const, name: 'ČHMÚ, automatické stanice', url: 'https://opendata.chmi.cz', ok: chmu.ok, fetchedAt: chmu.fetchedAt, dataAt: chmu.dataAt, ...(chmu.error ? { error: chmu.error } : {}) }] : [])],
  };
}
