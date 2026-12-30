import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { renderOg } from '../../lib/og.ts';
import { agree, CATALOG, message, parseEvening, parseEveningPage, parseMap, parseNews, parsePage, parseSnow, plesivec, toStations, weekdays } from '../../lib/strediska/plesivec.ts';
import { plesivec as misto } from '../../src/strediska/plesivec.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/plesivec/${n}.html`, import.meta.url), 'utf8');
const S = fx('stav'), A = fx('aktualne'), V = fx('vecer'), P = fx('pocasi'), M = fx('mapa');
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null = true) => a.filter((x) => x.open === open).map((x) => x.code).sort();
const NOW = Date.parse('2026-12-30T23:05:00+01:00'), HOUR = 3_600_000, DAY = '2026-12-30', night = { from: '18:00', to: '21:00' }, DNY = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];

describe('tabulky', () => {
  const g = parsePage(S);
  it('stav podle barvy puntíku; stejné číslo znamená v každé tabulce něco jiného', () => {
    // hlavička webu ve stejnou chvíli: lanovky „4/7“ a sjezdovky „0,7/8,5 km“; otevřené sedí, celkový počet a kilometry počítá areál jinak než ve své tabulce
    expect(codes(g.lifts)).toEqual(['C', 'F1', 'F2', 'F3']); expect(codes(g.pistes)).toEqual(['6']); expect(g.lifts).toHaveLength(9); expect(g.pistes).toHaveLength(7);
    expect(codes(g.lifts, false)).toHaveLength(5); expect(codes(g.pistes, false)).toHaveLength(6);
    expect(S).toMatch(/operation2">&nbsp;<\/span><\/td>\s*<td class="code">A</); expect(S).toMatch(/operation2">&nbsp;<\/span><\/td>\s*<td class="code">6</);
  });
  it('délka, kapacita, sedadla a těžší z obou barev', () => {
    expect(g.lifts.find((x) => x.code === 'A')).toEqual({ id: 'vlek:a', code: 'A', name: 'Lanovka Pstruží', lengthM: 1500, perHour: 2400, seats: 4, open: false });
    expect(g.pistes.find((x) => x.code === '1')).toEqual({ id: 'sjezdovka:1', code: '1', name: 'Hana', difficulty: 'cervena', lengthM: 1820, lit: true, open: false, snowCm: null, snowType: null });
    expect(g.pistes.map((x) => x.difficulty)).toEqual(['cervena', 'cervena', 'cerna', 'cerna', 'modra', 'modra', 'modra']);
  });
  it('známý seznam odpovídá tabulkám areálu', () => {
    const bare = <T extends { id: string }>(a: T[]) => a.map((x) => ({ ...x, open: null })).sort((x, y) => x.id.localeCompare(y.id));
    expect(bare(g.pistes)).toEqual(bare(CATALOG.pistes)); expect(bare(g.lifts)).toEqual(bare(CATALOG.lifts));
  });
  it('známý seznam má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/plesivec/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    // Náměstíčko a Pstruží: web a mapa areálu uvádějí různou výšku, na mapě proto nejsou
    const ids = plesivec.cameras.map((c) => c.id); expect(net.cameras.every((c) => ids.includes(c.id))).toBe(true); expect(net.cameras).toHaveLength(3);
    expect([...new Set(net.lamps.flatMap((x) => x.lights))].sort()).toEqual(CATALOG.pistes.filter((x) => x.lit).map((x) => x.id));
  });
  it('neznámé číslo znamená „nevíme“, ne zavřeno', () => {
    const one = (code: string, to: string) => { const r = parsePage(S.replace(new RegExp(`operation\\d+(">&nbsp;</span></td>\\s*<td class="code">${code}<)`), `${to}$1`)); return [...r.lifts, ...r.pistes].find((x) => x.code === code)!.open; };
    expect(one('C', 'operation3')).toBeNull(); expect(one('C', 'operation2')).toBe(false); expect(one('6', 'operation1')).toBeNull(); expect(one('6', 'operation3')).toBe(false); expect(one('6', 'operation4')).toBeNull(); expect(one('6', 'operation')).toBeNull(); expect(one('A', 'operation1')).toBe(true);
  });
  it('při změně stránky spadne', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí tabulka cableway/);
    expect(() => parsePage(S.replace('<table class="skislope">', '<table>'))).toThrow(/chybí tabulka skislope/);
    expect(() => parsePage(S.replaceAll('operation2', 'operation7'))).toThrow(/nerozumíme stavu na 5 řádcích/);
    expect(() => parsePage(S.replaceAll('operation', 'provoz'))).toThrow(/je jen 0 řádků/);
    expect(() => parsePage(S.replace('<td class="name">LD Pstruží</td>', ''))).toThrow(/má jiné sloupce/);
  });
});

