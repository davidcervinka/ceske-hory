import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, LA, SNIH, evenings, message, parseEvenings, parseHours, parseSnih, parseState, parseUvod, zadov } from '../../lib/strediska/zadov.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
import { zadov as nastaveni } from '../../src/strediska/zadov.ts';

// předlohy jsou ve windows-1250 jako na webu; latin1 zachová bajty i po úpravě
const raw = (n: string) => readFileSync(new URL(`./fixtures/zadov/${n}.html`, import.meta.url)).toString('latin1'), RS = raw('snih'), RU = raw('uvod');
const cz = (s: string) => new TextDecoder('windows-1250').decode(Buffer.from(s, 'latin1')), S = cz(RS), U = cz(RU);
const at = (date: string, h: number) => Date.parse(`${date}T00:00:00+01:00`) + h * 3600_000, NOON = at('2026-12-30', 12);
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));

describe('stránka Sníh', () => {
  const s = parseSnih(S);
  it('stav tratí a vleků, čas hlášení a hlavička', () => {
    expect(states(s.pistes)).toEqual({ 1: true, 2: true, 3: false, 4: true, 5: true, 6: false, 7: false, 8: true }); expect(states(s.lifts)).toEqual({ A: true, B: true, D: true, E: true, F: false, G: true, H: false });
    expect(s).toMatchObject({ dataAt: Date.parse('2026-12-30T07:22:00+01:00'), running: true, hoursDay: { from: '08:30', to: '16:00' }, snow: [40, 80], nordic: 'neupravené, sjízdné s opatrností', odd: [] });
  });
  it('známý seznam je opsaný z tabulek přesně', () => {
    const blank = <T extends { open: boolean | null }>(a: T[]) => a.map((x) => ({ ...x, open: null }));
    expect(blank(s.pistes)).toEqual(CATALOG.pistes); expect(blank(s.lifts)).toEqual(CATALOG.lifts);
  });
  it('slovo, obrázek a řádek musí souhlasit, jinak nevíme', () => {
    const img = (x: string) => `<img src="icons/${x}.gif"></img>`;
    expect([parseState('v provozu', img('vlek_provoz_1'), 'vprovozu'), parseState('mimo provoz', img('vlek_provoz_2'), 'mimo'), parseState('Otevřena', img('sjezd_stav_2'), 'vprovozu'), parseState('Zavřena', img('sjezd_stav_3'), 'mimo')]).toEqual([true, false, true, false]);
    for (const [w, i, m] of [['Zavřena', 'sjezd_stav_2', 'mimo'], ['Otevřena', 'sjezd_stav_2', 'mimo'], ['Připravuje se', 'sjezd_stav_1', 'mimo'], ['mimo provoz', 'vlek_provoz_3', 'mimo'], ['constructor', 'sjezd_stav_3', 'mimo'], ['', '', '']] as const) expect(parseState(w, img(i), m), w).toBeNull();
    const one = parseSnih(S.replace('>Zavřena<', '>Omezený provoz<')); expect(states(one.pistes)).toMatchObject({ 3: null, 6: false });
  });
  it('řádek, který neznáme, ohlásí a chybějící nechá bez stavu', () => {
    const r = parseSnih(S.replace('>Do ráje<', '>Nová trať<')); expect(r.odd).toEqual(['Nová trať']); expect(states(r.pistes)[3]).toBeNull();
    expect(parseSnih(S.replace('750 m', 'neuvedeno')).lifts[0]!.lengthM).toBe(750);
  });
  it('neznámá ikona „V provozu“ není „mimo provoz“', () => {
    expect(parseSnih(S.replace('alt="ano - ja - yes"', 'alt="částečně"')).running).toBeNull(); expect(parseSnih(S.replace('alt="ano - ja - yes"', 'alt="ne - nein - no"')).running).toBe(false);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parseSnih('<html>údržba</html>')).toThrow(/chybí tabulka tab_snih/); expect(() => parseSnih(S.replace("ZADOV - 'KOBYLA'", 'CHURÁŇOV'))).toThrow(/není pro Kobylu/);
    expect(() => parseSnih(S.replaceAll('sjezdovky_nazev', 'nazev'))).toThrow(/jen 0 známých/); expect(() => parseSnih(S.replaceAll('vlek_provoz_', 'stav_'))).toThrow(/nerozumíme stavům/);
  });
});

