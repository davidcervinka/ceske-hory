import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, eveningOn, jested, parseEvening, parseLifts, parseNews, parsePistes } from '../../lib/strediska/jested.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/jested/${n}.html`, import.meta.url), 'utf8');
const P = fx('sjezdovky'), L = fx('lanovky'), A = fx('aktuality'), V = fx('vecer');
const codes = (a: { code: string; open: boolean | null }[]) => a.filter((x) => x.open).map((x) => x.code);
const T = Date.parse('2026-12-27T23:46:00+01:00'), NOON = Date.parse('2026-12-27T12:00:00+01:00'), MON = Date.parse('2026-12-28T09:00:00+01:00');
const DAY = ['vlek:a', 'vlek:h', 'sjezdovka:1', 'sjezdovka:12'], NIGHT = ['sjezdovka:1', 'vlek:a'];

describe('tabulky', () => {
  const p = parsePistes(P), l = parseLifts(L);
  it('stav, barva, délka a sníh', () => {
    expect(p.items).toHaveLength(14); expect(codes(p.items)).toEqual(['1', '12']);
    expect(p.items.find((x) => x.code === '1')).toEqual({ id: 'sjezdovka:1', code: '1', name: 'Nová Skalka', difficulty: 'cervena', lengthM: 1580, lit: true, open: true, snowCm: 45, snowType: null, area: 'Skalka a Černý vrch' });
    expect(p.items.filter((x) => x.lit).map((x) => x.code)).toEqual(['1']);
    expect(l.items).toHaveLength(10); expect(codes(l.items).sort()).toEqual(['A', 'H']);
    expect(l.items.find((x) => x.code === 'E')).toEqual({ id: 'vlek:e', code: 'E', name: 'Pláně', lengthM: 618, perHour: 1188, seats: 2, open: false, area: 'Pláně' });
    expect([p.updatedAt, l.updatedAt]).toEqual([T, T]);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePistes('<html>údržba</html>')).toThrow(/jen 0 sjezdovek/);
    expect(() => parsePistes(P.replace('prev2.png', 'prev4.png'))).toThrow(/neznámá ikona „prev4\.png“/);
    expect(() => parsePistes(P.replace('xobtiaz3.png', 'xobtiaz4.png'))).toThrow(/neznámá ikona/);
    expect(() => parsePistes(P.replace('title="V provozu"', 'title="Připravujeme"'))).toThrow(/nesouhlasí/);
    expect(() => parsePistes(P.replace(/aktualizace:[^<]*/, ''))).toThrow(/čas aktualizace/);
    expect(() => parsePistes(P.replace('<td class="number">1580</td>', ''))).toThrow(/jiné sloupce/);
    expect(() => parseLifts(L.replace('prev3.png', 'prev2.png'))).toThrow(/neznámá ikona „prev2\.png“/);
    expect(() => parseLifts(L.replace('vl6.png', 'vl9.png'))).toThrow(/neznámá ikona/);
    expect(() => parseLifts('')).toThrow(/jen 0 lanovek/);
  });
  it('známý seznam odpovídá tabulkám areálu', () => {
    const bare = <T extends { id: string }>(a: T[]) => a.map((x) => ({ ...x, open: null, snowCm: null })).sort((x, y) => x.id.localeCompare(y.id));
    expect(bare(p.items)).toEqual(bare(CATALOG.pistes)); expect(bare(l.items)).toEqual(bare(CATALOG.lifts));
  });
  it('známý seznam má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/jested/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    expect(net.cameras.map((c) => c.id).sort()).toEqual(jested.cameras.map((c) => c.id).sort());
  });
});