describe('Aktuality a večer', () => {
  const n = parseNews(A, DAY), page = parseEveningPage(V, DAY);
  it('denní provoz, dětský park a večer', () => {
    expect(n).toEqual({ hours: { from: '09:00', to: '16:00' }, days: [0, 1, 2, 3, 4, 5, 6], park: { from: '08:45', to: '16:00' }, evening: { days: DNY, hours: night, pistes: ['6'] }, notes: [], title: null });
    expect(parseNews(A, '2026-12-19').title).toBe('VÍKENDOVÁ AKCE – 20 % NA SKIPASY!'); expect(() => parseNews('<html></html>', DAY)).toThrow(/vypadají jinak/);
    // Lyžařská škola má vlastní hodiny a není to provoz lanovek
    expect(parseNews(A.replace('PROVOZ | 9:00–16:00<br>Lanovka', 'PROVOZ<br>Lanovka'), DAY).hours).toBeNull();
  });
  it('na stránce o večeru platí jen to, co není mimo provoz', () => {
    expect(page).toEqual({ days: DNY, hours: night, pistes: ['6'] }); expect(agree(n.evening, page)).toEqual(page);
    expect(parseEveningPage(V.replace('MIMO PROVOZ', 'V PROVOZU'), DAY)?.pistes).toEqual(['1', '6']); expect(() => parseEveningPage('<html></html>', DAY)).toThrow(/vypadá jinak/);
  });
  it('po posledním dni večer končí, i přes Nový rok', () => {
    expect(parseEveningPage(V, '2027-01-02')?.days).toEqual(['2027-01-02']); expect(parseEveningPage(V, '2027-01-03')).toBeNull(); expect(parseNews(A, '2027-01-03').evening).toBeNull();
    expect(parseEveningPage(V, '2026-12-27')?.days[0]).toBe('2026-12-28');
  });
  it('dny v týdnu místo dat', () => {
    const t = (...x: string[]) => parseEvening(x, DAY);
    expect(t('Večerní lyžování každý pátek a sobotu 18:00-21:00', 'Sjezdovka č. 1 - Hana')).toEqual({ days: ['2027-01-01', '2027-01-02', '2027-01-08', '2027-01-09'], hours: night, pistes: ['1'] });
    expect(t('Středa až sobota od 18.00 do 21.00', 'sjezdovka č. 6')?.days.slice(0, 5)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-06']);
  });
  it('kde text nestačí, večer neslíbíme', () => {
    const t = (...x: string[]) => parseEvening(x, DAY);
    expect(t('Sjezdovka č. 6', '18:00-21:00')).toBeNull(); expect(t('Od 28. 12. do 2. 1.', 'Sjezdovka č. 6')).toBeNull(); expect(t('Od 28. 12. do 2. 1.', '18:00-21:00')).toBeNull();
    expect(t('Od 28. 12. do 2. 1. sjezdovka č. 6', 'Od 4. 1. do 9. 1. sjezdovka č. 1', '18:00-21:00')).toBeNull(); expect(t('Večerní lyžování zrušeno', 'Sjezdovka č. 6', 'každý den 18:00-21:00')).toBeNull();
  });
  it('dvě stránky, které si odporují, večer neslíbí', () => {
    const a = n.evening!; expect(agree(a, null)).toEqual(a); expect(agree(null, a)).toEqual(a); expect(agree(null, null)).toBeNull();
    expect(agree(a, { ...a, pistes: ['1'] })).toBeNull(); expect(agree(a, { ...a, hours: { from: '17:00', to: '20:00' } })).toBeNull(); expect(agree(a, { ...a, days: ['2027-01-05'] })).toBeNull();
    expect(agree(a, { ...a, days: DNY.slice(1) })?.days).toEqual(DNY.slice(1));
  });
  it('dny v týdnu ve větě', () => {
    expect(weekdays('kazdodenni provoz')).toHaveLength(7); expect(weekdays('o vikendu')).toEqual([6, 0]); expect(weekdays('st - so')).toEqual([3, 4, 5, 6]); expect(weekdays('patek - nedele')).toEqual([5, 6, 0]); expect(weekdays('provoz |')).toBeUndefined();
  });
});

describe('sníh a zpráva', () => {
  const s = parseSnow(P), n = parseNews(A, DAY);
  it('výška sněhu ze stránky Počasí', () => { expect(s).toEqual({ cm: 80, type: 'technický', min: 70, max: 100, off: 5 }); expect(() => parseSnow('<html></html>')).toThrow(/chybí sníh/); });
  it('zpráva', () => {
    expect(message(n, s)).toBe('Areál uvádí na sjezdovkách 70 až 100 cm technického sněhu, mimo ně 5 cm. Dětský park jezdí 8.45–16.00.');
    expect(message(null, { ...s, min: null, max: null, type: null, off: null })).toBe('Areál uvádí na sjezdovkách 80 cm sněhu.'); expect(message(null, null)).toBeNull();
    expect(message({ ...n, days: [6, 0] }, null)).toMatch(/^Lanovky podle webu areálu jezdí jen v tyto dny: sobota, neděle\./);
    expect(message(parseNews(A.replace('Skibar<br>', 'LANOVKA ABERTAMY DNES KVŮLI VĚTRU NEJEZDÍ<br>'), DAY), null)).toMatch(/^Lanovka Abertamy dnes kvůli větru nejezdí\./);
  });
});

describe('teploměry z mapy areálu', () => {
  const s = parseMap(M);
  it('čidlo bez teploty nebo bez ověření vynechá, čas bere jako pražský', () => {
    expect(M.match(/"nadm_vyska"/g)).toHaveLength(7); expect(s.map((x) => x.cam)).toEqual(['3127', '3140', '3141', '3143', '3142', '2129']);
    expect(s.at(-1)).toEqual({ cam: '2129', elevation: 1020, at: Date.parse('2026-12-30T22:56:13+01:00'), temp: .1 });
    expect(parseMap(M.replaceAll('CHECKED', 'ERROR'))).toEqual([]); expect(() => parseMap('<html></html>')).toThrow(/chybí data/);
  });
  it('jen dvě čidla na vrcholu, ne starší než tři hodiny a jen ve správné výšce', () => {
    expect(toStations(s, NOW).map((x) => [x.id, x.name, x.elevation, x.temp, x.owner])).toEqual([['vrchol', 'Plešivec', 1020, .1, 'areal'], ['stred', 'Lanovka Pstruží', 1014, .1, 'areal']]);
    expect(toStations(s, NOW + 2 * HOUR).map((x) => x.id)).toEqual(['vrchol']); expect(toStations(s, NOW + 4 * HOUR)).toEqual([]);
    expect(toStations(parseMap(M.replace('"nadm_vyska":"1020"', '"nadm_vyska":"710"')), NOW).map((x) => x.id)).toEqual(['stred']);
  });
});

describe('načtení', () => {
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    const k = u.includes('sjezdovky-a-lanovky') ? 'S' : u.includes('aktualne') ? 'A' : u.includes('vecerni') ? 'V' : u.includes('pocasi') ? 'P' : 'M', b = over[k] ?? { S, A, V, P, M }[k]!;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  beforeEach(() => { clearCache(); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('složí stav, hodiny, večer, zprávu a čidla; čas změny areál nepíše', async () => {
    serve(); const r = await plesivec.load(NOW);
    expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: null, fetchedAt: NOW }]); expect(codes(r.resort.lifts)).toEqual(['C', 'F1', 'F2', 'F3']); expect(codes(r.resort.pistes)).toEqual(['6']);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: night, eveningDays: DNY, summed: true, plan: [], seasonEnd: null }); expect(r.resort.message).toMatch(/70 až 100 cm technického/); expect(r.stations).toHaveLength(2);
  });
  it('večer se jezdí jen na Renatě a lanovkou Abertamy, osvětlená Hana ne', async () => {
    serve(); const { resort } = await plesivec.load(NOW);
    expect(resort.lifts.filter((x) => x.lit).map((x) => x.code)).toEqual(['C']); expect(resort.pistes.find((x) => x.code === '1')).toMatchObject({ lit: true, hours: { evening: null } }); expect(resort.pistes.find((x) => x.code === '6')).toMatchObject({ lit: true }); expect(resort.pistes.find((x) => x.code === '6')!.hours).toBeUndefined();
  });
  it('po půlnoci se dny večera spočítají znovu', async () => {
    serve(); await plesivec.load(NOW); const t = Date.parse('2027-01-03T09:00:00+01:00'); vi.setSystemTime(t);
    const { resort } = await plesivec.load(t); expect(resort.hoursEvening).toBeNull(); expect(resort.eveningDays).toBeUndefined();
  });
  it('když se podle Aktualit dnes nejezdí, stav běžících lanovek neznáme', async () => {
    serve({ A: A.replace('KAŽDODENNÍ &nbsp;PROVOZ', 'VÍKENDOVÝ PROVOZ') }); const { resort } = await plesivec.load(NOW);
    expect(codes(resort.lifts, null)).toEqual(['C', 'F1', 'F2', 'F3']); expect(codes(resort.lifts, false)).toHaveLength(5); expect(resort.message).toMatch(/jen v tyto dny: sobota, neděle/);
  });
  it('bez ostatních stránek zůstane stav', async () => {
    serve({ A: 503, V: 503, P: 503, M: 503 }); const r = await plesivec.load(NOW);
    expect(r.sources[0]!.ok).toBe(true); expect(codes(r.resort.pistes)).toEqual(['6']); expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: null, message: null }); expect(r.stations).toEqual([]);
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, A: 503, V: 503, P: 503, M: 503 }); const r = await plesivec.load(NOW);
    expect(r.resort.pistes).toHaveLength(7); expect(r.resort.lifts).toHaveLength(9); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
  it('sdílecí obrázek se vykreslí i bez měření sněhu, s teplotami', async () => {
    serve(); const { resort, sources, stations } = await plesivec.load(NOW), s = { generatedAt: NOW, resort, sources, serlich: null, stations: stations! };
    const [warm, bare] = [await renderOg(s, misto, NOW), await renderOg({ ...s, stations: [] }, misto, NOW)]; expect([...warm.subarray(0, 2)]).toEqual([0xff, 0xd8]); expect(warm.equals(bare)).toBe(false);
  });
  it('kamery jsou jen odkazy a výšky sedí s areálem', () => {
    expect(plesivec.cameras.every((c) => !c.allowed && c.snapshot === null && c.fogAt === undefined)).toBe(true); expect(misto.levels.nahore.elevation).toBe(1012); expect(misto.levels.dole.elevation).toBe(708);
  });
});
