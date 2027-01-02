import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { headline } from '../../lib/og.ts';
import { CATALOG, type Item, dayOpen, eveningPlan, eveningToday, message, parsePage, parseWeather, pec, toLifts, toPistes, toPlan, toStations, confirmedText } from '../../lib/strediska/pec.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/pec/${n}.json`, import.meta.url), 'utf8');
const S = fx('slopes'), L = fx('lifts'), W = fx('pocasi');
/** ukázky jsou ze středy 30. 12. 2026, výpočet API z 21:35:16 */
const DAY = '2026-12-30', AT = Date.parse('2026-12-30T21:35:16+01:00'), T = AT + 60_000;
const slopes = () => parsePage(S, 40, 'sjezdovky').items, lifts = () => parsePage(L, 30, 'lanovky').items;
const find = (a: Item[], code: string) => a.find((x) => x.designation.toLowerCase() === code.toLowerCase())!;
const codes = (a: { code: string }[]) => a.map((x) => x.code).sort((x, y) => x.localeCompare(y, 'cs', { numeric: true }));
type Session = NonNullable<NonNullable<Item['operations']>['sessions']>[number];
const day = (s: Partial<Session>): Item => ({ ...find(lifts(), 'A1'), operations: { sessions: [{ session: 'day', status: 'open', reason: null, ...s }] } });

describe('odpověď API', () => {
  it('nese jen SkiResort, Malá Úpa je jiný areál', () => {
    expect(slopes()).toHaveLength(56); expect(lifts()).toHaveLength(41);
    expect(JSON.parse(S).data.length).toBeGreaterThan(56);
    expect([...slopes(), ...lifts()].some((x) => x.areaId === 'area:mala-upa')).toBe(false);
    expect(parsePage(S, 40, 'sjezdovky').dataAt).toBe(AT);
  });
  it('při změně nebo výpadku spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>', 40, 'sjezdovky')).toThrow();
    expect(() => parsePage('{"data":[]}', 40, 'sjezdovky')).toThrow(/čas dat/);
    expect(() => parsePage(`{"meta":{"dataAsOf":"${DAY}T21:35:16+01:00"}}`, 40, 'sjezdovky')).toThrow(/chybí sjezdovky/);
    expect(() => parsePage(`{"meta":{"dataAsOf":"${DAY}T21:35:16+01:00"},"data":[]}`, 40, 'sjezdovky')).toThrow(/jen 0/);
    expect(() => parseWeather('{}')).toThrow(/počasí/);
  });
});

describe('jezdí, nebo ne', () => {
  it('počty odpovídají souhrnu areálu', () => {
    const p = toPistes(slopes(), T), l = toLifts(lifts(), T), n = (a: { area?: string; open: boolean | null }[], area: string) => a.filter((x) => x.area === area && x.open).length;
    expect(['Černá hora', 'Pec pod Sněžkou', 'Velká Úpa', 'Černý Důl', 'Svoboda nad Úpou'].map((a) => [n(p, a), n(l, a)])).toEqual([[12, 9], [14, 13], [3, 3], [3, 3], [1, 1]]);
    expect([...p, ...l].every((x) => x.open !== null)).toBe(true);
  });
  it('po zavírací době platí, jak se jezdilo přes den', () => {
    expect(dayOpen(day({ status: 'closed', reason: 'outside-hours', sourceStatus: 'open' }), T)).toBe(true);
    expect(dayOpen(day({ status: 'closed', reason: 'outside-hours', sourceStatus: 'closed' }), T)).toBe(false);
    expect(dayOpen(day({ status: 'closed', reason: 'outside-hours', sourceStatus: null }), T)).toBeNull();
  });
  it('dočasné zastavení není „jezdí“, částečný provoz ano', () => {
    expect(dayOpen(day({ status: 'hold', reason: 'weather-wind' }), T)).toBe(false);
    expect(dayOpen(day({ status: 'partial' }), T)).toBe(true);
    expect(dayOpen(day({ status: 'closed', reason: null }), T)).toBe(false);
  });
  it('neznámé, nepotvrzené nebo chybějící hlášení je bez dat', () => {
    for (const s of [{ status: 'unknown' }, { status: 'maintenance' }, { status: 'toString' }, { stale: true }, { reason: 'not-confirmed-today' }, { reason: 'schedule-unconfirmed' }, { validUntil: 'zítra' }]) expect(dayOpen(day(s), T)).toBeNull();
    expect(dayOpen({ ...day({}), operations: null }, T)).toBeNull();
    expect(dayOpen({ ...day({}), operations: { sessions: [] } }, T)).toBeNull();
  });
  it('platnost má půlhodinovou rezervu na mezipaměť, přes půlnoc ne', () => {
    const at = (hhmm: string, d = DAY) => Date.parse(`${d}T${hhmm}:00+01:00`), x = day({ validUntil: `${DAY}T10:05:16+01:00` }), night = day({ status: 'closed', reason: 'outside-hours', sourceStatus: 'open', validUntil: '2026-12-31T00:00:00+01:00' });
    expect([at('10:00'), at('10:09'), at('10:35'), at('10:36')].map((t) => dayOpen(x, t))).toEqual([true, true, true, null]);
    expect([at('23:59'), at('00:00', '2026-12-31'), at('00:05', '2026-12-31')].map((t) => dayOpen(night, t))).toEqual([true, null, null]);
  });
});

