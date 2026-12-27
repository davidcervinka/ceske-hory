/** Ukázková data ve tvaru kontraktu, jen pro `?stub` a testy. V běžném provozu se nepoužijí. */
import type { CameraInfo, Forecast, HourPoint, LevelId, Network, Nordic, Status } from '../shared/types.ts';
import { HOUR, addDays, dayKey, pragueTime } from '../logic/format.ts';

const P: [string, string, string, 'modra' | 'cervena' | 'cerna' | 'detska', number, boolean][] = [
  ['1', '1', 'Závodní', 'cerna', 900, false], ['2', '2', 'Sportovní', 'cervena', 850, true], ['3', '3', 'Spojovací', 'modra', 320, true], ['4', '4', 'Marta', 'modra', 900, true],
  ['9', '4a', 'Slunečná louka', 'modra', 300, true], ['10', '4b', 'Nad pekárnou', 'modra', 400, false], ['5', '5', 'Yourpark', 'modra', 650, false], ['8', '6', 'Zákoutí', 'cerna', 550, false], ['16', '6a', 'Zákoutí – spojovací', 'modra', 200, false], ['11', '7', 'KIDDO', 'detska', 40, false]];
const L: [string, string, string, number, number, number | null][] = [['11', 'A', 'Kikirikiii', 808, 2600, 6], ['9', 'B', 'Marta', 880, 2400, 4], ['5', 'C', 'Yourpark', 650, 1400, 2], ['8', 'D', 'Zákoutí', 500, 400, 1], ['10', 'E', 'KIDDO', 100, 1500, null]];
const OPEN = ['sjezdovka:1', 'sjezdovka:2', 'sjezdovka:3', 'sjezdovka:4', 'sjezdovka:9', 'sjezdovka:10', 'sjezdovka:11', 'vlek:5', 'vlek:9', 'vlek:10', 'vlek:11'];
const EVE = ['sjezdovka:2', 'sjezdovka:3', 'sjezdovka:4', 'sjezdovka:9', 'vlek:9', 'vlek:11'];

export function fixtureStatus(now: number): Status {
  const today = dayKey(now), at = Math.floor((now - 65 * 60000) / 600000) * 600000;
  const st = (id: 'vrchol' | 'stred' | 'dole', name: string, elevation: number, temp: number, snowCm: number, wind: number | null) => ({
    id, name, elevation, at, temp, snowCm, humidity: 98, windKmh: wind, gustKmh: wind && wind * 2.4, windDir: wind && 271, snowChange24h: -2, precip1h: wind && 0,
    history: Array.from({ length: 36 }, (_, i) => ({ t: Math.floor(at / HOUR) * HOUR - (35 - i) * HOUR, temp: temp - 2 + Math.sin(i / 5) * 1.5, snowCm: snowCm + Math.round((35 - i) / 14) })) });
  return {
    generatedAt: now - 90_000,
    resort: {
      hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, message: 'Hezkou neděli z Deštného. V provozu jsou obě lanovky, šestisedačka Kikirikiii a čtyřsedačka Marta.',
      pistes: P.map(([i, code, name, difficulty, lengthM, lit]) => ({ id: `sjezdovka:${i}`, code, name, difficulty, lengthM, lit, open: OPEN.includes(`sjezdovka:${i}`) })),
      lifts: L.map(([i, code, name, lengthM, perHour, seats]) => ({ id: `vlek:${i}`, code, name, lengthM, perHour, seats, open: OPEN.includes(`vlek:${i}`) })),
      plan: Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, i), day: OPEN, evening: i === 1 ? [] : EVE })),
    },
    serlich: { open: true, hours: { from: '08:30', to: '16:00' }, liftsText: 'Oba vleky v provozu', groomingText: 'rolba jezdí denně večer' },
    stations: [st('vrchol', 'Velká Deštná', 1105, 0.7, 44, null), st('stred', 'Luisino údolí', 875, 2, 27, null), st('dole', 'Deštné', 656, 3.4, 12, 5)],
    sources: [
      { id: 'areal', name: 'Skicentrum Deštné', url: 'https://destne.cz', ok: true, fetchedAt: now - 90_000, dataAt: now - 90_000 },
      { id: 'serlich', name: 'Skiareál Šerlišský mlýn', url: 'https://skidestne.cz', ok: true, fetchedAt: now - 90_000, dataAt: now - 90_000 },
      { id: 'chmu', name: 'ČHMÚ, automatické stanice', url: 'https://opendata.chmi.cz', ok: true, fetchedAt: now - 90_000, dataAt: at }],
  };
}
export function fixtureForecast(now: number): Forecast {
  const start = pragueTime(addDays(dayKey(now), -1), 0);
  const mk = (off: number): HourPoint[] => Array.from({ length: 9 * 24 }, (_, i) => {
    const d = Math.floor(i / 24), h = i % 24;
    const base = [2, 2.5, 1, -3, -6, -4, -2, 3, 5][d] + Math.sin(((h - 9) / 24) * Math.PI * 2) * 2 + off;
    const wet = [0, 0.5, 1.2, 1.4, 0.2, 0, 0, 0.9, 0][d] * Math.max(0, Math.sin(((h + d * 3) / 24) * Math.PI * 2.2));
    const precip = wet > 0.12 ? +wet.toFixed(1) : 0, kind = !precip ? null : base < 0.4 ? 'snih' : base > 1.6 ? 'dest' : 'smisene';
    return { t: start + i * HOUR, temp: base, precip, kind, snowCm: kind === 'snih' ? precip : kind === 'smisene' ? precip / 2 : 0, rainMm: kind === 'dest' ? precip : kind === 'smisene' ? precip / 2 : 0,
      wind: 14 + d * 2, gust: 30 + d * 5 + 12 * Math.sin(i / 4), dir: 250 + 20 * Math.sin(i / 9), humidity: 92, cloud: d === 5 ? 10 : 85, cloudLow: d === 5 ? 0 : 70, visibility: d === 1 ? 3000 : 20000, code: precip ? (kind === 'snih' ? 73 : 61) : 3 };
  });
  const levels: Record<LevelId, { elevation: number; hours: HourPoint[] }> = { vrchol: { elevation: 1105, hours: mk(-2.2) }, nahore: { elevation: 893, hours: mk(-0.9) }, dole: { elevation: 664, hours: mk(0.6) } };
  return { generatedAt: now - 300_000, model: 'ukázka', levels, days: Array.from({ length: 9 }, (_, i) => { const date = addDays(dayKey(now), i - 1); return { date, sunrise: pragueTime(date, 7.87), sunset: pragueTime(date, 15.95) }; }),
    source: { id: 'openmeteo', name: 'Open-Meteo', url: 'https://open-meteo.com', ok: true, fetchedAt: now - 300_000, dataAt: now - 3600_000 } };
}
export const fixtureCameras: CameraInfo[] = [['0', 'Kikirikiii, dolní stanice'], ['1', 'Kikirikiii, horní stanice'], ['4', 'Marta, dolní stanice'], ['6', 'Marta, sjezdovka'], ['7', 'Marta, snowpark'], ['serlich', 'Šerlišský mlýn']]
  .map(([id, name]) => ({ id, name, place: id === 'serlich' ? 'Šerlišský mlýn' : 'Skicentrum Deštné', youtube: id === 'serlich' ? null : 'EDfdhwKh4mU', pageUrl: 'https://destne.cz/webcams', image: true }));
