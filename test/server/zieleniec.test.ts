import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { loadStatus } from '../../lib/stav.ts';
import { CATALOG, RAPORT, asleep, evenings, isEvening, message, parseReport, zieleniec } from '../../lib/strediska/zieleniec.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';

/** Hlášení z 2. 1. 2027 v 11:10, za provozu: jede 24 z 31 vleků a 36 ze 47 sjezdovek. */
const RAW = readFileSync(new URL('./fixtures/zieleniec/raport.json', import.meta.url), 'utf8'), R = parseReport(RAW), DNES = '2027-01-02';
const at = (d: string, h: number) => pragueTime(d, h), ALL = [...CATALOG.pistes, ...CATALOG.lifts];
type Json = { updated_at: string; global: Record<string, unknown>; resorts: Record<string, { lifts: { name: string; status: unknown; slopes: { name: string; status: unknown; snow_depth_from: unknown }[] }[] }> };
/** hlášení se změnou */
const edit = (f: (d: Json) => void): string => { const d = JSON.parse(RAW) as Json; f(d); return JSON.stringify(d); };
const each = (d: Json, f: (x: { name: string; status: unknown }) => void) => { for (const r of Object.values(d.resorts)) for (const l of r.lifts) { f(l); l.slopes.forEach(f); } };

describe('hlášení arény', () => {
  it('pozná všech 47 sjezdovek a 31 vleků a sedí se součty, které aréna píše sama', () => {
    const open = (a: { id: string }[]) => a.filter((x) => R.open[x.id]).length, g = (JSON.parse(RAW) as Json).global;
    expect([CATALOG.pistes.length, CATALOG.lifts.length]).toEqual([g.slopes_total, g.lifts_total]); expect([open(CATALOG.pistes), open(CATALOG.lifts)]).toEqual([g.slopes_open, g.lifts_open]);
    expect(ALL.filter((x) => R.open[x.id] === undefined).map((x) => x.id)).toEqual([]); expect(Object.keys(R.open)).toHaveLength(78); expect(Object.keys(R.snow)).toHaveLength(47);
    expect(R).toMatchObject({ snowMin: 30, snowMax: 90, temp: -1.3, savedAt: Date.parse('2027-01-02T10:10:42.842Z') });
  });
  it('u sjezdovky bere nejnižší výšku sněhu', () => { expect(R.snow['sjezdovka:32']).toBe(55); expect(R.open['sjezdovka:34']).toBe(false); expect(R.open['vlek:w6']).toBe(false); });
  it('neznámé slovo není „zavřeno“', () => {
    const y = parseReport(edit((d) => each(d, (x) => { if (x.name === 'W5 Prawa') x.status = 'maintenance'; if (x.name === 'Piątka') x.status = null; }))); expect([y.open['sjezdovka:32'], y.open['vlek:w5']]).toEqual([null, null]); expect(y.open['sjezdovka:33']).toBe(true);
  });
  it('sníh bez čísla nebo nula se nevypíše', () => { const y = parseReport(edit((d) => { for (const r of Object.values(d.resorts)) for (const l of r.lifts) for (const s of l.slopes) s.snow_depth_from = 0; d.global.snow_depth_min = null; d.global.temperature_c = null; })); expect(y.snow).toEqual({}); expect(message(y)).toBeNull(); expect(y.temp).toBeNull(); });
  it('jinou stránku, chybějící čas a přejmenované sjezdovky odmítne', () => {
    for (const s of ['<html>Przerwa techniczna</html>', '', 'null', '[]']) expect(() => parseReport(s), s).toThrow(/winterpol\.eu/); expect(() => parseReport(edit((d) => { d.updated_at = ''; }))).toThrow(/chybí čas/);
    expect(() => parseReport(edit((d) => each(d, (x) => { x.name = `Nowa ${x.name}`; })))).toThrow(/poznáváme jen 0 z 78/); expect(() => parseReport(edit((d) => each(d, (x) => { x.status = 'unknown'; })))).toThrow(/nerozumíme/);
  });
  it('zpráva je česky a neopisuje polský text', () => expect(message(R)).toBe('Na sjezdovkách aréna hlásí 30–90 cm sněhu, u každé píšeme nejnižší hodnotu.'));
});