describe('večery', () => {
  const T = '2026-12-30', on = (s: string, d: string, today = T) => { const s0 = parseSnih(S); return evenings({ ...s0, evening: s }, null, today).includes(d); };
  const LIVE = parseSnih(S).evening;
  it('hodiny', () => { expect(parseHours(LIVE)).toEqual({ from: '18:00', to: '21:00' }); expect(parseHours('8.30 - 16 hod., denně')).toEqual({ from: '08:30', to: '16:00' }); for (const x of ['po dohodě', '', '21 - 18', '3. - 5. 1.']) expect(parseHours(x), x).toBeNull(); });
  it('do 3. ledna denně, potom kromě pondělí, i přes konec roku', () => {
    const e = evenings(parseSnih(S), null, T); expect(e.slice(0, 6)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-05']); expect(e).not.toContain('2027-01-11');
    expect(on(LIVE, '2027-02-15', '2027-02-10')).toBe(false); expect(on(LIVE, '2027-02-16', '2027-02-10')).toBe(true);
  });
  it('na Štědrý den nikdy: říká to ceník, hlavička ne', () => { expect(on('18.00 - 21.00, denně', '2026-12-24', '2026-12-22')).toBe(false); expect(on('18.00 - 21.00, denně', '2026-12-25', '2026-12-22')).toBe(true); });
  it('různé zápisy', () => {
    const all = [0, 1, 2, 3, 4, 5, 6];
    expect(parseEvenings('18.00 - 21.00, denně', T)).toEqual([{ from: null, to: null, days: all }]); expect(parseEvenings('18 - 21 hod., denně mimo pondělí a úterý', T)).toEqual([{ from: null, to: null, days: [0, 3, 4, 5, 6] }]);
    expect(parseEvenings('od 5. 1. do 28. 2. denně kromě pondělí', T)).toEqual([{ from: '2027-01-05', to: '2027-02-28', days: [0, 2, 3, 4, 5, 6] }]);
    for (const x of ['18.00 - 21.00, po dohodě', 'denně podle počasí', 'denně kromě svátků', 'do 30. 2. denně', 'pátek a sobota', '18.00 - 21.00', '']) expect(parseEvenings(x, T), x).toBeNull();
  });
  it('dnešek a zítřek musí potvrzovat i úvodní stránka; bez srozumitelné věty platí jen ona', () => {
    const s = parseSnih(S), u = parseUvod(U), half = { ...u, evening: { ...u.evening, '2026-12-31': null } };
    expect(evenings(s, half, T).slice(0, 2)).toEqual(['2026-12-30', '2027-01-01']); expect(evenings({ ...s, evening: '18.00 - 21.00, dle počasí' }, half, T)).toEqual(['2026-12-30']); expect(evenings({ ...s, evening: 'dle počasí' }, null, T)).toEqual([]);
  });
});

describe('úvodní stránka a zpráva', () => {
  const s = parseSnih(S), u = parseUvod(U);
  it('dva dny podle dat v hlavičce', () => {
    const yes = { '2026-12-30': true, '2026-12-31': true }; expect(u).toEqual({ day: yes, evening: yes });
    expect(() => parseUvod(U.replace(/30\. 12\. 2026|31\. 12\. 2026/g, ''))).toThrow(/bez dat/); expect(() => parseUvod(U.replaceAll('Areál Kobyla', 'Lanovka'))).toThrow(/chybí Kobyla/);
  });
  it('jiná ikona než „ano“ je „nepotvrzuje“, nikdy „zavřeno“', () => {
    const no = parseUvod(U.replaceAll('icon-yes', 'icon-no')); expect(no.day).toEqual({ '2026-12-30': null, '2026-12-31': null });
    const m = message(s, no, NOON)!; expect(m).toContain('zatím nepotvrzuje'); expect(m).not.toMatch(/zavřen|nejezdí|mimo provoz/i);
  });
  it('zpráva cituje poznámku bez věty o ceníku a přidá sníh a zítřek', () => {
    expect(message(s, u, NOON)).toBe('„Otevřeny obě strany areálu, horní část snowparku. Zasněžovací systém v provozu podle podmínek.“ Na Kobyle areál hlásí 40 až 80 cm sněhu. Zítra má Kobyla potvrzený denní i večerní provoz.');
    expect(message({ ...s, note: '', snow: [30, 30] }, null, NOON)).toBe('Na Kobyle areál hlásí 30 cm sněhu. Běžecké tratě: neupravené, sjízdné s opatrností.');
    expect(message({ ...s, note: '', snow: null, nordic: '' }, null, NOON)).toBeNull(); expect(message({ ...s, note: 'Dlouhá věta '.repeat(40) }, u, NOON)!.length).toBeLessThanOrEqual(221);
  });
  it('ráno po deváté přizná, že hlášení je včerejší', () => {
    expect(message(s, u, at('2026-12-31', 7))).not.toContain('nevydal'); expect(message(s, u, at('2026-12-31', 10))).toMatch(/^Dnešní hlášení areál zatím nevydal, stav je z\u00a030\.\u00a012\. „Otevřeny/);
  });
});

describe('celé středisko', () => {
  const asked: string[] = [];
  const serve = (x: { s?: string | number; u?: string | number } = {}) => vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url); const b = url === SNIH ? x.s ?? RS : url === LA ? x.u ?? RU : 404;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(new Uint8Array(Buffer.from(b, 'latin1')), { headers: { 'content-type': 'text/html' } });
  });
  const load = async (now: number) => { vi.setSystemTime(now); const r = await zadov.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  /** jako dva dotazy z webu po sobě: až ten druhý smí sáhnout na úvodní stránku */
  const both = async (now: number) => { await load(now); return load(now + 60_000); };
  const all = (r: Status['resort']) => [...r.pistes, ...r.lifts];
  beforeEach(() => { clearCache(); asked.length = 0; vi.useFakeTimers({ toFake: ['Date'] }); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); clearCache(); });

  it('jeden dotaz na nás nikdy nespustí dva na areál a mezi nimi je aspoň 10 s', async () => {
    serve(); const log: number[] = [];
    // hodina a půl provozu, dotaz každých 7 s
    for (let t = NOON; t < NOON + 90 * 60_000; t += 7000) { const n = asked.length; await load(t); await new Promise((r) => { setImmediate(r); }); expect(asked.length - n).toBeLessThanOrEqual(1); if (asked.length > n) log.push(t); }
    for (let i = 1; i < log.length; i++) expect(log[i]! - log[i - 1]!).toBeGreaterThanOrEqual(10_000);
    expect(asked.filter((x) => x === LA)).toHaveLength(2); expect(asked.filter((x) => x === SNIH).length).toBeLessThanOrEqual(7);
  });
  it('háčky přečte i bez hlavičky s kódováním a složí stav', async () => {
    serve(); const r = await both(NOON);
    expect(all(r.resort).filter((x) => x.open)).toHaveLength(10); expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, plan: [], seasonEnd: null, summed: true });
    expect(r.resort.message).toContain('Zasněžovací systém'); expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: Date.parse('2026-12-30T07:22:00+01:00') })]);
  });
  it('bez úvodní stránky stav platí dál a zdroj není rozbitý', async () => {
    serve({ u: 503 }); const r = await both(NOON); expect(asked).toEqual([SNIH, LA]); expect(r.sources[0]).toMatchObject({ ok: true }); expect(r.sources[0]!.error).toBeUndefined(); expect(r.resort.message).not.toContain('Zítra'); expect(r.resort.eveningDays).toContain('2026-12-31');
  });
  it('večer svítí Kobyla bez školního vleku, U Horejšů ne; potom je dojeto, ne „nejezdí se“', async () => {
    serve(); const t = at('2026-12-30', 19), { status } = await both(t), op = operationAt(t, t, status);
    expect(op.phase).toBe('vecer'); expect(Object.keys(op.open).filter((k) => op.open[k])).toEqual(['sjezdovka:1', 'sjezdovka:2', 'sjezdovka:4', 'sjezdovka:5', 'vlek:a', 'vlek:b', 'vlek:e']);
    expect(operationAt(at('2026-12-30', 22), at('2026-12-30', 22), status).phase).toBe('po');
  });
  it('zítřek je odhad podle dneška, v pondělí večer nic', async () => {
    serve(); const { status } = await both(NOON);
    expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true }); expect(eveningFor(status, '2027-01-03')).toContain('vlek:a'); expect(eveningFor(status, '2027-01-04')).toEqual([]);
  });
  it('hlášení staré přes den a půl už o dnešku nic neříká', async () => {
    serve(); let r = await load(at('2026-12-31', 18)); expect(r.sources[0]!.ok).toBe(true); clearCache();
    r = await load(at('2026-12-31', 20)); expect(all(r.resort).every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('neaktualizoval stav od 30.') });
  });
  it('hlášení bez času nebereme jako dnešní', async () => { serve({ s: RS.replace('30.12.26 - 07:22 hod.', '') }); const r = await load(NOON); expect(all(r.resort).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, dataAt: null, error: expect.stringContaining('chybí čas') }); });
  it('hlavička „mimo provoz“ a otevřená Kobyla si odporují: u Kobyly nevíme, u Horejšů ano', async () => {
    serve({ s: RS.replace('alt="ano - ja - yes"', 'alt="ne - nein - no"') }); const r = await load(NOON);
    expect(r.resort.pistes.filter((x) => x.area === 'Kobyla').every((x) => x.open === null)).toBe(true); expect(states(r.resort.pistes)).toMatchObject({ 6: false, 8: true }); expect(r.resort.hoursEvening).toBeNull(); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('odporují') });
  });
  it('když web neodpovídá, vrátí známý seznam bez stavu a na úvodní stránku se neptá', async () => {
    serve({ s: 503 }); const r = await both(NOON); expect(asked.every((x) => x === SNIH)).toBe(true);
    expect(r.resort).toMatchObject({ pistes: CATALOG.pistes, lifts: CATALOG.lifts, message: null, hoursEvening: null, hoursDay: { from: '08:30', to: '16:00' } }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync(new URL('../../public/data/zadov/sit.json', import.meta.url), 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    expect([...new Set(n.lamps.flatMap((x) => x.lights))].sort()).toEqual(CATALOG.pistes.filter((p) => p.lit).map((p) => p.id));
  });
  it('kamery jsou jen odkazy', () => { for (const c of zadov.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: `${LA}webcam.asp` }); for (const c of n.cameras) expect(zadov.cameras.map((x) => x.id)).toContain(c.id); });
  it('popis se vejde do vyhledávače', () => { expect(nastaveni.description.length).toBeLessThanOrEqual(160); expect(nastaveni.description).not.toMatch(/[<>"]/); });
});
