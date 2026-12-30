import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { headline } from '../../lib/og.ts';
import { CATALOG, malaUpa, parsePage, parseState, STAV } from '../../lib/strediska/mala-upa.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
/** ukázka je ze středy 30. 12. 2026 ve 23:40, tedy dlouho po zavření */
const H = readFileSync(new URL('./fixtures/mala-upa/stav.html', import.meta.url), 'utf8');
const DAY = '2026-12-30', at = (hhmm: string) => Date.parse(`${DAY}T${hhmm}:00+01:00`);
const by = <T extends { id: string }>(a: T[]) => a.slice().sort((x, y) => (x.id < y.id ? -1 : 1));

describe('stránka vleků a sjezdovek', () => {
  const r = parsePage(H), all = [...r.pistes, ...r.lifts];
  it('stav: jede všechno kromě Hýbnerky, areál sám píše 12 sjezdovek', () => {
    expect(all.filter((x) => x.open === false).map((x) => x.id)).toEqual(['sjezdovka:13', 'vlek:j']);
    expect(r.pistes.filter((x) => x.open)).toHaveLength(12); expect(r.lifts.filter((x) => x.open)).toHaveLength(8);
    expect(H).toMatch(/12 z 9 sjezdovek v provozu/);   // „z 9“ je počet vleků, chyba je na webu areálu
  });
  it('provozní doba, sníh a jen lyžařské upozornění', () => {
    expect(r).toMatchObject({ running: true, hours: { from: '08:30', to: '16:00' }, snowCm: 35, alerts: ['Propojení mezi areály sjízdné se zvýšenou opatrností.'] });
    expect(H).toMatch(/Výstava Magické Krkonoše/);
  });
  it('známý seznam je opsaný z tabulek přesně', () => {
    const bare = <T extends { id: string; open: boolean | null }>(a: T[]) => by(a.map((x) => ({ ...x, open: null })));
    expect(bare(r.pistes)).toEqual(by(CATALOG.pistes)); expect(bare(r.lifts)).toEqual(by(CATALOG.lifts));
  });
  it('slovo a barva kolečka musí souhlasit, jinak nevíme', () => {
    const cell = (dot: string, word: string) => parseState(`<span class="state state--${dot}" title="${word}"></span>`);
    expect([cell('green', 'V provozu'), cell('off', 'Mimo provoz')]).toEqual([true, false]);
    expect([cell('green', 'Mimo provoz'), cell('off', 'V provozu'), cell('orange', 'Omezený provoz'), cell('green', 'constructor'), cell('off', ''), parseState('')]).toEqual([null, null, null, null, null, null]);
    const one = parsePage(H.replace('title="V provozu"', 'title="Připravujeme"')).pistes;
    expect(one[0]!.open).toBeNull(); expect(one[1]!.open).toBe(true);
  });
  it('trať pozná i s jinou interpunkcí, neznámé nepřidělí číslo', () => {
    expect(parsePage(H.replace('>Spojka I.<', '>Spojka I<')).pistes.find((x) => x.name === 'Spojka I')).toMatchObject({ id: 'sjezdovka:10', code: '10' });
    expect(parsePage(H.replace('>Spojka I.<', '>Nová cesta<')).pistes.find((x) => x.name === 'Nová cesta')).toMatchObject({ id: 'sjezdovka:nova-cesta', code: '?', open: true, lengthM: 250 });
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/jen 0 řádků/);
    expect(() => parsePage(H.replace('PROVOZ VLEKŮ', 'BIKEPARK'))).toThrow(/PROVOZ VLEKŮ/);
    expect(() => parsePage(H.replace('<th>Obtížnost</th>', '<th>Typ</th>'))).toThrow(/jiné sloupce/);
    expect(() => parsePage(H.replaceAll('state--green', 'state--on').replaceAll('state--off', 'state--x'))).toThrow(/nerozumíme/);
  });
  it('hlavička: zavřeno pozná podle tečky i slova, jinak nic netvrdí', () => {
    const head = (cls: string, words: string) => parsePage(H.replace(/<div class="[^"]*MMU_hodiny_cas[^"]*">[\s\S]*?<\/div>/, `<div class="picto ${cls}">${words}</div>`));
    expect(head('dot-ico', 'Zavřeno')).toMatchObject({ running: false, hours: null });
    expect([head('dot-ico green-dot-ico', 'Zavřeno').running, head('dot-ico', 'Otevřeno od 9:00 do 15:30').running]).toEqual([null, null]);
    expect(head('dot-ico green-dot-ico', 'Otevřeno od 9:00 do 15:30').hours).toEqual({ from: '09:00', to: '15:30' });
    expect(parsePage(H.replace('title="výška sněhu">35 cm', 'title="výška sněhu">- cm')).snowCm).toBeNull();
  });
});

