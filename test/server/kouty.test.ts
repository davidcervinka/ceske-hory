import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, kouty, parseDays, parseDoba, parseEvening, parseLifts, parseSnow, parseState, parseTable, snowNote } from '../../lib/strediska/kouty.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { kouty as nastaveni } from '../../src/strediska/kouty.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/kouty/${n}.html`, import.meta.url), 'utf8');
const TAB = fx('sjezdovky'), DOBA = fx('provozni-doba'), CENIK = fx('cenik'), MAPA = fx('mapa');
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), NOON = at('2026-12-30', 12);
/** stránka s jinou větou o provozu */
const say = (s: string) => DOBA.replace(/V PROVOZU SJEZDOVKY[^<]*/, s), evening = (s: string) => DOBA.replace(/(VEČERNÍK) 27\.-30\.12\., 1\.-2\.1\./, `$1 ${s}`);
const lifts = (s: string) => Object.values(states(parseLifts([s])));

describe('tabulka sjezdovek', () => {
  const t = parseTable(TAB);
  it('přečte stav, délku a obtížnost všech sedmi', () => {
    expect(states(t)).toEqual({ 1: true, 2: false, 3: true, 4: true, 5: true, 6: true, 7: false });
    expect(t.map(({ open: _o, ...p }) => p)).toEqual(CATALOG.pistes.map(({ open: _o, ...p }) => p));
  });
  it('puntík a popisek musí souhlasit, neznámé slovo není „zavřeno“', () => {
    const c = (n: number, w: string) => parseState(`<span class="slope-status slope-status--${n}" title="${w}"></span>`);
    expect([c(1, 'Otevřena'), c(2, 'Otevřena'), c(3, 'Zavřena')]).toEqual([true, true, false]);
    expect([c(2, 'Zavřena'), c(3, 'Otevřena'), c(1, 'Částečně otevřena'), c(4, 'Upravuje se'), c(3, ''), parseState('')]).toEqual(Array(6).fill(null));
    expect(states(parseTable(TAB.replace('slope-status--3" title="Zavřena"', 'slope-status--1" title="V přípravě"')))).toMatchObject({ 1: true, 2: null, 7: false });
  });
  it('všechno otevřené a všechno zavřené', () => {
    expect(new Set(parseTable(TAB.replaceAll('--3" title="Zavřena"', '--2" title="Otevřena"')).map((p) => p.open))).toEqual(new Set([true]));
    expect(new Set(parseTable(TAB.replaceAll('--2" title="Otevřena"', '--3" title="Zavřena"')).map((p) => p.open))).toEqual(new Set([false]));
  });
  it('novou sjezdovku přidá, při změně stránky spadne', () => {
    expect(parseTable(TAB.replace('>Obrázek<', '>Nová cesta<')).find((p) => p.id === 'sjezdovka:nova-cesta')).toMatchObject({ code: 'N', name: 'Nová cesta', difficulty: 'modra', open: true });
    expect(() => parseTable('<html>údržba</html>')).toThrow(/jen 0 sjezdovek/);
    expect(() => parseTable(TAB.replaceAll('<td>ne</td>', ''))).toThrow(/jiné sloupce/);
    expect(() => parseTable(TAB.replaceAll('slope-status--', 'stav-'))).toThrow(/nerozumíme/);
  });
});

describe('vleky z vět o provozu', () => {
  it('jmenované jedou, nejmenovaný má stav neznámý', () => expect(states(parseDoba(DOBA, NOON).lifts)).toEqual({ A: true, B: true, C: true, D: null }));
  it('jména sjezdovek neplete s vleky', () => {
    expect(lifts('V PROVOZU SJEZDOVKY – VĚTRNÍK, OBRÁZEK, LANOVKA MEDVĚDÍ HORA')).toEqual([true, null, null, null]);
    expect(lifts('V provozu lanovka a vlek Obrázek, sjezdovky Větrník a Večerník.')).toEqual([true, null, null, true]);
    expect(lifts('V PROVOZU SJEZDOVKY – VEČERNÍK, LANOVKA A VLEKY – VLEK VEČERNÍK')).toEqual([null, null, true, null]);   // „lanovka a vleky“ je nadpis
  });
  it('zavřeno jen tam, kde to areál napíše', () => {
    expect(lifts('Vlek Obrázek mimo provoz.')).toEqual([null, null, null, false]);
    expect(lifts('Z důvodu silného větru je lanovka do odvolání mimo provoz')).toEqual([false, null, null, null]);
    expect(lifts('Lanovka dnes není v provozu')).toEqual([false, null, null, null]);
    expect(lifts('V PROVOZU POUZE VLEK VEČERNÍK')).toEqual([false, false, true, false]);
    expect(lifts('Všechny vleky mimo provoz')).toEqual([null, false, false, false]);
    expect(lifts('Lanovka a vleky mimo provoz')).toEqual([false, false, false, false]);
  });
  it('všechny vleky', () => { expect(lifts('V provozu všechny lanovky a vleky')).toEqual([true, true, true, true]); expect(lifts('V provozu lanovka a všechny vleky')).toEqual([true, true, true, true]); expect(lifts('V provozu lanovka a vleky')).toEqual([true, null, null, null]); });
  it('jiný den, podmínka, výjimka ani rozpor stav neurčí', () => {
    for (const s of ['Od zítra v provozu lanovka a vlek Větrník', 'Vlek Větrník bude v provozu o víkendu', 'V provozu všechny vleky kromě Obrázku', 'Vlek Větrník v provozu od 26.12.', 'Lanovka v provozu, vlek Obrázek mimo provoz', 'Provozní doba lanovky: 9:00 – 16:00', 'Na vleku Větrník testujeme lyže']) expect(lifts(s), s).toEqual([null, null, null, null]);
    expect(states(parseLifts(['V provozu vlek Větrník', 'Vlek Větrník mimo provoz']))).toMatchObject({ B: null });
  });
});

describe('provozní doba a večery', () => {
  const d = parseDoba(DOBA, NOON);
  it('denní provoz bere od lanovky, ne od pokladen', () => { expect(d.hours).toEqual({ from: '09:00', to: '16:00' }); expect(d.message).toBeNull(); });
  it('večery jen ve vypsané dny, i přes konec roku', () => {
    expect(d.evening).toEqual({ days: ['2026-12-30', '2027-01-01', '2027-01-02'], hours: null });
    expect(parseDoba(DOBA, at('2027-01-01', 9)).evening?.days).toEqual(['2027-01-01', '2027-01-02']);
    expect(parseDoba(DOBA, at('2027-01-05', 9)).evening?.days).toEqual([]);   // stará věta
  });
  it('hodiny večera jsou z ceníku, prodej lístků do 20:30 to není', () => { expect(parseEvening(CENIK)).toEqual({ from: '18:00', to: '21:00' }); expect(() => parseEvening('<td>1 denní</td>')).toThrow(/chybí hodiny/); });
  it('hodiny přímo ve větě mají přednost', () => expect(parseDoba(evening('28.12.-3.1. od 17:30 do 20:00'), NOON).evening).toMatchObject({ days: ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'], hours: { from: '17:30', to: '20:00' } }));
  it('různé zápisy dnů', () => {
    expect(parseDays('28., 30. a 31.12.', NOON)).toEqual(['2026-12-30', '2026-12-31']);
    expect(parseDays('30.12. - 1.1.', NOON)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(parseDays('kazdy patek a sobotu', NOON)).toEqual(['2027-01-01', '2027-01-02', '2027-01-08']);
    expect(parseDays('denne', NOON)).toHaveLength(10);
    for (const s of ['', 'o prazdninach', '30.13.', 'kazdou sobotu od 8.1. do 12.3.', '5.1.-2.1.', 'nebude']) expect(parseDays(s, NOON), s).toBeNull();
  });
  it('čemu u večera nerozumí, to nepočítá a jen ocituje', () => {
    const x = parseDoba(evening('KAŽDOU SOBOTU DO KONCE ÚNORA'), NOON);
    expect(x.evening?.days).toEqual([]); expect(x.message).toBe('Večerní lyžování na sjezdovce Večerník každou sobotu do konce února.');
  });
  it('omezení provozu je zpráva dne, pozvánky ne', () => expect(parseDoba(say('Z DŮVODU VĚTRU JE LANOVKA MEDVĚDÍ HORA MIMO PROVOZ'), NOON).message).toBe('Z důvodu větru je lanovka Medvědí hora mimo provoz.'));
  it('při změně stránky spadne', () => expect(() => parseDoba('<html>údržba</html>', NOON)).toThrow(/vypadá jinak/));
});

describe('výška sněhu z mapy areálu', () => {
  const ZAPIS = Date.parse('2026-12-30T10:40:08+01:00');
  it('rozpětí a čas poslední úpravy', () => expect(parseSnow(MAPA)).toEqual({ min: 30, max: 80, at: ZAPIS }));
  it('bez čísla nebo času není nic', () => { for (const [a, b] of [['" 30"', '""'], ['"80"', '"kolem 80"'], ['20261230104008', ''], ['locwinter', 'loc']]) expect(() => parseSnow(MAPA.replaceAll(a!, b!))).toThrow(/výška sněhu/); });
  it('dnešní údaj bez data, starší s datem, po týdnu už ne', () => {
    const s = parseSnow(MAPA);
    expect(snowNote(s, NOON)).toBe('Areál hlásí na sjezdovkách 30–80\u00a0cm sněhu.');
    expect(snowNote(s, at('2027-01-02', 9))).toBe('Na sjezdovkách bylo podle areálu 30.\u00a012. 30–80\u00a0cm sněhu.');
    expect(snowNote(s, at('2027-01-08', 9))).toBeNull(); expect(snowNote(null, NOON)).toBeNull(); expect(snowNote({ ...s, min: 80 }, NOON)).toContain(' 80\u00a0cm');
  });
});

describe('celé středisko', () => {
  const serve = (x: { t?: string | number; d?: string | number; c?: string | number; m?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const b = u.endsWith('/sjezdovky/') ? x.t ?? TAB : u.endsWith('/provozni-doba/') ? x.d ?? DOBA : u.endsWith('/cenik/') ? x.c ?? CENIK : u.includes('intmap') ? x.m ?? MAPA : 404;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  }));
  const load = async (now: number, x = {}) => { serve(x); const r = await kouty.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav ze tří stránek', async () => {
    const r = await load(NOON);
    expect(states(r.resort.pistes)).toEqual({ 1: true, 2: false, 3: true, 4: true, 5: true, 6: true, 7: false }); expect(states(r.resort.lifts)).toEqual({ A: true, B: true, C: true, D: null });
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, eveningDays: ['2026-12-30', '2027-01-01', '2027-01-02'], message: 'Areál hlásí na sjezdovkách 30–80\u00a0cm sněhu.', plan: [] });
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]);
  });
  it('v provozní době má nejmenovaný vlek stav neznámý, ne „zavřeno“', async () => {
    const { status } = await load(NOON), op = operationAt(NOON, NOON, status);
    expect(op).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); expect(op.open['vlek:a']).toBe(true); expect(op.open['sjezdovka:2']).toBe(false); expect('vlek:d' in op.open).toBe(false);
  });
  it('večer svítí jen Večerník, po něm je dojeto, ne „nejezdí se“', async () => {
    const t = at('2026-12-30', 19), { status } = await load(t), op = operationAt(t, t, status), f = fixtureForecast(t);
    expect(op.phase).toBe('vecer'); expect(Object.keys(op.open).filter((k) => op.open[k])).toEqual(['sjezdovka:4', 'vlek:c']);
    expect(dayVerdict('2026-12-30', at('2026-12-30', 21.5), status, f).title).toBe('Dnes už je dojeto');
  });
  it('na den, kdy areál večer nevypsal, večerní lyžování nehádá', async () => {
    const { status } = await load(NOON);
    expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true, evening: [] }); expect(eveningFor(status, '2027-01-01')).toEqual(['sjezdovka:4', 'vlek:c']); expect(eveningFor(status, '2027-01-03')).toEqual([]);
    const s = at('2026-12-31', 12), r = await load(s); clearCache(); expect(r.resort.hoursEvening).not.toBeNull(); expect(operationAt(at('2026-12-31', 19), s, r.status).phase).toBe('po');
  });
  it('bez ceníku nebo po posledním večeru hodiny večera neuvádí', async () => {
    expect((await load(NOON, { c: 503 })).resort.hoursEvening).toBeNull(); clearCache();
    const r = await load(at('2027-01-04', 12)); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.eveningDays).toBeUndefined();
  });
  it('když o vlecích nic neví a sjezdovky jsou otevřené, netvrdí, že areál stojí', async () => {
    for (const d of [503, say('Těšíme se na vás')]) { clearCache(); const r = await load(NOON, { d }); expect(r.sources[0].ok).toBe(false); expect(r.sources[0].error).toBeTruthy(); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); }
  });
  it('tabulka se vším zavřeným má přednost před starou větou o vlecích', async () => {
    expect((await load(NOON, { m: 503 })).resort.message).toBeNull(); clearCache();   // mapa je jen navíc
    const r = await load(NOON, { t: TAB.replaceAll('--2" title="Otevřena"', '--3" title="Zavřena"') });
    expect(r.resort.pistes.every((x) => x.open === false)).toBe(true); expect(r.resort.lifts.every((x) => x.open === null)).toBe(true); expect(operationAt(NOON, NOON, r.status).phase).toBe('zavreno');
  });
  it('když web neodpovídá, vrátí známý seznam bez stavu', async () => {
    const r = await load(NOON, { t: 503, d: 503, c: 503, m: 503 });
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: null, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/kouty/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    expect([...new Set(n.lamps.flatMap((x) => x.lights))]).toEqual(CATALOG.pistes.filter((p) => p.lit).map((p) => p.id));
  });
  it('kamery jsou jen odkazy', () => { for (const c of kouty.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://kouty.cz/webkamery/' }); for (const c of n.cameras) expect(kouty.cameras.map((x) => x.id)).toContain(c.id); });
  it('popis se vejde do vyhledávače', () => expect(nastaveni.description.length).toBeLessThanOrEqual(160));
});
