import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, hoursOn, LANOVKY, lipno, message, parseDays, parseLifts, parsePistes, parseState, parseTimetable, TRATE } from '../../lib/strediska/lipno.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';

// výřezy stránek z 30. 12. 2026; ostatní stavy mají stejnou podobu jako starší verze webu (web.archive.org, zimy 2023/24 až 2025/26)
const fx = (n: string) => readFileSync(new URL(`./fixtures/lipno/${n}.html`, import.meta.url), 'utf8'), S = fx('sjezdovky'), L = fx('lanovky');
const swap = (html: string, a: string | RegExp, b: string) => { const out = html.replace(a, b); expect(out).not.toBe(html); return out; };
const lift = (html: string, code: string, title: string, key: string) => swap(html, new RegExp(`title="[^"]*" class="provoz__lanovky provoz__lanovky--[\\w-]+">&nbsp;</span></td><td>${code}<`), `title="${title}" class="provoz__lanovky provoz__lanovky--${key}">&nbsp;</span></td><td>${code}<`);
const allPistes = (html: string, title: string, key: string) => swap(html, /title="(?:Otevřeno|Zavřeno)" class="provoz__sjezdovky provoz__sjezdovky--[\w-]+"/g, `title="${title}" class="provoz__sjezdovky provoz__sjezdovky--${key}"`);
const DAY = { from: '08:30', to: '16:00' }, EVE = { from: '18:00', to: '21:00' }, T = Date.parse('2026-12-30T10:00:00+01:00');

describe('tabulka sjezdovek', () => {
  const { pistes, snowCm } = parsePistes(S);
  it('stav, pořadí a sníh', () => {
    expect(pistes.map((x) => x.code)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '9a', '10', '11', '12a', '12b', '13', '14']); expect(snowCm).toBe(65);
    expect(pistes.filter((x) => x.state === false).map((x) => x.code)).toEqual(['5', '6', '12a', '12b']); expect(pistes.filter((x) => x.state === true)).toHaveLength(12);
  });
  it('obtížnost: mezistupeň je ten těžší, Střecha má vlastní značku', () => {
    const d = Object.fromEntries(pistes.map((x) => [x.code, x.difficulty])); expect(d).toMatchObject({ 1: 'cervena', 2: 'modra', 5: 'cerna', 9: 'modra', 11: 'cervena', '12a': 'cervena', '12b': 'modra' });
  });
  it('stránka bez tabulky, s jinými sloupci nebo zkrácená je chyba', () => {
    expect(() => parsePistes('<html></html>')).toThrow(/chybí tabulka/); expect(() => parsePistes(L)).toThrow(/chybí tabulka „Sjezdovka“/);
    expect(() => parsePistes(swap(S, '<td>172 m</td>', ''))).toThrow(/jiné sloupce/); expect(() => parsePistes(swap(S, /(?:<tr><td>[\s\S]*?<\/tr>){12}/, ''))).toThrow(/jen 4 řádků/);
  });
});

describe('stav', () => {
  const cell = (title: string, key: string) => `<span data-placement="top" data-toggle="tooltip" title="${title}" class="provoz__lanovky provoz__lanovky--${key}">&nbsp;</span>`;
  it('zavřená lanovka má popisek Zavřeno a značku mimo-provoz', () => { expect(parseState(cell('Zavřeno', 'mimo-provoz'), '')).toBe(false); expect(parseState(cell('Mimo provoz', 'mimo-provoz'), '')).toBe(false); expect(parseState(cell('Otevřeno', 'v-provozu'), '')).toBe(true); });
  it('zavřeno platí podle popisku i u víkendové nebo nové značky', () => { expect(parseState(cell('Zavřeno', 'provoz-so-ne'), '')).toBe(false); expect(parseState(cell('Zavřeno', 'udrzba'), '')).toBe(false); });
  it('víkendová značka platí jen ve své dny', () => { expect(parseState(cell('Otevřeno', 'provoz-pa-ne'), '')).toEqual([5, 6, 0]); expect(parseState(cell('Otevřeno', 'provoz-so-ne'), '')).toEqual([6, 0]); });
  it('co neznáme, je chyba, ne „zavřeno“', () => {
    for (const [t, k] of [['Připravujeme', 'pripravujeme'], ['Otevřeno', 'mimo-provoz'], ['Otevřeno', 'castecne'], ['Zavřeno', 'v-provozu'], ['', ''], ['Otevřeno', 'provoz-xx-ne']]) expect(() => parseState(cell(t!, k!), 'lanovka A'), `${t} ${k}`).toThrow(/neznámý stav.*lanovka A/);
  });
});

