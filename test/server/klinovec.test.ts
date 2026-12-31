import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { renderOg } from '../../lib/og.ts';
import { CATALOG, eveningOn, klinovec, message, parseEvening, parseNews, parsePage, parseSensors, toStations } from '../../lib/strediska/klinovec.ts';
import { klinovec as misto } from '../../src/strediska/klinovec.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/klinovec/${n}.html`, import.meta.url), 'utf8');
const S = fx('stav'), A = fx('aktualne'), V = fx('vecer'), C = fx('teplota');
const OTEVRENO = "<p><strong>Stav: </strong><b class='colorGreen'>DNES OTEVŘENO</b> <b>od 18:00 do 21:00.</b></p>";
const codes = (a: { code: string; open: boolean | null }[]) => a.filter((x) => x.open).map((x) => x.code).sort();
const NOW = Date.parse('2026-12-30T21:35:00+01:00'), LIFTS = ['A', 'B', 'C', 'D', 'I', 'K', 'L', 'R', 'S', 'T', 'U', 'V'], PISTES = ['13', '14', '18', '2', '22', '23', '24', '2a', '3', '3b', '8'];

describe('tabulky', () => {
  const g = parsePage(S);
  it('stav sedí s počty v hlavičce webu', () => {
    expect(S).toContain('<strong>12</strong> <span>otevřených lanovek'); expect(S).toContain('<strong>11</strong> <span>otevřených sjezdovek');
    expect(codes(g.lifts)).toEqual(LIFTS); expect(codes(g.pistes)).toEqual(PISTES); expect(g.lifts).toHaveLength(18); expect(g.pistes).toHaveLength(31);
    expect([...g.lifts, ...g.pistes].every((x) => x.open !== null)).toBe(true);
    expect(g).toMatchObject({ hours: { from: '09:00', to: '16:00' }, bar: null });
  });
  it('délka, kapacita, sedadla a večer', () => {
    expect(g.lifts.find((x) => x.code === 'K')).toEqual({ id: 'vlek:k', code: 'K', name: 'Neklid Štikovka', lengthM: 1000, perHour: 1900, seats: 3, open: true, area: 'Neklid' });
    expect(g.pistes.find((x) => x.code === '2')).toEqual({ id: 'sjezdovka:2', code: '2', name: 'Dámská', difficulty: 'modra', lengthM: 1450, lit: true, open: true, snowCm: null, snowType: null, area: 'Severní strana' });
    expect(g.pistes.filter((x) => x.lit).map((x) => x.code)).toEqual(['2']); expect(g.lifts.filter((x) => x.lit).map((x) => x.code)).toEqual(['D', 'R']);
  });
  it('známý seznam odpovídá tabulkám areálu', () => {
    const bare = <T extends { id: string }>(a: T[]) => a.map((x) => ({ ...x, open: null })).sort((x, y) => x.id.localeCompare(y.id));
    expect(bare(g.pistes)).toEqual(bare(CATALOG.pistes)); expect(bare(g.lifts)).toEqual(bare(CATALOG.lifts));
  });
  it('známý seznam má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/klinovec/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    // Dámská a Přemostěná: areál neříká, kde kamera stojí, na mapě proto nejsou
    const ids = klinovec.cameras.map((c) => c.id); expect(net.cameras.every((c) => ids.includes(c.id))).toBe(true); expect(net.cameras).toHaveLength(4);
  });
  it('neznámé slovo nebo slovo proti barvě znamená „nevíme“, ne zavřeno', () => {
    const one = (from: string, to: string, code: string) => { const r = parsePage(S.replace(from, to)); return [...r.lifts, ...r.pistes].find((x) => x.code === code)!.open; };
    expect(one('status1">v provozu', 'status1">jen nahoru', 'A')).toBeNull(); expect(one('status1">v provozu', 'status2">v provozu', 'A')).toBeNull();
    expect(one('status3">Zavřena', 'status3">Příprava', '1')).toBeNull(); expect(one('status3">Zavřena', 'status2">Zavřena', '1')).toBeNull();
    expect(one('status1">v provozu', 'status9">v provozu', 'A')).toBe(true);
  });
  it('při změně stránky spadne', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí tabulka/);
    expect(() => parsePage(S.replaceAll('v provozu</td>', 'jede</td>'))).toThrow(/nerozumíme stavu na 12 řádcích/);
    expect(() => parsePage(S.replace('alt="čtyřsedačka"', 'alt="kabinka"'))).toThrow(/neznámý údaj „kabinka“/);
    expect(() => parsePage(S.replace('>střední<', '>mírná<'))).toThrow(/neznámý údaj „mírná“/);
    expect(() => parsePage(S.replace('<td>LD Mapy.com Express</td>', ''))).toThrow(/jiné sloupce/);
  });
  it('hodiny v běžícím řádku, a když v něm nejsou, jeho znění', () => {
    const bar = (s: string) => { const { hours, bar } = parsePage(S.replace(/<marquee>[^<]*/, `<marquee>${s}`)); return { hours, bar }; };
    expect(bar('Dnes 8:30 do 15.30, večerní lyžování 18:00-21:00.')).toEqual({ hours: { from: '08:30', to: '15:30' }, bar: null });
    expect(bar('Dnes kvůli větru nejezdíme, večerní lyžování 18:00-21:00')).toEqual({ hours: null, bar: 'Dnes kvůli větru nejezdíme, večerní lyžování 18:00-21:00' });
    expect(bar('')).toEqual({ hours: null, bar: null });
  });
});

