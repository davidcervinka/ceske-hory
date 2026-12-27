import type { SourceInfo, Status } from '../src/shared/types.ts';
import { cached, getText, type Cached } from './cache.ts';
import { prague, toMinutes } from './cas.ts';
import { DESTNE, mergeResort, parseHome, parseHours, parseMap, parseSeats } from './destne.ts';
import { parseSerlich, SERLICH } from './serlich.ts';
import { loadStations } from './chmu.ts';
import { loadSnapshot } from './kamery.ts';
import { fogFrom } from './mlha.ts';

const MIN = 60_000;
type Try<T> = { ok: true; r: Cached<T> } | { ok: false; error: string };
const attempt = <T>(p: Promise<Cached<T>>): Promise<Try<T>> => p.then((r) => ({ ok: true as const, r }), (e: Error) => ({ ok: false as const, error: e.message }));
const val = <T>(t: Try<T>): T | null => (t.ok ? t.r.value : null);
const err = (t: Try<unknown>): string | undefined => (t.ok ? t.r.error : t.error);
const at = (t: Try<unknown>): number | null => (t.ok ? t.r.fetchedAt : null);

/** kamery na sjezdovkách a jejich výška z terénu ČÚZK; Šerlišský mlýn je za hřebenem a o mlze tady nic neříká */
const FOG_CAMERAS: [string, number][] = [['7', 648], ['4', 650], ['0', 663], ['6', 751], ['1', 872]];

export async function loadStatus(now = Date.now()): Promise<Status> {
  const { date, minutes } = prague(now);
  const [map, home, dayPage, night, serlich, chmu] = await Promise.all([
    attempt(cached('destne:mapa', 5 * MIN, async () => parseMap(await getText(`${DESTNE}/mapa`)))),
    attempt(cached('destne:home', 5 * MIN, async () => parseHome(await getText(`${DESTNE}/`)))),
    attempt(cached('destne:den', 360 * MIN, async () => { const h = await getText(`${DESTNE}/skiing/day`); return { hours: parseHours(h), seats: parseSeats(h) }; })),
    attempt(cached('destne:vecer', 360 * MIN, async () => parseHours(await getText(`${DESTNE}/skiing/night`)))),
    attempt(cached('serlich', 5 * MIN, async () => parseSerlich(await getText(`${SERLICH}/`), prague(Date.now()).minutes))),
    loadStations(now),
  ]);
  const hoursDay = val(dayPage)?.hours ?? { from: '08:30', to: '16:00' };
  // včerejší úvodní stránka v cache nesmí po půlnoci rozhodovat o dnešku
  const homeToday = home.ok && prague(home.r.fetchedAt).date === date ? home.r.value : null;
  const merged = mergeResort(val(map), homeToday, date, minutes >= toMinutes(hoursDay.to));
  const seats = val(dayPage)?.seats ?? {};
  const lifts = merged.lifts.map((l) => ({ ...l, seats: l.code in seats ? seats[l.code] : l.seats }));

  const main = [err(map), err(home)].filter(Boolean).join('; ');
  const fetched = [at(map), at(home)].filter((x): x is number => x !== null);
  const destneAt = fetched.length ? Math.min(...fetched) : null;
  const serlichErr = err(serlich);
  const sources: SourceInfo[] = [
    { id: 'destne', name: 'Skicentrum Deštné', url: DESTNE, ok: !main, fetchedAt: destneAt, dataAt: destneAt, ...(main ? { error: main } : {}) },
    { id: 'serlich', name: 'Skiareál Šerlišský mlýn', url: SERLICH, ok: !serlichErr, fetchedAt: at(serlich), dataAt: at(serlich), ...(serlichErr ? { error: serlichErr } : {}) },
    { id: 'chmu', name: 'ČHMÚ, automatické stanice', url: 'https://opendata.chmi.cz', ok: chmu.ok, fetchedAt: chmu.fetchedAt, dataAt: chmu.dataAt, ...(chmu.error ? { error: chmu.error } : {}) },
  ];
  const wet = chmu.stations.filter((s) => s.at !== null && s.humidity !== null && now - s.at < 3 * 60 * MIN).map((s) => s.humidity!);
  const fog = await fogFrom(FOG_CAMERAS.map(([id, elevation]) => ({ id, elevation, load: () => loadSnapshot(id, 400) })), wet.length ? Math.max(...wet) : null, now);
  return {
    generatedAt: now,
    resort: { hoursDay, hoursEvening: val(night) ?? { from: '18:00', to: '21:00' }, message: homeToday?.message ?? null, pistes: merged.pistes, lifts, plan: merged.plan },
    serlich: val(serlich) ?? { open: null, hours: null, liftsText: null, groomingText: null },
    stations: chmu.stations, fog, sources,
  };
}