describe('lanovky a provozní doba', () => {
  const v = parseLifts(L), a = v.hours['vlek:a'];
  it('kódy, délky a hodiny; Lipenská má skutečných 400 m, ne délku sjezdovky', () => {
    expect(v.lifts.map((x) => [x.code, x.name, x.lengthM, x.perHour, x.state])).toEqual([['A', 'Lanovka Lipno Express', 1220, 2400, true], ['B', 'Lanovka Promenádní', 871, 2000, true], ['C', 'Lanovka Střecha', 865, 2400, true], ['D', 'Lanovka Lipenská', 400, 1200, true], ...[['E', 38], ['F', 28], ['G', 70], ['H', 45]].map(([c, m]) => [c, 'Fox park pás', m, 1200, true])]);
    expect(L).toContain('<td>Lanová dráha Lipenská</td><td>800 m</td>'); expect(parseLifts(swap(L, '<td>800 m</td>', '<td>412 m</td>')).lifts[3]!.lengthM).toBe(412);
    expect(Object.keys(v.hours).sort()).toEqual(['vlek:a', 'vlek:b', 'vlek:c', 'vlek:d']); expect(v).toMatchObject({ summer: false, snowCm: 65 });
  });
  it('večer jezdí denně kromě Štědrého dne a Silvestra', () => {
    expect(hoursOn(a, '2026-12-30')).toEqual({ day: DAY, evening: EVE, note: '' });
    for (const d of ['2026-12-24', '2026-12-31']) expect(hoursOn(a, d)).toEqual({ day: DAY, evening: null, note: '' });
    expect(hoursOn(a, '2027-01-01').evening).toEqual(EVE); expect(hoursOn(v.hours['vlek:b'], '2026-12-30')).toEqual({ day: { from: '08:30', to: '15:45' }, evening: null, note: '' });
  });
  const tab = (...rows: string[][]) => parseTimetable(`<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`);
  it('dny bez večera i ve vlastních řádcích, jak je web psal dřív', () => {
    const t = tab(['Od zahájení provozu', 'denně', '8:30 - 16:00'], ['Večerní lyžování', 'denně', '18:00 - 21:00'], ['24. 12. 2024', '', 'Večerní lyžování MIMO PROVOZ'], ['31. 12. 2024', '', 'Večerní lyžování MIMO PROVOZ']);
    expect(t.off).toEqual(['12-24', '12-31']); expect(hoursOn(t, '2026-12-31')).toMatchObject({ day: DAY, evening: null }); expect(hoursOn(t, '2027-01-02').evening).toEqual(EVE);
    expect(hoursOn(tab(['Večerní lyžování mimo provoz', 'denně', '18:00 - 21:00']), '2027-01-02').evening).toBeNull();
  });
  it('období a dny v týdnu, přesnější datum má přednost', () => {
    const t = tab(['1.6.26 - 26.6.26', 'PO - PÁ', '9:45 / 10:30 / 11:30'], ['', 'SO - NE', '9:45 - 19:15'], ['4.6.26', 'denně', '10:00 - 18:00'], ['27.6.26 - 30.8.26', 'denně', '9:45 - 19:15']);
    expect(hoursOn(t, '2026-06-07').day).toEqual({ from: '09:45', to: '19:15' }); expect(hoursOn(t, '2026-06-04').day).toEqual({ from: '10:00', to: '18:00' }); expect(hoursOn(t, '2026-07-15').day).toEqual({ from: '09:45', to: '19:15' });
    expect(hoursOn(t, '2026-06-08')).toEqual({ day: null, evening: null, note: 'Provozní doba podle webu: 1.6.26 - 26.6.26, PO - PÁ, 9:45 / 10:30 / 11:30.' }); expect(hoursOn(t, '2026-12-30')).toEqual({ day: null, evening: null, note: '' });
    expect([parseDays('denně'), parseDays('SO + NE'), parseDays('neděle - čtvrtek'), parseDays('dle počasí')]).toEqual([[1, 2, 3, 4, 5, 6, 0], [6, 0], [0, 1, 2, 3, 4], null]);
  });
  it('večer s poznámkou, které nerozumíme, neslíbí, jen ji ocituje', () => {
    const t = tab(['V provozu', 'denně', '8:30 - 16:00'], ['V provozu', 'denně', '18:00 - 21:00 jen při dobrých podmínkách']);
    expect(hoursOn(t, '2026-12-30')).toEqual({ day: DAY, evening: null, note: 'Večerní lyžování podle webu: 18.00–21.00, jen při dobrých podmínkách.' });
  });
});

