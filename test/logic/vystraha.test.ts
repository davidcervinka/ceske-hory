/** Výstraha ČHMÚ v hodnocení dne: co se napíše a jak to dnem pohne. */
import { describe, expect, it } from 'vitest';
import type { WindWarning } from '../../src/shared/types.ts';
import { addDays, pragueTime } from '../../src/logic/format.ts';
import { dayVerdict, rateDay } from '../../src/logic/verdict.ts';
import { STREDISKA } from '../../src/strediska/index.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';

const D = '2026-12-27', X = addDays(D, 1), at = (h: number, d = D) => pragueTime(d, h), f = fixtureForecast(at(12));
for (const k of ['vrchol', 'nahore', 'dole'] as const) f.levels[k].hours = f.levels[k].hours.map(h => ({ ...h, precip: 0, kind: null, snowCm: 0, rainMm: 0, gust: 20, cloud: 60, cloudLow: 20, visibility: 20000, humidity: 80, temp: -3 }));
const rate = (w: Partial<WindWarning>) => rateDay(X, at(12), { ...fixtureStatus(at(12)), wind: [{ from: at(21), to: at(12, X), gustKmh: 90, outlook: true, ...w }] }, f), calm = rateDay(X, at(12), fixtureStatus(at(12)), f);

describe('výstraha ČHMÚ před větrem', () => {
  it('jde na první místo důvodů, sníží hodnocení a doporučí klidnější hodiny', () => {
    const v = rate({}); expect(v.reasons[0]).toBe('ČHMÚ předběžně varuje před větrem do 12:00, nárazy kolem 90 km/h. Lanovky můžou stát.');
    expect(v.windy).toBe(true); expect(v.rank!).toBeLessThan(calm.rank! - 1.5); expect(v.window).toEqual({ from: 12, to: 16 });
  });
  it('když předpověď čeká víc než výstraha, ukáže obojí mezi prvními důvody a upozorní na silný vítr', () => {
    const strong = structuredClone(f); strong.levels.nahore.hours = strong.levels.nahore.hours.map(h => ({ ...h, gust: 112 }));
    const go = (gustKmh: number) => dayVerdict(X, at(12), { ...fixtureStatus(at(12)), wind: [{ from: at(21), to: at(12, X), gustKmh, outlook: false }] }, strong), v = go(70);
    expect(v.reasons.slice(0, 2)).toEqual(['ČHMÚ varuje před větrem do 12:00, nárazy kolem 70 km/h. Lanovky můžou stát.', 'Nahoře nárazy až 112 km/h.']);
    expect(v.title).toContain('ale čekejte silný vítr'); expect(go(110).reasons.join(' ')).not.toContain('Nahoře nárazy');
  });
  it('den s výstrahou není zelený, ani když přes noc nasněží', () => {
    const fresh = structuredClone(f); for (const k of ['vrchol', 'nahore', 'dole'] as const) fresh.levels[k].hours = fresh.levels[k].hours.map(h => ({ ...h, snowCm: h.t < at(6, X) ? 1 : 0 }));
    const wind = [{ from: at(21), to: at(12, X), gustKmh: 70, outlook: false }];
    expect(['dobre', 'skvele']).toContain(rateDay(X, at(12), fixtureStatus(at(12)), fresh).level); expect(rateDay(X, at(12), { ...fixtureStatus(at(12)), wind }, fresh).level).toBe('jdeto');
  });
  it('odliší předběžné varování od výstrahy a řekne, od kdy platí', () => expect(rate({ outlook: false, gustKmh: null, from: at(13, X), to: null }).reasons[0]).toBe('ČHMÚ varuje před větrem od 13:00. Lanovky můžou stát.'));
  it('výstraha mimo provozní dobu dnem nehne', () => { for (const w of [{ to: at(7, X) }, { from: at(17, X), to: at(23, X) }]) expect(rate(w)).toEqual(calm); });
  it('výstraha do odvolání neplatí na celý týden', () => { const s = { ...fixtureStatus(at(12)), wind: [{ from: at(8), to: null, gustKmh: 80, outlook: false }] }; expect(rateDay(X, at(12), s, f).windy).toBe(true); expect(rateDay(addDays(D, 3), at(12), s, f).windy).toBe(false); });
});

describe('odkud fouká: zkušenost místních z Deštného', () => {
  const blow = (dir: number | ((h: number) => number), gust = 95) => { const g = structuredClone(f); g.levels.nahore.hours = g.levels.nahore.hours.map((h, i) => ({ ...h, gust, dir: typeof dir === 'number' ? dir : dir(i) })); return g; };
  const wind = [{ from: at(21), to: at(12, X), gustKmh: 70, outlook: false }], s = { ...fixtureStatus(at(12)), windLocal: STREDISKA.destne.windLocal }, plain = fixtureStatus(at(12));
  it('jihozápad: řekne, že areál většinou netrápí, a o stojících lanovkách mlčí; titulek a hodnocení se nemění', () => {
    const v = rateDay(X, at(12), { ...s, wind }, blow(245)), w = rateDay(X, at(12), { ...plain, wind }, blow(245));
    expect(v.reasons.slice(0, 2)).toEqual(['ČHMÚ varuje před větrem do 12:00, nárazy kolem 70 km/h.', 'Nahoře nárazy až 95 km/h. Od jihu a jihozápadu ale vítr areál většinou netrápí.']);
    expect([v.title, v.level, v.rank, v.windy]).toEqual([w.title, w.level, w.rank, w.windy]);
    expect(rateDay(X, at(12), { ...s, wind }, blow(200, 40)).reasons[0]).toBe('ČHMÚ varuje před větrem do 12:00, nárazy kolem 70 km/h. Od jihu a jihozápadu ale vítr areál většinou netrápí.');
  });
  it('severovýchod je nejhorší, čistý západ ani stáčející se vítr za krytý nepovažuje', () => {
    expect(rateDay(X, at(12), s, blow(45)).reasons[0]).toBe('Nahoře nárazy až 95 km/h, lanovky můžou stát. Vítr od severovýchodu je pro areál nejhorší.');
    for (const d of [270, 315, (h: number) => (h % 2 ? 230 : 280)]) expect(rateDay(X, at(12), s, blow(d)).reasons[0]).toBe('Nahoře nárazy až 95 km/h, lanovky můžou stát.');
  });
  it('v klidný den a jinde než v Deštném o směru nemluví', () => {
    expect(rateDay(X, at(12), s, blow(45, 20)).reasons.join(' ')).not.toMatch(/netrápí|nejhorší/); expect(rateDay(X, at(12), plain, blow(230)).reasons.join(' ')).not.toMatch(/netrápí|nejhorší/);
    expect(Object.values(STREDISKA).filter(r => r.windLocal).map(r => r.slug)).toEqual(['destne']);
  });
});
