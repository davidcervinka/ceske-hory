import { describe, expect, it } from 'vitest';
import type { Nordic, Status } from '../../src/shared/types.ts';
import type { DayBrief, PlaceBrief } from '../../src/shared/prehled.ts';
import { addDays, pragueTime } from '../../src/logic/format.ts';
import { bestDays } from '../../src/logic/nejlepsi.ts';
import { answer, compare, firstDay, knowsTrails, listOf, placeBrief, totals, within } from '../../src/logic/prehled.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { STREDISKA } from '../../src/strediska/index.ts';
import type { Slug } from '../../src/strediska/typy.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';

const D = '2026-12-27', T = pragueTime(D, 11), r = STREDISKA.destne, s = fixtureStatus(T), f = fixtureForecast(T);
const brief = (x: Status = s, now = T) => placeBrief(r, now, x, f);

describe('výtah jednoho střediska', () => {
  it('říká totéž co stránka střediska', () => {
    const b = brief(), v = dayVerdict(D, T, s, f);
    expect(b.slug).toBe('destne'); expect(b.days[0]).toMatchObject({ date: D, level: v.level, title: v.title, runs: 'jede', pistes: s.resort.pistes.filter((p) => p.open).length });
    expect(b.pistes).toBe(s.resort.pistes.length); expect(b.best?.short ?? null).toBe(bestDays(b.days.map((d) => d.date), T, s, f)?.short ?? null); expect(b.at).toBe(s.sources.find((x) => x.id === 'areal')!.fetchedAt);
  });
  it('sníh bere jen z otevřených sjezdovek', () => {
    const depth = s.resort.pistes.filter((p) => p.open && p.snowCm != null).map((p) => p.snowCm!); expect(brief().snow.pistes).toEqual(depth.length ? [Math.min(...depth), Math.max(...depth)] : null);
    expect(brief({ ...s, resort: { ...s.resort, pistes: s.resort.pistes.map((p) => ({ ...p, open: false })) } }).snow.pistes).toBeNull();
  });
  it('měřená teplota má čas, předpověď ne', () => { const b = brief(); expect(b.temp?.at).toBeTypeOf('number'); expect(brief({ ...s, stations: [] }).temp?.at).toBeNull(); });
  it('když stav neznáme, netvrdí, že se nejezdí', () => {
    const b = brief({ ...s, resort: { ...s.resort, plan: [], pistes: s.resort.pistes.map((p) => ({ ...p, open: null })), lifts: s.resort.lifts.map((l) => ({ ...l, open: null })), unknown: { why: 'Web areálu neodpovídá.', more: 'Podívejte se na web areálu.', link: { name: 'web areálu', url: 'https://example.cz' } } } });
    expect(b.days.length).toBeGreaterThan(0); for (const d of b.days) { expect(d.runs).toBe('nevime'); expect(d.pistes).toBeNull(); expect(d.level).not.toBe('zavreno'); expect(d.title).not.toMatch(/nejezd|zavřen|nejede/i); }
  });
  it('mimo provoz je jen to, co areál hlásí', () => {
    const shut = brief({ ...s, resort: { ...s.resort, plan: [], pistes: s.resort.pistes.map((p) => ({ ...p, open: false })), lifts: s.resort.lifts.map((l) => ({ ...l, open: false })) } }); expect(shut.days[0]).toMatchObject({ runs: 'nejede', pistes: 0, level: 'zavreno' });
  });
  it('mapa jen pro běžky o provozu nemluví', () => {
    const b = placeBrief(STREDISKA.hreben, T, { ...s, resort: { ...s.resort, pistes: [], lifts: [], plan: [] } }, f); expect(b.hours).toBeNull(); for (const d of b.days) expect(d).toMatchObject({ runs: 'nevime', level: 'neznamo', title: '', pistes: null });
  });
  it('úpravu stop píše jen tam, kde ji známe', () => {
    expect(brief().trails).toBeNull(); expect('trails' in placeBrief(STREDISKA.lipno, T, s, f)).toBe(knowsTrails(STREDISKA.lipno));
    const n: Nordic = { sections: [], summary: { totalKm: 0, km24h: 0, km72h: 0, lastGroomedAt: T - 3_600_000 }, groomers: [], news: [], sources: [], generatedAt: T }; expect(placeBrief(r, T, s, f, n).trails).toMatchObject({ at: T - 3_600_000 });
  });
});