describe('známý seznam', () => {
  const bare = <X extends { id: string }>(a: X[]) => a.map((x) => ({ ...x, open: null })).sort((x, y) => x.id.localeCompare(y.id));
  it('odpovídá API', () => {
    expect(bare(toPistes(slopes(), T))).toEqual(bare(CATALOG.pistes));
    expect(bare(toLifts(lifts(), T))).toEqual(bare(CATALOG.lifts));
  });
  it('má stejná id, názvy a barvy jako mapa; jen pás Panorama v ní není', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/pec/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes));
    expect(key(net.lifts)).toEqual(key(CATALOG.lifts.filter((x) => x.code !== 'A13')));
    expect(net.cameras.map((c: { id: string }) => c.id).sort()).toEqual(pec.cameras.map((c) => c.id).sort());
  });
  it('sjezdovce s neznámou obtížností nechá barvu ze seznamu, novou bez obtížnosti nekreslí', () => {
    const a = toPistes([{ ...find(slopes(), '4a'), difficulty: 'freeride' }, { ...find(slopes(), '4a'), designation: '99a', difficulty: 'freeride' }], T);
    expect(a.map((x) => [x.code, x.difficulty])).toEqual([['4a', 'cerna']]);
  });
});

describe('večerní lyžování', () => {
  const lit = (date: string) => codes([...slopes(), ...lifts()].filter((x) => eveningPlan(x, date)).map((x) => ({ code: x.designation })));
  it('rozvrh po dnech: svátky, pravidelné večery i dny bez večera', () => {
    expect(lit('2026-12-24')).toEqual([]);
    expect(lit('2026-12-31')).toEqual(expect.arrayContaining(['1b', '2a', '2d', '14b', 'A2', 'B1', 'B8', 'D3']));
    expect(lit('2027-01-03')).toEqual([]);
    expect(lit('2027-01-05')).toEqual(['2d', '14b', 'B8', 'D3']);
    expect(lit('2027-01-06')).toEqual(expect.arrayContaining(['1b', '2a', 'A2', 'B1'])); expect(lit('2027-01-06')).not.toContain('14b');
    expect(eveningPlan(find(lifts(), 'A2'), '2026-12-31')).toEqual({ from: '18:00', to: '21:00' });
  });
  it('výjimka na datum přebije pravidlo, nestrukturovaný rozvrh nečteme', () => {
    const rule = { validFrom: '2026-12-01', opens: '18:00', closes: '21:00', exceptions: [{ date: '2027-01-06', closed: true }, { date: '2027-01-07', opens: '17:00', closes: '20:00' }] }, x = (parse: string): Item => ({ ...day({}), operations: { operatingSchedules: [{ session: 'night', parse, rules: [rule] }] } });
    expect(['2027-01-05', '2027-01-06', '2027-01-07'].map((d) => eveningPlan(x('structured'), d))).toEqual([{ from: '18:00', to: '21:00' }, null, { from: '17:00', to: '20:00' }]);
    expect(eveningPlan(x('text'), '2027-01-05')).toBeNull();
  });
  it('dnešní hlášení má přednost před rozvrhem', () => {
    const x = find(slopes(), '14b'), noon = Date.parse(`${DAY}T12:00:00+01:00`), tonight = (s: Partial<Session>): Item => ({ ...x, operations: { ...x.operations, sessions: [{ session: 'evening', status: 'closed', reason: null, ...s }] } });
    expect(eveningToday(x, DAY, noon)).toEqual({ from: '18:00', to: '21:00' });
    expect(eveningToday(tonight({}), DAY, noon)).toBeNull();
    expect(eveningToday(tonight({ status: 'hold', reason: 'weather-wind' }), DAY, noon)).toBeNull();
    expect(eveningToday(tonight({ status: 'unknown' }), DAY, noon)).toEqual({ from: '18:00', to: '21:00' });
  });
  it('staré „ne“, které API samo přebíjí rozvrhem, večer neruší', () => {
    const x = find(slopes(), '1b'); expect(x.operations?.sessions?.find((s) => s.session === 'evening')).toMatchObject({ sourceStatus: 'closed', basis: 'official-schedule' });
    expect(eveningToday(x, DAY, T)).toEqual({ from: '18:00', to: '21:00' });
  });
});