export const fixtureNetwork: Network = {
  pistes: P.map(([i, code, name, difficulty], k) => ({ id: `sjezdovka:${i}`, code, name, difficulty, lines: [], label: [-500 + (k % 5) * 220, 900 + Math.floor(k / 5) * 300] })),
  lifts: L.map(([i, code, name], k) => ({ id: `vlek:${i}`, code, name, kind: 'sedacka4', line: [[-600 + k * 240, 800], [-560 + k * 240, 1500]], pylons: [] })),
  cameras: fixtureCameras.map((c, i) => ({ id: c.id, name: c.name, at: [-700 + i * 260, 760] })), lamps: [],
  places: [{ name: 'Velká Deštná', kind: 'vrchol', at: [1700, 700], elevation: 1105, station: 'vrchol' }, { name: 'Luisino údolí', kind: 'stanice', at: [1200, 2300], elevation: 875, station: 'stred' }, { name: 'Deštné', kind: 'stanice', at: [-1400, 150], elevation: 656, station: 'dole' }],
};
export function fixtureNordic(now: number): Nordic {
  const g = (id: string, name: string, at: [number, number] | null, ago: number, active = false): Nordic['groomers'][number] => ({ id, name, kind: 'rolba', at, heading: 0, seenAt: now - ago * HOUR, active });
  return {
    generatedAt: now, sections: [{ id: 1, area: 'Deštné', closed: false, groomedAt: now - 20 * HOUR, lengthKm: 9, line: [] }, { id: 2, area: 'Deštné', closed: true, groomedAt: now - 200 * HOUR, lengthKm: 2, line: [] }],
    summary: { totalKm: 163.6, km24h: 21.4, km72h: 48.4, lastGroomedAt: now - 7 * HOUR }, groomers: [g('111', 'Rolba Deštné', [1212, 1288], 0.01, true), g('113', 'Rolba Říčky', null, 44)],
    news: [{ id: 'f1', text: 'Ukázkový příspěvek.\n👉 Deštné: mlha, +2 °C\n👉 Šerlich – Velká Deštná: 46 cm sněhu. ' + 'Podmínky jsou dobré, místy je sníh umrzlý a na sjezdech opatrně. '.repeat(6), at: now - 6 * HOUR, source: 'Facebook', url: 'https://www.facebook.com/bezky.destne' }, { id: 'b1', text: 'Starší ukázková zpráva o úpravě tratí.', at: now - 120 * HOUR, source: 'bezkyorlickehory.cz', url: 'https://bezkyorlickehory.cz' }],
    sources: [{ id: 'bezky', name: 'Běžky v Orlických horách', url: 'https://bezkyorlickehory.cz', ok: true, fetchedAt: now, dataAt: now }, { id: 'facebook', name: 'Facebook Běžky Deštné', url: 'https://www.facebook.com/bezky.destne', ok: false, fetchedAt: now, dataAt: now, error: 'Uložené příspěvky, automatické stahování zatím není zapnuté' }],
  };
}
