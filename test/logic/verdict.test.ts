import { describe, expect, it } from 'vitest';
import type { Forecast, HourPoint, Status } from '../../src/shared/types.ts';
import { HOUR, addDays, pragueTime } from '../../src/logic/format.ts';
import { operationAt, snowLine, stateAt, split } from '../../src/logic/state.ts';
import { dayVerdict, rateDay } from '../../src/logic/verdict.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';

const D = '2026-12-27', at = (h: number, d = D) => pragueTime(d, h);
/** předpověď, kde je každá hodina stejná, s přepisem pro vybrané hodiny */
function flat(p: Partial<HourPoint>, over: (h: number, day: number) => Partial<HourPoint> = () => ({})): Forecast {
  const f = fixtureForecast(at(12));
  for (const k of ['vrchol', 'nahore', 'dole'] as const) f.levels[k].hours = f.levels[k].hours.map((h, i) => ({ ...h, precip: 0, kind: null, snowCm: 0, rainMm: 0, gust: 20, cloud: 60, cloudLow: 20, visibility: 20000, humidity: 80, temp: -3, ...p, ...over(i % 24, Math.floor(i / 24) - 1), t: h.t }));
  return f;
}
const status = (now: number, edit: (s: Status) => void = () => {}) => { const s = fixtureStatus(now); edit(s); return s; };
const rain = (mm: number): Partial<HourPoint> => ({ precip: mm, kind: 'dest', rainMm: mm, temp: 4 });

describe('verdikt', () => {
  it('mráz, sucho a skoro vše otevřené je dobrý nebo skvělý den', () => {
    const v = rateDay(addDays(D, 2), at(12), status(at(12)), flat({}));
    expect(['dobre', 'skvele']).toContain(v.level); expect(v.reasons[0]).toBe('V plánu 7 z 10 sjezdovek a 4 z 5 vleků.');
  });
  it('čerstvý sníh přes noc zmíní i v titulku', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat({}, (h, d) => (d === 1 && h < 8 ? { precip: 1, kind: 'snih', snowCm: 1 } : {})));
    expect(v.level).toBe('skvele'); expect(v.title).toBe('Zítra do čerstvého sněhu'); expect(v.reasons.join(' ')).toContain('8 cm');
  });
  it('vydatný déšť → titulek řekne, že má pršet', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat(rain(1)));
    expect(v.level).toBe('spisne'); expect(v.title).toContain('má pršet');
  });
  it('mrholení rozložené po setinách do celého dne výpočet nerozbije', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat(rain(0.05)));
    expect(v.reasons.join(' ')).toContain('Občas může zamrholit.');
  });
  it('ani náhodné počasí ho nerozbije', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const wet = rnd() * rnd(), t = rnd() * 30 - 18, f = flat({}, () => { const mm = rnd() < .5 ? wet * rnd() : 0; return { precip: mm, rainMm: t > 0 ? mm : 0, snowCm: t > 0 ? 0 : mm, temp: t + rnd() * 4, gust: rnd() * 110, visibility: rnd() < .1 ? null : rnd() * 20000, humidity: 70 + rnd() * 30 }; });
      for (let d = 0; d < 4; d++) { const v = rateDay(addDays(D, d), at(rnd() * 24), status(at(12)), f); expect(v.title).toBeTruthy(); expect(v.reasons.join(' ')).not.toMatch(/undefined|NaN/); }
    }
  });
  it('odpolední déšť → lepší je dopoledne', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat({ temp: 1 }, h => (h >= 13 ? { ...rain(0.8), temp: 2 } : {})));
    expect(v.level).toBe('jdeto'); expect(v.window).toEqual({ from: 8.5, to: 13 }); expect(v.reasons.join(' ')).toContain('od 13:00');
  });
  it('obleva a noční mráz → tvrdá trať', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat({ temp: -2 }, (h, d) => (d === 0 && h >= 10 && h <= 18 ? { temp: 5 } : {})));
    expect(v.reasons.join(' ')).toContain('přimrzlo');
  });
  it('silné nárazy varují před zastavením lanovek', () => {
    const v = rateDay(addDays(D, 1), at(12), status(at(12)), flat({ gust: 85 }));
    expect(v.reasons.join(' ')).toContain('lanovky můžou stát'); expect(['jdeto', 'spisne']).toContain(v.level);
  });
  it('ani nejhorší počasí nikoho neodrazuje natvrdo: titulek řekne, co čekat, a varování zůstane v důvodech', () => {
    const wind = rateDay(addDays(D, 1), at(12), status(at(12)), flat({ gust: 100, temp: 0.5, ...{ cloudLow: 95, humidity: 99 } }, () => ({ rainMm: 0.13, precip: 0.13, kind: 'dest' as const })));
    expect(wind.level).toBe('spisne'); expect(wind.title).toBe('Zítra bude hodně foukat'); expect(wind.reasons.join(' ')).toMatch(/nárazy až 100\skm\/h, lanovky můžou stát/);
    const today = rateDay(D, at(7), status(at(7)), flat({ gust: 100, temp: 0.5, cloudLow: 95, humidity: 99, rainMm: 0.13, precip: 0.13, kind: 'dest' })); expect(today.title).toBe('Dnes hodně fouká');
    for (const f of [flat(rain(1)), flat({ gust: 100, ...rain(0.3) }), flat({ gust: 90, temp: 8 })]) for (const d of [0, 1, 2]) expect(rateDay(addDays(D, d), at(7), status(at(7)), f).title).not.toMatch(/spíš ne|radši ne/);
  });
  it('dnešní měření nad nulou → mokrý sníh', () => {
    const now = at(12), v = dayVerdict(D, now, status(now), flat({ temp: 2.5 }));
    expect(v.title).toBe('Jezdí se, ale sníh je mokrý'); expect(v.reasons.join(' ')).toContain('Nahoře i dole je nad nulou');
  });
  it('zavřený areál', () => {
    const now = at(12), s = status(now, s => { s.resort.lifts.forEach(l => (l.open = false)); s.resort.pistes.forEach(p => (p.open = false)); for (const i of [0, 2]) { s.resort.plan[i].day = []; s.resort.plan[i].evening = []; } });
    expect(dayVerdict(D, now, s, flat({})).title).toBe('Dnes se nejezdí');
    expect(rateDay(addDays(D, 2), now, s, flat({})).level).toBe('zavreno');
  });
  it('když jede jen večer, řekne to', () => {
    const now = at(12), s = status(now, s => (s.resort.plan[2].day = []));
    expect(rateDay(addDays(D, 2), now, s, flat({})).title).toBe('V úterý jen večer, od 18:00');
  });
  it('v noci hlášené „vše stojí“ nezmění hodnocení dne na zavřeno', () => {
    const now = at(22), s = status(now, s => { s.resort.lifts.forEach(l => (l.open = false)); s.resort.pistes.forEach(p => (p.open = false)); });
    expect(dayVerdict(D, now, s, flat({})).title).toBe('Dnes už je dojeto');
    expect(operationAt(at(7), at(7), s).open['vlek:11']).toBe(true);
  });
  it('po zavření mluví o večeru a pak o zítřku', () => {
    expect(dayVerdict(D, at(17), status(at(17)), flat({})).title).toBe('Večer se jezdí od 18:00');
    expect(dayVerdict(D, at(19), status(at(19)), flat({})).title).toBe('Večerní lyžování do 21:00');
    const v = dayVerdict(D, at(22), status(at(22)), flat({}));
    expect(v.title).toBe('Dnes už je dojeto'); expect(v.reasons[0]).toMatch(/^Zítra/);
  });
  it('mimo plán a bez předpovědi nic neslibuje', () => {
    const now = at(12), v = rateDay(addDays(D, 6), now, status(now, s => (s.resort.plan = s.resort.plan.slice(0, 3))), flat({}));
    expect(v.title).toMatch(/počasí$/); expect(v.reasons[0]).toContain('nezveřejnil');
    expect(rateDay(addDays(D, 1), now, status(now), null).level).toBe('neznamo');
    expect(rateDay(addDays(D, 1), now, null, null).level).toBe('neznamo');
  });
});

