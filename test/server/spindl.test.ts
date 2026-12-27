import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, merge, parseEvening, parseLifts, parseNews, parsePistes, parseUpdated, spindl } from '../../lib/strediska/spindl.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/spindl/${n}.html`, import.meta.url), 'utf8');
const P = fx('sjezdovky'), L = fx('lanovky'), A = fx('aktuality'), V = fx('vecer');
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null) => a.filter((x) => x.open === open).map((x) => x.code).sort((x, y) => x.localeCompare(y, 'cs', { numeric: true }));
const T = Date.parse('2026-12-27T15:45:00+01:00');

describe('tabulka sjezdovek', () => {
  const t = parsePistes(P);
  it('stav, barva, délka a sníh', () => {
    expect(t.items).toHaveLength(24);
    expect(codes(t.items, true)).toEqual(['1', '3', '4', '5', '5a', '6c', '7', '11', '13', '14', '15', '16', '17', '18', '19']);
    expect(codes(t.items, false)).toEqual(['2', '6', '6a', '6b', '9', '10', '12', '20', '21']);
    expect(t.items.find((p) => p.code === '14')).toEqual({ id: 'sjezdovka:14', code: '14', name: 'Červená', difficulty: 'cervena', lengthM: 2300, lit: false, open: true, snowCm: 65, snowType: null, area: 'Medvědín' });
    expect(t.items.find((p) => p.code === '16')?.name).toBe('Horní Mísečky – Turistická');
    expect(t.items.filter((p) => p.lit).map((p) => p.code)).toEqual(['2']);
  });
  it('čas aktualizace je v pražském čase, v zimě i v létě', () => {
    expect(t.updatedAt).toBe(T);
    expect(parseUpdated('<small>updated: 3.7.2027 08:05</small>')).toBe(Date.parse('2027-07-03T08:05:00+02:00'));
    expect(parseUpdated('<small></small>')).toBeNull();
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePistes('<html>údržba</html>')).toThrow(/jen 0 sjezdovek/);
    expect(() => parsePistes(P.replace('zjazdovky/prev2.png', 'zjazdovky/prev4.png'))).toThrow(/neznámá ikona „prev4\.png“/);
    expect(() => parsePistes(P.replace('xobtiaz3.png', 'xobtiaz4.png'))).toThrow(/neznámá ikona/);
    expect(() => parsePistes(P.replace('alt="V provozu" title="V provozu"', 'alt="" title="Připravujeme"'))).toThrow(/nesouhlasí/);
    expect(() => parsePistes(P.replace(/aktualizace:[^<]*/, ''))).toThrow(/čas aktualizace/);
    expect(() => parsePistes(P.replace(/<td class="number">35<\/td>/, ''))).toThrow(/jiné sloupce/);
  });
});

describe('tabulka lanovek', () => {
  const t = parseLifts(L);
  it('stav, délka, kapacita', () => {
    expect(t.items).toHaveLength(14);
    expect(codes(t.items, true)).toEqual(['A', 'B', 'C', 'D', 'E', 'I', 'J', 'L', 'M1', 'M2', 'P']);
    expect(codes(t.items, false)).toEqual(['F', 'K', 'N']);
    expect(t.items.find((x) => x.code === 'D')).toEqual({ id: 'vlek:d', code: 'D', name: 'Špindlerův Mlýn – Medvědín', lengthM: 1912, perHour: 2400, seats: 4, open: true, area: 'Medvědín' });
  });
  it('neznámá ikona stavu nebo druhu spadne', () => {
    expect(() => parseLifts(L.replace('lanovky/prev3.png', 'lanovky/prev2.png'))).toThrow(/neznámá ikona „prev2\.png“/);
    expect(() => parseLifts(L.replace('vl1.png', 'vl3.png'))).toThrow(/neznámá ikona/);
    expect(() => parseLifts('')).toThrow(/jen 0 lanovek/);
  });
});

