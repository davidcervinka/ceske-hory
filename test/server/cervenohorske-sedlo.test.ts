import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { renderOg } from '../../lib/og.ts';
import { CATALOG, cervenohorskeSedlo, openOn, parseEvening, parseHome, parsePage, parseState, weekend } from '../../lib/strediska/cervenohorske-sedlo.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { cervenohorskeSedlo as misto } from '../../src/strediska/cervenohorske-sedlo.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/cervenohorske-sedlo/${n}.html`, import.meta.url), 'utf8');
const STAV = fx('vleky-a-lanovky'), UVOD = fx('uvod');
const at = (d: string, h: number) => pragueTime(d, h), NOON = at('2026-12-30', 12);
const LIFTS = { A: true, B: true, C: true, D: true, E: false, F: false, G: false, H: true }, PISTES = { 1: false, '1a': false, 2: true, '2a': true, 3: true, '3a': true, 4: false, 5: true };
const codes = <T>(a: { code: string }[], f: (x: never) => T) => Object.fromEntries(a.map((x) => [x.code, f(x as never)])), open = (a: { code: string; open: boolean | null }[]) => codes(a, (x: { open: boolean | null }) => x.open);
const JEDE = '<span style="color:#3fc139;" title="V provozu">', VIKEND = '<span style="color:#2b6cb0;" title="Víkendový provoz">';
/** stránka uložená jindy, s jinou větou na úvodu, s jiným oznámením o večerech */
const saved = (iso: string) => STAV.replace(/(modified_time" content=")[^"]+/, `$1${iso}`), hero = (s: string) => UVOD.replace('V provozu sjezdovky 2, 2a , 3, 3a', s), box = (a: string, b: string) => UVOD.replace('>V provozu</p>', `>${a}</p>`).replace('denně<br>8:30-16:00', b);
const vecer = (s: string) => UVOD.replace('Od pondělí 28.12. do středy 30.12.2026 od 17:30 do 20:30', s);

describe('tabulky vleků a sjezdovek', () => {
  const t = parsePage(STAV);
  it('přečte stav všech osmi vleků a osmi sjezdovek', () => {
    const f = (x: { stav: string | null }) => x.stav === 'jede'; expect(codes(t.lifts, f)).toEqual(LIFTS); expect(codes(t.pistes, f)).toEqual(PISTES); expect([...t.lifts, ...t.pistes].every((x) => x.stav)).toBe(true);
  });
  it('názvy, délky a kapacity na stránce souhlasí se seznamem', () => {
    const bez = (a: object[]) => a.map((x) => ({ ...x, open: undefined, stav: undefined })); expect(bez(t.lifts)).toEqual(bez(CATALOG.lifts)); expect(bez(t.pistes)).toEqual(bez(CATALOG.pistes));
  });
  it('bere čas uložení stránky', () => { expect(t.savedAt).toBe(Date.parse('2026-12-30T06:06:11Z')); expect(parsePage(STAV.replace('article:modified_time', 'x')).savedAt).toBeNull(); });
  it('ikona a popisek musí souhlasit, neznámé slovo není „mimo provoz“', () => {
    const c = (w: string, i: string) => parseState(`<span title="${w}"><i class="fa-solid fa-circle-${i}"></i></span>`);
    expect([c('V provozu', 'check'), c('Víkendový provoz', 'check'), c('Mimo provoz', 'xmark'), parseState('<span title="Mimo provoz"></span>')]).toEqual(['jede', 'vikend', 'stoji', 'stoji']);
    expect([c('V provozu', 'xmark'), c('Mimo provoz', 'check'), c('Víkendový provoz', 'xmark'), c('Připravuje se', 'xmark'), c('', 'xmark'), parseState('')]).toEqual(Array(6).fill(null));
  });
  it('nový vlek i sjezdovku přidá, při změně stránky spadne', () => {
    const vic = parsePage(STAV.replace(/>H<\/td>/, '>I</td>').replace(/data-label="Označení">5<\/td>/, 'data-label="Označení">6</td>')); expect(vic.lifts.at(-1)).toMatchObject({ id: 'vlek:i', code: 'I', lengthM: 400, stav: 'jede' });
    expect(() => parsePage('<html>údržba</html>')).toThrow(/0 tabulky místo dvou/);
    expect(() => parsePage(STAV.replaceAll('data-label="Stav"', 'data-label="Provoz"'))).toThrow(/jiné sloupce/);
    expect(() => parsePage(STAV.replaceAll('title="V provozu"', 'title="Open"'))).toThrow(/nerozumíme/);
  });
});

describe('víkendový provoz', () => {
  it('sobota a neděle ano, obyčejný všední den ne', () => { expect(['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-15'].map(weekend)).toEqual([true, true, false, false]); });
  it('o svátcích a mezi Vánoci a Novým rokem nevíme, areál to nepíše', () => { expect(['2026-12-23', '2026-12-30', '2027-01-01', '2026-11-17', '2027-03-26', '2027-03-29'].map(weekend)).toEqual(Array(6).fill(null)); expect(weekend('2026-12-26')).toBe(true); });
  it('týká se jen řádků, které ho mají', () => { expect([openOn('jede', '2027-01-11'), openOn('vikend', '2027-01-11'), openOn('stoji', '2027-01-09'), openOn(null, '2027-01-09')]).toEqual([true, false, false, null]); });
});

describe('večerní lyžování z oznámení', () => {
  const days = (s: string, now = NOON) => parseEvening(s, now)?.days ?? null, TEXT = 'Od pondělí 28.12. do středy 30.12.2026 od 17:30 do 20:30';
  it('dny od dneška a hodiny', () => {
    expect(parseEvening(TEXT, at('2026-12-28', 9))).toEqual({ days: ['2026-12-28', '2026-12-29', '2026-12-30'], hours: { from: '17:30', to: '20:30' } }); expect(days(TEXT)).toEqual(['2026-12-30']);
  });
  it('po posledním vypsaném dni skončí samo, i za rok', () => { expect(days(TEXT, at('2026-12-31', 0.1))).toEqual([]); expect(days(TEXT, at('2027-12-28', 12))).toEqual([]); });
  it('jiné zápisy', () => {
    expect(days('V pátek 1.1. a sobotu 2.1.2027 od 17:30 do 20:30')).toEqual(['2027-01-01', '2027-01-02']); expect(days('Od středy 30.12.2026 do soboty 2.1.2027 od 17.30 do 20.30 hod.')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('překlepu, zrušení ani větě bez dnů či hodin nevěří', () => {
    for (const s of ['Od úterý 28.12. do středy 30.12.2026 od 17:30 do 20:30', 'V pondělí 30.12. od 17:30 do 20:30', 'Od pondělí 28.12. do středy 30.12.2026', '30.12. se od 17:30 do 20:30 nekoná', 'Večerní lyžování 30.12. od 17:30 do 20:30 zrušeno', 'O prázdninách od 17:30 do 20:30', '']) expect(parseEvening(s, NOON), s).toBeNull();
  });
});

describe('úvodní stránka', () => {
  it('provozní doba, večery a žádná zpráva', () => expect(parseHome(UVOD, NOON)).toEqual({ hours: { from: '08:30', to: '16:00' }, when: 'denne', evening: { days: ['2026-12-30'], hours: { from: '17:30', to: '20:30' } }, quotes: [] }));
  it('víkendový a zavřený areál pozná, jiným slovům nerozumí a jen je ocituje', () => {
    expect(parseHome(box('V provozu', 'o víkendech<br>8:30-16:00'), NOON)).toMatchObject({ when: 'vikend', hours: { from: '08:30', to: '16:00' }, quotes: ['V provozu o víkendech 8:30-16:00'] });
    expect(parseHome(box('Mimo provoz', ''), NOON)).toMatchObject({ when: 'zavreno', hours: null }); expect(parseHome(hero('Areál je mimo provoz'), NOON).when).toBe('zavreno');
    expect(parseHome(box('V provozu', 'dle počasí'), NOON)).toMatchObject({ when: null, hours: null, quotes: ['V provozu dle počasí'] });
  });
  it('oznámení o provozu ocituje, akce a parkování ne', () => {
    expect(parseHome(UVOD.replace('>Zasněžování<', '>Omezení provozu<'), NOON).quotes).toEqual(['Omezení provozu: Přijali jsme pozvání do sídla světové jedničky v zasněžování.']);
    expect(parseHome(vecer('Každou sobotu, sledujte web'), NOON)).toMatchObject({ evening: null, quotes: ['Večerní lyžování: Každou sobotu, sledujte web'] });
  });
  it('při změně stránky spadne', () => expect(() => parseHome('<html>údržba</html>', NOON)).toThrow(/vypadá jinak/));
});

describe('celé středisko', () => {
  const serve = (x: { s?: string | number; u?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => { const b = u.endsWith('/vleky-a-lanovky/') ? x.s ?? STAV : u === 'https://cervenohorskesedlo.eu/' ? x.u ?? UVOD : 404; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); }));
  const load = async (now: number, x = {}) => { clearCache(); vi.setSystemTime(now); serve(x); const r = await cervenohorskeSedlo.load(now); return { ...r, src: r.sources[0]!, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  beforeEach(() => { clearCache(); vi.useFakeTimers({ now: NOON, toFake: ['Date'] }); }); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });

  it('poskládá stav ze dvou stránek', async () => {
    const r = await load(NOON); expect(open(r.resort.lifts)).toEqual(LIFTS); expect(open(r.resort.pistes)).toEqual(PISTES);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '17:30', to: '20:30' }, eveningDays: ['2026-12-30'], message: null, plan: [], seasonEnd: null }); expect('stav' in r.resort.pistes[0]!).toBe(false);
    expect(r.src).toMatchObject({ id: 'areal', ok: true, dataAt: Date.parse('2026-12-30T06:06:11Z') }); expect(operationAt(NOON, NOON, r.status)).toMatchObject({ phase: 'den', known: 'hlaseni', running: true });
  });
  it('večer jede jen osvětlená Žlutá a vlek C, den po posledním večeru už nic', async () => {
    const t = at('2026-12-30', 19), { status } = await load(t), op = operationAt(t, t, status); expect(op.phase).toBe('vecer'); expect(Object.keys(op.open).filter((k) => op.open[k])).toEqual(['sjezdovka:3', 'vlek:c']);
    expect(eveningFor(status, '2026-12-31')).toEqual([]); expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true, evening: [] });
    const z = at('2026-12-31', 19), r = await load(z); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.eveningDays).toBeUndefined(); expect(operationAt(z, z, r.status).phase).toBe('po');
  });
  it('starší úpravu tabulek napíše s datem, čas bez data by mátl', async () => {
    const r = await load(NOON, { s: saved('2026-12-27T06:00:00+00:00') }); expect(r.src).toMatchObject({ ok: true, dataAt: null }); expect(open(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ message: 'Stav sjezdovek a vleků areál naposledy upravil 27. prosince.', summed: true });
  });
  it('po měsíci beze změny tabulkám nevěří', async () => {
    const r = await load(at('2027-05-10', 12), { s: saved('2027-03-28T06:00:00+00:00') }); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.src).toMatchObject({ ok: false, error: 'cervenohorskesedlo.eu: tabulky nikdo neupravil od 28. března' });
  });
  it('víkendový řádek: v sobotu jede, v pondělí stojí, mezi svátky nevíme', async () => {
    const s = (d: string) => ({ s: saved(`${d}T06:00:00+00:00`).replaceAll(JEDE, VIKEND) }), lifts = async (d: string) => { const r = await load(at(d, 12), s(d)); return [r.resort.lifts[0]!.open, r.resort.lifts[4]!.open, r.resort.message]; }, zprava = 'Jen víkendový provoz: A, B, C, D, H, 2, 2a, 3, 3a, 5.';
    expect(await lifts('2027-01-09')).toEqual([true, false, zprava]); expect(await lifts('2027-01-11')).toEqual([false, false, zprava]); expect(await lifts('2026-12-30')).toEqual([null, false, zprava]);
  });
  it('víkendový nebo zavřený areál na úvodní stránce má přednost před tabulkou', async () => {
    const den = (d: string) => ({ s: saved(`${d}T06:00:00+00:00`), u: box('V provozu', 'o víkendech<br>8:30-16:00') });
    expect(open((await load(at('2027-01-11', 12), den('2027-01-11'))).resort.lifts)).toMatchObject({ A: false, E: false }); expect(open((await load(at('2027-01-09', 12), den('2027-01-09'))).resort.lifts)).toMatchObject({ A: true, E: false });
    const z = await load(NOON, { u: box('Mimo provoz', '') }); expect(open(z.resort.lifts)).toMatchObject({ A: null, E: false }); expect(z.resort.message).toMatch(/Mimo provoz/);
  });
  it('bez úvodní stránky zůstane stav a obvyklé hodiny, bez večera', async () => { const r = await load(NOON, { u: 503 }); expect(r.src.ok).toBe(true); expect(open(r.resort.pistes)).toEqual(PISTES); expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null }); });
  it('když web neodpovídá, vrátí známý seznam bez stavu', async () => {
    const r = await load(NOON, { s: 503, u: 503 }); expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(r.src).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
  it('sdílecí obrázek se vykreslí', async () => { const r = await load(NOON), j = await renderOg(r.status, misto, NOON); expect([...j.subarray(0, 2)]).toEqual([0xff, 0xd8]); });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/cervenohorske-sedlo/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name })); expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts));
    expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty)); expect([...new Set(n.lamps.flatMap((x) => x.lights))]).toEqual(['sjezdovka:3']); expect(CATALOG.pistes.filter((p) => p.lit).map((p) => p.id)).toEqual(['sjezdovka:3']);
  });
  it('kamery jsou jen odkazy', () => { for (const c of cervenohorskeSedlo.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://cervenohorskesedlo.eu/webkamery/' }); for (const c of n.cameras) expect(cervenohorskeSedlo.cameras.map((x) => x.id)).toContain(c.id); });
  it('popis se vejde do vyhledávače', () => expect(misto.description.length).toBeLessThanOrEqual(160));
});
