import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, doubt, karlov, message, parseLifts, parseNights, parsePage, parsePistes, parseSaid, parseSnow, parseState } from '../../lib/strediska/karlov.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { karlov as nastaveni } from '../../src/strediska/karlov.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/karlov/${n}.html`, import.meta.url), 'utf8');
const WEB = fx('provoz'), SNOW = fx('snih');
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-30', NOON = at(DNES, 12);
/** jedna karta jinak: sjezdovka podle čísla, lanovka podle písmene */
const card = (html: string, code: string, f: (c: string) => string) => html.split(/(?=<div class="accordion__item">)/).map((c) => (c.startsWith('<div class="accordion__item">') && c.includes(`<span><strong>${code}</strong></span>`) ? f(c) : c)).join('');
/** jen stav v hlavičce karty, ne puntík osvětlení pod ní */
const flip = (html: string, code: string, color: string, words: string) => card(html, code, (c) => c.replace(/icon-circle--\w+/, `icon-circle--${color}`).replace(/<strong>(?:V provozu[^<]*|Mimo provoz)<\/strong>|<span>(?:V provozu|Mimo provoz)<\/span>/, (m) => m.replace(/>[^<>]+</, `>${words}<`)));
const ALL = [...CATALOG.pistes.map((x) => x.code), ...CATALOG.lifts.map((x) => x.code)], shut = (html: string) => ALL.reduce((h, c) => flip(h, c, 'red', 'Mimo provoz'), html);
/** stránka s jinou zprávou, nad kartami i ve vyskakovacím okně */
const say = (s: string, html = WEB) => html.replace(/(hero-banner-homepage__info">)[\s\S]*?(<\/div>)/, `$1<p>${s}</p>$2`).replace(/(<div class="modal-body[^>]*>)[\s\S]*?(<\/div>)/, '$1$2');
const OPEN = { 1: true, 2: false, 3: true, 4: true, 5: false, 6: false, 7: true, 8: true, 9: true, '9b': false, '11a': true, 12: false }, LIFTS = { A: true, B: true, C: false, D: true, E: false, F: true, H: false, I: false, J: false };

describe('karty sjezdovek a lanovek', () => {
  it('přečte stav, délku a obtížnost všech dvanácti sjezdovek', () => {
    const x = parsePistes(WEB); expect(states(x)).toEqual(OPEN);
    expect(x.map(({ open: _o, hours: _h, ...p }) => p)).toEqual(CATALOG.pistes.map(({ open: _o, ...p }) => p));
  });
  it('přečte stav, kapacitu, sedačky i část střediska všech devíti lanovek', () => { const x = parseLifts(WEB); expect(states(x)).toEqual(LIFTS); expect(x.map((l) => ({ ...l, open: null }))).toEqual(CATALOG.lifts); });
  it('puntík a slova musí souhlasit, neznámé slovo není „zavřeno“', () => {
    expect(parseState(true, 'V provozu - denní lyžování')).toEqual({ open: true, day: true, evening: false }); expect(parseState(true, 'V provozu - denní a večerní lyžování')).toEqual({ open: true, day: true, evening: true });
    expect(parseState(true, 'V provozu - večerní lyžování')).toEqual({ open: true, day: false, evening: true }); expect(parseState(true, 'V provozu').open).toBe(true); expect(parseState(false, 'Mimo provoz').open).toBe(false);
    for (const [c, w] of [[false, 'V provozu'], [true, 'Mimo provoz'], [null, 'V provozu'], [false, 'Připravujeme'], [true, 'V provozu - omezeně'], [false, '']] as const) expect(parseState(c, w).open, w).toBeNull();
    expect(states(parsePistes(flip(WEB, '7', 'orange', 'Upravuje se')))).toMatchObject({ 1: true, 2: false, 7: null }); expect(states(parseLifts(flip(WEB, 'F', 'red', 'V provozu')))).toMatchObject({ B: true, F: null });
  });
  it('všechno otevřené a všechno zavřené', () => {
    const open = ALL.reduce((h, c) => flip(h, c, 'green', /^\d/.test(c) ? 'V provozu - denní lyžování' : 'V provozu'), WEB), x = parsePage(open), y = parsePage(shut(WEB));
    expect([...x.pistes, ...x.lifts].every((p) => p.open)).toBe(true); expect([...y.pistes, ...y.lifts].every((p) => p.open === false)).toBe(true);
  });
  it('dětský svah má světla, ale večer se na něm nejezdí', () => { const x = parsePistes(WEB, { from: '08:30', to: '16:00' }).filter((p) => p.lit && p.open); expect(x.map((p) => [p.code, p.hours])).toEqual([['7', undefined], ['8', { day: { from: '08:30', to: '16:00' }, evening: null }], ['9', undefined], ['11a', undefined]]); });
  it('nové karty přidá, změněnou stránku odmítne', () => {
    const plus = WEB.replace(/(<div class="accordion__item">(?:(?!<div class="accordion__item">)[\s\S])*?<strong>5<\/strong>)/, (m) => m.replace('<strong>5<', '<strong>14<')).replace('<strong>Zmola<', '<strong>FIS - Pařezák<');
    expect(parsePistes(plus).find((p) => p.id === 'sjezdovka:14')).toMatchObject({ code: '14', name: 'FIS – Pařezák', difficulty: 'cervena', lengthM: 700, open: false, lit: false });
    expect(parsePistes(card(WEB, '7', (c) => c.replace('(Lehká)', '(Pohodová)'))).find((p) => p.code === '7')?.difficulty).toBe('modra');
    expect(() => parsePistes(plus.replace('Pařezák</strong> (Střední)', 'Pařezák</strong> (Divoká)'))).toThrow(/neznámá obtížnost/);
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí sjezdovky/); expect(() => parsePistes(WEB.split(/(?=<div class="accordion__item">)/).slice(0, 5).join(''))).toThrow(/jen \d sjezdovek/); expect(() => parsePage(WEB.replaceAll('icon-circle--', 'stav-'))).toThrow(/nerozumíme/);
  });
});

describe('zpráva o provozu', () => {
  const x = parsePage(WEB), said = (...s: string[]) => Object.fromEntries(parseSaid(s));
  it('přečte hodiny, výšku sněhu, přepínač a sezonu z nadpisu', () => expect(x).toMatchObject({ season: 2025, on: true, day: { from: '08:30', to: '16:00' }, evening: { from: '18:00', to: '21:00' }, snowCm: 60 }));
  it('z vět pozná, co má jet, a FIS neplete s FIS – Kazmarka ani s vlekem', () => {
    expect([...parseSaid(x.talk)].filter(([, v]) => v).map(([id]) => id).sort()).toEqual(['sjezdovka:1', 'sjezdovka:11a', 'sjezdovka:3', 'sjezdovka:4', 'sjezdovka:7', 'sjezdovka:9', 'vlek:b', 'vlek:d', 'vlek:f']);
    expect(said('V provozu sjezdovky FIS a Zmola.')).toEqual({ 'sjezdovka:3': true, 'sjezdovka:5': true }); expect(said('Sjezdovka FIS - Kazmarka je mimo provoz')).toEqual({ 'sjezdovka:4': false });
  });
  it('zavřeno jen tam, kde to areál napíše', () => {
    expect(said('LD Roháč dnes mimo provoz.')).toEqual({ 'vlek:f': false }); expect(said('Areál Klobouk mimo provoz')).toEqual({ 'vlek:j': false });
    expect(said('Z důvodu silného větru je areál mimo provoz')).toEqual(Object.fromEntries(CATALOG.lifts.map((l) => [l.id, false])));
  });
  it('jiný den, podmínka ani rozpor nic neurčí', () => {
    for (const s of ['LD Roháč bude v provozu od 5.1.', 'Zítra jede i Olomoučák', 'Večerní lyžování na LD Roháč dnes není', 'Přijeďte na Roháč']) expect(said(s), s).toEqual({});
    expect(said('LD Myšák v provozu.', 'LD Myšák mimo provoz.')).toEqual({});
  });
  it('večery: bez dat každý den, s daty jen vypsané, zrušené se poznají', () => {
    expect(parseNights(x.talk, NOON)).toEqual({ off: false, days: null, offDays: [] });
    expect(parseNights(['Dnes večerní lyžování není'], NOON).off).toBe(true); expect(parseNights(['31.12. večerní lyžování nebude'], NOON)).toEqual({ off: false, days: null, offDays: ['2026-12-31'] });
    expect(parseNights(['Večerní lyžování 30.12. - 2.1. (18:00-21:00)'], NOON).days).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('do zprávy dá výšku sněhu a provozní věty bez výčtu sjezdovek', () => {
    expect(message(x, parseSnow(SNOW))).toBe('Areál hlásí 60 cm technického sněhu, mimo sjezdovky 0 cm. Na webu stojí: „LD Roháč: V provozu každý den na denní (8:30–16:00) i večerní lyžování (18:00–21:00). LD Myšák i vlek Kazmarka denně 8:30–16:00.“');
    expect(message({ ...x, lines: [] }, { type: 'Přírodní sníh', offCm: null })).toBe('Areál hlásí 60 cm sněhu (přírodní sníh).'); expect(message({ ...x, lines: [], snowCm: null }, null)).toBeNull();
    expect(() => parseSnow('<html></html>')).toThrow(/vypadá jinak/);
  });
});

describe('zapomenutá stránka', () => {
  const x = parsePage(WEB), why = (html: string, d = DNES) => doubt(parsePage(html), d);
  it('loňský nadpis sám nevadí, když všechno ostatní souhlasí', () => { expect(why(WEB)).toBeNull(); expect(why(WEB, '2027-04-02')).toBeNull(); });
  it('stav, který se nehodí k ročnímu období', () => {
    expect(why(WEB, '2027-06-10')).toMatch(/mimo zimu/); expect(why(WEB, '2026-10-20')).toMatch(/mimo zimu/); expect(why(WEB, '2026-11-20')).toMatch(/sezonu 2025\/2026/);
    expect(why(WEB.replace('2025/2026', '2026/2027'), '2026-11-28')).toBeNull(); expect(why(shut(say('')), '2027-06-10')).toBeNull(); expect(why(WEB.replace('Zimní sezona', 'Letní sezona'))).toMatch(/letní/);
  });
  it('části stránky, které si odporují', () => {
    expect(why(WEB.replace('provoz-ON', 'provoz-OFF'))).toMatch(/vypnutý provoz/); expect(why(WEB.replace('60&nbsp;cm', '0&nbsp;cm'))).toMatch(/0 cm sněhu/); expect(why(say('Z důvodu větru je celý areál mimo provoz'))).toMatch(/odporují/);
    expect(why(shut(WEB))).toMatch(/odporují/); expect(why(shut(WEB).replace('provoz-ON', 'provoz-OFF'))).toBeNull();   // vypnutý provoz zavřené karty potvrzuje, stará věta nerozhodne
  });
  it('jedna změna proti zprávě ještě není rozpor', () => expect(why(flip(WEB, '9', 'red', 'Mimo provoz'))).toBeNull());
  it('bez zprávy nemá co porovnat', () => { expect(doubt({ ...x, lines: [], talk: [] }, DNES)).toBeNull(); });
});

describe('celé středisko', () => {
  const serve = (x: { w?: string | number; s?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const b = u.endsWith('/sjezdovky-lanovky-a-vleky/') ? x.w ?? WEB : u.endsWith('/snih/') ? x.s ?? SNOW : 404;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  }));
  const load = async (now: number, x = {}) => { serve(x); const r = await karlov.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav ze dvou stránek a čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, summed: true, plan: [], seasonEnd: null }); expect(r.resort.eveningDays).toBeUndefined();
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });
  it('přes den jede, co hlásí areál, večer jen Roháč a jeho tři sjezdovky, pak je dojeto', async () => {
    const { status } = await load(NOON), on = (t: number) => { const op = operationAt(t, t, status); return [op.phase, Object.keys(op.open).filter((k) => op.open[k]).sort().join(' ')]; };
    expect(operationAt(NOON, NOON, status)).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); expect(on(NOON)[1]).toContain('sjezdovka:8');
    expect(on(at(DNES, 19))).toEqual(['vecer', 'sjezdovka:11a sjezdovka:7 sjezdovka:9 vlek:f']); expect(on(at(DNES, 21.5))[0]).toBe('po'); expect(dayVerdict(DNES, at(DNES, 21.5), status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto');
    expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true, evening: ['sjezdovka:7', 'sjezdovka:9', 'sjezdovka:11a', 'vlek:f'] });
  });
  it('bez večerní lanovky nebo sjezdovky se večer nejezdí, i když hodiny na webu visí', async () => {
    expect((await load(NOON, { w: flip(WEB, 'F', 'red', 'Mimo provoz') })).resort.hoursEvening).toBeNull(); clearCache();
    const w = ['7', '9', '11a'].reduce((h, c) => flip(h, c, 'green', 'V provozu - denní lyžování'), WEB); expect((await load(NOON, { w })).resort.hoursEvening).toBeNull(); clearCache();
    expect((await load(NOON, { w: say('LD Roháč v provozu. Dnes večerní lyžování není.') })).resort.hoursEvening).toBeNull();
  });
  it('večery vypsané nebo zrušené s datem se použijí na správné dny', async () => {
    const a = await load(NOON, { w: say('LD Roháč v provozu. 31.12. večerní lyžování nebude.') }); expect(a.resort.eveningOff).toEqual(['2026-12-31']); expect(eveningFor(a.status, '2026-12-31')).toEqual([]); expect(eveningFor(a.status, '2027-01-01')).toContain('vlek:f'); clearCache();
    const b = await load(NOON, { w: say('Večerní lyžování 1.1. - 2.1.') }); expect(b.resort.eveningDays).toEqual(['2026-12-30', '2027-01-01', '2027-01-02']);   // dnešek potvrzují karty
  });
  it('jen večerní provoz nesvítí jako otevřený už ráno', async () => {
    const { status } = await load(NOON, { w: flip(WEB, '7', 'green', 'V provozu - večerní lyžování') });
    expect(operationAt(NOON, NOON, status).open['sjezdovka:7']).toBe(false); expect(operationAt(at(DNES, 19), at(DNES, 19), status).open['sjezdovka:7']).toBe(true);
  });
  it('jedna lanovka podle karty jede, podle zprávy stojí: nevíme', async () => { const r = await load(NOON, { w: WEB.replaceAll('LD Myšák i vlek Kazmarka denně 8:30-16:00.', 'LD Myšák mimo provoz.') }); expect(states(r.resort.lifts)).toEqual({ ...LIFTS, B: null }); expect(r.sources[0]!.ok).toBe(true); });
  it('podezřelé stránce nevěří, ale řekne proč', async () => {
    const r = await load(at('2027-06-10', 12)); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('mimo zimu') });
  });
  it('po zavření celého areálu se nejezdí', async () => { const r = await load(NOON, { w: shut(say('Areál je mimo provoz.')) }); expect(operationAt(NOON, NOON, r.status).phase).toBe('zavreno'); expect(r.resort.hoursEvening).toBeNull(); });
  it('výpadek stránky se sněhem nevadí, výpadek provozu vrátí známý seznam bez stavu', async () => {
    const a = await load(NOON, { s: 503 }); expect(a.sources[0]!.ok).toBe(true); expect(a.resort.message).toMatch(/^Areál hlásí 60 cm sněhu\. Na webu/); clearCache();
    const b = await load(NOON, { w: 503, s: 503 }); expect(b.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(b.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/karlov/sit.json', 'utf8')) as Network;
  it('sjezdovky a lanovky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    const lit = CATALOG.pistes.filter((p) => p.lit).map((p) => p.id); for (const x of new Set(n.lamps.flatMap((l) => l.lights))) expect(lit).toContain(x);
  });
  it('kamery jsou jen odkazy', () => { for (const c of karlov.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://www.skikarlov.cz/webkamery/' }); for (const c of n.cameras) expect(karlov.cameras.map((x) => x.id)).toContain(c.id); });
  it('stanice jen na sníh, žádná z Pradědu', () => { for (const s of karlov.stations) { expect(s.id).toBe('snih'); expect(s.elevation).toBeLessThan(1000); } });
  it('popis se vejde do vyhledávače', () => expect(nastaveni.description.length).toBeLessThanOrEqual(160));
});
