import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG, parseHome, parseHours, parseReport, parseState, parseTemps, ricky, toStations } from '../../lib/strediska/ricky.ts';
import { shorten } from '../../lib/destne.ts';
import { ricky as nastaveni } from '../../src/strediska/ricky.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/ricky/${n}.html`, import.meta.url), 'utf8');
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const NE = 6, PO = 0;

describe('úvodní stránka skiricky.cz', () => {
  const h = parseHome(fx('home'), NE);
  it('přečte sjezdovky se sněhem a stavem', () => {
    expect(states(h.pistes)).toEqual({ 1: true, 2: true, 3: false, 5: true });
    expect(h.pistes[0]).toEqual({ id: 'sjezdovka:slalomka', code: '1', name: 'Slalomka', difficulty: 'cerna', lengthM: 1000, lit: false, open: true, snowCm: 100, snowType: 'technický sníh' });
    expect(h.pistes.map((p) => p.snowCm)).toEqual([100, 140, 20, 90]);
  });
  it('přečte vleky i s délkou a kapacitou, služby vynechá', () => {
    expect(states(h.lifts)).toEqual({ A: true, B: true, D: true });
    expect(h.lifts.map(({ open: _o, ...l }) => l)).toEqual(CATALOG.lifts);
  });
  it('barvy v záložním seznamu odpovídají webu', () => {
    const dot = Object.fromEntries([...fx('home').matchAll(/skislope-(\w+)"[\s\S]*?<b>([^<]+)<\/b>/g)].map((m) => [m[2], { blue: 'modra', red: 'cervena', black: 'cerna', white: 'detska' }[m[1]!]]));
    expect(dot).toEqual(Object.fromEntries(CATALOG.pistes.map((p) => [p.name, p.difficulty])));
  });
  it('přečte provozní dobu a zprávu dne', () => {
    expect(h.hours).toEqual({ from: '08:00', to: '16:00' });
    expect(h.report).toMatchObject({ date: '2026-12-27', title: 'Dvě upravené sjezdové tratě' });
    expect(h.report!.text).toMatch(/^V neděli ráno/);
    expect(h.report!.text).not.toMatch(/Běžecké stopy/);
    expect(shorten(`${h.report!.title}. ${h.report!.text}`)).toMatch(/^Dvě upravené sjezdové tratě\. V neděli .+nulu\. Vane slabý vítr\. .+\.$/);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parseHome('<html>údržba</html>', NE)).toThrow(/jen 0 sjezdovek/);
    expect(() => parseHome(fx('home').replace('>Zavřena<', '>Částečně<'), NE)).toThrow(/neznámý stav „Částečně“/);
    expect(() => parseHome(fx('home').replace(/<span id="ski_slope_status"[^>]*>Zavřena<\/span>/, ''), NE)).toThrow(/chybí stav/);
  });
});

describe('jiná období', () => {
  it('na začátku sezony platí „provoz pa-ne“ jen v uvedené dny', () => {
    const v = parseHome(fx('zacatek-sezony'), NE), t = parseHome(fx('zacatek-sezony'), PO);
    expect(states(v.pistes)).toEqual({ 1: false, 2: true, 3: false, 5: false });
    expect(states(v.lifts)).toEqual({ A: true, B: false, D: false });
    expect(states(t.pistes)[2]).toBe(false);
    expect(v.hours).toEqual({ from: '08:00', to: '16:00' });
    expect(v.report).toMatchObject({ date: '2025-11-30', title: 'Jasná obloha a krásné sněhové podmínky' });
  });
  it('po sezoně je všechno zavřené a provozní doba chybí', () => {
    const h = parseHome(fx('konec-sezony'), NE);
    expect(Object.values(states([...h.pistes, ...h.lifts]))).toEqual(Array(7).fill(false));
    expect(h.hours).toBeNull(); expect(h.pistes[0]).toMatchObject({ snowCm: 0, snowType: null });
  });
  it('v létě web sjezdovky neuvádí, stav tedy neznáme', () => {
    const h = parseHome(fx('leto'), NE);
    expect(h.pistes.map((p) => p.open)).toEqual([null, null, null, null]);
    expect(states(h.lifts)).toEqual({ A: true });
  });
  it('slova o stavu', () => {
    expect(['Otevřena', 'V PROVOZU', 'v provozu'].map((s) => parseState(s, PO))).toEqual([true, true, true]);
    expect(['Zavřena', 'ZAVŘENA', 'mimo provoz'].map((s) => parseState(s, PO))).toEqual([false, false, false]);
    expect(parseState('-', PO)).toBeNull();
    expect([0, 3, 4, 6].map((d) => parseState('provoz pá-ne', d))).toEqual([false, false, true, true]);
    expect(() => parseState('uvidíme', PO)).toThrow(/neznámý stav/);
  });
  it('zpráva bez data a stránka bez hodin', () => { expect(parseReport('<div class="x">nic</div>')).toBeNull(); expect(parseHours('<p>AREÁL: provoz přerušen</p>')).toBeNull(); });
});

describe('teploty u kamer', () => {
  const t = parseTemps(fx('kamery'));
  it('přiřadí teplotu ke správné kameře', () => {
    expect(t).toEqual({ Panorama: 2.6, 'Nástupní stanice': 2.6, 'Zakletý': 2.2, 'Školka': 2.5, Slalomka: 2.5, 'Loučky': 1.3, 'Červená': 1.3 });
  });
  it('udělá z nich měření areálu', () => {
    const s = toStations(t, 1000);
    expect(s.map((x) => [x.id, x.owner, x.at, x.temp, x.snowCm])).toEqual([['stred', 'areal', 1000, 2.2, null], ['dole', 'areal', 1000, 2.6, null]]);
    expect(toStations({ 'Zakletý': -3 }, 1000)).toHaveLength(1);
  });
  it('záporná teplota a stránka bez teplot', () => {
    expect(parseTemps(fx('kamery').replace('Teplota 2.2 °C', 'Teplota -12.4 °C'))['Zakletý']).toBe(-12.4);
    expect(() => parseTemps('<html></html>')).toThrow(/chybí teploty/);
  });
});

describe('mapa a nastavení', () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/ricky/${f}`, import.meta.url), 'utf8'));
  const net = read('sit.json') as { pistes: { id: string; code: string; name: string; difficulty: string }[]; lifts: { id: string; code: string; name: string }[]; cameras: { id: string; name: string }[] };
  it('mapa má stejné sjezdovky a vleky jako čtečka', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(net.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(net.lifts)).toEqual(pick(CATALOG.lifts));
    expect(net.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
  });
  it('kamery z mapy zná i server a odkazem zbývá jen panorama', () => {
    for (const c of net.cameras) expect(ricky.cameras.find((x) => x.id === c.id)?.name).toBe(c.name);
    expect(ricky.cameras.filter((c) => !c.allowed).map((c) => c.id)).toEqual(['panorama']);
  });
  it('střed desky sedí s terénem a popis se vejde do náhledu', () => {
    const s = nastaveni, t = read('teren.json');
    expect({ ...s.center, size: s.size }).toEqual({ ...t.center, size: t.size });
    expect(s.description.length).toBeLessThanOrEqual(160);
  });
});
