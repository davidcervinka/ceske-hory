/** Skicentrum Deštné (destne.cz) a sousední Šerlišský mlýn (skidestne.cz). */
import type { SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { DESTNE, mergeResort, parseHome, parseHours, parseMap, parseSeats, parseYoutube } from '../destne.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { parseSerlich, SERLICH } from '../serlich.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

const MIN = 60_000;
async function load(now: number): Promise<ResortData> {
  const { date, minutes } = prague(now);
  const [map, home, dayPage, night, serlich] = await Promise.all([
    attempt(cached('destne:mapa', 5 * MIN, async () => parseMap(await getText(`${DESTNE}/mapa`)))),
    attempt(cached('destne:home', 5 * MIN, async () => parseHome(await getText(`${DESTNE}/`)))),
    attempt(cached('destne:den', 360 * MIN, async () => { const h = await getText(`${DESTNE}/skiing/day`); return { hours: parseHours(h), seats: parseSeats(h) }; })),
    attempt(cached('destne:vecer', 360 * MIN, async () => parseHours(await getText(`${DESTNE}/skiing/night`)))),
    attempt(cached('serlich', 5 * MIN, async () => parseSerlich(await getText(`${SERLICH}/`), prague(Date.now()).minutes))),
  ]);
  const hoursDay = val(dayPage)?.hours ?? { from: '08:30', to: '16:00' };
  // včerejší úvodní stránka v cache nesmí po půlnoci rozhodovat o dnešku
  const homeToday = home.ok && prague(home.r.fetchedAt).date === date ? home.r.value : null;
  const merged = mergeResort(val(map), homeToday, date, minutes >= toMinutes(hoursDay.to));
  const seats = val(dayPage)?.seats ?? {};
  const lifts = merged.lifts.map((l) => ({ ...l, seats: l.code in seats ? seats[l.code] : l.seats }));

  const main = [err(map), err(home)].filter(Boolean).join('; ');
  const fetched = [at(map), at(home)].filter((x): x is number => x !== null);
  const destneAt = fetched.length ? Math.min(...fetched) : null, serlichErr = err(serlich);
  const sources: SourceInfo[] = [
    { id: 'areal', name: 'Skicentrum Deštné', url: DESTNE, ok: !main, fetchedAt: destneAt, dataAt: destneAt, ...(main ? { error: main } : {}) },
    { id: 'serlich', name: 'Skiareál Šerlišský mlýn', url: SERLICH, ok: !serlichErr, fetchedAt: at(serlich), dataAt: at(serlich), ...(serlichErr ? { error: serlichErr } : {}) },
  ];
  return {
    resort: { hoursDay, hoursEvening: val(night) ?? { from: '18:00', to: '21:00' }, message: homeToday?.message ?? null, pistes: merged.pistes, lifts, plan: merged.plan },
    serlich: val(serlich) ?? { open: null, hours: null, liftsText: null, groomingText: null }, sources,
  };
}

/** destne.cz umí jen náhled 400 px, nebo originál ve 4K (1,2 MB); jiné šířky vrací originál. Id přenosu na YouTube se mění, proto ho čteme z webu. */
const own = (id: string, name: string, fogAt: number): CameraDef => ({
  id, name, fogAt, place: 'Skicentrum Deštné', pageUrl: `${DESTNE}/webcams?webcamid=${id}`, allowed: true,
  snapshot: (w) => `${DESTNE}/webcams/img/${id}?width=${w <= 400 ? 400 : 1920}`,
  youtube: async () => parseYoutube(await getText(`${DESTNE}/mapa/_modal/webkamera?id=${id}`)),
});

export const destne: Areal = {
  load,
  orp: '5202',   // Dobruška
  stations: [
    { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, wsi: '0-203-0-10201053001', rainWsi: null },
    { id: 'stred', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: '0-203-0-10201037001' },
    { id: 'dole', name: 'Deštné', elevation: 656, wsi: '0-203-0-11674', rainWsi: '0-203-0-11674' },
  ],
  cameras: [
    own('0', 'Kikirikiii, dolní stanice', 663), own('4', 'Marta, dolní stanice', 650), own('1', 'Kikirikiii, horní stanice', 872), own('6', 'Marta, sjezdovka', 751), own('7', 'Marta, snowpark', 648),
    // Šerlišský mlýn je za hřebenem, o mlze na sjezdovkách v Deštném nic neříká, proto bez fogAt
    // bez parametru vrací jejich CDN snímek starý i desítky minut
    { id: 'serlich', name: 'Šerlišský mlýn, sjezdovka', place: 'Skiareál Šerlišský mlýn', pageUrl: `${SERLICH}/webkamera/`, allowed: true, snapshot: () => `${SERLICH}/kamery/webkamera1/latest.jpg?t=${Math.floor(Date.now() / 45_000)}` },
  ],
};