describe('Aktuality a večer', () => {
  const n = parseNews(A), hours = { from: '18:00', to: '21:00' };
  it('sníh, den úpravy a večer', () => {
    expect(n).toMatchObject({ updated: '2026-12-27', snowCm: 90, snowType: 'technický', evening: { open: true, hours, until: '2027-01-02', lifts: ['D'] } });
    expect(n.notes).toHaveLength(2); expect(n.notes[0]).toMatch(/^Lanová dráha Mapy\.com Express/);
    expect(parseNews(A.replace('27. prosince 2026', '1. ledna 2027')).evening.until).toBe('2027-01-02');
    expect(parseNews(A.replace('OTEVŘENO', 'ZAVŘENO')).evening.open).toBeNull();
    expect(parseNews(A.replace('OTEVŘENO', 'ZAVŘENO').replace(' Otevřeno<', ' Zavřeno<')).evening.open).toBe(false);
    expect(() => parseNews('<html></html>')).toThrow(/vypadají jinak/);
  });
  it('stránka o večeru', () => {
    expect(parseEvening(V)).toBe(false); expect(parseEvening(OTEVRENO)).toBe(true);
    expect(parseEvening(OTEVRENO.replace('colorGreen', 'colorRed'))).toBeNull(); expect(parseEvening(OTEVRENO.replace('DNES OTEVŘENO', 'Bude upřesněno'))).toBeNull();
    expect(() => parseEvening('<html></html>')).toThrow(/vypadá jinak/);
  });
  it('večer platí, jen když ho hlásí obě stránky a neskončil', () => {
    expect(eveningOn(n, true, '2026-12-31')).toEqual(hours); expect(eveningOn(n, true, '2027-01-02')).toEqual(hours);
    expect(eveningOn(n, true, '2027-01-03')).toBeNull(); expect(eveningOn(n, false, '2026-12-31')).toBeNull(); expect(eveningOn(n, null, '2026-12-31')).toBeNull(); expect(eveningOn(null, true, '2026-12-31')).toBeNull();
  });
  it('zpráva: věty jen v den, kdy je areál psal, sníh nejvýš deset dní', () => {
    const at = (d: string) => message(n, null, Date.parse(`${d}T12:00:00+01:00`));
    expect(at('2026-12-30')).toBe('Areál uvádí 90 cm technického sněhu, aktuality naposledy upravil 27. prosince.');
    expect(at('2026-12-27')).toMatch(/^Areál uvádí 90 cm technického sněhu\. Lanová dráha/); expect(at('2027-01-07')).toBeNull();
    expect(message(null, 'Dnes nejezdíme', NOW)).toBe('Dnes nejezdíme.'); expect(message(null, null, NOW)).toBeNull();
    expect(message({ ...n, snowType: 'mokrý' }, null, NOW)).toMatch(/90 cm sněhu,/); expect(message({ ...n, snowCm: null }, null, NOW)).toBeNull();
  });
});