describe('známý seznam', () => {
  it('odpovídá tabulkám areálu', () => {
    const bare = <T extends { id: string }>(a: T[]) => a.map((x) => ({ ...x, open: null, snowCm: null })).sort((x, y) => x.id.localeCompare(y.id));
    expect(bare(parsePistes(P).items)).toEqual(bare(CATALOG.pistes));
    expect(bare(parseLifts(L).items)).toEqual(bare(CATALOG.lifts));
  });
  it('má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/spindl/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes));
    expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    expect(net.cameras.map((c) => c.id).sort()).toEqual(spindl.cameras.map((c) => c.id).sort());
  });
  it('co v tabulce chybí, má neznámý stav; nové přibude na konec', () => {
    const live = parseLifts(L).items, m = merge(CATALOG.lifts, [...live.filter((x) => x.code !== 'A'), { ...live[0], id: 'vlek:g', code: 'G' }]);
    expect(m.find((x) => x.code === 'A')?.open).toBeNull();
    expect(m.at(-1)?.code).toBe('G');
    expect(m).toHaveLength(15);
  });
});

describe('aktuality a večer', () => {
  it('provozní doba ano, běžný výčet služeb není zpráva', () => {
    expect(parseNews(A)).toEqual({ hours: { from: '08:30', to: '16:00' }, message: null });
    expect(parseNews(A.replace(/Provoz: 8:30–16:00/, '')).hours).toEqual({ from: '08:30', to: '16:00' });
    expect(() => parseNews('<html></html>')).toThrow(/provozní doba/);
  });
  it('mimořádné sdělení před odrážkami ukáže', () => {
    expect(parseNews(A.replace('<p>5 lanovek', '<p>⚠️ Kvůli silnému větru dnes nejede lanovka na Medvědín</p>\n<p>5 lanovek')).message).toBe('Kvůli silnému větru dnes nejede lanovka na Medvědín.');
  });
  it('večer se počítá, až když se opravdu jezdí', () => {
    expect(parseEvening(V)).toBeNull();
    expect(parseEvening(V.replace('<p>TERMÍN SPUŠTĚNÍ BUDE UPŘESNĚN!</p>', ''))).toEqual({ from: '18:00', to: '21:00' });
    expect(() => parseEvening('<html></html>')).toThrow(/večerním/);
  });
});

describe('načtení', () => {
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    const k = u.includes('snehove-zjazdovky') ? 'P' : u.includes('/lanovky?') ? 'L' : u.includes('aktuality') ? 'A' : 'V', b = over[k] ?? { P, L, A, V }[k];
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  beforeEach(() => clearCache());
  afterEach(() => vi.unstubAllGlobals());
  it('složí stav a čas dat bere z tabulky sjezdovek', async () => {
    serve(); const r = await spindl.load(T + 60_000);
    expect(r.sources).toMatchObject([{ id: 'areal', ok: true, dataAt: T }]);
    expect(r.resort.pistes.filter((p) => p.open)).toHaveLength(15);
    expect(r.resort.lifts.filter((l) => l.open)).toHaveLength(11);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null, plan: [], seasonEnd: null });
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.area)).toBe(true);
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ P: 503, L: 503, A: 503, V: 503 }); const r = await spindl.load(T);
    expect(r.resort.pistes).toHaveLength(24); expect(r.resort.lifts).toHaveLength(14);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('výpadek jedné tabulky nestrhne druhou', async () => {
    serve({ L: 500 }); const r = await spindl.load(T);
    expect(r.resort.pistes.some((p) => p.open)).toBe(true);
    expect(r.resort.lifts.every((l) => l.open === null)).toBe(true);
    expect(r.sources[0].ok).toBe(false);
  });
  it('tabulka starší než tři dny už neříká, že se jezdí', async () => {
    serve(); const r = await spindl.load(T + 4 * 86_400_000);
    expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, dataAt: T, error: expect.stringContaining('2026-12-27') });
  });
  it('kamery bez svolení nemají snímek', () => { expect(spindl.cameras.every((c) => !c.allowed && c.snapshot === null)).toBe(true); });
});