const place = (slug: Slug, d: Partial<DayBrief> | null, more: Partial<PlaceBrief> = {}): PlaceBrief => ({ slug, at: T, hours: '8:30–16:00', pistes: 10, snow: { pistes: null, nature: null }, temp: null, best: null, days: d ? [{ date: D, runs: 'jede', level: 'dobre', title: 'Dnes dobré', brief: null, pistes: 5, rank: 1, ...d }] : [], ...more });
const order = (x: PlaceBrief[], sort?: Parameters<typeof compare>[3]) => [...x].sort((a, b) => compare(a, b, D, sort)).map((p) => p.slug);
describe('pořadí', () => {
  const shut = place('spicak', { runs: 'nejede', level: 'zavreno', pistes: 0 }), dunno = place('kralicak', { runs: 'nevime', level: 'neznamo', pistes: null }), ok = place('ricky', { level: 'jdeto', pistes: 9 }), good = place('bila', { pistes: 3 }), better = place('pec', { pistes: 8 });
  it('jezdí se, nevíme, stojí; uvnitř podle hodnocení a pak podle sjezdovek', () => expect(order([shut, dunno, ok, good, better])).toEqual(['pec', 'bila', 'ricky', 'kralicak', 'spicak']));
  it('velký areál ve vichřici nepředběhne menší v klidu, při podobném počasí ale vede', () => {
    const big = (rank: number) => place('zieleniec', { level: 'jdeto', pistes: 36, rank }), small = place('jizerky', { level: 'jdeto', pistes: 13, rank: 2.8 }); expect(order([big(2.1), small])).toEqual(['jizerky', 'zieleniec']); expect(order([small, big(2.7)])).toEqual(['zieleniec', 'jizerky']);
  });
  it('podle sjezdovek', () => expect(order([good, dunno, ok, better, shut], 'sjezdovky')).toEqual(['ricky', 'pec', 'bila', 'kralicak', 'spicak']));
  it('podle sněhu: na sjezdovkách, jinak v přírodě, a co stojí, zůstává dole', () => expect(order([place('bila', {}, { snow: { pistes: [20, 40], nature: { cm: 90, elevation: 1000 } } }), place('pec', {}, { snow: { pistes: null, nature: { cm: 60, elevation: 1000 } } }), ok, place('spicak', { runs: 'nejede', level: 'zavreno' }, { snow: { pistes: null, nature: { cm: 150, elevation: 1000 } } })], 'snih')).toEqual(['pec', 'bila', 'ricky', 'spicak']));
  it('středisko, které chybí úplně, je nevíme', () => expect(compare(undefined, shut, D)).toBeLessThan(0));
});
describe('odpověď pod nadpisem', () => {
  const all = [place('pec', { pistes: 8 }), place('bila', {}), place('ricky', { level: 'jdeto' }), place('kralicak', { runs: 'nevime', level: 'neznamo', pistes: null })], slugs = (x: PlaceBrief[]) => x.map((p) => p.slug);
  it('čísla počítá ze seznamu středisek, co chybí, je neznámé', () => { expect(totals(6, all, D)).toEqual({ all: 6, running: 3, unknown: 3, good: 2, windy: 0, evening: 0 }); });
  it('kde se jezdí a kde to vychází nejlíp', () => {
    const a = answer(6, all, D, T); expect(a.where).toBe('Jezdí se ve 3 ze 6 středisek, u 3 stav neznáme.'); expect(slugs(a.top)).toEqual(['pec', 'bila']); expect(a.wind).toBeNull();
    expect(slugs(answer(6, all.slice(2), D, T).top)).toEqual(['ricky']);   // dobře není nikde, tak aspoň kde to jde
    expect(answer(4, [], D, T)).toEqual({ where: 'Provoz se teď nedaří zjistit.', top: [], wind: null });
    expect(answer(1, [place('pec', { windy: true })], D, T).wind).toBe('Na většině míst fouká nebo má foukat, lanovky můžou stát.');
    expect(listOf(['Bílá', 'Lipno', 'Zadov']).join('')).toBe('Bílá, Lipno a Zadov'); expect(listOf(['Bílá'])).toEqual(['Bílá']);
  });
  it('zavřená střediska nezmiňuje', () => { const a = answer(2, [place('pec', {}), place('spicak', { runs: 'nejede', level: 'zavreno', pistes: 0 })], D, T); expect(a.where).toBe('Jezdí se v 1 ze 2 středisek.'); expect(slugs(a.top)).toEqual(['pec']); });
  it('předložka', () => expect([1, 2, 5, 12, 15, 20, 31, 34].map(within)).toEqual(['v 1', 've 2', 'v 5', 've 12', 'v 15', 've 20', 've 31', 've 34']));
});
describe('den po otevření stránky', () => {
  const o = { generatedAt: T, places: [place('pec', {})], missing: [] };
  it('přes den dnešek, po zavření zítřek', () => { expect(firstDay(o, pragueTime(D, 10))).toBe(D); expect(firstDay(o, pragueTime(D, 14.25))).toBe(D); expect(firstDay(o, pragueTime(D, 15))).toBe(addDays(D, 1)); expect(firstDay(o, pragueTime(D, 20))).toBe(addDays(D, 1)); });
  it('bez dat dnešek', () => expect(firstDay({ ...o, places: [] }, pragueTime(D, 20))).toBe(D));
});