describe('čidla', () => {
  const s = parseSensors(C);
  it('čidlo bez teploty vynechá a čas bere jako pražský', () => {
    expect(C.match(/class="tempBlock"/g)).toHaveLength(7); expect(s).toHaveLength(5);
    expect(s[0]).toEqual({ name: 'Horní stanice CineStar Express', at: Date.parse('2026-12-30T21:30:46+01:00'), temp: -1.2 });
    expect(() => parseSensors('<html></html>')).toThrow(/vypadá jinak/);
  });
  it('dole zaskočí Neklid, staré měření neplatí', () => {
    expect(toStations(s, NOW).map((x) => [x.id, x.name, x.elevation, x.temp, x.owner])).toEqual([['stred', 'CineStar Express', 1237, -1.2, 'areal'], ['dole', 'Neklid', 882, 1.2, 'areal']]);
    const full = parseSensors(C.replace(/(<div class="tempTemp">) °C(<\/div>\s*<div class="tempName">Dolní stanice)/, '$1-0.4 °C$2')); expect(toStations(full, NOW)[1]).toMatchObject({ name: 'CineStar Express', elevation: 955, temp: -0.4 });
    expect(toStations(s, NOW + 4 * 3_600_000)).toEqual([]);
  });
});

describe('načtení', () => {
  let saved = '';
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    const k = u.includes('sjezdovy-a-lanovky') ? 'S' : u.includes('aktualne') ? 'A' : u.includes('vecerni') ? 'V' : 'C', b = over[k] ?? { S, A, V, C }[k]!;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b, { headers: k === 'S' && saved ? { 'last-modified': saved } : {} });
  });
  beforeEach(() => { saved = ''; clearCache(); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('složí stav, hodiny, zprávu a čidla', async () => {
    serve(); const r = await klinovec.load(NOW);
    expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: null, fetchedAt: NOW }]); expect(codes(r.resort.lifts)).toEqual(LIFTS); expect(codes(r.resort.pistes)).toEqual(PISTES);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: null, summed: true, plan: [], seasonEnd: null });
    expect(r.resort.message).toMatch(/90 cm technického sněhu/); expect(r.stations).toHaveLength(2); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.area)).toBe(true);
  });
  it('staré kopii stránky nevěří', async () => {
    saved = new Date(NOW - 2 * 3_600_000).toUTCString(); serve(); expect(codes((await klinovec.load(NOW)).resort.lifts)).toEqual(LIFTS);
    clearCache(); saved = new Date(NOW - 28 * 3_600_000).toUTCString(); serve(); const r = await klinovec.load(NOW);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('klinovec.cz posílá starou kopii stránky, z 2026-12-') });
  });
  it('večer: osvětlená je jen lanovka z Aktualit', async () => {
    serve({ V: OTEVRENO }); const r = await klinovec.load(NOW);
    expect(r.resort.hoursEvening).toEqual({ from: '18:00', to: '21:00' }); expect(r.resort.lifts.filter((x) => x.lit).map((x) => x.code)).toEqual(['D']);
    // „dnes“ ze včerejška už neplatí
    vi.setSystemTime(NOW + 12 * 3_600_000); serve({ V: 503 }); expect((await klinovec.load(NOW + 12 * 3_600_000)).resort.hoursEvening).toBeNull();
  });
  it('bez Aktualit a čidel zůstane stav, večer a sníh neznáme', async () => {
    serve({ A: 503, C: 503 }); const r = await klinovec.load(NOW);
    expect(r.sources[0]!.ok).toBe(true); expect(codes(r.resort.lifts)).toEqual(LIFTS); expect(r.resort).toMatchObject({ hoursEvening: null, message: null }); expect(r.stations).toEqual([]);
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, A: 503, V: 503, C: 503 }); const r = await klinovec.load(NOW);
    expect(r.resort.pistes).toHaveLength(31); expect(r.resort.lifts).toHaveLength(18); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: null, message: null }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
  it('sdílecí obrázek se vykreslí i bez měření sněhu, s teplotami', async () => {
    serve(); const { resort, sources, stations } = await klinovec.load(NOW), s = { generatedAt: NOW, resort, sources, serlich: null, stations: stations! };
    const [warm, bare] = [await renderOg(s, misto, NOW), await renderOg({ ...s, stations: [] }, misto, NOW)]; expect([...warm.subarray(0, 2)]).toEqual([0xff, 0xd8]); expect(warm.equals(bare)).toBe(false);
  });
  it('kamery bez svolení nemají snímek a výšky sedí s čidly', () => {
    expect(klinovec.cameras.every((c) => !c.allowed && c.snapshot === null && c.fogAt === undefined)).toBe(true); expect(misto.levels.nahore.elevation).toBe(1237); expect(misto.levels.dole.elevation).toBe(955);
  });
});