describe('provozní doba podle ceníku', () => {
  it('v hlavní sezoně se svítí každý den, jindy od pátku do neděle', () => {
    expect(['2026-12-18', '2026-12-19', '2026-12-21', '2027-01-05', '2027-02-28', '2027-03-01', '2027-03-04', '2027-03-05', '2027-03-07'].map(isEvening)).toEqual([true, true, true, true, true, false, false, true, true]);
    expect(evenings('2027-02-27')).toEqual(['2027-02-27', '2027-02-28', '2027-03-05', '2027-03-06', '2027-03-07', '2027-03-12']);
  });
  it('v noci zavřená aréna neznamená, že se nejezdí', () => {
    const shut = parseReport(edit((d) => each(d, (x) => { x.status = 'closed'; }))); expect([8, 21].map((h) => asleep(shut, at(DNES, h)))).toEqual([true, true]); expect([9, 12, 18].map((h) => asleep(shut, at(DNES, h)))).toEqual([false, false, false]);
    expect(asleep(shut, at('2027-03-02', 17))).toBe(true); expect(asleep(shut, at('2027-05-10', 21))).toBe(false); expect(asleep(R, at(DNES, 21))).toBe(false);
  });
});

describe('stav střediska', () => {
  const T = at(DNES, 11) + 15 * 60_000;
  const serve = (raw: string) => vi.stubGlobal('fetch', (u: string | URL) => (String(u) === RAPORT ? Promise.resolve(new Response(raw)) : Promise.reject(new Error('síť nejde'))));
  beforeEach(() => { vi.useFakeTimers({ now: T, shouldAdvanceTime: true }); clearCache(); }); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });
  it('za provozu ukáže, co jede, sníh a teplotu; výstrahy ČHMÚ pro Polsko ani nestahuje, ani neuvádí', async () => {
    const asked: string[] = []; vi.stubGlobal('fetch', (u: string | URL) => { asked.push(String(u)); return String(u) === RAPORT ? Promise.resolve(new Response(RAW)) : Promise.reject(new Error('síť nejde')); });
    const s = await loadStatus('zieleniec', T), op = operationAt(T, T, s); expect(op.phase).toBe('den'); expect(s.resort.pistes.filter((x) => op.open[x.id])).toHaveLength(36); expect(s.resort.lifts.filter((x) => op.open[x.id])).toHaveLength(24);
    expect(s.sources.map((x) => [x.id, x.ok])).toEqual([['areal', true], ['chmu', false]]); expect(s.wind).toEqual([]); expect(asked.some((u) => /vystrahy|warnings|alerts/i.test(u))).toBe(false); expect(zieleniec.orp).toBeNull();
    expect(s.stations.find((x) => x.owner === 'areal')).toMatchObject({ name: 'Zieleniec', elevation: 910, temp: -1.3, snowCm: null }); expect(s.resort.unknown).toBeUndefined();
  });
  it('večer počítá jen s osvětlenými sjezdovkami', async () => { serve(RAW); const s = await loadStatus('zieleniec', T), e = at(DNES, 18), op = operationAt(e, T, s); expect(op.phase).toBe('vecer'); expect(op.open['sjezdovka:32']).toBe(true); expect(op.open['sjezdovka:27']).toBe(false); });
  it('tři hodiny starému hlášení nevěří', async () => { serve(RAW); const s = await loadStatus('zieleniec', at(DNES, 15)); expect([...s.resort.pistes, ...s.resort.lifts].every((x) => x.open === null && !('snowCm' in x && x.snowCm))).toBe(true); expect(s.sources[0]).toMatchObject({ ok: false }); expect(s.stations.some((x) => x.owner === 'areal')).toBe(false); });
  it('mapa a seznam mají stejné sjezdovky a vleky, názvy i barvy', () => {
    const n = JSON.parse(readFileSync('public/data/zieleniec/sit.json', 'utf8')) as Network, pick = (a: { id: string; code: string | null; name: string }[]) => a.map((x) => `${x.id} ${x.code} ${x.name}`).sort();
    expect(pick(n.pistes as never)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts as never)).toEqual(pick(CATALOG.lifts)); for (const x of n.pistes) expect(x.difficulty, x.id).toBe(CATALOG.pistes.find((y) => y.id === x.id)?.difficulty);
    const lit = new Set(n.lamps?.flatMap((x) => x.lights)); expect(CATALOG.pistes.filter((x) => !x.lit && lit.has(x.id)).map((x) => x.id)).toEqual([]);
  });
});