describe('plán provozu', () => {
  const plan = (html: string) => parseNews(html, NOON).plan;
  it('tři dny z aktualit, i když je lanovka jen v řádku o ranním lyžování', () => {
    const n = parseNews(A, NOON), night = { from: '18:00', to: '21:00' };
    expect(n.hours).toEqual({ from: '08:30', to: '16:00' }); expect(n.message).toBeNull();
    expect(n.plan).toEqual([
      { date: '2026-12-27', day: DAY, evening: NIGHT, from: '08:30', to: '16:00', night },
      { date: '2026-12-28', day: ['vlek:a', 'sjezdovka:1', 'vlek:h', 'sjezdovka:12'], evening: NIGHT, from: null, to: '16:00', night },
      { date: '2026-12-29', day: DAY, evening: NIGHT, from: '08:30', to: '16:00', night },
    ]);
  });
  it('rok doplní podle nejbližšího data, i přes Nový rok', () => {
    const jan = A.replace('NEDĚLE 27. 12.', 'PÁTEK 1. 1.');
    expect(plan(jan)[0].date).toBe('2027-01-01');
    expect(plan(jan.replace('PÁTEK', 'SOBOTA')).map((x) => x.date)).toEqual(['2026-12-28', '2026-12-29']);
  });
  it('den, kterému nerozumí, vynechá celý', () => {
    const first = (a: string, b: string) => plan(A.replace(a, b)).map((x) => x.date);
    const two = ['2026-12-28', '2026-12-29'];
    expect(first('<li>lanovka Skalka</li>', '<li>lanovka Skalka mimo provoz</li>')).toEqual(two);
    expect(first('<li>lanovka Skalka</li>', '<li>lanovka Skalka jen do 12:00</li>')).toEqual(two);
    expect(first('<li>lanovka Skalka</li>', '<li>lanovka Oblačná</li>')).toEqual(two);
    expect(first('č. 1 sjezdovka Nová Skalka', 'č. 1 sjezdovka Liberecká')).toEqual(two);
    expect(first('<li>lanovka Skalka</li>', '<li>LD Skalka</li>')).toHaveLength(3);
    expect(first('denní provoz 8:30–16:00', 'denní provoz')).toEqual(two);
  });
  it('víc lanovek a tratí v jedné odrážce', () => {
    const d = plan(A.replace('<li>lanovka Skalka</li>', '<li>lanovky Skalka, Černý vrch a Pláně, vlek Přibližovák</li><li>č. 8 a č. 9 Nové Pláně, sjezdovka F10</li><li>Après-ski od 10:00</li>'))[0].day;
    expect(d.sort()).toEqual(['sjezdovka:1', 'sjezdovka:12', 'sjezdovka:5', 'sjezdovka:8', 'sjezdovka:9', 'vlek:a', 'vlek:b', 'vlek:e', 'vlek:f', 'vlek:h']);
  });
  it('volný text před plánem je zpráva, pozvánky pod ním ne', () => {
    expect(parseNews(A.replace('<p><strong>NEDĚLE', '<p>⚠️ Kvůli větru dnes stojí lanovka Skalka</p><p><strong>NEDĚLE'), NOON).message).toBe('Kvůli větru dnes stojí lanovka Skalka.');
    expect(() => parseNews('<html></html>', NOON)).toThrow(/plán i provozní doba/);
  });
  it('večer mimo plán: v sezoně denně, jinak středa, pátek a sobota', () => {
    const e = parseEvening(V);
    expect(e).toEqual({ hours: { from: '18:00', to: '21:00' }, from: '2026-12-25', to: '2027-02-28', days: [3, 5, 6] });
    expect(['2026-12-28', '2027-03-01', '2027-03-03'].map((d) => eveningOn(e, d)?.to ?? null)).toEqual(['21:00', null, '21:00']);
    expect(() => parseEvening('<html></html>')).toThrow(/vypadá jinak/);
  });
});