describe('načtení', () => {
  const asked: string[] = [], serve = (body: string | number) => vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return typeof body === 'number' ? new Response('', { status: body }) : new Response(body); });
  const all = (r: Awaited<ReturnType<typeof malaUpa.load>>) => [...r.resort.pistes, ...r.resort.lifts];
  beforeEach(() => { clearCache(); asked.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  it('stačí jeden dotaz a čas aktualizace si nevymýšlí', async () => {
    serve(H); const r = await malaUpa.load(at('10:00'));
    expect(asked).toEqual([STAV]); expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: null }]);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, plan: [], seasonEnd: null, summed: true, message: '„Propojení mezi areály sjízdné se zvýšenou opatrností.“ Areál hlásí 35 cm sněhu.' });
    expect(all(r)).toHaveLength(22); expect([...new Set(all(r).map((x) => x.area))]).toEqual(['Pomezky', 'U Kostela', 'Propojení']);
    expect(r.stations).toBeUndefined();   // teploty na webu nemají čas měření
  });
  it('po zavření netvrdí, že se nejezdilo', async () => {
    serve(H); const T = at('23:40'), r = await malaUpa.load(T), st: Status = { generatedAt: T, resort: r.resort, serlich: null, stations: [], sources: r.sources };
    expect(['07:00', '11:00', '17:00', '23:40'].map((h) => operationAt(at(h), T, st).phase)).toEqual(['pred', 'den', 'po', 'po']);
    expect(headline(st, T).title).toBe('Dnes už je zavřeno');
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve(503); const r = await malaUpa.load(at('10:00'));
    expect(r.resort.pistes).toHaveLength(13); expect(r.resort.lifts).toHaveLength(9); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ message: null, hoursDay: { from: '08:30', to: '16:00' } });
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('areál mimo provoz a tabulka „v provozu“ si odporují: nevíme', async () => {
    serve(H.replace('dot-ico green-dot-ico">\nOtevřeno od 08:30 do 16:00', 'dot-ico">\nZavřeno')); const r = await malaUpa.load(at('10:00'));
    expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('mimo provoz') });
  });
  it('kamery jsou jen odkazy na web areálu', () => { expect(malaUpa.cameras).toHaveLength(4); expect(malaUpa.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl === 'https://www.skimu.cz/webkamery')).toBe(true); });
});

describe('mapa', () => {
  it('má stejné kódy, názvy a barvy jako seznam areálu', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/mala-upa/sit.json', import.meta.url), 'utf8')) as Network;
    expect(by(net.pistes).map((x) => [x.id, x.code, x.name, x.difficulty])).toEqual(by(CATALOG.pistes).map((x) => [x.id, x.code, x.name, x.difficulty]));
    expect(by(net.lifts).map((x) => [x.id, x.code, x.name])).toEqual(by(CATALOG.lifts).map((x) => [x.id, x.code, x.name]));
    const cams = new Set(malaUpa.cameras.map((c) => c.id)); expect(net.cameras.every((c) => cams.has(c.id))).toBe(true); expect(net.lamps).toEqual([]);
  });
});
