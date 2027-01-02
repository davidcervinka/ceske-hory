import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { renderOg } from '../../lib/og.ts';
import { CATALOG, evenings, message, parseAlert, parseDates, parseHours, parseLifts, parseNews, parseNotice, parseRule, parseSensors, parseSlopes, parseSnow, spicak, toStations, type Notice } from '../../lib/strediska/spicak.ts';
import { operationAt } from '../../src/logic/state.ts';
import { spicak as misto } from '../../src/strediska/spicak.ts';
import type { Network, Status } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/spicak/${n}`, import.meta.url), 'utf8');
const S = fx('sjezdovky.json'), L = fx('vleky.json'), D = fx('data.json'), H = fx('hodiny.html'), V = fx('vecer.html'), N = fx('novinky.html'), C = fx('clanek.html'), M = fx('mapa.html');
const NOW = Date.parse('2026-12-30T23:07:00+01:00'), SAVED = Date.parse('2026-12-30T23:00:07+01:00'), HOUR = 3_600_000, EVE = { from: '18:30', to: '21:00' };
const PISTES = ['10', '11', '2b', '3a', '5'], LIFTS = ['A', 'B', 'H', 'I'], codes = (a: { code: string; open: boolean | null }[]) => a.filter((x) => x.open).map((x) => x.code).sort();
const notice = (s: string, published = '2027-01-15') => parseNotice(`<article class="post post-large">${s}</article>`, published), plain: Notice = { at: '2027-01-15', on: [], off: [], since: null, vague: false };

describe('stav', () => {
  it('sedí s počty, které areál sám uvádí', () => {
    expect(JSON.parse(D)).toMatchObject({ slopes: '16/5', lifts: '8/4' }); const s = parseSlopes(S).open, l = parseLifts(L).open;
    expect(Object.keys(s)).toHaveLength(16); expect(Object.keys(l)).toHaveLength(8); expect(Object.values(s).filter((x) => x)).toHaveLength(5); expect(Object.values(l).filter((x) => x)).toHaveLength(4);
    expect(s['sjezdovka:4a']).toBe(false); expect(s['sjezdovka:2b']).toBe(true); expect(l['vlek:a']).toBe(true); expect(l['vlek:c']).toBe(false);
    expect(Object.keys(s).sort()).toEqual(CATALOG.pistes.map((x) => x.id).sort()); expect(Object.keys(l).sort()).toEqual(CATALOG.lifts.map((x) => x.id).sort());
  });
  it('trať má dvě otevřené značky, ostatní čísla znamenají „nevíme“, ne zavřeno', () => {
    const one = (n: string) => parseSlopes(S.replace('"slope_1a", "status": "3"', `"slope_1a", "status": "${n}"`)).open['sjezdovka:1a'], lift = (n: string) => parseLifts(L.replace('"lift_C", "status": "2"', `"lift_C", "status": "${n}"`)).open['vlek:c'];
    expect([one('1'), one('2'), one('3')]).toEqual([true, true, false]); for (const n of ['4', '5', '0', '', 'undefined', 'constructor']) expect(one(n), n).toBeNull();
    expect([lift('1'), lift('2')]).toEqual([true, false]); for (const n of ['3', '4', '']) expect(lift(n), n).toBeNull();
  });
  it('při změně souboru spadne', () => {
    expect(() => parseSlopes('<html>')).toThrow(); expect(() => parseSlopes('{}')).toThrow(/vypadá jinak/); expect(() => parseSlopes('[]')).toThrow(/rozumíme stavu jen u 0 z 0/);
    expect(() => parseSlopes(S.replaceAll('"3"', '"9"'))).toThrow(/jen u 5 z 16/); expect(() => parseLifts(S)).toThrow(/jen u 0 z 16/);
  });
  it('známý seznam má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/spicak/sit.json', import.meta.url), 'utf8')) as Network, key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts)); expect(net.cameras.every((c) => spicak.cameras.some((x) => x.id === c.id))).toBe(true);
  });
  it('sníh a provozní doba', () => {
    expect(parseSnow(D)).toBe(50); expect(parseSnow('{"snow":"-/-"}')).toBeNull(); expect(parseSnow('{}')).toBeNull();
    expect(parseHours(H)).toEqual({ from: '08:30', to: '16:00' }); expect(() => parseHours('<p>Lanovka mimo provoz</p>')).toThrow(/chybí provozní doba/);
  });
});

describe('večery', () => {
  const rule = parseRule(V), real = parseNotice(C, '2026-12-25');
  it('pravidelné dny ze stránky', () => {
    expect(rule).toEqual({ days: [3, 5, 6], hours: EVE }); expect(parseRule(V.replace('STŘEDU, P&Aacute;TEK a SOBOTU', 'ÚTERÝ a neděli')).days).toEqual([2, 0]);
    expect(() => parseRule(V.replace('V provozu', 'Mimo provoz'))).toThrow(/vypadá jinak/); expect(() => parseRule(V.replace('STŘEDU', 'svátky'))).toThrow(/neznámé dny/);
  });
  it('data v textu, i přes přelom roku', () => {
    expect(parseDates('Od 26. do 28. 12. jezdíme', '2026-12-25')).toEqual(['2026-12-26', '2026-12-27', '2026-12-28']); expect(parseDates('29. a 30. 12.', '2026-12-25')).toEqual(['2026-12-29', '2026-12-30']);
    expect(parseDates('28. prosince, na Nový rok 1. ledna a v sobotu 2. ledna, vždy od 18:30', '2026-12-28')).toEqual(['2026-12-28', '2027-01-01', '2027-01-02']);
    expect(parseDates('od 30. 12. do 2. 1.', '2026-12-25')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']); expect(parseDates('v 18.30 na trati č. 5', '2026-12-25')).toEqual([]);
  });
  it('článek: sváteční večery navíc, konec roku bez lyžování, pravidelně až od ledna', () => {
    expect(parseNews(N).map((x) => [x.date, x.evening])).toEqual([['2026-12-28', false], ['2026-12-25', true], ['2026-12-23', false]]); expect(() => parseNews('<html></html>')).toThrow(/vypadá jinak/);
    expect(real).toEqual({ at: '2026-12-25', on: ['2026-12-26', '2026-12-27', '2026-12-28'], off: ['2026-12-29', '2026-12-30', '2026-12-31'], since: '2027-01-01', vague: false });
    expect(evenings(rule, real, '2026-12-26').slice(0, 5)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2027-01-01', '2027-01-02']); expect(evenings(rule, real, '2026-12-30')).toEqual(['2027-01-01', '2027-01-02', '2027-01-06', '2027-01-08', '2027-01-09']);
  });
  it('jiná znění: zrušený večer, dnešek, neurčité zrušení', () => {
    expect(notice('<p>Večerní lyžování se v pátek 22. 1. nekoná.</p>')).toEqual({ ...plain, off: ['2027-01-22'] }); expect(notice('Dnes se večern&iacute; lyžov&aacute;n&iacute; nekon&aacute;.')).toEqual({ ...plain, off: ['2027-01-15'] });
    expect(notice('Večerní lyžování je do odvolání zrušené.<br>Těšíme se na vás!')).toEqual({ ...plain, vague: true }); expect(notice('Večerní lyžování se 22. 1. nekoná.<br>Večerní lyžování je zrušené.').vague).toBe(true);
    // data, která s večerním lyžováním nesouvisejí, nic neznamenají
    expect(notice('Závody jsou 20. 1. dopoledne.<br>Přijďte na večerní lyžování.')).toEqual(plain); expect(() => parseNotice('<html></html>', '2027-01-15')).toThrow(/vypadá jinak/);
  });
  it('bez pravidla, bez novinek nebo při neurčitém zrušení nic neslibuje; starý článek neplatí', () => {
    expect(evenings(null, 'nic', '2027-01-15')).toEqual([]); expect(evenings(rule, null, '2027-01-15')).toEqual([]); expect(evenings(rule, { ...plain, vague: true }, '2027-01-20')).toEqual([]);
    const usual = ['2027-01-15', '2027-01-16', '2027-01-20', '2027-01-22', '2027-01-23', '2027-01-27']; expect(evenings(rule, 'nic', '2027-01-15')).toEqual(usual); expect(evenings(rule, { ...plain, at: '2026-12-10', vague: true }, '2027-01-15')).toEqual(usual);
  });
  it('zpráva', () => {
    expect(message(50, real, '2026-12-30')).toBe('Areál hlásí 50 cm sněhu. Dnes večer se nelyžuje.'); expect(message(50, real, '2026-12-28')).toBe('Areál hlásí 50 cm sněhu. Zítra se večer nelyžuje.');
    expect(message(50, real, '2027-01-02')).toBe('Areál hlásí 50 cm sněhu.'); expect(message(0, 'nic', '2027-01-02')).toBeNull(); expect(message(null, { ...plain, vague: true }, '2027-01-16')).toBe('Večer se teď podle areálu nelyžuje.');
  });
});

describe('teploměry z mapy na webu areálu', () => {
  it('hodnota s časem měření, staré měření neplatí', () => {
    const s = parseSensors(M); expect(s.map((x) => [x.id, x.elevation, x.temp, x.at])).toEqual([['stred', 1202, 0.3, Date.parse('2026-12-30T22:57:47+01:00')], ['dole', 885, 1.7, Date.parse('2026-12-30T16:30:04+01:00')]]);
    expect(toStations(s, NOW).map((x) => [x.id, x.owner, x.snowCm])).toEqual([['stred', 'areal', null]]); expect(toStations(s, NOW - 6 * HOUR)).toMatchObject([{ id: 'dole', temp: 1.7 }]); expect(toStations(s, NOW + 4 * HOUR)).toEqual([]);
  });
  it('bez hodnoty nebo bez mapy', () => { expect(parseSensors(M.replace('"0.3"', '""')).map((x) => x.id)).toEqual(['dole']); expect(parseSensors('mapdata: {}')).toEqual([]); expect(() => parseSensors('<html></html>')).toThrow(/chybí data/); });
});

describe('načtení', () => {
  const asked: string[] = [];
  const serve = (over: Record<string, string | number> = {}, saved = SAVED) => vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u); const k = u.endsWith('slopes.json') ? 'S' : u.endsWith('lifts.json') ? 'L' : u.endsWith('data.json') ? 'D' : u.includes('lanovka-vleky') ? 'H' : u.includes('vecerni-lyzovani-30') ? 'V' : u.includes('/clanky/') ? 'N' : u.includes('/clanek/') ? 'C' : u.includes('intmap') ? 'M' : '?';
    const b = over[k] ?? ({ S, L, D, H, V, N, C, M } as Record<string, string>)[k] ?? 404; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b, { headers: 'SLD'.includes(k) ? { 'last-modified': new Date(saved).toUTCString() } : {} });
  });
  const all = (r: Awaited<ReturnType<typeof spicak.load>>) => [...r.resort.pistes, ...r.resort.lifts], status = (r: Awaited<ReturnType<typeof spicak.load>>, now: number): Status => ({ generatedAt: now, resort: r.resort, sources: r.sources, serlich: null, stations: r.stations! });
  beforeEach(() => { clearCache(); asked.length = 0; vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); }); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('složí stav, hodiny, večery, zprávu a teploměr', async () => {
    serve(); const r = await spicak.load(NOW); expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: SAVED, fetchedAt: NOW }]); expect(codes(r.resort.pistes)).toEqual(PISTES); expect(codes(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: EVE, eveningDays: ['2027-01-01', '2027-01-02', '2027-01-06', '2027-01-08', '2027-01-09'], message: 'Areál hlásí 50 cm sněhu. Dnes večer se nelyžuje.', summed: true, plan: [], seasonEnd: null });
    expect(r.stations).toMatchObject([{ id: 'stred', temp: 0.3 }]); expect(all(r).filter((x) => x.lit).map((x) => x.id)).toEqual(['sjezdovka:5', 'vlek:b']);
  });
  it('ptá se jen areálu a mapy s teploměry, nikdy na adresy s přihlášením', async () => {
    serve(); await spicak.load(NOW); expect(asked).toHaveLength(8); expect(new Set(asked.map((u) => new URL(u).host))).toEqual(new Set(['lyzovani.spicak.cz', 'intmap.holidayinfo.cz'])); expect(asked.some((u) => /dc=|camid|exports/.test(u))).toBe(false);
  });
  it('po zavření nevypadá jako den, kdy se nejezdilo; večer jen podle areálu', async () => {
    serve(); const s = status(await spicak.load(NOW), NOW), on = (t: string, now = NOW) => operationAt(Date.parse(`${t}+01:00`), now, s);
    expect(on('2026-12-30T23:07:00').phase).toBe('po'); expect(on('2026-12-30T19:00:00').phase).toBe('po'); expect(on('2026-12-31T19:00:00').phase).toBe('po');
    const e = on('2027-01-01T19:00:00'); expect(e).toMatchObject({ phase: 'vecer', running: true }); expect(Object.entries(e.open).filter(([, o]) => o).map(([id]) => id).sort()).toEqual(['sjezdovka:5', 'vlek:b']);
  });
  it('soubor starší než půl dne o dnešku nic neříká', async () => {
    serve({}, NOW - 13 * HOUR); const r = await spicak.load(NOW); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('neaktualizoval stav od 2026-12-30 10:07') }); expect(r.resort.message).toBe('Dnes večer se nelyžuje.');
  });
  it('výpadek vedlejších stránek stav neohrozí, večer ale neslíbí', async () => {
    serve({ D: 503, H: 503, V: 503, N: 503, M: 503 }); const r = await spicak.load(NOW); expect(r.sources[0]!.ok).toBe(true); expect(codes(r.resort.pistes)).toEqual(PISTES);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null }); expect(r.resort.eveningDays).toBeUndefined(); expect(r.stations).toEqual([]);
    clearCache(); serve({ C: 503 }); expect((await spicak.load(NOW)).resort.hoursEvening).toBeNull();
  });
  // takhle to areál napsal 2. 1. 2027, soubory se stavem přitom dál hlásily čtyři jedoucí vleky
  const box = (t: string) => `<div id="uws-importantMessages" class="desktop"> <div class="marquee"> <a href="#"><strong>POZOR</strong>: ${t}</a> </div></div>`, PROUD = 'Z důvodu výpadku el. energie je skiareál dočasně mimo provoz. O opětovném zahájení provozu budeme informovat. Děkujeme za pochopení.';
  it('oznámení o celém areálu má přednost před soubory se stavem', async () => {
    serve({ H: H + box(PROUD) }); const r = await spicak.load(NOW); expect(all(r).every((x) => x.open === false)).toBe(true); expect(r.resort.message).toBe('Z důvodu výpadku elektrické energie je skiareál dočasně mimo provoz.'); expect(r.resort.summed).toBeUndefined(); expect(r.resort.hoursDay).toEqual({ from: '08:30', to: '16:00' });
    expect(r.resort.eveningDays).not.toContain('2026-12-30'); expect(r.resort.eveningDays).toContain('2027-01-01');
    clearCache(); serve({ H: H + box('Lanovka je dnes mimo provoz.') }); expect(codes((await spicak.load(NOW)).resort.lifts)).toEqual(LIFTS);
  });
  it('oznámení o jedné trati, vleku, parkovišti ani cizí text areál nezavřou', () => {
    expect(parseAlert(box(PROUD))?.closed).toBe(true); expect(parseAlert(box('Skiareál je dnes uzavřen kvůli větru.'))?.closed).toBe(true); expect(parseAlert(box('Areál je v provozu. Lanovka je mimo provoz.'))?.closed).toBe(false);
    for (const t of ['Vlek Zalomený je mimo provoz.', 'Parkoviště u areálu je uzavřeno.', 'Sjezdovka Šance v areálu je zavřená.', 'Večerní lyžování v areálu je dnes přerušeno.', 'V areálu probíhá závod.']) expect(parseAlert(box(t))?.closed, t).toBe(false);
    for (const t of [H, '', box('')]) expect(parseAlert(t)).toBeNull();
  });
  it('bez jednoho seznamu zůstane druhý', async () => { serve({ L: 503 }); const r = await spicak.load(NOW); expect(codes(r.resort.pistes)).toEqual(PISTES); expect(r.resort.lifts.every((x) => x.open === null)).toBe(true); expect(r.sources[0]!.ok).toBe(false); });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, L: 503, D: 503, H: 503, V: 503, N: 503, C: 503, M: 503 }); const r = await spicak.load(NOW); expect(r.resort).toMatchObject({ pistes: CATALOG.pistes, lifts: CATALOG.lifts, hoursEvening: null, message: null }); expect(all(r)).toHaveLength(24); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('sdílecí obrázek se vykreslí', async () => { serve(); const jpg = await renderOg(status(await spicak.load(NOW), NOW), misto, NOW); expect([...jpg.subarray(0, 2)]).toEqual([0xff, 0xd8]); });
  it('kamery jsou jen odkazy a výšky sedí se stanicemi', () => { expect(spicak.cameras.every((c) => !c.allowed && c.snapshot === null && c.fogAt === undefined)).toBe(true); expect(misto.levels.nahore.elevation).toBe(1200); expect(misto.levels.dole.elevation).toBe(864); });
});
