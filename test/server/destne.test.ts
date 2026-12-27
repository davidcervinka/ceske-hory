import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG, mergeResort, parseHome, parseHours, parseMap, parseSeats, parseYoutube, shorten } from '../../lib/destne.ts';
import { parseSerlich } from '../../lib/serlich.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}.html`, import.meta.url), 'utf8');

describe('mapa areálu', () => {
  const m = parseMap(fx('mapa'));
  it('najde všechny tratě a vleky i se stavem', () => {
    expect(m.pistes.map((p) => p.code)).toEqual(['1', '2', '3', '4', '4a', '4b', '5', '6', '6a', '7']);
    expect(m.lifts.map((l) => `${l.code} ${l.name}`)).toEqual(['A Kikirikiii', 'B Marta', 'C Yourpark', 'D Zákoutí', 'E KIDDO']);
    expect(m.pistes.filter((p) => !p.open).map((p) => p.code)).toEqual(['5', '6', '6a']);
    expect(m.pistes[0]).toEqual({ id: 'sjezdovka:1', code: '1', name: 'Závodní', difficulty: 'cerna', lengthM: 900, lit: false, open: true });
    expect(m.pistes.find((p) => p.code === '6a')?.name).toBe('Zákoutí spojovací');
  });
  it('záložní seznam odpovídá tomu, co je na webu', () => {
    const bare = <T extends { open: unknown }>(a: T[]) => a.map(({ open: _o, ...x }) => x);
    expect(bare(m.pistes)).toEqual(CATALOG.pistes);
    expect(bare(m.lifts)).toEqual(CATALOG.lifts);
  });
  it('přečte plán na dva týdny bez služeb', () => {
    expect(m.plan).toHaveLength(14);
    expect(m.plan[0].date).toBe('2026-12-27');
    expect(m.plan[0].evening.sort()).toEqual(['sjezdovka:2', 'sjezdovka:3', 'sjezdovka:4', 'sjezdovka:9', 'vlek:11', 'vlek:9']);
    expect(m.plan.flatMap((d) => [...d.day, ...d.evening]).some((k) => k.startsWith('sluzba'))).toBe(false);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parseMap('<html>údržba</html>')).toThrow(/plán provozu/);
    expect(() => parseMap(fx('mapa').replaceAll('sm-obj', 'xx'))).toThrow(/jen 0 tratí/);
  });
});

describe('úvodní stránka', () => {
  const h = parseHome(fx('home'));
  it('fajfky a křížky', () => {
    expect(h.open).toMatchObject({ '1': true, '4a': true, '5': false, '6': false, '6a': false, A: true, B: true, C: true, D: false, E: true });
  });
  it('zpráva končí celou větou', () => {
    expect(h.message!.length).toBeLessThanOrEqual(220);
    expect(h.message).toMatch(/^Hezkou neděli z Deštného\..*\.$/);
  });
  it('neznámá ikona nebo prázdný seznam je chyba', () => {
    expect(() => parseHome(fx('home').replaceAll('M12.7517 5.68311L7.18609 11.2488L4.65625 8.71892', 'M0 0'))).toThrow(/ikona/);
    expect(() => parseHome('<html></html>')).toThrow(/seznam tratí/);
  });
  it('zkracuje po větách, datum větu nedělí', () => {
    expect(shorten('Od 25.12. Se jezdí večer. Druhá věta je delší.', 30)).toBe('Od 25.12. Se jezdí večer.');
    expect(shorten('jedno dlouhé souvětí bez konce a bez tečky', 20)).toBe('jedno dlouhé …');
    expect(shorten('  ')).toBeNull();
  });
});

describe('spojení zdrojů', () => {
  const map = parseMap(fx('mapa')), home = parseHome(fx('home'));
  const open = (r: ReturnType<typeof mergeResort>, code: string) => [...r.pistes, ...r.lifts].find((x) => x.code === code)?.open;
  it('pro dnešek vyhrává úvodní stránka a propíše se do plánu', () => {
    const r = mergeResort(map, { ...home, open: { ...home.open, '1': false } }, '2026-12-27', false);
    expect(open(r, '1')).toBe(false);
    expect(r.plan[0].day).not.toContain('sjezdovka:1');
    expect(map.plan[0].day).toContain('sjezdovka:1');
  });
  it('po konci denního provozu platí denní plán', () => {
    expect(open(mergeResort(map, { ...home, open: { ...home.open, '1': false } }, '2026-12-27', true), '1')).toBe(true);
  });
  it('bez mapy zůstane stav z úvodní stránky, bez obojího je neznámý', () => {
    expect(open(mergeResort(null, home, '2026-12-27', false), '5')).toBe(false);
    const none = mergeResort(null, null, '2026-12-27', false);
    expect([...none.pistes, ...none.lifts].every((x) => x.open === null)).toBe(true);
  });
});

it('provozní doba a místa na sedačce', () => {
  expect(parseHours(fx('day'))).toEqual({ from: '08:30', to: '16:00' });
  expect(parseHours(fx('night'))).toEqual({ from: '18:00', to: '21:00' });
  expect(parseSeats(fx('day'))).toEqual({ A: 6, B: 4, C: 2, D: 1, E: null });
  expect(parseYoutube('<iframe src="https://www.youtube.com/embed/EDfdhwKh4mU?autoplay=1">')).toBe('EDfdhwKh4mU');
  expect(parseYoutube('<p>nic</p>')).toBeNull();
});

describe('Šerlišský mlýn', () => {
  it('v provozu', () => expect(parseSerlich(fx('serlich'), 700)).toEqual({ open: true, hours: { from: '08:30', to: '16:00' }, liftsText: '2 / 2 · Oba vleky v provozu', groomingText: 'Denně · rolba jezdí denně večer' }));
  it('po zavírací době web hlásí zavřeno, ale dnes se jezdilo', () => {
    const closed = fx('serlich').replace('state="open"', 'state="closed"');
    expect(parseSerlich(closed, 20 * 60)!.open).toBe(true);
    expect(parseSerlich(closed, 12 * 60)!.open).toBe(false);
    expect(parseSerlich(closed.replace('2 / 2', '0 / 2'), 20 * 60)!.open).toBe(false);
  });
  it('změna stránky je chyba', () => expect(() => parseSerlich('<html></html>', 700)).toThrow());
});
