import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, doubt, kamenec, message, parseDays, parsePage, parseReport, parseState, parseTemps, type Day, type Page } from '../../lib/strediska/kamenec.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

// skutečné stránky z 30. 12. 2026 ve 23:55, zkrácené na bloky, které čteme
const fx = (n: string) => readFileSync(new URL(`./fixtures/kamenec/${n}.html`, import.meta.url), 'utf8');
const WEB = fx('uvod'), HIST = fx('historie'), TEMP = fx('teplomery'), DNES = '2026-12-30', at = (d: string, h: number) => pragueTime(d, h), NOON = at(DNES, 12);
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const PISTES = { Č1: true, Č2: false, M1: false, Č3: false, M2: false, D: true }, LIFTS = { L: true, T: false, P: true };
/** jeden řádek tabulky s jiným stavem */
const flip = (name: string, kind: string, word: string, html = WEB) => { const re = new RegExp(`(<th scope="row">${name.replaceAll('.', '\\.')}</th>(?:(?!</tr>)[\\s\\S])*?ski-status--)[\\w-]+">[^<]*`); expect(html).toMatch(re); return html.replace(re, `$1${kind}">${word}`); };
const ALL = [...CATALOG.pistes, ...CATALOG.lifts].map((x) => x.name), shut = ALL.reduce((h, n) => flip(n, 'closed', 'Mimo provoz', h), WEB);
/** stejná stránka s jiným rozpisem dnů */
const timetable = (f: (d: { hours: string[]; reason: string }, i: number) => void) => WEB.replace(/data-scs-hours="([^"]*)"/, (_, j: string) => { const o = JSON.parse(j.replaceAll('&quot;', '"')); o.days.forEach(f); return `data-scs-hours="${JSON.stringify(o).replaceAll('"', '&quot;')}"`; });

describe('sjezdovky a vleky', () => {
  it('přečte stav všech a odpovídá součtům na téže stránce', () => {
    const x = parsePage(WEB), n = (label: string) => WEB.match(new RegExp(`<span>(\\d+)</span>/(\\d+)</strong>\\s*<span class="ski-summary__label">${label}`))!.slice(1).map(Number);
    expect(states(x.pistes)).toEqual(PISTES); expect(states(x.lifts)).toEqual(LIFTS); expect(x.odd).toEqual([]);
    expect([x.pistes.filter((p) => p.open).length, x.pistes.length]).toEqual(n('Sjezdovky')); expect([x.lifts.filter((l) => l.open).length, x.lifts.length]).toEqual(n('Vleky'));
    expect(x.pistes.map((p) => ({ ...p, open: null }))).toEqual(CATALOG.pistes); expect(x.lifts.map((l) => ({ ...l, open: null }))).toEqual(CATALOG.lifts);
  });
  it('délky v seznamu dají dohromady úředních 4,59 km a 2 315 osob za hodinu', () => {
    expect(WEB).toContain('Celkem 4,59 km'); expect(CATALOG.pistes.reduce((a, p) => a + p.lengthM!, 0)).toBe(4585); expect(CATALOG.lifts.reduce((a, l) => a + l.perHour!, 0)).toBe(2315);
  });
  it('štítek a slovo musí říkat totéž, jinak nevíme', () => {
    expect(parseState('open', 'Otevřena')).toBe(true); expect(parseState('open', 'v provozu')).toBe(true); expect(parseState('closed', 'Zavřena')).toBe(false); expect(parseState('closed', 'Mimo provoz')).toBe(false);
    for (const [k, w] of [['open', 'Zavřena'], ['closed', 'v provozu'], ['partial', 'Částečně otevřena'], ['scheduled', 'Otevřena'], ['unknown', 'Neznámý'], [undefined, 'Otevřena'], ['closed', ''], ['closed', 'Uzavřena do odvolání']] as const) expect(parseState(k, w), `${k} ${w}`).toBeNull();
  });
  it('nejasný stav je neznámý a slovo areálu se objeví ve zprávě', () => {
    const x = parsePage(flip('Červená II.', 'partial', 'Částečně otevřena')); expect(states(x.pistes)).toEqual({ ...PISTES, Č2: null }); expect(message(x, null, DNES)).toContain('U sjezdovky Červená II. areál uvádí „Částečně otevřena“.');
  });
  it('novou sjezdovku a nový vlek přidá, neznámou obtížnost ohlásí', () => {
    const row = (level: string) => WEB.replace('<tr><th scope="row">Dětská</th>', `<tr><th scope="row">Černá I.</th><td class="ski-table__type"><span class="ski-difficulty" role="img" aria-label="${level}"></span></td><td><span class="ski-status ski-status--open">Otevřena</span></td></tr>$&`);
    expect(parsePage(row('těžká')).pistes.find((p) => p.name === 'Černá I.')).toEqual({ id: 'sjezdovka:cerna-i', code: 'Č', name: 'Černá I.', difficulty: 'cerna', lengthM: null, lit: false, open: true });
    expect(() => parsePage(row('expert'))).toThrow('neznámá obtížnost');
    expect(parsePage(WEB.replace('Tatrapoma FP', 'Lanovka')).lifts[1]).toMatchObject({ id: 'vlek:lanovka', open: false });
  });
  it('jinou stránku odmítne', () => {
    expect(() => parsePage('<html></html>')).toThrow('chybí sjezdovky'); expect(() => parsePage(WEB.replace(/aria-label="Vleky"/, ''))).toThrow('chybí vleky');
    expect(() => parsePage(WEB.replace(/ski-status--\w+/g, 'ski-status--jiny'))).toThrow('nerozumíme');
  });
  it('běžecká trať není mezi sjezdovkami, stav je jen ve zprávě', () => {
    const x = parsePage(WEB); expect(x.pistes.some((p) => p.name === 'Kamenecká')).toBe(false); expect(x.nordic).toEqual(['U běžecké tratě Kamenecká areál uvádí „Částečně upravené“.']);
    expect(parsePage(flip('Kamenecká', 'closed', 'Neupravená')).nordic).toEqual([]);
  });
});

describe('provozní doba', () => {
  it('osm dní s datem, večer středa, pátek a sobota', () => {
    const d = parseDays(WEB); expect(d.map((x) => x.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
    expect(d.every((x) => x.day?.from === '08:00' && x.day.to === '16:00')).toBe(true); expect(d.filter((x) => x.evening).map((x) => x.date)).toEqual(['2026-12-30', '2027-01-01', '2027-01-02', '2027-01-06']); expect(d[0]!.evening).toEqual({ from: '18:00', to: '21:00' });
  });
  it('den bez hodin je bez provozu, nečitelné hodiny jsou chyba', () => {
    expect(parseDays(timetable((d, i) => { if (i === 1) d.hours = ['', '']; }))[1]).toMatchObject({ day: null, evening: null }); expect(() => parseDays(timetable((d) => { d.hours = ['dopoledne', '']; }))).toThrow('nerozumíme'); expect(parseDays('')).toEqual([]);
  });
});

describe('historie a zpráva', () => {
  const day = (date: string, x: Partial<Day> = {}): Day => ({ date, day: { from: '08:00', to: '16:00' }, evening: null, reason: '', ...x }), page = (x: Partial<Page> = {}): Page => ({ ...parsePage(WEB), nordic: [], ...x });
  it('vezme nejnovější zprávu', () => { expect(parseReport(HIST)).toEqual({ date: DNES, min: 40, max: 60, off: 20 }); expect(() => parseReport('<table></table>')).toThrow('nejsou žádné'); });
  it('sníh z čerstvé zprávy, jinak číslo z úvodní stránky', () => {
    const r = parseReport(HIST); expect(message(page(), r, DNES)).toBe('Areál hlásí na sjezdovkách 40 až 60 cm technického sněhu, mimo ně 20 cm.');
    expect(message(page(), r, '2027-01-03')).toBe('Areál hlásí na sjezdovkách 50 cm technického sněhu.'); expect(message(page({ snow: { cm: 30, type: 'přírodní' } }), null, DNES)).toBe('Areál hlásí na sjezdovkách 30 cm sněhu (přírodní).'); expect(message(page({ snow: null }), null, DNES)).toBeNull();
  });
  it('mimořádné sdělení a dny bez provozu', () => {
    const m = message(page({ snow: null, days: [day(DNES, { reason: 'Zkrácený provoz' }), day('2026-12-31', { day: null }), day('2027-01-01')] }), null, DNES);
    expect(m).toBe('K dnešnímu provozu areál píše: „Zkrácený provoz.“ Přes den se podle rozpisu nejezdí ve čtvrtek 31. 12.');
  });
  it('po deseti dnech bez zprávy otevřeným sjezdovkám nevěří, zavřeným ano', () => {
    const r = parseReport(HIST); expect(doubt(page(), r, '2027-01-09')).toBeNull(); expect(doubt(page(), r, '2027-01-10')).toContain('z 30. 12. 2026'); expect(doubt(page(), null, '2027-01-10')).toBeNull(); expect(doubt(parsePage(shut), r, '2027-05-10')).toBeNull();
  });
});

describe('teploměry', () => {
  it('horní a dolní stanice s časem měření, třetí čidlo vynechá', () => {
    const t = parseTemps(TEMP); expect(t.map((s) => [s.id, s.temp, s.owner])).toEqual([['stred', 2.1, 'areal'], ['dole', 1.2, 'areal']]);
    expect(t[0]!.at).toBe(Date.parse('2026-12-30T23:52:43+01:00')); expect(t[0]!.history.map((h) => h.t)).toEqual([...t[0]!.history.map((h) => h.t)].sort()); expect(t[0]!.history.at(-1)).toEqual({ t: t[0]!.at, temp: 2.1, snowCm: null });
  });
  it('po Novém roce jsou prosincové řádky z loňska', () => {
    const t = parseTemps(TEMP.replace('30.12.2026', '01.01.2027').replaceAll('>30.12. 23:52:', '>01.01. 00:07:')); expect(t[0]!.at).toBe(Date.parse('2027-01-01T00:07:43+01:00')); expect(t[0]!.history[0]!.t).toBeLessThan(Date.parse('2026-12-31T00:00:00+01:00'));
  });
  it('bez hodnot nebo data je to chyba', () => { expect(() => parseTemps('')).toThrow('datum'); expect(() => parseTemps('Teplotni udaje v 23:57:13 30.12.2026')).toThrow('nejsou'); });
});

describe('celé středisko', () => {
  const serve = (x: { w?: string | number; h?: string | number; t?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const b = u === 'https://skikamenec.cz/' ? x.w ?? WEB : u.endsWith('/historie-skiarealu') ? x.h ?? HIST : u.endsWith('/thermometers/') ? x.t ?? TEMP : 404;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  }));
  const load = async (now: number, x = {}) => { serve(x); const r = await kamenec.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  const unknown = (r: { resort: Status['resort'] }) => [...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null);
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav a čas změny si nevymýšlí', async () => {
    const r = await load(at(DNES, 23.95)); expect(states(r.resort.pistes)).toEqual(PISTES); expect(states(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, eveningDays: ['2026-12-30', '2027-01-01', '2027-01-02', '2027-01-06'], summed: true, plan: [], seasonEnd: null });
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]); expect(r.stations).toHaveLength(2); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
  });
  it('po zavírací době netvrdí, že se dnes nejezdilo, i když web píše „Skiareál uzavřen“', async () => {
    expect(WEB).toContain('Skiareál uzavřen'); const night = at(DNES, 21.5), { status } = await load(night);
    expect(operationAt(night, night, status).phase).toBe('po'); expect(dayVerdict(DNES, night, status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto');
  });
  it('večer jede jen osvětlená Červená I. a LV 1000, a jen ve vypsané dny', async () => {
    const { status } = await load(NOON), on = (t: number) => { const op = operationAt(t, t, status); return [op.phase, Object.keys(op.open).filter((k) => op.open[k]).sort().join(' ')]; };
    expect(on(NOON)).toEqual(['den', 'sjezdovka:cervena-1 sjezdovka:detska vlek:lpve vlek:lv']); expect(on(at(DNES, 19))).toEqual(['vecer', 'sjezdovka:cervena-1 vlek:lv']);
    expect(eveningFor(status, '2026-12-31')).toEqual([]); expect(planFor(status, '2027-01-01')).toMatchObject({ guess: true, evening: ['sjezdovka:cervena-1', 'vlek:lv'] });
  });
  it('ve čtvrtek se večer nejezdí', async () => { const t = at('2026-12-31', 19), { status } = await load(t); expect(status.resort.eveningDays).toEqual(['2027-01-01', '2027-01-02', '2027-01-06']); expect(operationAt(t, t, status).phase).toBe('po'); });
  it('den jen s večerem nesvítí jako otevřený už ráno', async () => {
    const { status } = await load(NOON, { w: timetable((d, i) => { if (!i) d.hours[0] = ''; }) }); expect(operationAt(NOON, NOON, status).running).toBe(false); const ev = at(DNES, 19); expect(operationAt(ev, ev, status).open['sjezdovka:cervena-1']).toBe(true);
  });
  it('rozpis bez dnešních hodin a otevřené sjezdovky si odporují: nevíme', async () => { const r = await load(NOON, { w: timetable((d, i) => { if (!i) d.hours = ['', '']; }) }); expect(unknown(r)).toBe(true); expect(r.resort.message).toMatch(/^Podle provozní doby má areál dnes zavřeno/); });
  it('celý areál zavřený znamená, že se nejezdí', async () => { const r = await load(NOON, { w: shut }); expect(operationAt(NOON, NOON, r.status).phase).toBe('zavreno'); expect(dayVerdict(DNES, NOON, r.status, fixtureForecast(NOON)).title).toBe('Dnes se nejezdí'); });
  it('zapomenutou stránku neukazuje jako dnešní stav', async () => { const r = await load(at('2027-03-20', 12)); expect(unknown(r)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('zapomenutý') }); });
  it('staré teploty vynechá', async () => expect((await load(at('2026-12-31', 9))).stations).toEqual([]));
  it('výpadek historie a teploměrů nevadí, výpadek webu vrátí známý seznam bez stavu', async () => {
    const a = await load(NOON, { h: 503, t: 503 }); expect(a.sources[0]!.ok).toBe(true); expect(a.stations).toEqual([]); expect(a.resort.message).toMatch(/^Areál hlásí na sjezdovkách 50 cm/); clearCache();
    const b = await load(NOON, { w: 503 }); expect(b.resort).toMatchObject({ hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: null, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(b.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('mapa', () => {
  const n = JSON.parse(readFileSync('public/data/kamenec/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    expect([...new Set(n.lamps.flatMap((l) => l.lights))]).toEqual(CATALOG.pistes.filter((p) => p.lit).map((p) => p.id));
  });
  it('kamery jsou jen odkazy', () => { for (const c of kamenec.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://skikamenec.cz/kamery' }); for (const c of n.cameras) expect(kamenec.cameras.map((x) => x.id)).toContain(c.id); });
});