describe('známý seznam', () => {
  it('odpovídá tabulkám areálu', () => {
    const off = (a: { state: unknown }[]) => a.map(({ state: _, ...x }) => ({ ...x, open: null }));
    expect(off(parsePistes(S).pistes)).toEqual(CATALOG.pistes); expect(off(parseLifts(L).lifts)).toEqual(CATALOG.lifts);
  });
  it('má stejná id, názvy a barvy jako mapa; na mapě chybí jen pásy Fox parku', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/lipno/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts.filter((x) => x.name !== 'Fox park pás')));
    for (const c of net.cameras) expect(lipno.cameras.map((x) => x.id)).toContain(c.id); expect(net.lamps.every((x) => x.lights.join() === 'sjezdovka:9')).toBe(true);
  });
});

describe('zpráva', () => {
  const p = parsePistes(S), v = parseLifts(L);
  it('sníh, lanovka s jinou dobou a dny bez večera', () => {
    expect(message(p, v, '2026-12-29')).toBe('Areál hlásí 65 cm sněhu. Lanovka Promenádní jezdí 8.30–15.45.');
    expect(message(p, v, '2026-12-30')).toContain('Zítra se večer nelyžuje.'); expect(message(p, v, '2026-12-31')).toContain('Dnes večer se nelyžuje.'); expect(message(null, null, '2026-12-31')).toBeNull();
    expect(message(p, parseLifts(lift(L, 'B', 'Zavřeno', 'mimo-provoz')), '2026-12-29')).toBe('Areál hlásí 65 cm sněhu.');
  });
  it('víkendový provoz na konci zimy a letní režim webu', () => {
    expect(message(parsePistes(allPistes(S, 'Otevřeno', 'provoz-pa-ne')), null, '2027-03-17')).toBe('Areál hlásí 65 cm sněhu. Část areálu jezdí jen od pátku do neděle.');
    expect(message(null, parseLifts(swap(L, /Přepnout na léto/g, 'Přepnout na zimu')), '2027-06-01')).toContain('letní provoz');
  });
});

