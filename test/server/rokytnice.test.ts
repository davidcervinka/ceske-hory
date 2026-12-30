import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, message, parseHome, parseState, parseSvahy, rokytnice } from '../../lib/strediska/rokytnice.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/rokytnice/${n}.html`, import.meta.url), 'utf8');
const S = fx('svahy'), U = fx('uvod');
const closed = (a: { code: string; open: boolean | null }[]) => a.filter((x) => x.open === false).map((x) => x.code);
const DAY = Date.parse('2026-12-30T10:00:00+01:00');

describe('stránka Svahy a lanovky', () => {
  const r = parseSvahy(S), bare = <T extends { open: boolean | null }>(a: T[]) => a.map((x) => ({ ...x, open: null }));
  it('stav, názvy, délky a výška sněhu', () => {
    expect(closed(r.pistes)).toEqual(['4']); expect(closed(r.lifts)).toEqual(['A2', 'A4']);
    expect([...r.pistes, ...r.lifts].filter((x) => x.open)).toHaveLength(17);
    expect(r.pistes.find((x) => x.code === '1b')).toEqual({ id: 'sjezdovka:1b', code: '1b', name: 'Kaprun I.', difficulty: 'modra', lengthM: 300, lit: false, open: true, snowCm: null, snowType: null });
    expect(r.snowCm).toBe(75);
  });
  it('známý seznam je opsaný z tabulek přesně', () => { expect(bare(r.pistes)).toEqual(CATALOG.pistes); expect(bare(r.lifts)).toEqual(CATALOG.lifts); });
  it('kapacita 0 je „neuvádí“, ne nula', () => { expect(r.lifts.filter((x) => x.perHour === null).map((x) => x.code)).toEqual(['A8', 'A9']); });
  it('co je v poznámkách šablony, neplatí', () => {
    const row = S.match(/<tr>\s*<td>[\s\S]*?<\/tr>/)![0].replace('<td>1</td>', '<td>9</td>').replace(/<!--[\s\S]*?-->/g, '');
    expect(parseSvahy(S.replace('<tbody>', `<tbody><!--${row}-->`)).pistes).toHaveLength(11);
    expect(parseSvahy(S.replace('<tbody>', `<tbody>${row}`)).pistes).toHaveLength(12);
  });
  it('slovo a barva přepínače musí souhlasit, jinak nevíme', () => {
    const cell = (icon: string, word: string) => parseState(`<img src="/x/toggle_small_${icon}.png" alt="" title="${word}">`);
    expect([cell('green', 'Otevřena'), cell('green', 'v provozu'), cell('pink', 'Zavřena'), cell('pink', 'mimo provoz')]).toEqual([true, true, false, false]);
    expect([cell('green', 'Zavřena'), cell('pink', 'v provozu'), cell('orange', 'Omezený provoz'), cell('green', 'constructor'), parseState('')]).toEqual([null, null, null, null, null]);
    const one = parseSvahy(S.replace('title="Otevřena"', 'title="Připravujeme"')).pistes;
    expect(one[0]!.open).toBeNull(); expect(one[1]!.open).toBe(true);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parseSvahy('<html>údržba</html>')).toThrow(/jen 0 sjezdovek/);
    expect(() => parseSvahy(S.replace('<caption>Vleky a lanovky</caption>', '<caption>Bikepark</caption>'))).toThrow(/jen 0 vleků/);
    expect(() => parseSvahy(S.replace('<th>Provoz</th>', '<th>Stav</th>'))).toThrow(/jiné sloupce/);
    expect(() => parseSvahy(S.replaceAll('toggle_small_', 'switch_'))).toThrow(/nerozumíme/);
    expect(parseSvahy(S.replace(' 75 cm ', ' - ')).snowCm).toBeNull();
  });
});

describe('úvodní stránka', () => {
  it('provozní doba a běžící zpráva jen jednou', () => {
    expect(parseHome(U)).toEqual({ running: true, hours: { from: '08:30', to: '16:00' }, news: ['Lanovka na Lysou Horu v provozu.', 'Skibusy pojedou o víkendu 19-20. 12. a následně po 25. 12.'] });
    expect(parseHome(U.replace('08:30 – 16:00', '9:00 - 15:30')).hours).toEqual({ from: '09:00', to: '15:30' });
  });
  it('mimo provoz pozná, neznámé slovo ne', () => {
    const say = (w: string) => parseHome(U.replace('>v provozu<', `>${w}<`)).running;
    expect([say('mimo provoz'), say('Zavřeno'), say('částečně')]).toEqual([false, false, null]);
    expect(() => parseHome('<html></html>')).toThrow(/chybí/);
  });
  it('zpráva areálu je v uvozovkách, výška sněhu za ní', () => {
    expect(message(['Dnes „nejede“ A5'], 75)).toBe('„Dnes nejede A5.“ Areál hlásí 75 cm sněhu.');
    expect([message([], 75), message(['Jezdíme.'], null), message([], null), message([], 0)]).toEqual(['Areál hlásí 75 cm sněhu.', '„Jezdíme.“', null, null]);
  });
});