describe('stav v čase', () => {
  it('teď bere měření, později předpověď', () => {
    const now = at(13), s = status(now), f = flat({});
    const a = stateAt(now, now, s, f); expect(a.live).toBe(true); expect(a.levels.nahore).toMatchObject({ source: 'mereno', temp: 2, snowCm: 27, place: 'Luisino údolí' });
    const b = stateAt(now + 5 * HOUR, now, s, f); expect(b.levels.nahore).toMatchObject({ source: 'predpoved', temp: -3, snowCm: null });
  });
  it('staré měření nevydává za aktuální', () => {
    const now = at(13), s = status(now, s => s.stations.forEach(x => { x.at = now - 5 * HOUR; x.history = []; }));
    expect(stateAt(now, now, s, flat({})).levels.dole.source).toBe('predpoved');
  });
  it('fáze dne a provoz', () => {
    const s = status(at(13));
    expect([7, 10, 17, 19, 22].map(h => operationAt(at(h), at(13), s).phase)).toEqual(['pred', 'den', 'pauza', 'vecer', 'po']);
    expect(operationAt(at(10), at(13), s)).toMatchObject({ running: true, known: 'hlaseni' });
    expect(operationAt(at(10), at(13), s).open['vlek:8']).toBe(false);
    expect(operationAt(at(19), at(13), s).open['sjezdovka:1']).toBe(false);
    expect(operationAt(at(22), at(13), s).running).toBe(false);
    expect('serlich:vlek' in operationAt(at(10, addDays(D, 2)), at(13), s).open).toBe(false);
  });
  it('hranice sněžení', () => {
    const p = (k: (HourPoint['kind'])[], t = [3, 2, 0]) => [656, 893, 1105].map((elevation, i) => ({ elevation, kind: k[i], temp: t[i] }));
    expect(snowLine(p(['snih', 'snih', 'snih']))).toBe(-Infinity); expect(snowLine(p(['dest', 'dest', 'dest']))).toBe(Infinity);
    expect(snowLine(p(['dest', 'smisene', 'snih']))).toBe(893); expect(snowLine(p(['dest', 'dest', 'snih']))).toBe(999);
    expect(snowLine(p([null, null, null]))).toBeCloseTo(999, 0);
  });
  it('samotné KIDDO neznamená, že se jezdí', () => {
    const x = split(fixtureStatus(at(12)).resort); expect([x.pistes.length, x.lifts.length, x.kidPistes.length, x.kidLifts.length]).toEqual([9, 4, 1, 1]);
    const s = fixtureStatus(at(12)); for (const y of [...s.resort.pistes, ...s.resort.lifts]) y.open = y.name === 'KIDDO';
    s.resort.plan = s.resort.plan.map(x => ({ ...x, evening: [] }));
    const v = rateDay(D, at(12), s, null); expect(v.level).toBe('zavreno'); expect(v.reasons).toEqual(['V provozu je jen dětské hřiště KIDDO.']);
  });
});