describe('načtení', () => {
  const urls: string[] = [];
  const serve = (over: { S?: string | number; L?: string | number } = {}) => vi.stubGlobal('fetch', async (u: string) => { urls.push(u); const b = (u === TRATE ? over.S ?? S : over.L ?? L); return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); });
  beforeEach(() => { clearCache(); urls.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  const all = (r: Awaited<ReturnType<typeof lipno.load>>) => [...r.resort.pistes, ...r.resort.lifts], status = (r: Awaited<ReturnType<typeof lipno.load>>, t: number): Status => ({ generatedAt: t, resort: r.resort, serlich: null, stations: [], sources: r.sources });
  it('dvě stránky, žádný dotaz jinam, podruhé z paměti', async () => {
    serve(); const r = await lipno.load(T);
    expect(r.sources).toEqual([{ id: 'areal', name: 'Skiareál Lipno', url: TRATE, ok: true, fetchedAt: expect.any(Number), dataAt: null }]);
    expect(r.resort).toMatchObject({ hoursDay: DAY, hoursEvening: EVE, eveningOff: ['2026-12-31'], plan: [], seasonEnd: null, summed: true });
    expect([r.resort.pistes.length, r.resort.lifts.length, r.resort.pistes.filter((x) => x.open).length, r.resort.lifts.filter((x) => x.open).length]).toEqual([16, 8, 12, 8]);
    expect(r.resort.lifts.filter((x) => x.hours).map((x) => [x.id, x.hours])).toEqual([['vlek:b', { day: { from: '08:30', to: '15:45' }, evening: null }]]);
    await lipno.load(T); expect(urls.sort()).toEqual([LANOVKY, TRATE].sort()); expect(urls.join()).not.toContain('holidayinfo');
  });
  it('Promenádní končí o čtvrt hodiny dřív, večer jede jen Lipno Express a Jezerní', async () => {
    serve(); const r = await lipno.load(T), on = (hh: number) => { const t = pragueTime('2026-12-30', hh); return operationAt(t, t, status(r, t)); };
    expect([on(15.6).open['vlek:b'], on(15.8).open['vlek:b'], on(15.8).open['vlek:a']]).toEqual([true, false, true]);
    expect(on(19).phase).toBe('vecer'); expect(Object.entries(on(19).open).filter(([, x]) => x).map(([k]) => k).sort()).toEqual(['sjezdovka:9', 'vlek:a']); expect(on(21.5)).toMatchObject({ phase: 'po', running: false });
  });
  it('Silvestr: přes den se jezdí, večer ne, a ví se to už den předem', async () => {
    serve(); const eve = await lipno.load(T), s = status(eve, T); expect(eveningFor(s, '2026-12-30')).toEqual(['sjezdovka:9', 'vlek:a']); expect(eveningFor(s, '2026-12-31')).toEqual([]); expect(eveningFor(s, '2027-01-01')).toEqual(['sjezdovka:9', 'vlek:a']);
    const n = pragueTime('2026-12-31', 11), r = await lipno.load(n), at = (hh: number) => { const t = pragueTime('2026-12-31', hh); return operationAt(t, t, status(r, t)); };
    expect(r.resort).toMatchObject({ hoursDay: DAY, hoursEvening: { from: '18:00', to: '21:00' }, eveningOff: ['2026-12-31'] }); expect(eveningFor(status(r, n), '2027-01-01')).toEqual(['sjezdovka:9', 'vlek:a']); expect(at(11).phase).toBe('den'); expect(at(19)).toMatchObject({ phase: 'po', running: false }); expect(r.resort.message).toContain('Dnes večer se nelyžuje.');
  });
  it('víkendová značka: ve středu zavřeno, v sobotu otevřeno', async () => {
    serve({ S: allPistes(S, 'Otevřeno', 'provoz-pa-ne') }); const open = async (d: string) => (await lipno.load(Date.parse(`${d}T10:00:00+01:00`))).resort.pistes.every((x) => x.open);
    expect(await open('2027-03-17')).toBe(false); expect(await open('2027-03-20')).toBe(true);
  });
  it('zavřená lanovka je zavřená, neznámá značka znamená neznámý stav', async () => {
    serve({ L: lift(L, 'D', 'Zavřeno', 'mimo-provoz') }); expect((await lipno.load(T)).resort.lifts.find((x) => x.code === 'D')!.open).toBe(false);
    clearCache(); serve({ L: lift(L, 'D', 'Připravujeme', 'pripravujeme') }); const r = await lipno.load(T);
    expect(r.resort.lifts.every((x) => x.open === null)).toBe(true); expect(r.resort.pistes.filter((x) => x.open)).toHaveLength(12); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('Připravujeme') });
    expect(r.resort).toMatchObject({ hoursDay: DAY, hoursEvening: null, message: 'Areál hlásí 65 cm sněhu.' });
  });
  it('když web neodpovídá, vrátí známý seznam s neznámým stavem', async () => {
    serve({ S: 503, L: 503 }); const r = await lipno.load(T);
    expect(all(r)).toHaveLength(24); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ hoursDay: DAY, hoursEvening: null, message: null });
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('kamery jsou jen odkazy na web areálu', () => { expect(lipno.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl.startsWith('https://www.lipno.info/webkamery-na-lipne/'))).toBe(true); });
});
