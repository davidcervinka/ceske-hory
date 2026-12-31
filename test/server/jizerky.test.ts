import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, eveningOn, jizerky, message, nights, pace, parseHours, parseMap, parsePage, pragueStamp, SEVERAK, SPICAK } from '../../lib/strediska/jizerky.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt, planFor } from '../../src/logic/state.ts';
import type { Network } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/jizerky/${n}.html`, import.meta.url), 'utf8');
const A = fx('spicak'), B = fx('severak'), M = fx('mapa');
const codes = (a: { code: string; open: boolean | null }[], open: boolean) => a.filter((x) => x.open === open).map((x) => x.code);
const CIDLO = Date.parse('2026-12-27T23:42:36+01:00'), ZMENA = Date.parse('2026-12-27T07:18:03+01:00'), T = Date.parse('2026-12-28T00:20:00+01:00');
/** blesková informace obou areálů z 31. 12. 2026: Nový rok a leden mají každý jiné večery */
const [BLESK_A, BLESK_B] = fx('blesk-31-12').trim().split('\n') as [string, string], blesk = (html: string, b: string) => html.replace(/<section class="bleskovka">[\s\S]*?<\/section>/, b), A31 = blesk(A, BLESK_A), B31 = blesk(B, BLESK_B);
pace.gapMs = 0;

describe('stránka areálu', () => {
  const sp = parsePage(A, SPICAK), se = parsePage(B, SEVERAK);
  it('Špičák: stav, barva, délka, večerní trať a sníh', () => {
    expect(codes(sp.pistes, true)).toEqual(['1', '4', '5', '6', '8', '9']); expect(codes(sp.pistes, false)).toEqual(['2', '3,5', '3,6', '7']);
    expect(codes(sp.lifts, true)).toEqual(['A', 'B', 'C', 'E', 'F', 'G', 'H', 'I']); expect(codes(sp.lifts, false)).toEqual(['D']);
    expect(sp.pistes.find((x) => x.code === '3,5')).toEqual({ id: 'sjezdovka:3,5', code: '3,5', name: 'Slalomák do Rukávu', difficulty: 'cerna', lengthM: 1480, lit: false, open: false, snowCm: null, snowType: null, area: 'Tanvaldský Špičák' });
    expect(sp.lifts.find((x) => x.code === 'A')).toEqual({ id: 'vlek:a', code: 'A', name: 'Špičák I – Lanová dráha', lengthM: 1179, perHour: 2400, seats: 4, open: true, area: 'Tanvaldský Špičák' });
    expect([...sp.pistes, ...sp.lifts].filter((x) => x.lit).map((x) => x.id)).toEqual(['sjezdovka:6', 'vlek:c']);
    expect(sp).toMatchObject({ snowCm: 120, hours: { from: '08:30', to: '16:00' }, evening: { hours: { from: '17:00', to: '20:00' }, from: '12-26', to: '12-31' } });
  });
  it('Severák má stejné kódy, ale vlastní id', () => {
    expect(codes(se.pistes, true)).toEqual(['1', '2', '3', '4', '5', '7', '8']); expect(codes(se.pistes, false)).toEqual(['6', '9', '10', '11', '12']);
    expect(codes(se.lifts, true)).toEqual(['A', 'B', 'C', 'D', 'F', 'G']); expect(codes(se.lifts, false)).toEqual(['E', 'H', 'I', 'J', 'K']);
    expect([...se.pistes, ...se.lifts].every((x) => /^(sjezdovka|vlek):s/.test(x.id) && x.area === 'Severák')).toBe(true);
    expect([...se.pistes, ...se.lifts].filter((x) => x.lit).map((x) => x.id)).toEqual(['sjezdovka:s1', 'sjezdovka:s2', 'vlek:sa', 'vlek:sb']);
    expect(se).toMatchObject({ snowCm: 100, hours: { from: '09:00', to: '16:00' } });
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>', SPICAK)).toThrow(/není o areálu/);
    expect(() => parsePage(B, SPICAK)).toThrow(/není o areálu Tanvaldský Špičák/);
    expect(() => parsePage(A.replace('>mimo provoz<', '>připravujeme<'), SPICAK)).toThrow(/neznámý údaj „připravujeme“/);
    expect(() => parsePage(A.replace('tg-stav-on">v provozu', 'tg-stav-on">mimo provoz'), SPICAK)).toThrow(/barva nesouhlasí/);
    expect(() => parsePage(A.replace('&nbsp;střední - těžká', '&nbsp;expert'), SPICAK)).toThrow(/neznámý údaj „expert“/);
    expect(() => parsePage(A.replace(/čtyřsedačka<\/td>/, 'kabinka</td>'), SPICAK)).toThrow(/neznámý druh vleku/);
    expect(() => parsePage(A.replace('<td class="r">1179 m</td>', ''), SPICAK)).toThrow(/jiné sloupce/);
    expect(() => parsePage(A.replace('<h2>Sjezdové tratě</h2>', '<h2>Tratě</h2>'), SPICAK)).toThrow(/chybí tabulka/);
  });
  it('nesrozumitelná provozní doba nesmaže stav tratí, ocituje se', () => {
    const x = parsePage(A.replace(/(class="ai-lmi on"><i class="tip">)[\s\S]*?<\/i>/, '$1Dnes jen do poledne</i>'), SPICAK);
    expect(x).toMatchObject({ hours: null, evening: null, dayNote: 'Dnes jen do poledne' }); expect(codes(x.pistes, true)).toHaveLength(6);
    expect(message(x, null)).toContain('Provozní doba na Tanvaldském Špičáku podle webu: Dnes jen do poledne.');
  });
});

describe('známý seznam', () => {
  const live = [parsePage(A, SPICAK), parsePage(B, SEVERAK)];
  it('odpovídá tabulkám areálu', () => {
    const bare = <X extends { id: string }>(a: X[]) => a.map((x) => ({ ...x, open: null }));
    expect(bare(live.flatMap((x) => x.pistes)).sort((a, b) => a.id.localeCompare(b.id))).toEqual([...CATALOG.pistes].sort((a, b) => a.id.localeCompare(b.id)));
    expect(bare(live.flatMap((x) => x.lifts)).sort((a, b) => a.id.localeCompare(b.id))).toEqual([...CATALOG.lifts].sort((a, b) => a.id.localeCompare(b.id)));
  });
  it('má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/jizerky/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    expect(net.cameras.map((c) => c.id).sort()).toEqual(jizerky.cameras.map((c) => c.id).sort());
    expect(net.places.filter((x) => x.station).map((x) => x.station)).toEqual(['vrchol']);
  });
});

describe('provozní doba a zpráva', () => {
  it('den, večer a dny, kdy platí', () => {
    const day = { from: '08:30', to: '16:00' }, hours = { from: '17:00', to: '20:00' };
    expect(parseHours('DENNĚ 8.30–16.00 + 26.-31.12. 17.00–20.00')).toEqual({ hours: day, evening: { hours, from: '12-26', to: '12-31' }, dayNote: null, eveningNote: null });
    expect(parseHours('DENNĚ 8.30–16.00')).toEqual({ hours: day, evening: null, dayNote: null, eveningNote: null });
    expect(parseHours('DENNĚ 8:30-16:00 + 5.2. 17:00-20:00').evening).toEqual({ hours, from: '02-05', to: '02-05' });
    expect(parseHours('DENNĚ 8.30–16.00 + 29.12.–2.1. 17.00–20.00').evening).toEqual({ hours, from: '12-29', to: '01-02' });
    expect(parseHours('DENNĚ 8.30–16.00 + pátek 17.00–20.00')).toEqual({ hours: day, evening: null, dayNote: null, eveningNote: 'pátek 17.00–20.00' });
  });
  it('večer platí jen v uvedené dny, i přes Nový rok', () => {
    const e = parseHours('8.30–16.00 + 26.-31.12. 17.00–20.00').evening, n = parseHours('8.30–16.00 + 29.12.–2.1. 17.00–20.00').evening;
    expect(['2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01'].map((d) => !!eveningOn(e, d))).toEqual([false, true, true, false]);
    expect(['2026-12-28', '2026-12-29', '2027-01-02', '2027-01-03'].map((d) => !!eveningOn(n, d))).toEqual([false, true, true, false]);
    expect(eveningOn(null, '2026-12-28')).toBeNull();
  });
  it('jiné hodiny Severáku a sníh řekne zpráva, běžné věty o provozu ne', () => {
    const sp = parsePage(A, SPICAK), se = parsePage(B, SEVERAK);
    expect(message(sp, se)).toBe('Severák jezdí 9.00–16.00 hod. Areál hlásí sníh: na Tanvaldském Špičáku 120 cm, na Severáku 100 cm.');
    expect(message(sp, { ...se, hours: sp.hours })).not.toContain('Severák jezdí');
    expect(message({ ...sp, snowCm: null, news: ['Lanovka A dnes kvůli větru stojí'] }, null)).toBe('Lanovka A dnes kvůli větru stojí.');
    expect(message(null, null)).toBeNull();
  });
});

describe('večery z bleskové informace', () => {
  const T31 = Date.parse('2026-12-31T11:30:00+01:00'), VEC = { from: '17:00', to: '20:00' }, sp = parsePage(A31, SPICAK), se = parsePage(B31, SEVERAK);
  const on = (x: typeof sp, now = T31) => [...nights(x, now).on.keys()].map((d) => d.slice(5)), say = (news: string[], x = sp, now = T31) => { const n = nights({ ...x, news }, now); return { on: [...n.on.keys()].map((d) => d.slice(5)), notes: n.notes }; };
  it('každý areál má jiné dny: Špičák na Nový rok ne a pak úterý a sobota, Severák na Nový rok ano a pak pátek a sobota', () => {
    expect(on(sp)).toEqual(['12-31', '01-02', '01-05', '01-09']); expect(on(se)).toEqual(['12-31', '01-01', '01-02', '01-08', '01-09']);
    expect(nights(sp, T31)).toMatchObject({ notes: [] }); expect(nights(se, T31).notes).toEqual([]); expect(nights(se, T31).on.get('2027-01-02')).toEqual(VEC);
    // zpráva, která s provozní dobou nesouvisí, do večerů nepatří
    expect(say(['Prosíme řidiče, aby parkovali jen na vyznačených místech.', ...sp.news])).toEqual({ on: on(sp), notes: [] });
  });
  it('totéž přečte i v lednu, ať je období v rámečku prošlé, nebo už smazané', () => {
    const t = Date.parse('2027-01-02T09:00:00+01:00'); for (const x of [sp, se]) expect(on({ ...x, evening: null }, t)).toEqual(on(x, t)); expect(on(sp, t)).toEqual(['01-02', '01-05', '01-09']); expect(on(se, t)).toEqual(['01-02', '01-08', '01-09']);
    expect(on(se, Date.parse('2027-01-28T09:00:00+01:00'))).toEqual(['01-29', '01-30']);   // v únoru už „v lednu každý pátek“ neplatí
  });
  it('jediná nejasná věta zruší všechny večery areálu a ocituje se', () => {
    for (const s of ['Večerní lyžování 2. 1. podle počasí.', 'Dnes se večer nelyžuje.', 'Večerní lyžování v lednu 17.00–20.00 hod.', 'Večerní lyžování 17.00–20.00 hod.: 2. 1. 2026.', 'Večerní lyžování 17.00–20.00 hod.: 2. 1. kromě Zalomené.']) expect(say([...sp.news, s]), s).toEqual({ on: [], notes: [s] });
    expect(message(sp, se, { sp: ['Dnes se večer nelyžuje.'] })).toBe('Severák jezdí 9.00–16.00 hod. Provoz na Tanvaldském Špičáku podle webu: „Dnes se večer nelyžuje“. Areál hlásí sníh: na Tanvaldském Špičáku 120 cm, na Severáku 100 cm.');
    expect(message({ ...sp, news: ['Dnes se večer nelyžuje. Vlek D kvůli větru stojí.'] }, null)).toBe('Areál hlásí sníh: na Tanvaldském Špičáku 120 cm. Vlek D kvůli větru stojí.');
  });
  it('vyloučený den má přednost před pravidelným, prošlá věta nevadí', () => {
    expect(say(['Večerní lyžování každý pátek a sobotu 17.00–20.00 hod.', '1. 1. 2027 bude běžný denní provoz 8.30–16.00 hod. Večerní lyžování tento den nebude.'])).toEqual({ on: ['12-31', '01-02', '01-08', '01-09'], notes: [] });
    expect(say(['Večerní lyžování 30. 12. kvůli větru zrušeno.', 'Večerní lyžování denně 17.00–20.00 hod.']).on).toHaveLength(10);
  });
  it('období, které v rámečku chybí, neslíbí; jiné hodiny ocituje', () => {
    expect(say(['Od 1. 1. do 3. 1. večerní lyžování denně 17.00–20.00 hod'])).toEqual({ on: ['12-31'], notes: ['Od 1. 1. do 3. 1. večerní lyžování denně 17.00–20.00 hod'] });
    expect(say(['Večerní lyžování 17.00–20.00 hod.: 2. 1. 2027.']).on).toEqual(['12-31', '01-02']); expect(say(['Večerní lyžování 18.00–21.00 hod.: 2. 1.'])).toEqual({ on: ['12-31'], notes: ['Večerní lyžování 18.00–21.00 hod.: 2. 1.'] });
    expect(say(['1. 1. 2027 bude denní provoz 10.00–15.00 hod.'])).toEqual({ on: ['12-31'], notes: ['1. 1. 2027 bude denní provoz 10.00–15.00 hod.'] });
  });
  it('dny v rámečku čte stejně, nesrozumitelné ocituje', () => {
    const x = { ...sp, news: [], evening: null }; expect(on({ ...x, eveningNote: 'pátek 17.00–20.00' })).toEqual(['01-01', '01-08']); expect(nights({ ...x, eveningNote: 'dle počasí 17.00–20.00' }, T31)).toEqual({ on: new Map(), notes: ['dle počasí 17.00–20.00'] });
  });
});

describe('mapa areálu', () => {
  it('čidlo u spodní stanice a čas změny jsou v pražském čase', () => {
    expect(parseMap(M)).toEqual({ changedAt: ZMENA, sensor: { at: CIDLO, temp: .1 } });
    expect(pragueStamp('20270703', '080500')).toBe(Date.parse('2027-07-03T08:05:00+02:00')); expect(pragueStamp('', '')).toBeNull();
  });
  it('bez času nebo teploty měření není', () => {
    expect(parseMap(M.replace('"cas":"234236"', '"cas":null')).sensor).toBeNull();
    expect(parseMap(M.replace('"teplota":"0.1"', '"teplota":null')).sensor).toBeNull();
    expect(() => parseMap('<html></html>')).toThrow(/chybí data/);
  });
});

describe('načtení', () => {
  const urls: string[] = [];
  const serve = (over: Record<string, string | number> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    urls.push(u); const k = u.includes('intmap') ? 'M' : u.includes('severak') ? 'B' : 'A', b = over[k] ?? { A, B, M }[k]!;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  });
  beforeEach(() => { clearCache(); urls.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  const all = (r: Awaited<ReturnType<typeof jizerky.load>>) => [...r.resort.pistes, ...r.resort.lifts];
  it('složí oba areály, hodiny Špičáku a čidlo dole', async () => {
    serve(); const r = await jizerky.load(T);
    expect(r.sources).toEqual([{ id: 'areal', name: 'Skiaréna Jizerky', url: SPICAK.url, ok: true, fetchedAt: expect.any(Number), dataAt: ZMENA }]);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '17:00', to: '20:00' }, plan: [], seasonEnd: null });
    expect([r.resort.pistes.length, r.resort.lifts.length, r.resort.pistes.filter((x) => x.open).length, r.resort.lifts.filter((x) => x.open).length]).toEqual([22, 20, 13, 14]);
    expect(r.stations).toMatchObject([{ id: 'dole', name: 'Špičák, spodní stanice', elevation: 550, owner: 'areal', at: CIDLO, temp: .1, snowCm: null }]);
    expect(urls.filter((u) => u.includes('skijizerky.cz'))).toHaveLength(2);
    await jizerky.load(T); expect(urls).toHaveLength(3);
  });
  it('Severák otevírá až v devět: trať má vlastní hodiny a do té doby nejede', async () => {
    serve(); const { resort } = await jizerky.load(T), s = { generatedAt: T, resort, serlich: null, stations: [], sources: [] }, on = (hh: number) => operationAt(pragueTime('2026-12-28', hh), pragueTime('2026-12-28', hh), { ...s, generatedAt: pragueTime('2026-12-28', hh) }).open;
    expect(resort.lifts.filter((x) => x.hours).every((x) => x.area === 'Severák')).toBe(true); expect(resort.lifts.find((x) => x.id === 'vlek:sa')!.hours).toEqual({ day: { from: '09:00', to: '16:00' }, evening: { from: '17:00', to: '20:00' } });
    expect([on(8.75)['vlek:a'], on(8.75)['vlek:sa'], on(9.25)['vlek:a'], on(9.25)['vlek:sa']]).toEqual([true, false, true, true]);
  });
  it('když se večery areálů liší, vypíše plán po dnech', async () => {
    serve({ A: A31, B: B31 }); const now = Date.parse('2026-12-31T11:30:00+01:00'), { resort } = await jizerky.load(now), s = { generatedAt: now, resort, serlich: null, stations: [], sources: [] };
    const lit = (d: string) => { const op = operationAt(pragueTime(d, 19.25), now, s); return [op.phase, op.known, Object.keys(op.open).filter((k) => op.open[k] && k.startsWith('vlek')).join(' ')].join(' '); };
    expect(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'].map(lit)).toEqual(['vecer plan vlek:c vlek:sa vlek:sb', 'vecer odhad vlek:sa vlek:sb', 'vecer odhad vlek:c vlek:sa vlek:sb', 'po odhad ', 'po odhad ', 'vecer odhad vlek:c']);
    expect(planFor(s, '2027-01-03')).toMatchObject({ guess: true, evening: [] }); expect(planFor(s, '2027-01-03')!.day).toHaveLength(27); expect(resort.message).toBe('Severák jezdí 9.00–16.00 hod. Areál hlásí sníh: na Tanvaldském Špičáku 120 cm, na Severáku 100 cm.');
  });
  it('při výpadku jednoho areálu platí večery toho druhého', async () => {
    serve({ A: 503, B: B31 }); const { resort } = await jizerky.load(Date.parse('2026-12-31T11:30:00+01:00')); expect(resort).toMatchObject({ plan: [], hoursEvening: { from: '17:00', to: '20:00' }, eveningDays: ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-08', '2027-01-09'] });
  });
  it('večer jen v jednom areálu nesvítí v druhém', async () => {
    serve({ B: B.replace(/(ai-lmi[^"]*">\s*<i class="tip">)[\s\S]*?<\/i>/, '$1DENNĚ 9.00–16.00</i>') }); const { resort } = await jizerky.load(T), at = pragueTime('2026-12-28', 18.5);
    const op = operationAt(at, at, { generatedAt: at, resort, serlich: null, stations: [], sources: [] });
    expect(resort.hoursEvening).toEqual({ from: '17:00', to: '20:00' }); expect(op.phase).toBe('vecer'); expect([op.open['vlek:c'], op.open['vlek:sa']]).toEqual([true, false]);
  });
  it('po Silvestru už večer není a staré měření se neukáže', async () => {
    serve(); const r = await jizerky.load(Date.parse('2027-01-01T12:00:00+01:00'));
    expect(r.resort.hoursEvening).toBeNull(); expect(r.stations).toEqual([]);
  });
  it('když nic neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ A: 503, B: 503, M: 503 }); const r = await jizerky.load(T);
    expect(all(r)).toHaveLength(42); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, message: null }); expect(r.stations).toEqual([]);
    expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('výpadek jednoho areálu nestrhne druhý', async () => {
    serve({ A: A.replace('>mimo provoz<', '>připravujeme<') }); const r = await jizerky.load(T);
    expect(all(r).filter((x) => x.area === 'Severák').every((x) => x.open !== null)).toBe(true);
    expect(all(r).filter((x) => x.area !== 'Severák').every((x) => x.open === null)).toBe(true);
    expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('připravujeme') });
  });
  it('mapa areálu je jen navíc', async () => {
    serve({ M: 500 }); const r = await jizerky.load(T);
    expect(r.sources[0]).toMatchObject({ ok: true, dataAt: null }); expect(r.stations).toEqual([]); expect(all(r).filter((x) => x.open)).toHaveLength(27);
  });
  it('dotazy na skijizerky.cz jdou po sobě s pauzou', async () => {
    let busy = 0, most = 0; const times: number[] = []; pace.gapMs = 60;
    vi.stubGlobal('fetch', async (u: string) => { if (u.includes('intmap')) return new Response(M); times.push(Date.now()); most = Math.max(most, ++busy); await new Promise((r) => setTimeout(r, 10)); busy--; return new Response(u.includes('severak') ? B : A); });
    await jizerky.load(T); pace.gapMs = 0;
    expect(most).toBe(1); expect(times[1]! - times[0]!).toBeGreaterThanOrEqual(60);
  });
  it('kamery bez svolení nemají snímek', () => { expect(jizerky.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl.startsWith('https://'))).toBe(true); });
});
