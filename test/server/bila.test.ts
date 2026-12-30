import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { bila, build, CATALOG, parseCell, parseEdited, parseLifts, parsePage, parsePistes, parseSeason, parseWeek, span } from '../../lib/strediska/bila.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { bila as nastaveni } from '../../src/strediska/bila.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/bila/${n}`, import.meta.url), 'utf8');
/** středa 30. 12. 2026, stránka upravená v 16:31 */
const STAV = fx('stav.html'), UPRAVA = fx('stranka.json'), EDIT = Date.parse('2026-12-30T15:31:54Z');
const at = (d: string, h: number) => pragueTime(d, h), NOON = at('2026-12-30', 12);
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const cells = (a: { code: string; cell: { open: boolean | null } }[]) => Object.fromEntries(a.map((x) => [x.code, x.cell.open]));
/** stránka s jinou buňkou stavu u vleku nebo sjezdovky daného označení */
const cell = (html: string, code: string, state: string, inner = '') => html.replace(new RegExp(String.raw`<td class="[^"]*">(?:(?!</td>)[\s\S])*</td>(\s*<td>\s*<b>${code}</b>)`), `<td class="c-state-detail__${state}">${inner}</td>$1`);
/** stránka s jiným řádkem plánu na týden, sedm znaků od pondělí: o = jede, x = nejede, p = do odvolání přerušeno */
const week = (html: string, row: string, days: string, hours = '8:30 - 16:00') => html.replace(new RegExp(String.raw`(<h3 class="h6">${row}</h3>[\s\S]*?</td>)[\s\S]*?(</tr>)`), (_, a: string, z: string) => a + [...days].map((d) => (d === 'o' ? `<td class="c-state-detail__open"><span>${hours}</span></td>` : `<td class="c-state-detail__close">${d === 'p' ? '<span>Do odvolání přerušeno</span>' : ''}</td>`)).join('') + z);
const intro = (html: string, s: string) => html.replace(/Jsme v pravidelném[^<]*/, s);
const zavreno = [...'ABCDEFG', ...'123456789'].reduce((h, c) => cell(h, c, 'close'), STAV);
const resort = (html: string, now = NOON, edit: number | null = EDIT) => build(parsePage(html), now, edit);
const ids = (a: { id: string; open: boolean | null }[]) => a.filter((x) => x.open).map((x) => x.id);

describe('vleky a sjezdovky', () => {
  it('přečte stav všech sedmi vleků a devíti sjezdovek, běžecké trasy vynechá', () => {
    expect(cells(parseLifts(STAV))).toEqual({ A: true, B: true, C: true, D: true, E: true, F: true, G: true });
    expect(cells(parsePistes(STAV))).toEqual({ 1: false, 2: true, 3: true, 4: true, 5: false, 6: true, 7: false, 8: false, 9: true });
  });
  it('názvy, délky, kapacity i obtížnost sedí se seznamem', () => {
    const strip = (a: object[]) => a.map((x) => ({ ...x, open: undefined, cell: undefined }));
    expect(strip(parseLifts(STAV))).toEqual(strip(CATALOG.lifts)); expect(strip(parsePistes(STAV))).toEqual(strip(CATALOG.pistes));
  });
  it('rozhoduje třída buňky, neznámá je chyba a rozpor neznámý stav', () => {
    const c = (state: string, s = '') => parseCell(` class="c-state-detail__${state}"`, s, 'vlek A').open;
    expect([c('open'), c('close'), c('open', '<img alt="x">'), c('close', '9:00 - 14:00')]).toEqual([true, false, true, false]);
    expect([c('open', 'mimo provoz'), c('open', 'Do odvolání přerušeno')]).toEqual([null, null]);
    for (const s of ['note', 'partial', '']) expect(() => c(s), s).toThrow(/neznámý stav/);
    expect(() => parsePage(cell(STAV, 'C', 'note', 'zkušební provoz'))).toThrow(/„note“ \(vlek C\)/);
  });
  it('hodiny pozná, délku s hodinami nesplete', () => {
    expect([span('9:00 - 14:00 hod.'), span('9 – 14 hod'), span('18.00-21.00'), span('od 9:00 do 14:00')]).toEqual([{ from: '09:00', to: '14:00' }, { from: '09:00', to: '14:00' }, { from: '18:00', to: '21:00' }, { from: '09:00', to: '14:00' }]);
    for (const s of ['600m', '600 - 700 m', '20-40 cm', 'od 9:00', '14:00 - 9:00', '']) expect(span(s), s).toBeNull();
  });
  it('novou sjezdovku přidá, při změně stránky spadne', () => {
    const nova = parsePistes(STAV.replace('<b>9</b>', '<b>10</b>').replace('<span>Miki</span>', '<span>Nová</span>')).at(-1);
    expect(nova).toMatchObject({ id: 'sjezdovka:10', code: '10', name: 'Nová', difficulty: 'modra', lit: false, cell: { open: true } }); expect(nova).not.toHaveProperty('area');
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí tabulka/); expect(() => parsePistes(STAV.replace('<th>Obtížnost</th>', '<th>Barva</th>'))).toThrow(/chybí tabulka/);
    expect(() => parseLifts(STAV.replace(/<td>\s*<span>900 m<\/span>\s*<\/td>/, ''))).toThrow(/jiné sloupce/);
  });
});

