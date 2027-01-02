import type { SourceInfo, Status } from '../src/shared/types.ts';
import { STREDISKA } from '../src/strediska/index.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { loadStations } from './chmu.ts';
import { cached } from './cache.ts';
import { loadSnapshot } from './kamery.ts';
import { isValid, loadAvalanche } from './laviny.ts';
import { fogFrom } from './mlha.ts';
import { at, attempt, err, val } from './pokus.ts';
import { AREALY } from './strediska/index.ts';
import { windFor, windSoon } from './vystrahy.ts';

/** Web areálu neodpovídá a v paměti nic není: všechno je open: null. Bez značky unknown by si to appka vyložila tak, že se nejezdí. */
export function honest(resort: Status['resort'], sources: SourceInfo[], web: { host: string; url: string }): Status['resort'] {
  const src = sources.find((s) => s.id === 'areal');
  if (resort.unknown || !src || src.ok || [...resort.pistes, ...resort.lifts].some((x) => x.open !== null)) return resort;
  return { ...resort, unknown: { why: 'Stav sjezdovek se z webu areálu teď nepodařilo načíst.', more: 'Než vyrazíte, podívejte se přímo na', link: { name: web.host, url: web.url } } };
}

/** brief = jen provoz, měření a výstrahy pro přehled středisek: snímky z kamer (mlhu) a laviny si vynechá, zato si na výstrahy počká, ať vítr nechybí v hodnocení, které se pak drží deset minut */
export async function loadStatus(slug: Slug, now = Date.now(), { brief = false } = {}): Promise<Status> {
  const areal = AREALY[slug];
  const page = brief ? undefined : areal.avalanche;
  const [r, chmu, snow, wind] = await Promise.all([areal.load(now), loadStations(areal.stations, now), page ? attempt(cached(`laviny:${page}`, 20 * 60_000, () => loadAvalanche(page))) : null, areal.orp ? attempt(brief ? windSoon(undefined, 12_000) : windSoon()) : null]);
  const bulletin = snow && val(snow), avalanche = bulletin && isValid(bulletin, now) ? bulletin : null, late = snow && (err(snow) ?? (avalanche ? undefined : 'předpověď je starší než 30 hodin'));
  // vlastní čidla areálu doplní místa, kde ČHMÚ nemá stanici nebo teď mlčí
  const stations = chmu.stations.filter((s) => s.at !== null || !r.stations?.some((o) => o.id === s.id));
  for (const s of r.stations ?? []) if (!stations.some((x) => x.id === s.id)) stations.push(s);
  const wet = stations.filter((s) => s.at !== null && s.humidity !== null && now - s.at < 3 * 3600_000).map((s) => s.humidity!);
  const cams = brief ? [] : areal.cameras.filter((c) => c.allowed && c.snapshot && c.fogAt !== undefined);
  const fog = await fogFrom(cams.map((c) => ({ id: c.id, elevation: c.fogAt!, load: () => loadSnapshot(slug, c.id, 400) })), wet.length ? Math.max(...wet) : null, now);
  return {
    generatedAt: now, resort: honest(r.resort, r.sources, STREDISKA[slug].web), serlich: r.serlich ?? null, stations, fog, wind: wind && areal.orp ? windFor(val(wind) ?? [], areal.orp, now) : [], ...(STREDISKA[slug].windLocal ? { windLocal: STREDISKA[slug].windLocal } : {}), ...(page ? { avalanche } : {}),
    sources: [...r.sources, ...(areal.stations.length ? [{ id: 'chmu' as const, name: 'ČHMÚ, automatické stanice', url: 'https://opendata.chmi.cz', ok: chmu.ok, fetchedAt: chmu.fetchedAt, dataAt: chmu.dataAt, ...(chmu.error ? { error: chmu.error } : {}) }] : []),
      ...(snow && page ? [{ id: 'horska' as const, name: 'Horská služba, lavinová předpověď', url: page, ok: !!avalanche, fetchedAt: at(snow), dataAt: bulletin?.issuedAt ?? null, ...(late ? { error: late } : {}) }] : []),
      ...(wind ? [{ id: 'vystrahy' as const, name: 'ČHMÚ, výstrahy', url: 'https://vystrahy-cr.chmi.cz/', ok: !err(wind), fetchedAt: at(wind), dataAt: at(wind), ...(err(wind) ? { error: err(wind)! } : {}) }] : [])],
  };
}