describe('načtení', () => {
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    const k = u.includes('snehove-zjazdovky') ? 'P' : u.includes('/lanovky?') ? 'L' : u.includes('aktuality') ? 'A' : 'V', b = over[k] ?? { P, L, A, V }[k];
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  beforeEach(() => clearCache());
  afterEach(() => vi.unstubAllGlobals());
  it('složí stav, plán od dneška a hodiny', async () => {
    serve(); const r = await jested.load(MON);
    expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: T }]);
    expect(codes(r.resort.pistes)).toEqual(['1', '12']); expect(codes(r.resort.lifts)).toEqual(['A', 'H']);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, message: null, seasonEnd: null });
    expect(r.resort.plan.map((x) => x.date)).toEqual(['2026-12-28', '2026-12-29']);
    expect(Object.keys(r.resort.plan[0])).toEqual(['date', 'day', 'evening']);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.area)).toBe(true);
    expect(r.stations).toBeUndefined();
  });
  it('zkrácený den a prodloužený večer platí jen pro ten den', async () => {
    serve({ A: A.replace('denní provoz 8:30–16:00', 'denní provoz 9:00–14:00').replace('18:00–21:00', '18:00–22:00') });
    expect((await jested.load(NOON)).resort).toMatchObject({ hoursDay: { from: '09:00', to: '14:00' }, hoursEvening: { from: '18:00', to: '22:00' } });
    expect((await jested.load(MON)).resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' } });
  });
  it('rámeček na dnešek prodlouží večer jen dnes a jde do zprávy', async () => {
    const box = (d: string, ...p: string[]) => `<div class="alert alert_ok"><div class="alert_bg1"><div class="alert_bg2"><span class="alert_icon alert_icon_info"></span><span class="alert_header">Aktiality</span><p>${d} </p>\n${p.map((x) => `<p>${x}</p>`).join('')}</div></div></div>`;
    const DEN = '<h2>Plán provozu</h2><div class="ce-bodytext"><p><strong>AKTUÁLNÍ PROVOZ – JEDEME DENNĚ</strong></p></div> v provozu od 8:30 do 16:00', S31 = pragueTime('2026-12-31', 11);
    const load = async (html: string) => { clearCache(); serve({ A: html + DEN, P: P.replaceAll('27.12.2026', '31.12.2026'), L: L.replaceAll('27.12.2026', '31.12.2026') }); return (await jested.load(S31)).resort; };
    const r = await load(box('31.12.2026', 'Večerní lyžování je prodloužené do 22:00.', 'U dolní lanovky bude stánek')), s = { generatedAt: S31, resort: r, serlich: null, stations: [], sources: [] } as unknown as Status;
    expect(r).toMatchObject({ hoursEvening: { from: '18:00', to: '22:00' }, eveningUsual: { from: '18:00', to: '21:00' }, message: 'Večerní lyžování je prodloužené do 22:00. U dolní lanovky bude stánek.' });
    expect(['2026-12-31', '2027-01-01'].map((d) => operationAt(pragueTime(d, 12), S31, s).hoursEvening?.to)).toEqual([22, 21]);
    const y = await load(box('30.12.2026', 'Večerní lyžování je prodloužené do 22:00.')); expect(y).toMatchObject({ hoursEvening: { from: '18:00', to: '21:00' }, message: null }); expect(y.eveningUsual).toBeUndefined();
    expect(await load(box('31.12.2026', 'Večerní lyžování je dnes zrušené.'))).toMatchObject({ eveningOff: ['2026-12-31'], message: 'Večerní lyžování je dnes zrušené.' });
  });
  it('bez plánu platí stránka o večerním lyžování, bez ní večer neznáme', async () => {
    serve({ A: 503 }); let r = await jested.load(MON);
    expect(r.resort).toMatchObject({ plan: [], hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' } }); expect(r.sources[0].ok).toBe(true);
    clearCache(); serve({ A: 503, V: 503 }); r = await jested.load(MON); expect(r.resort.hoursEvening).toBeNull();
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ P: 503, L: 503, A: 503, V: 503 }); const r = await jested.load(T);
    expect(r.resort.pistes).toHaveLength(14); expect(r.resort.lifts).toHaveLength(10);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('výpadek jedné tabulky nestrhne druhou', async () => {
    serve({ L: 500 }); const r = await jested.load(T);
    expect(r.resort.pistes.some((x) => x.open)).toBe(true); expect(r.resort.lifts.every((x) => x.open === null)).toBe(true); expect(r.sources[0].ok).toBe(false);
  });
  it('tabulka starší než tři dny už neříká, že se jezdí', async () => {
    serve(); const r = await jested.load(T + 4 * 86_400_000);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort.plan).toEqual([]);
    expect(r.sources[0]).toMatchObject({ ok: false, dataAt: T, error: expect.stringContaining('2026-12-27') });
  });
  it('kamery bez svolení nemají snímek', () => { expect(jested.cameras.every((c) => !c.allowed && c.snapshot === null)).toBe(true); });
});