describe('plán na týden', () => {
  const w = parseWeek(STAV), on = (c: { open: boolean | null }[]) => c.map((x) => (x.open ? 'o' : 'x')).join('');
  it('čte oba svahy, den i večer', () => { expect([w.Sever.den, w.Sever.večer, w.Jih.den, w.Jih.večer].map(on)).toEqual(['ooooooo', 'xxxxxxx', 'ooooooo', 'oooxxxx']); expect(w.Jih.večer[3]).toEqual({ open: false, hours: null, note: 'Do odvolání přerušeno' }); });
  it('datum konce večerů z úvodní věty', () => {
    expect(parseSeason('denně 8:30 - 16:00hod., večerní na vleku za hotelem Bauer do 30.12. 2026 18:00 - 21:00hod.', NOON)).toEqual({ from: null, to: '2026-12-30' });
    expect(parseSeason('večerní lyžování od 2. 1. do 5.3.', NOON)).toEqual({ from: '2027-01-02', to: '2027-03-05' });
    expect(parseSeason('Provoz do 28.3. denně.', NOON)).toEqual({ from: null, to: null });
  });
  it('dnes večer jede jih, od zítřka je večer přerušený', () => {
    const r = resort(STAV); expect(r.plan.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
    expect(r.plan[0]).toEqual({ date: '2026-12-30', day: [...ids(r.lifts), ...ids(r.pistes)], evening: ['vlek:c', 'sjezdovka:6', 'sjezdovka:9'] });
    expect(r.plan.slice(1).every((d) => !d.evening.length && d.day.length === 12)).toBe(true); expect(r.eveningDays).toEqual(['2026-12-30']);
  });
  it('přerušený řádek neplatí pro příští týden, ani když v úvodní větě datum chybí', () => {
    const r = resort(intro(STAV, 'Jsme v provozu denně.')); expect(r.eveningDays).toEqual(['2026-12-30']);
    // tabulka z minulého týdne: večery před přerušením už nejspíš neplatí
    expect(resort(intro(STAV, 'Jsme v provozu denně.'), at('2027-01-04', 12)).hoursEvening).toBeNull(); expect(resort(STAV, at('2027-01-04', 12)).hoursEvening).toBeNull();
    expect(resort(intro(STAV, 'Jsme v provozu denně.'), NOON, null).hoursEvening).toBeNull();
  });
  it('stálé večery se opakují každý týden a na severu svítí lanovka se sjezdovkami 2 a 3', () => {
    const r = resort(intro(week(week(STAV, 'Sever - večer', 'xxxxoox', '18:00 - 21:00'), 'Jih - večer', 'xxxxxxx'), 'Jsme v provozu denně.'));
    expect(r.eveningDays).toEqual(['2027-01-01', '2027-01-02']); expect(r.plan.find((d) => d.date === '2027-01-01')?.evening).toEqual(['vlek:a', 'sjezdovka:2', 'sjezdovka:3']); expect(r.hoursEvening).toEqual({ from: '18:00', to: '21:00' }); expect(r.message).not.toMatch(/ečerní/);
  });
  it('svah, který v daný den nejede, v plánu není a dnes je zavřený', () => {
    const r = resort(week(STAV, 'Sever - den', 'ooxxooo')); expect(ids(r.lifts)).toEqual(['vlek:c', 'vlek:d', 'vlek:e', 'vlek:f', 'vlek:g']);
    expect(r.plan[1]!.day).not.toContain('vlek:a'); expect(r.plan[2]!.day).toContain('vlek:a');
    const stoji = resort(week(week(STAV, 'Sever - den', 'oooxooo'), 'Jih - den', 'oooxooo')); expect(stoji.plan[1]).toEqual({ date: '2026-12-31', day: [], evening: [] });
  });
  it('když je teď všechno zavřené nebo stav neznámý, na další dny nic neslibuje', () => {
    expect(resort(zavreno).plan).toEqual([]); expect(resort(cell(STAV, 'A', 'open', 'mimo provoz')).plan).toEqual([]);
  });
  it('nečitelný plán nesmí vzít stav, jen se o něm řekne', () => {
    const r = resort(STAV.replace('Sever - den', 'Severák')); expect(ids(r.lifts)).toHaveLength(7); expect(r).toMatchObject({ plan: [], hoursEvening: null, hoursDay: { from: '08:30', to: '16:00' }, message: expect.stringContaining('Plán na týden se z webu areálu teď nedaří přečíst.') });
  });
});

describe('omezení a zpráva dne', () => {
  it('kratší provoz vleku se dostane k vleku i do zprávy', () => {
    const r = resort(STAV); expect(r.lifts.find((l) => l.code === 'B')).toMatchObject({ open: true, hours: { day: { from: '09:00', to: '14:00' }, evening: null } }); expect(r.lifts.filter((l) => l.hours)).toHaveLength(1);
    expect(r.message).toBe('Areál hlásí 20–40 cm sněhu na sjezdovkách. „Omezený stav z důvodů dlouho trvající oblevy.“ Vlek Javořinka jezdí 9.00–14.00. Vlek Jih Zalomený: otevřeno 600 m, sjezdovka Jižní: sjízdné 600 m. Od 31. 12. je večerní lyžování do odvolání přerušené.'); expect(r.summed).toBe(true);
  });
  it('druhý den řekne, že večery jsou přerušené', () => expect(resort(STAV, at('2026-12-31', 9)).message).toMatch(/Večerní lyžování je do odvolání přerušené\.$/));
  it('běžný stav bez omezení a bez sněhu nic nehlásí', () => {
    const html = cell(cell(cell(week(STAV, 'Jih - večer', 'xxxxxxx'), 'B', 'open'), 'C', 'open'), '6', 'open').replace('20-40 cm', '0-0 cm').replace(/Omezený stav[^<]*/, 'Provozujeme denně.'); expect(resort(html).message).toBeNull();
    expect(resort(html.replace('0-0 cm', '30 cm')).message).toBe('Areál hlásí 30 cm sněhu na sjezdovkách.');
  });
  it('nový sníh přidá', () => expect(resort(STAV.replace(/(Nový sníh<\/td>\s*<td>)0 cm/, '$112 cm')).message).toMatch(/^Areál hlásí 20–40 cm sněhu na sjezdovkách, z toho 12 cm nového\./));
  it('vlek jen na večer nejede přes den', () => { const r = resort(cell(STAV, 'C', 'open', '18:00 - 21:00')); expect(r.lifts.find((l) => l.code === 'C')?.hours).toEqual({ day: { from: '18:00', to: '21:00' }, evening: { from: '18:00', to: '21:00' } }); expect(r.plan[0]!.day).not.toContain('vlek:c'); expect(r.plan[0]!.evening).toContain('vlek:c'); });
  it('když si tabulka a úvodní věta odporují, večer nehádá', () => {
    const r = resort(week(STAV, 'Jih - večer', 'ooooooo', '18:00 - 21:00'), at('2026-12-31', 9)); expect(r.hoursEvening).toBeNull(); expect(r.message).toMatch(/nejde poznat/);
  });
});

describe('celé středisko', () => {
  const serve = (x: { s?: string | number; u?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => { const b = u.includes('/wp-json/') ? x.u ?? UPRAVA : x.s ?? STAV; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); }));
  const load = async (now: number, x = {}) => { clearCache(); serve(x); const r = await bila.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav a čas dat bere z úpravy stránky, ne z „Aktualizováno“ u počasí', async () => {
    const r = await load(NOON); expect(states(r.resort.pistes)).toEqual({ 1: false, 2: true, 3: true, 4: true, 5: false, 6: true, 7: false, 8: false, 9: true }); expect(ids(r.resort.lifts)).toHaveLength(7);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, seasonEnd: null }); expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: EDIT })]); expect(r.sources[0]).not.toHaveProperty('error');
    expect(parseEdited({ modified_gmt: '2026-12-30T15:31:54' })).toBe(at('2026-12-30', 16) + (31 * 60 + 54) * 1000); expect(() => parseEdited({})).toThrow(/čas poslední úpravy/);
  });
  it('přes den jede stav, večer jen vlek Jih a jeho sjezdovky, po něm je dojeto', async () => {
    const d = (await load(NOON)).status, op = operationAt(NOON, NOON, d); expect(op).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); expect(op.open['vlek:b']).toBe(true); expect(op.open['sjezdovka:1']).toBe(false);
    const t = at('2026-12-30', 19), s = (await load(t)).status, v = operationAt(t, t, s); expect(v.phase).toBe('vecer'); expect(Object.keys(v.open).filter((k) => v.open[k]).sort()).toEqual(['sjezdovka:6', 'sjezdovka:9', 'vlek:c']);
    const n = at('2026-12-30', 22); expect(dayVerdict('2026-12-30', n, (await load(n)).status, fixtureForecast(n)).title).toBe('Dnes už je dojeto');
  });
  it('na zítřek má plán, večerní lyžování v něm není', async () => {
    const { status } = await load(at('2026-12-30', 22)); const p = planFor(status, '2026-12-31'); expect(p).toMatchObject({ evening: [], day: expect.arrayContaining(['vlek:a', 'sjezdovka:2']) }); expect(p?.guess).toBeFalsy(); expect(eveningFor(status, '2026-12-31')).toEqual([]);
    const t = at('2026-12-31', 19); expect(operationAt(t, t, (await load(t)).status).phase).toBe('po');
  });
  it('tabulka zavřená až po konci provozu neznamená, že se dnes nejezdilo', async () => {
    const t = at('2026-12-30', 21), r = await load(t, { s: zavreno }); expect(r.resort.lifts.every((l) => l.open === null)).toBe(true); expect(dayVerdict('2026-12-30', t, r.status, fixtureForecast(t)).title).not.toMatch(/nejezdí/i);
    const rano = await load(at('2026-12-31', 10), { s: zavreno }); expect(rano.resort.lifts.every((l) => l.open === false)).toBe(true); expect(operationAt(at('2026-12-31', 10), at('2026-12-31', 10), rano.status).phase).toBe('zavreno');
  });
  it('bez času úpravy stav platí dál', async () => { const r = await load(NOON, { u: 503 }); expect(ids(r.resort.lifts)).toHaveLength(7); expect(r.sources[0]).toMatchObject({ ok: true, dataAt: null }); });
  it('dva týdny neupravené stránce nevěří', async () => {
    const r = await load(EDIT + 15 * 86_400_000); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ plan: [], hoursEvening: null, message: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: 'skibila.cz neaktualizoval stav sjezdovek od 2026-12-30' });
  });
  it('když web neodpovídá nebo vypadá jinak, vrátí známý seznam bez stavu', async () => {
    for (const s of [503, '<html>údržba</html>', cell(STAV, '4', 'priprava')]) { const r = await load(NOON, { s }); expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null, plan: [], pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('skibila.cz') }); }
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/bila/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu, pojízdné koberce na ní nejsou', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts.filter((l) => !/koberec/.test(l.name)))); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    expect([...new Set(n.lamps.flatMap((x) => x.lights))].sort()).toEqual(CATALOG.pistes.filter((p) => p.lit).map((p) => p.id));
  });
  it('kamery jsou jen odkazy', () => { for (const c of bila.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://www.skibila.cz/online-kamery/' }); for (const c of n.cameras) expect(bila.cameras.map((x) => x.id)).toContain(c.id); });
  it('popis se vejde do vyhledávače', () => expect(nastaveni.description.length).toBeLessThanOrEqual(160));
});