describe('načtení', () => {
  const asked: string[] = [];
  const serve = (over: { S?: string | number; U?: string | number } = {}, headers: Record<string, string> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u); const b = u.includes('/svahy') ? over.S ?? S : over.U ?? U;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b, { headers });
  });
  const all = (r: Awaited<ReturnType<typeof rokytnice.load>>) => [...r.resort.pistes, ...r.resort.lifts];
  beforeEach(() => { clearCache(); asked.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  it('složí stav, hodiny a zprávu ze dvou dotazů, obrázky ani kamery nestahuje', async () => {
    serve(); const r = await rokytnice.load(DAY);
    expect(asked.sort()).toEqual(['https://rokytnice.nhr.cz/?zdroj=ceske-hory', 'https://rokytnice.nhr.cz/svahy?zdroj=ceske-hory']);
    expect(all(r).filter((x) => x.open)).toHaveLength(17); expect(r.sources).toMatchObject([{ id: 'areal', ok: true }]);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, plan: [], seasonEnd: null, summed: true });
    expect(r.resort.message).toMatch(/^„Lanovka na Lysou Horu .*12\.“ Areál hlásí 75 cm sněhu\.$/);
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, U: 503 }); const r = await rokytnice.load(DAY);
    expect(r.resort.pistes).toHaveLength(11); expect(r.resort.lifts).toHaveLength(9); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ message: null, hoursDay: { from: '08:30', to: '16:00' } });
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('bez úvodní stránky stav platí dál', async () => {
    serve({ U: 500 }); const r = await rokytnice.load(DAY);
    expect(all(r).filter((x) => x.open)).toHaveLength(17); expect(r.sources[0]!.ok).toBe(true); expect(r.resort.message).toBe('Areál hlásí 75 cm sněhu.');
  });
  it('stránka uložená dnes platí a přizná čas, ze včerejška už stav neříká', async () => {
    serve({}, { 'last-modified': 'Wed, 30 Dec 2026 07:42:00 GMT' }); let r = await rokytnice.load(DAY);
    expect(r.sources[0]).toMatchObject({ ok: true, dataAt: Date.parse('2026-12-30T08:42:00+01:00') }); expect(all(r).some((x) => x.open)).toBe(true);
    clearCache(); serve({}, { 'last-modified': 'Tue, 29 Dec 2026 08:42:00 GMT' }); r = await rokytnice.load(DAY);
    expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('2026-12-29') });
    expect(r.resort.message).not.toMatch(/cm sněhu/);
  });
  it('areál mimo provoz a tabulka „otevřeno“ si odporují: nevíme', async () => {
    serve({ U: U.replace('>v provozu<', '>mimo provoz<') }); const r = await rokytnice.load(DAY);
    expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('mimo provoz') });
  });
  it('kamery jsou jen odkazy na web areálu', () => { expect(rokytnice.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl === 'https://rokytnice.nhr.cz/svahy#webkamery')).toBe(true); });
});

describe('mapa', () => {
  const net = JSON.parse(readFileSync(new URL('../../public/data/rokytnice/sit.json', import.meta.url), 'utf8')) as Network;
  it('sedí se seznamem areálu', () => {
    const by = <T extends { id: string }>(a: T[]) => a.slice().sort((x, y) => (x.id < y.id ? -1 : 1));
    expect(by(net.pistes).map((x) => [x.id, x.name, x.difficulty])).toEqual(by(CATALOG.pistes).map((x) => [x.id, x.name, x.difficulty]));
    expect(by(net.lifts).map((x) => [x.id, x.name])).toEqual(by(CATALOG.lifts).map((x) => [x.id, x.name]));
    const cams = new Set(rokytnice.cameras.map((c) => c.id)); expect(net.cameras.every((c) => cams.has(c.id))).toBe(true);
  });
});
