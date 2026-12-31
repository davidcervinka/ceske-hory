import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { calm, CATALOG, eveningOn, herlikovice, message, parseEvening, parseEveningPage, parseMap, parsePage, readEvening, sentences, STAV, state } from '../../lib/strediska/herlikovice.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt } from '../../src/logic/state.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/herlikovice/${n}.html`, import.meta.url), 'utf8');
const A = fx('stav'), V = fx('vecer'), M = fx('mapa');
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null) => a.filter((x) => x.open === open).map((x) => x.code);
const ZMENA = Date.parse('2026-12-30T21:03:00+01:00'), T = Date.parse('2026-12-30T21:50:00+01:00'), ST = 2, PA = 4, DEN = { from: '08:30', to: '16:00' }, VEC = { from: '18:00', to: '21:00' };
/** řádek tabulky s kódem; změní v něm první výskyt */
const row = (code: string, from: string | RegExp, to: string, html = A) => { let hit = false; const out = html.replace(/<tr>[\s\S]*?<\/tr>/g, (r) => (r.includes(`<td>${code}</td>`) ? ((hit = r.replace(from, to) !== r), r.replace(from, to)) : r)); if (!hit) throw new Error(`řádek ${code} se nezměnil`); return out; };
const panel = (p: string) => A.replace(/(<div class="infopanel-content" >)[\s\S]*?(<\/div>)/, `$1<p>${p}</p>$2`);

describe('stránka areálu', () => {
  const x = parsePage(A, ST);
  it('stav, barva, délka, kapacita a sníh', () => {
    expect(codes(x.pistes, true)).toEqual(['1', '3', '4', '4a', '6', '7', '8', '9']); expect(codes(x.pistes, false)).toEqual(['2', '5']);
    expect(codes(x.lifts, true)).toEqual(['A', 'B', 'C', 'E', 'H', 'K']); expect(codes(x.lifts, false)).toEqual(['F']);
    expect(x.pistes.find((p) => p.code === '2')).toEqual({ id: 'sjezdovka:2', code: '2', name: 'Sportovní', difficulty: 'cerna', lengthM: 1155, lit: false, open: false, snowCm: null, snowType: null, area: 'Herlíkovice' });
    expect(x.lifts.find((l) => l.code === 'A')).toEqual({ id: 'vlek:a', code: 'A', name: 'Lanová dráha Herlíkovice – Žalý', lengthM: 1440, perHour: 1650, seats: 4, open: true, area: 'Herlíkovice' });
    expect(x).toMatchObject({ updatedAt: ZMENA, hours: DEN, hoursNote: null, snowCm: 50, newCm: null });
  });
  it('osvětlená je Pětistovka s vlekem C, i když tabulka píše u večera „ne“', () => { expect([...x.pistes, ...x.lifts].filter((y) => y.lit).map((y) => y.id)).toEqual(['sjezdovka:4', 'vlek:c']); });
  it('součet otevřených sedí s hlavičkou webu', () => { expect(A).toMatch(/class="on">8<\/strong>&thinsp;\/&thinsp;10/); expect(codes(x.pistes, true)).toHaveLength(8); expect(x.pistes).toHaveLength(10); });
  it('areál mimo provoz zavře i vleky, které zůstaly zapnuté', () => {
    const off = parsePage(A.replace('switch on"></span></i>\n <p>v provozu', 'switch off"></span></i>\n <p>mimo provoz'), ST); expect([...off.pistes, ...off.lifts].every((y) => y.open === false)).toBe(true);
    const we = A.replace('<p>v provozu</p>', '<p>provoz pá-ne</p>'); expect(codes(parsePage(we, ST).lifts, true)).toEqual([]); expect(codes(parsePage(we, PA).lifts, true)).toHaveLength(6);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>', ST)).toThrow(/nemá čas aktualizace/);
    expect(() => parsePage(A.replace('30. 12. 2026 / 21:03', ''), ST)).toThrow(/nemá čas aktualizace/);
    expect(() => parsePage(A.replace('areal-statusbar', 'jinak'), ST)).toThrow(/v hlavičce chybí stav/);
    expect(() => parsePage(row('A', 'title="v provozu"', 'title="připravujeme"'), ST)).toThrow(/neznámý stav „připravujeme“ \(vlek A\)/);
    expect(() => parsePage(row('A', 'sm on', 'sm off'), ST)).toThrow(/barva nesouhlasí \(vlek A\)/);
    expect(() => parsePage(row('1', 'sm on', 'sm partial'), ST)).toThrow(/neznámý přepínač „partial“ \(sjezdovka 1\)/);
    expect(() => parsePage(row('1', /<span class="switch[^>]*><\/span>/, ''), ST)).toThrow(/chybí přepínač/);
    expect(() => parsePage(row('1', '<span>střední</span>', '<span>expert</span>'), ST)).toThrow(/neznámý údaj „expert“/);
    expect(() => parsePage(row('A', 'čtyřsedačka', 'tramvaj'), ST)).toThrow(/neznámý údaj „tramvaj“/);
    expect(() => parsePage(row('1', '<td>ne</td>', ''), ST)).toThrow(/jiné sloupce/);
    expect(() => parsePage(A.replace('<caption>Sjezdovky</caption>', ''), ST)).toThrow(/chybí tabulka/);
  });
  it('stav jen na některé dny, závod a částečný provoz', () => {
    expect([PA, 5, 6, 0].map((d) => state('on', 'provoz pá-ne', d, 'x'))).toEqual([true, true, true, false]); expect(state('off', 'provoz pá-ne', PA, 'x')).toBe(false);
    expect(state('on', 'část. provoz', ST, 'x')).toBe(true); expect(state('on', 'závod', ST, 'x')).toBeNull(); expect(state('off', '', ST, 'x')).toBe(false);
  });
  it('nesrozumitelná provozní doba nesmaže stav, ocituje se', () => {
    const y = parsePage(A.replace('>08:30-16:00<', '>od 9 do setmění<'), ST); expect(y).toMatchObject({ hours: null, hoursNote: 'od 9 do setmění' }); expect(codes(y.pistes, true)).toHaveLength(8);
    expect(message(y, undefined, T)).toContain('Provozní doba podle webu: od 9 do setmění.');
  });
});

describe('známý seznam', () => {
  it('odpovídá tabulkám areálu', () => {
    const x = parsePage(A, ST), bare = <X extends { id: string }>(a: X[]) => a.map((y) => ({ ...y, open: null }));
    expect(bare(x.pistes)).toEqual(CATALOG.pistes); expect(bare(x.lifts)).toEqual(CATALOG.lifts);
  });
  it('má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/herlikovice/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    expect(net.cameras.map((c) => `${c.id}|${c.name}`).sort()).toEqual(herlikovice.cameras.map((c) => `${c.id}|${c.name}`).sort());
    expect(net.places.filter((x) => x.station).map((x) => `${x.station}|${x.name}|${x.elevation}`)).toEqual(['stred|Žalý, horní stanice|1009', 'dole|Bubákov, dolní stanice|556']);
  });
});

describe('večerní lyžování', () => {
  const on = (s: string, now = T) => { const e = parseEvening(s, now); return (d: string) => eveningOn(e, d); };
  it('vypsané dny, i přes Nový rok', () => {
    const e = on('Další VEČERNÍ LYŽOVÁNÍ si můžete užít v pátek 1.1. a v sobotu 2.1. v čase 18:00 - 21:00 hod.');
    expect(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map(e)).toEqual([null, VEC, VEC, null]);
    const n = on('První VEČERNÍ LYŽOVÁNÍ v neděli 27.12., v úterý 29.12., ve středu 30.12. a následně v pátek 1.1. a v sobotu 2.1. v čase 18:00 - 21:00 hod.', Date.parse('2026-12-26T12:00:00+01:00'));
    expect(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map((d) => !!n(d))).toEqual([true, false, true, true, false, true]);
  });
  it('období a opakované dny', () => {
    const r = on('Večerní lyžování od 26.12. do 2.1. denně v čase 18:00 - 21:00 hod.'); expect(['2026-12-25', '2026-12-26', '2027-01-02', '2027-01-03'].map((d) => !!r(d))).toEqual([false, true, true, false]);
    const s = on('Večerní lyžování 5.-7.2.2027 v čase 18:00 - 21:00'); expect(['2027-02-04', '2027-02-05', '2027-02-07', '2027-02-08'].map((d) => !!s(d))).toEqual([false, true, true, false]);
    const w = on('Večerní lyžování každý pátek a sobotu 18.00–21.00 hod.'); expect(['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'].map((d) => !!w(d))).toEqual([false, true, true, false]);
  });
  it('čemu nerozumí, to nehádá', () => {
    for (const s of ['Večerní lyžování v pátek 2.1. v čase 18:00 - 21:00 hod.', 'Večerní lyžování 1. a 2. ledna v čase 18:00 - 21:00 hod.', 'Večerní lyžování v pátek a v sobotu v čase 18:00 - 21:00 hod.', 'Večerní lyžování denně kromě 31.12. v čase 18:00 - 21:00 hod.', 'Večerní lyžování 1.1. 18:00 - 21:00 a 2.1. 17:00 - 20:00 hod.', 'Večerní lyžování 31.2. v čase 18:00 - 21:00', 'Večerní lyžování v čase 18:00 - 21:00 hod.']) expect(parseEvening(s, T), s).toBeNull();
  });
  it('panel má přednost, zrušený večer není', () => {
    expect(readEvening(['Dnešní večerní lyžování je kvůli dešti zrušeno.', 'Večerní lyžování 30.12. v čase 18:00 - 21:00 hod.'], T)).toEqual({ evening: null, note: 'Dnešní večerní lyžování je kvůli dešti zrušeno.' });
    expect(readEvening(['Denní lyžování v čase 8:30 - 16:00 hod.', 'Během večerního lyžování pokladna mimo provoz.'], T)).toBeUndefined();
    expect(readEvening(parseEveningPage(V), T)?.evening).toEqual({ hours: VEC, dates: [{ from: '2027-01-01', to: '2027-01-01', days: null }, { from: '2027-01-02', to: '2027-01-02', days: null }] });
    expect(() => parseEveningPage('<html></html>')).toThrow(/vypadá jinak/);
  });
});

describe('zpráva', () => {
  const say = (html: string, now = T) => { const x = parsePage(html, ST); return message(x, readEvening(x.panel, now), now); };
  it('sníh, příští večery a platba; běžné věty o provozu a prodeji ne', () => {
    expect(say(A)).toBe('Areál hlásí na sjezdovkách 50\u00a0cm sněhu. Večer se na Pětistovce lyžuje 1.\u00a01. a 2.\u00a01., 18.00–21.00 hod. V pokladně se platí jen kartou.');
    expect(say(A, Date.parse('2027-01-01T12:00:00+01:00'))).toContain('lyžuje 2.\u00a01., 18.00'); expect(say(A, Date.parse('2027-01-02T12:00:00+01:00'))).not.toContain('Večer');
  });
  it('mimořádná věta je první a nekřičí', () => {
    expect(say(panel('SKIAREÁL HERLÍKOVICE - BUBÁKOV v provozu. LANOVÁ DRÁHA A NA ŽALÝ JE DNES KVŮLI VĚTRU MIMO PROVOZ.'))).toBe('Lanová dráha A na Žalý je dnes kvůli větru mimo provoz. Areál hlásí na sjezdovkách 50\u00a0cm sněhu.');
    expect(say(panel('Denní lyžování v čase 8:30 - 16:00 hod. Denní lyžování do odvolání jen na Bubákově.'))).toMatch(/^Denní lyžování do odvolání jen na Bubákově\. Areál/);
    expect(say(panel('Dnešní večerní lyžování je zrušeno.'))).toContain('Dnešní večerní lyžování je zrušeno.');
  });
  it('nový sníh, velká písmena a věty', () => {
    expect(say(A.replace(/50&nbsp;cm \/\s*&nbsp;cm/, '60&nbsp;cm / 10&nbsp;cm'))).toMatch(/^Areál hlásí na sjezdovkách 60\u00a0cm sněhu, z toho 10\u00a0cm nového\./); expect(message(null, undefined, T)).toBeNull();
    expect(calm('VLEK C DNES STOJÍ')).toBe('Vlek C dnes stojí'); expect(calm('Vlek C dnes stojí')).toBe('Vlek C dnes stojí');
    expect(sentences('<p>Jezdíme v pátek 1.1. V sobotu ne. Děkujeme!</p><p>&nbsp;</p>')).toEqual(['Jezdíme v pátek 1.1. V sobotu ne.', 'Děkujeme!']);
  });
});

describe('mapa areálu', () => {
  it('čidla na Žalém a dole na Bubákově', () => { expect(parseMap(M)).toEqual([{ cam: '2165', at: Date.parse('2026-12-30T21:44:30+01:00'), temp: .8 }, { cam: '3119', at: Date.parse('2026-12-30T21:40:02+01:00'), temp: 1.4 }]); });
  it('bez teploty nebo času měření není', () => {
    expect(parseMap(M.replace('"teplota":"0.8"', '"teplota":null')).map((s) => s.cam)).toEqual(['3119']); expect(parseMap(M.replace('"cas":"214430"', '"cas":null')).map((s) => s.cam)).toEqual(['3119']);
    expect(() => parseMap('<html></html>')).toThrow(/chybí data/);
  });
});

describe('načtení', () => {
  const urls: string[] = [];
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    urls.push(u); const k = u.includes('intmap') ? 'M' : u.includes('vecerni') ? 'V' : 'A', b = over[k] ?? { A, V, M }[k]!;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  beforeEach(() => { clearCache(); urls.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  type R = Awaited<ReturnType<typeof herlikovice.load>>;
  const all = (r: R) => [...r.resort.pistes, ...r.resort.lifts], status = (r: R, t: number) => ({ generatedAt: t, resort: r.resort, serlich: null, stations: [], sources: [] });
  it('složí stav, hodiny a obě čidla třemi dotazy', async () => {
    serve(); const r = await herlikovice.load(T);
    expect(r.sources).toEqual([{ id: 'areal', name: 'Skiareál Herlíkovice', url: STAV, ok: true, fetchedAt: expect.any(Number), dataAt: ZMENA }]);
    expect(r.resort).toMatchObject({ hoursDay: DEN, hoursEvening: VEC, eveningDays: ['2027-01-01', '2027-01-02'], plan: [], seasonEnd: null, summed: true }); expect(all(r).filter((x) => x.open)).toHaveLength(14);
    expect(r.stations).toMatchObject([{ id: 'stred', name: 'Žalý, horní stanice', elevation: 1009, owner: 'areal', temp: .8, snowCm: null }, { id: 'dole', name: 'Bubákov, dolní stanice', elevation: 556, owner: 'areal', temp: 1.4, snowCm: null }]);
    await herlikovice.load(T); expect(urls).toHaveLength(3);
    // dnes večer nejede, vypsané večery jsou ale vidět dopředu
    const s = status(r, T); expect([30, 31].map((d) => eveningFor(s, `2026-12-${d}`))).toEqual([[], []]); expect([1, 2, 3].map((d) => eveningFor(s, `2027-01-0${d}`).length > 0)).toEqual([true, true, false]);
  });
  it('po zavření je dojeto, ne „dnes se nejezdí“', async () => {
    serve(); const r = await herlikovice.load(T), op = operationAt(T, T, status(r, T)); expect(op.phase).not.toBe('den'); expect(op.open['vlek:a']).toBe(false); expect(r.resort.lifts.some((l) => l.open)).toBe(true);
  });
  it('večer svítí jen Pětistovka s vlekem C, a jen v ohlášený den', async () => {
    serve(); const t = pragueTime('2027-01-01', 19), r = await herlikovice.load(t), op = operationAt(t, t, status(r, t));
    expect(r.resort.hoursEvening).toEqual(VEC); expect(op.phase).toBe('vecer'); expect(Object.entries(op.open).filter(([, o]) => o).map(([id]) => id).sort()).toEqual(['sjezdovka:4', 'vlek:c']);
  });
  it('když panel o večeru mlčí, platí stránka o večerním lyžování; když ho ruší, večer není', async () => {
    const t = pragueTime('2027-01-01', 12); serve({ A: panel('Denní lyžování v čase 8:30 - 16:00 hod.') }); expect((await herlikovice.load(t)).resort.hoursEvening).toEqual(VEC);
    clearCache(); serve({ A: panel('Večerní lyžování se dnes nekoná.') }); const r = await herlikovice.load(t); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.message).toContain('Večerní lyžování se dnes nekoná.');
    clearCache(); serve({ V: 500 }); expect((await herlikovice.load(t)).resort).toMatchObject({ hoursEvening: VEC }); clearCache(); serve({ A: panel('Těšíme se na vás.'), V: 500 }); const q = await herlikovice.load(t); expect(q.resort.hoursEvening).toBeNull(); expect(q.sources[0]!.ok).toBe(true);
  });
  it('starý stav nevydává za dnešní', async () => {
    serve(); const now = Date.parse('2027-01-03T12:00:00+01:00'), r = await herlikovice.load(now);
    expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null }); expect(r.stations).toEqual([]);
    expect(r.sources[0]).toMatchObject({ ok: false, dataAt: ZMENA, error: 'herlikovice.cz neaktualizoval stav sjezdovek od 2026-12-30' });
  });
  it('když nic neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ A: 503, V: 503, M: 503 }); const r = await herlikovice.load(T);
    expect(all(r)).toHaveLength(17); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ hoursDay: DEN, hoursEvening: null, message: null }); expect(r.stations).toEqual([]);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('neznámé slovo u jednoho vleku je „bez dat“, ne zavřeno', async () => {
    serve({ A: row('A', 'title="v provozu"', 'title="připravujeme"') }); const r = await herlikovice.load(T); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('připravujeme') });
  });
  it('mapa areálu je jen navíc', async () => { serve({ M: 500 }); const r = await herlikovice.load(T); expect(r.sources[0]!.ok).toBe(true); expect(r.stations).toEqual([]); expect(all(r).filter((x) => x.open)).toHaveLength(14); });
});
