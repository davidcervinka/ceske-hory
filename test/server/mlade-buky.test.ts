import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { headline, renderOg } from '../../lib/og.ts';
import { CATALOG, dnes, fresh, message, mladeBuky, parseProvoz, parseSnih, snowNote } from '../../lib/strediska/mlade-buky.ts';
import { operationAt } from '../../src/logic/state.ts';
import { rateDay } from '../../src/logic/verdict.ts';
import { mladeBuky as misto } from '../../src/strediska/mlade-buky.ts';
import type { Network, Status } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/mlade-buky/${n}`, import.meta.url), 'utf8');
const P = fx('provoz.json'), S = fx('snih.json'), at = (s: string) => Date.parse(`${s}:00+01:00`), NOW = at('2026-12-30T23:37'), TODAY = '2026-12-30';
const ALL = ['1', '2', '3', '4', '5', 'a', 'b', 'c', 'd', 'e'], EVENING = ['1', '3', 'a', 'b'], codes = (ids: string[]) => ids.map((x) => x.split(':')[1]!).sort();
/* Ukázka je z večera po zavření. Provoz přes den z ní skládáme podle toho, jak stavům rozumí stránka areálu. */
type Raw = any;
const cs = (value: string) => [{ lang: 'en', value: 'x' }, { lang: 'cs', value }];
const edit = (when: string, f: (pool: Raw, root: Raw) => void = () => {}): string => { const d = JSON.parse(P) as Raw; d.generatedAt = new Date(at(when)).toISOString(); f(d.pools[0], d); return JSON.stringify(d); };
const items = (p: Raw): Raw[] => [...p.runs, ...p.lifts], byName = (p: Raw, n: string): Raw => items(p).find((x) => x.name[0].value === n);
/** areál běží: všechno OPEN kromě vyjmenovaných */
const running = (p: Raw, closed: string[] = []) => { p.state = 'OPEN'; for (const i of items(p)) i.state = closed.includes(i.name[0].value) ? 'CLOSED' : 'OPEN'; };
const day = (json: string, date = TODAY) => { const d = dnes(parseProvoz(json), date); return { ...d, on: codes([...d.open].filter(([, o]) => o).map(([id]) => id)), planDay: codes(d.plan?.day ?? []), planEvening: codes(d.plan?.evening ?? []) }; };

describe('dnešek', () => {
  it('po zavření je v datech všude CLOSED, dnešek ale zůstane dnem, kdy se jezdilo', () => {
    const x = parseProvoz(P); expect(x.open).toBe(false); expect([...x.pistes, ...x.lifts].every((i) => i.open === false)).toBe(true);
    expect(day(P)).toMatchObject({ on: ALL, planDay: ALL, planEvening: EVENING });
  });
  it('ráno před otevřením platí plán', () => expect(day(edit('2026-12-30T07:30'))).toMatchObject({ on: ALL, planDay: ALL, planEvening: EVENING }));
  it('v provozní době platí stav z té chvíle, i proti plánu', () => {
    expect(day(edit('2026-12-30T11:00', (p) => running(p, ['Slalomová', 'Vlek Rozárka'])))).toMatchObject({ on: ['1', '3', '4', '5', 'a', 'b', 'd', 'e'], planDay: ['1', '3', '4', '5', 'a', 'b', 'd', 'e'], planEvening: EVENING });
  });
  it('pár minut po otevření ještě nepřepnutý stav nevadí, po deseti minutách už platí', () => { expect(day(edit('2026-12-30T09:03')).on).toEqual(ALL); expect(day(edit('2026-12-30T09:12')).on).toEqual([]); });
  it('omezený provoz: vlek od deseti', () => {
    const late = (p: Raw) => { const f = p.blocks[0].facilities[2]; f.state = 'LIMITED'; f.from = '10:00'; };
    const early = day(edit('2026-12-30T09:20', (p) => { running(p, ['Vlek Rozárka']); late(p); })); expect(early.later).toEqual(new Map([['vlek:c', '10:00']])); expect(early.on).toEqual(ALL);
    expect(day(edit('2026-12-30T10:30', (p) => { running(p, ['Vlek Rozárka']); late(p); })).on).not.toContain('c');
    expect(day(edit('2026-12-30T11:00', (p) => { running(p); byName(p, 'Centrální').state = 'LIMITED'; })).on).toEqual(ALL);
  });
  it('večer jede, co areál hlásí večer; o dni to nic nemění', () => {
    const x = day(edit('2026-12-30T19:00', (p) => running(p, ['Rozárka', 'Slalomová', 'Kidpark', 'School Buky plácek', 'Vlek Rozárka', 'Pás Buky', 'School Buky Lift'])));
    expect(x).toMatchObject({ on: ALL, planEvening: ['1', 'a', 'b'] });
  });
  it('neznámý stav je „nevíme“, ne zavřeno', () => {
    const x = day(edit('2026-12-30T11:00', (p) => { running(p); byName(p, 'Centrální').state = 'WINDHOLD'; byName(p, 'Lanovka Buky').state = 'constructor'; })); expect(x.open.get('sjezdovka:1')).toBeNull(); expect(x.open.get('vlek:a')).toBeNull(); expect(x.on).toHaveLength(8);
    const y = day(edit('2026-12-30T07:30', (p) => { p.blocks[0].facilities[0].state = 'WINDHOLD'; })); expect(y.plan).toBeNull(); expect([...y.open.values()].every((o) => o === null)).toBe(true);
    const z = day(edit('2026-12-30T11:00', (p) => { running(p, ['Rozárka']); p.blocks[0].facilities[0].state = 'WINDHOLD'; })); expect(z.plan).toBeNull(); expect(z.on).toHaveLength(9);
    expect(day(edit('2026-12-30T07:30', (p) => { p.blocks[1].kind = 'SUNRISE'; })).plan).toBeNull(); expect(day(edit('2026-12-30T07:30', (p) => { delete p.blocks[0].facilities; })).plan).toBeNull();
  });
  it('mimo sezonu nejede nic', () => expect(day(edit('2026-12-30T11:00', (p) => { p.state = 'OUT_OF_SEASON'; p.blocks = []; }))).toMatchObject({ on: [], planDay: [], planEvening: [] }));
  it('po půlnoci se starými daty platí rozpis na nový den', () => expect(day(P, '2026-12-31')).toMatchObject({ on: ALL, planDay: ALL, planEvening: ['1', '2', '3', 'a', 'b'] }));
});

describe('výluka', () => {
  const stop = (back: Raw) => (p: Raw) => { p.reason = cs('Silný vítr'); p.nextOpen = back; };
  it('přes den stojí všechno, večer jen když se do té doby má jet', () => {
    expect(day(edit('2026-12-30T11:00', stop({ date: TODAY, from: '18:00', kind: 'NIGHT' })))).toMatchObject({ on: [], planDay: [], planEvening: EVENING });
    expect(day(edit('2026-12-30T11:00', stop({ date: '2026-12-31', from: '09:00', kind: 'DAY' })))).toMatchObject({ on: [], planEvening: [] }); expect(day(edit('2026-12-30T11:00', stop(null)))).toMatchObject({ on: [], planEvening: [] });
  });
  it('dny před obnovením provozu nejedou, i když v rozpisu zůstaly', async () => {
    const x = parseProvoz(edit('2026-12-30T07:00', stop({ date: '2027-01-01', from: '18:00', kind: 'NIGHT' }))); expect(dnes(x, TODAY).plan).toMatchObject({ day: [], evening: [] }); expect(dnes(x, '2026-12-31').plan).toMatchObject({ day: [], evening: [] });
    expect(dnes(x, '2027-01-01').plan).toMatchObject({ day: [] }); expect(dnes(x, '2027-01-01').plan!.evening).toHaveLength(5); expect(dnes(x, '2027-01-02').plan!.day).toHaveLength(10);
  });
  it('hlášená až večer: nevíme, jestli se přes den jezdilo, a tak to netvrdíme', () => { const x = day(edit('2026-12-30T21:30', stop({ date: '2026-12-31', from: '09:00', kind: 'DAY' }))); expect(x.plan).toBeNull(); expect([...x.open.values()].every((o) => o === null)).toBe(true); });
  it('důvod u areálu, který hlásí OPEN, nic nezavře', () => { const x = day(edit('2026-12-30T11:00', (p) => { stop({ date: '2026-12-31', from: '09:00', kind: 'DAY' })(p); running(p); })); expect(x).toMatchObject({ on: ALL, planEvening: EVENING }); });
  it('zpráva řekne důvod i obnovení', () => {
    const x = parseProvoz(edit('2026-12-30T11:00', stop({ date: TODAY, from: '18:00', kind: 'NIGHT' }))); expect(message(x, [], { from: '09:00', to: '16:00' }, at('2026-12-30T11:00'))).toBe('Areál hlásí: „Silný vítr“, znovu má jet dnes od 18:00.');
  });
});

describe('seznam', () => {
  it('známý seznam má stejná id, názvy a barvy jako mapa i jako data areálu', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/mlade-buky/sit.json', import.meta.url), 'utf8')) as Network, key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts)); expect(net.cameras.map((c: { id: string }) => c.id)).toEqual(mladeBuky.cameras.map((c) => c.id));
    const x = parseProvoz(P), bare = (a: { id: string; name: string; lengthM: number | null }[]) => a.map((i) => [i.id, i.name, i.lengthM]); expect(bare(x.pistes)).toEqual(bare(CATALOG.pistes)); expect(bare(x.lifts)).toEqual(bare(CATALOG.lifts));
    // co večer svítí, vyplývá z rozpisu večerního lyžování
    expect([...x.pistes, ...x.lifts].filter((i) => i.lit).map((i) => i.id)).toEqual(['sjezdovka:1', 'sjezdovka:2', 'sjezdovka:3', 'vlek:a', 'vlek:b']); expect([...CATALOG.pistes, ...CATALOG.lifts].filter((i) => i.lit)).toHaveLength(5);
  });
  it('přejmenovaná sjezdovka zůstane na svém místě, nová dostane vlastní id', () => {
    const x = parseProvoz(edit('2026-12-30T11:00', (p) => { running(p); byName(p, 'Rozárka').name = cs('Rozárka nová'); p.lifts.push({ id: 'n', name: cs('Vlek Šmejkalka'), type: 'TOW', lengthM: 300, state: 'OPEN', reason: null }); }));
    expect(x.pistes.find((i) => i.id === 'sjezdovka:3')).toMatchObject({ name: 'Rozárka nová', code: '3', open: true }); expect(x.lifts.at(-1)).toMatchObject({ id: 'vlek:vlek-smejkalka', code: 'V', lengthM: 300, open: true, lit: false });
    expect(() => parseProvoz(edit('2026-12-30T11:00', (p) => p.runs.push({ id: 'n', name: cs('Nová'), difficulty: 'PURPLE', lengthM: 1, state: 'OPEN', reason: null })))).toThrow(/neznámá obtížnost/);
  });
  it('při změně dat spadne, místo aby hlásil zavřeno', () => {
    expect(() => parseProvoz('<html>')).toThrow(); expect(() => parseProvoz('{"pools":[]}')).toThrow(/chybí Ski Buky/); expect(() => parseProvoz(edit('2026-12-30T11:00', (p) => { p.runs = []; }))).toThrow(/chybí Ski Buky/); expect(() => parseProvoz(edit('2026-12-30T11:00', (_, d) => { delete d.date; }))).toThrow(/nemá datum/);
  });
});

describe('sníh', () => {
  const x = parseProvoz(P), s = parseSnih(S);
  it('střední hodnota s dnem měření, výukové plácky číslo nemají', () => { expect(s.map((q) => q.cm)).toEqual([130, 65, 83]); expect(() => parseSnih('{}')).toThrow(/jiný tvar/); expect(parseSnih(S.replace('"median":130', '"median":"mnoho"')).map((q) => q.cm)).toEqual([65, 83]); });
  it('po týdnu číslo zmizí a zpráva řekne proč', () => {
    expect(s.map((q) => fresh(q, NOW))).toEqual([true, true, false]);
    expect(snowNote(s, x, NOW)).toBe('Výšku sněhu na sjezdovkách areál měřil 27. 12., u každé je střední hodnota. U sjezdovky Rozárka je poslední měření z 23. 12., starší než týden neukazujeme.');
    expect(snowNote(s, x, at('2027-01-10T12:00'))).toBe('U sjezdovek Centrální, Slalomová a Rozárka je poslední měření z 23. 12. a 27. 12., starší než týden neukazujeme.'); expect(snowNote(s, x, at('2026-12-28T12:00'))).toBe('Výšku sněhu na sjezdovkách areál měřil 23. 12. a 27. 12., u každé je střední hodnota.'); expect(snowNote([], x, NOW)).toBeNull();
  });
});

describe('zpráva', () => {
  const H = { from: '09:00', to: '16:00' };
  it('oznámení, důvod u vleku a jiná provozní doba v dalších dnech', () => {
    const x = parseProvoz(edit('2026-12-30T11:00', (p, d) => { running(p, ['Vlek Rozárka']); byName(p, 'Vlek Rozárka').reason = cs('Porucha'); d.notice = { severity: 'INFO', reason: cs('Parkujte u bobové dráhy'), note: null, until: null }; p.upcoming[1].blocks[0].from = '10:00'; }));
    expect(message(x, [], H, at('2026-12-30T11:00'))).toBe('Na webu stojí: „Parkujte u bobové dráhy“. Vlek Rozárka: Porucha. 1. 1. se jezdí 10:00–16:00.'); expect(message(parseProvoz(P), [], H, NOW)).toBeNull();
  });
});

describe('načtení', () => {
  const asked: string[] = [];
  const serve = (ops: string | number = P, snow: string | number = S) => vi.stubGlobal('fetch', async (u: string) => { asked.push(u); const b = u.includes('/operations') ? ops : u.includes('/snow/') ? snow : 404; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); });
  const all = (r: Awaited<ReturnType<typeof mladeBuky.load>>) => [...r.resort.pistes, ...r.resort.lifts], status = (r: Awaited<ReturnType<typeof mladeBuky.load>>, now: number): Status => ({ generatedAt: now, resort: r.resort, sources: r.sources, serlich: null, stations: [] });
  const clock = (t: number) => vi.useFakeTimers({ now: t, toFake: ['Date'] });
  beforeEach(() => { clearCache(); asked.length = 0; clock(NOW); }); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('složí stav, plán, večery a sníh ze dvou dotazů', async () => {
    serve(); const r = await mladeBuky.load(NOW); expect(asked).toEqual(['https://api-access-control.breadlove.cz/operations?days=14', 'https://weather.mladebuky.cz/snow/current']); expect(r.sources).toMatchObject([{ id: 'areal', ok: true, fetchedAt: NOW, dataAt: Date.parse('2026-12-30T22:36:24.705Z') }]);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, summed: true, seasonEnd: null }); expect(all(r).every((x) => x.open)).toBe(true); expect(r.resort.pistes.map((x) => x.snowCm)).toEqual([130, 65, null, null, null]);
    // v pondělí a v úterý se večer nelyžuje
    expect(r.resort.plan.map((d) => [d.date.slice(5), d.day.length, d.evening.length])).toEqual([['12-30', 10, 4], ['12-31', 10, 5], ['01-01', 10, 5], ['01-02', 10, 5], ['01-03', 10, 4], ['01-04', 9, 0], ['01-05', 9, 0], ['01-06', 9, 4]]);
  });
  it('po zavření stránka ani náhled netvrdí, že se dnes nejezdí', async () => {
    serve(); const s = status(await mladeBuky.load(NOW), NOW), on = (t: string) => operationAt(at(t), NOW, s), lit = (t: string) => codes(Object.entries(on(t).open).filter(([, o]) => o).map(([id]) => id));
    expect(on('2026-12-30T23:37').phase).toBe('po'); expect(on('2026-12-30T11:00')).toMatchObject({ phase: 'den', running: true }); expect(on('2026-12-30T19:00').phase).toBe('vecer'); expect(lit('2026-12-30T19:00')).toEqual(EVENING); expect(lit('2026-12-31T19:00')).toEqual(['1', '2', '3', 'a', 'b']);
    expect(on('2027-01-04T19:00').phase).toBe('po'); expect(lit('2027-01-04T11:00')).not.toContain('c'); expect(rateDay(TODAY, NOW, s, null).title).toBe('Dnes se jezdí'); expect(headline(s, NOW)).toEqual({ title: 'Dnes už je zavřeno', sub: 'Zítra se jezdí od 9:00' });
  });
  it('vlek od deseti dostane vlastní provozní dobu', async () => {
    const t = at('2026-12-30T09:20'); clock(t); serve(edit('2026-12-30T09:20', (p) => { running(p, ['Vlek Rozárka']); const f = p.blocks[0].facilities[2]; f.state = 'LIMITED'; f.from = '10:00'; }));
    const s = status(await mladeBuky.load(t), t); expect(s.resort.lifts[2]).toMatchObject({ open: true, hours: { day: { from: '10:00', to: '16:00' }, evening: null } }); expect(operationAt(t, t, s).open['vlek:c']).toBe(false); expect(operationAt(at('2026-12-30T10:10'), t, s).open['vlek:c']).toBe(true);
  });
  it('výluka přes den: nejezdí se', async () => {
    const t = at('2026-12-30T11:00'); clock(t); serve(edit('2026-12-30T11:00', (p) => { p.reason = cs('Silný vítr'); p.nextOpen = { date: '2026-12-31', from: '09:00', kind: 'DAY' }; })); const s = status(await mladeBuky.load(t), t);
    expect(rateDay(TODAY, t, s, null).title).toBe('Dnes se nejezdí'); expect(s.resort.message).toContain('Areál hlásí: „Silný vítr“, znovu má jet 31. 12. od 9:00.');
  });
  it('stará data o dnešku nic neříkají, plán ještě den ano', async () => {
    serve(edit('2026-12-30T18:30')); const r = await mladeBuky.load(NOW); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: 'poslední data o provozu jsou z 30. 12. 18:30' }); expect(r.resort.plan).toHaveLength(8); expect(r.resort.message).toBeNull();
    clearCache(); serve(edit('2026-12-29T18:30')); expect((await mladeBuky.load(NOW)).resort.plan).toEqual([]);
  });
  it('bez sněhu zůstane stav; bez stavu ani číslo sněhu', async () => {
    serve(P, 503); const r = await mladeBuky.load(NOW); expect(r.sources[0]!.ok).toBe(true); expect(r.resort).toMatchObject({ message: null }); expect(r.resort.pistes.every((x) => x.open && x.snowCm === null)).toBe(true);
    clearCache(); serve(503); const b = await mladeBuky.load(NOW); expect(b.resort).toMatchObject({ pistes: CATALOG.pistes, lifts: CATALOG.lifts, plan: [], hoursEvening: null, message: null }); expect(b.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('sdílecí obrázek se vykreslí', async () => { serve(); const jpg = await renderOg(status(await mladeBuky.load(NOW), NOW), misto, NOW); expect([...jpg.subarray(0, 2)]).toEqual([0xff, 0xd8]); });
  it('kamery jsou jen odkazy a výšky sedí s mapou', () => { expect(mladeBuky.cameras.every((c) => !c.allowed && c.snapshot === null && c.fogAt === undefined && !/holidayinfo|dc=/.test(c.pageUrl))).toBe(true); expect(misto.levels).toMatchObject({ vrchol: { elevation: 588 }, nahore: { elevation: 586 }, dole: { elevation: 478 } }); });
});