describe('plán', () => {
  it('dnešek z hlášení, další dny jako odhad, večery z rozvrhu', () => {
    const { plan, hoursEvening } = toPlan(slopes(), lifts(), DAY, T);
    expect(plan.map((x) => x.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']);
    expect(plan.map((x) => !!x.guess)).toEqual([false, ...Array(8).fill(true)]);
    expect(plan[0]!.day).toHaveLength(33 + 29); expect(plan[0]!.evening).toContain('vlek:a2');
    expect(plan[4]!.evening).toEqual([]); expect(plan[6]!.evening.sort()).toEqual(['sjezdovka:14b', 'sjezdovka:2d', 'vlek:b8', 'vlek:d3']);
    expect(hoursEvening).toEqual({ from: '18:00', to: '21:00' });
  });
  it('když nejede nic, neslibuje další dny', () => {
    const off = (a: Item[]) => a.map((x) => ({ ...x, operations: { sessions: [{ session: 'day', status: 'closed', reason: null }] } }));
    expect(toPlan(off(slopes()), off(lifts()), DAY, T)).toEqual({ plan: [], hoursEvening: null });
  });
});

describe('sníh, vítr a teploměry', () => {
  const w = () => parseWeather(W);
  it('sníh jen jako rozpětí za části areálu', () => {
    expect(message(w(), lifts(), T)).toBe('Sníh na sjezdovkách: Černá hora 70 až 115\u00a0cm, Pec pod Sněžkou 80 až 140\u00a0cm, Velká Úpa 50 až 100\u00a0cm, Černý Důl 50 až 80\u00a0cm, Svoboda nad Úpou 35 až 75\u00a0cm.');
    expect(toPistes(slopes(), T).every((x) => x.snowCm === null)).toBe(true);
    expect(message(w(), [], Date.parse('2027-01-03T10:00:00+01:00'))).toBeNull();
  });
  it('lanovky stojící kvůli větru vyjmenuje', () => {
    expect(message([], [day({ status: 'hold', reason: 'weather-wind' }), find(lifts(), 'A2')], T)).toBe('Kvůli větru stojí A1 Černohorský Express.');
  });
  it('vlastní čidla jen čerstvá', () => {
    expect(toStations(w(), T)).toMatchObject([{ id: 'stred', elevation: 1260, temp: -0.1, owner: 'areal' }, { id: 'dole', elevation: 800, temp: 1.6, owner: 'areal' }]);
    expect(toStations(w(), T + 4 * 3_600_000)).toEqual([]);
  });
});

describe('načtení', () => {
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    const k = u.includes('/slopes') ? 'S' : u.includes('/lifts') ? 'L' : 'W', b = over[k] ?? { S, L, W }[k];
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  const all = (r: Awaited<ReturnType<typeof pec.load>>) => [...r.resort.pistes, ...r.resort.lifts];
  beforeEach(() => clearCache());
  afterEach(() => vi.unstubAllGlobals());
  it('přizná, kdy areál provoz naposledy sám hlásil', async () => {
    const at = (code: string, t: string): Item => { const x = day({ lastConfirmedAt: t }); return { ...x, areaId: code }; }, now = Date.parse('2026-12-31T11:00:00+01:00');
    const items = [at('area:cerna-hora', '2026-12-24T21:08:16+01:00'), at('area:cerna-hora', '2026-12-30T10:13:06+01:00'), at('area:svoboda', '2026-12-17T19:26:47+01:00')];
    expect(confirmedText(items, now)).toBe('Provoz areál naposledy hlásil: Černá hora 30.\u00a012., Svoboda nad Úpou 17.\u00a012.');
    expect(confirmedText([at('area:pec', '2026-12-31T07:00:00+01:00')], now)).toBeNull(); expect(confirmedText([day({})], now)).toBeNull();
    const add = (body: string) => { const j = JSON.parse(body); for (const x of j.data) for (const s of x.operations?.sessions ?? []) s.lastConfirmedAt = '2026-12-27T09:53:38+01:00'; return JSON.stringify(j); };
    serve({ S: add(S), L: add(L) }); const r = await pec.load(T); expect(r.sources[0]).toMatchObject({ ok: true, dataAt: Date.parse('2026-12-27T09:53:38+01:00') }); expect(r.resort.message).toMatch(/Provoz areál naposledy hlásil: Černá hora 27\.\u00a012\./);
    expect(r.resort.lifts.some((x) => x.open)).toBe(true);
  });
  it('složí stav, uvede zdroj a čas výpočtu', async () => {
    serve(); const r = await pec.load(T);
    expect(r.sources).toMatchObject([{ id: 'areal', name: 'SkiResort ČERNÁ HORA – PEC (MEGA PLUS s.r.o.), data.skiresort.cz', ok: true, dataAt: AT }]);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, summed: true, seasonEnd: null });
    expect(all(r)).toHaveLength(97); expect(all(r).every((x) => x.area)).toBe(true);
    const own = r.resort.lifts.filter((x) => x.hours); expect(own.length).toBeGreaterThan(0); expect(own.every((x) => x.hours!.day?.from !== '08:30' || x.hours!.day?.to !== '16:00')).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/\.jpe?g|panomax|livestream/i);
  });
  it('po zavření ani večer netvrdí, že se nejezdilo', async () => {
    serve(); const r = await pec.load(T), st: Status = { generatedAt: T, resort: r.resort, serlich: { open: null, hours: null, liftsText: null, groomingText: null }, stations: [], sources: r.sources };
    const phase = (hhmm: string) => operationAt(Date.parse(`${DAY}T${hhmm}:00+01:00`), T, st).phase;
    expect([phase('07:00'), phase('11:00'), phase('17:00'), phase('19:00'), phase('21:45')]).toEqual(['pred', 'den', 'pauza', 'vecer', 'po']);
    const h = headline(st, T); expect(h.title).toBe('Dnes už je zavřeno'); expect(h.sub ?? '').not.toMatch(/Zítra se jezdí/);   // zítřek je jen odhad
  });
  it('když API neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, L: 503, W: 503 }); const r = await pec.load(T);
    expect(all(r)).toHaveLength(97); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ plan: [], hoursEvening: null, message: null });
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('výpadek jednoho seznamu nestrhne druhý, plán ale neskládá z půlky', async () => {
    serve({ S: 500 }); const r = await pec.load(T);
    expect(r.resort.lifts.filter((x) => x.open)).toHaveLength(29); expect(r.resort.pistes.every((x) => x.open === null)).toBe(true);
    expect(r.resort.plan).toEqual([]); expect(r.sources[0]!.ok).toBe(false);
  });
  it('bez počasí jede dál', async () => {
    serve({ W: 500 }); const r = await pec.load(T);
    expect(r.sources[0]!.ok).toBe(true); expect(r.stations).toEqual([]); expect(r.resort.message).toBeNull();
  });
  it('odpověď starou přes hodinu nevydává za dnešek', async () => {
    serve(); const r = await pec.load(AT + 61 * 60_000);
    expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.resort.plan).toEqual([]);
    expect(r.sources[0]).toMatchObject({ ok: false, dataAt: AT, error: expect.stringContaining('2026-12-30 21:35') });
  });
  it('kamery uvádějí jako zdroj stránky areálu', () => {
    expect(pec.cameras).toHaveLength(5);
    expect(pec.cameras.every((c) => /^https:\/\/www\.skiresort\.cz\/skiarealy\/[\w/-]+$/.test(c.pageUrl))).toBe(true);
  });
});
