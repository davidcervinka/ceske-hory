import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { decode } from '../../lib/html.ts';
import { CATALOG, doubt, DOBA, kuncice, message, parseHours, parseNews, parseSnow, parseState, props, STAV, today, UVOD } from '../../lib/strediska/kuncice.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/kuncice/${n}.html`, import.meta.url), 'utf8');
/** vzorky jsou z 30. 12. 2026 ve 23:55, tedy dlouho po zavření */
const WEB = fx('stav'), HOURS = fx('doba'), HOME = fx('uvod');
/** úvod z 31. 12. 2026 dopoledne se zprávou dne ze sedmi ráno */
const HOME31 = fx('uvod-31-12'), SILVESTR = pragueTime('2026-12-31', 11.5);
/** tatáž stránka s jinými daty; tvar i kódování zůstanou, jak je posílá web */
const edit = (html: string, f: (p: any, page: any) => void) => html.replace(/data-page="([^"]*)"/, (_, raw: string) => { const j = JSON.parse(decode(raw)); f(j.props, j); return `data-page="${JSON.stringify(j).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`; });
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const all = (s: { pistes: { open: boolean | null }[]; lifts: { open: boolean | null }[] }) => [...s.pistes, ...s.lifts].map((x) => x.open);
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-30', NOON = at(DNES, 12);
const OPEN = { 1: true, 2: true, 3: true, 4: true, 5: false, 6: false, 7: false }, LIFTS = { T: true, H: true, L: false, D: false, P: false };

describe('stránka se stavem', () => {
  it('přečte sedm sjezdovek a pět lanovek; dvě Hájovny drží od sebe číslo', () => {
    const s = parseState(WEB); expect(states(s.pistes)).toEqual(OPEN); expect(states(s.lifts)).toEqual(LIFTS);
    expect(s.pistes.map((x) => ({ ...x, open: null }))).toEqual(CATALOG.pistes); expect(s.lifts.map((x) => ({ ...x, open: null }))).toEqual(CATALOG.lifts);
    expect(s.pistes.filter((x) => x.name === 'Hájovna').map((x) => x.id)).toEqual(['sjezdovka:1', 'sjezdovka:2']); expect(s).toMatchObject({ closed: false, hours: { from: '08:30', to: '16:00' }, note: null, change: null, evening: null });
    const jen2 = parseState(edit(WEB, (p) => { p.slopes[0].is_active = false; })); expect(states(jen2.pistes)).toEqual({ ...OPEN, 1: false });
  });
  it('délky dávají dohromady 4,35 km jako na webu', () => expect(CATALOG.pistes.reduce((a, x) => a + x.lengthM!, 0)).toBe(4350));
  it('co není ano ani ne, je neznámé, nikdy zavřené', () => {
    const s = parseState(edit(WEB, (p) => { p.slopes[0].is_active = null; p.slopes[1].is_active = 'partial'; delete p.lifts[0].is_active; })); expect(states(s.pistes)).toEqual({ ...OPEN, 1: null, 2: null }); expect(states(s.lifts)).toEqual({ ...LIFTS, T: null });
    expect(() => parseState(edit(WEB, (p) => { for (const x of [...p.slopes, ...p.lifts]) x.is_active = 'x'; }))).toThrow(/nerozumíme/);
  });
  it('přejmenovanou lanovku pozná podle záznamu, novou přidá, neznámou barvu nehádá', () => {
    const s = parseState(edit(WEB, (p) => { p.lifts[0].name = 'Triangl Express'; p.lifts.push({ id: 9, name: 'Vlek Sever', type: 'Vlek', length_m: 400, capacity_per_hour: 700, is_active: true }); p.slopes[6].difficulty.value = 'yellow'; p.slopes[6].snow_type.value = 'mix'; }));
    expect(s.lifts[0]).toMatchObject({ id: 'vlek:t', name: 'Lanová dráha Triangl', open: true }); expect(s.lifts.at(-1)).toMatchObject({ id: 'vlek:9', code: '9', name: 'Vlek Sever', lengthM: 400, perHour: 700, open: true }); expect(s.pistes[6]).toMatchObject({ difficulty: 'modra', snowType: null });
    expect(() => parseState(edit(WEB, (p) => { p.slopes.push({ ...p.slopes[0], number: '8', difficulty: { value: 'yellow' } }); }))).toThrow(/neznámá obtížnost „yellow“/);
  });
  it('cizí nebo useknutou stránku odmítne', () => {
    expect(() => parseState('<html>údržba</html>')).toThrow(/chybí data/); expect(() => parseState(HOME)).toThrow(/místo stránky StatusPage přišla Homepage/); expect(() => props('<div data-page="{oj">', 'StatusPage')).toThrow(/nejdou přečíst/);
    expect(() => parseState(edit(WEB, (p) => { p.slopes.length = 3; }))).toThrow(/jen 3 sjezdovek/); expect(() => parseState(edit(WEB, (p) => { p.lifts = []; }))).toThrow(/jen 0 lanovek/);
  });
});

describe('provozní doba a sníh', () => {
  it('kalendář na osm dní, konec sezony, žádný večer ani výluka', () => {
    const t = parseHours(HOURS); expect(t.day.size).toBe(8); expect([...t.day.values()].every((h) => h?.from === '08:30' && h.to === '16:00')).toBe(true); expect([...t.day.keys()][0]).toBe(DNES); expect(t).toMatchObject({ seasonEnd: '2027-03-31', notices: [] }); expect(t.evening.size).toBe(0);
  });
  it('den bez hodin je zavřený, nesmyslné hodiny a chybějící kalendář odmítne', () => {
    expect(parseHours(edit(HOURS, (p) => { p.dayService.schedule.days[1].windows = []; })).day.get('2026-12-31')).toBeNull(); expect(parseHours(edit(HOURS, (p) => { p.dayService.schedule.days[0].windows = [{ from: 540, to: 720 }, { from: 780, to: 1020 }]; })).day.get(DNES)).toEqual({ from: '09:00', to: '17:00' });
    expect(() => parseHours(edit(HOURS, (p) => { p.dayService.schedule.days[0].windows = [{ from: '8:30', to: '16:00' }]; }))).toThrow(/hodinám/); expect(() => parseHours(edit(HOURS, (p) => { p.dayService = null; }))).toThrow(/chybí kalendář/);
  });
  it('výška sněhu je jedna za celý areál, pomlčka znamená nic nového', () => {
    expect(parseSnow(HOME)).toEqual({ depth: '80–100\u00a0cm', kind: 'technický i přírodní', fresh: null }); expect(message(null, parseSnow(HOME), null)).toBe('Areál hlásí 80–100\u00a0cm sněhu (technický i přírodní).');
    const x = parseSnow(edit(HOME, (p) => { p.snowReport = { snow_depth: '60 cm', snow_type: '-', new_snow: '10 cm' }; })); expect(message(null, x, null)).toBe('Areál hlásí 60\u00a0cm sněhu, nový sníh 10\u00a0cm.');
    expect(message(null, parseSnow(edit(HOME, (p) => { p.snowReport.snow_depth = '-'; })), null)).toBeNull(); expect(parseSnow(edit(HOME, (p) => { p.snowReport = null; }))).toEqual({ depth: null, kind: null, fresh: null });
  });
});

describe('zpráva dne z úvodu', () => {
  const DEN = { from: '08:30', to: '16:00' }, say = (title: string, content = '', now = SILVESTR) => today(parseNews(edit(HOME31, (p) => { Object.assign(p.news[0], { title, content }); })), DEN, now);
  it('zbude z ní jen to, co stránka sama neukazuje', () => {
    const n = parseNews(HOME31); expect(n).toHaveLength(1); expect(n[0]!.at).toBe(at('2026-12-31', 7)); expect(n[0]!.lines.slice(0, 2)).toEqual(['LYŽUJEME OD 8.30!', 'SILVESTROVSKÁ PÁRTY NA KULAŤÁKU.']);
    expect(today(n, DEN, SILVESTR)).toBe('Přes den tradiční silvestrovská párty a přípitek na Kulaťáku.');
  });
  it('platí jen v den vydání', () => { const n = parseNews(HOME31); expect(today(n, DEN, at('2027-01-01', 0.2))).toBeNull(); expect(today(n, DEN, at('2026-12-31', 6))).toBeNull(); expect(today(n, DEN, at('2026-12-31', 23.9))).not.toBeNull(); expect(parseNews(HOME)).toEqual([]); });
  it('jiné hodiny, výluku a omezení ukáže', () => {
    expect(say('LYŽUJEME OD 10.00!')).toBe('Lyžujeme od 10.00!'); expect(say('LYŽUJEME OD 8.30 DO 16.00!', '<p>V PROVOZU JEN VLEK HÁJOVNA.</p>')).toBe('V provozu jen vlek Hájovna.'); expect(say('Dnes nejezdíme kvůli větru', '<p>Dnes nejezdíme kvůli větru, lanovka Triangl stojí.</p>')).toBe('Dnes nejezdíme kvůli větru, lanovka Triangl stojí.');
    expect(say('LYŽUJEME OD 8.30!', '<p>TĚŠÍME SE NA VÁS</p>')).toBeNull(); expect(say('Párty', `<p>${'Dlouhá věta o programu na svahu. '.repeat(20)}</p>`)!.length).toBeLessThanOrEqual(200);
  });
  it('nečekaný tvar aktualit nevadí', () => { for (const news of [null, undefined, 'x', [{}], [{ title: 5, published_at: 'dnes' }]]) expect(parseNews(edit(HOME31, (p) => { p.news = news; }))).toEqual([]); });
});

describe('celé načtení', () => {
  beforeEach(() => clearCache()); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  async function load(now: number, x: { w?: string | number; h?: string | number; s?: string | number } = {}) {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    const reply = (b: string | number) => (typeof b === 'number' ? new Response('', { status: b }) : new Response(b)), pages: Record<string, string | number> = { [STAV]: x.w ?? WEB, [DOBA]: x.h ?? HOURS, [UVOD]: x.s ?? HOME };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => reply(pages[url] ?? 404)));
    const r = await kuncice.load(now), status: Status = { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources }; return { ...r, status };
  }

  it('poskládá stav ze tří stránek a čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, summed: true, plan: [], seasonEnd: '2027-03-31', message: 'Areál hlásí 80–100\u00a0cm sněhu (technický i přírodní).' }); expect(r.resort.eveningDays).toBeUndefined();
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]);
  });
  it('dnešní zpráva z úvodu je ve zprávě v uvozovkách, další den už ne', async () => {
    const r = await load(SILVESTR, { s: HOME31 }); expect(r.resort.message).toBe('Areál hlásí 80–100\u00a0cm sněhu (technický i přírodní). Areál dnes píše: „Přes den tradiční silvestrovská párty a přípitek na Kulaťáku.“'); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3); clearCache();
    expect((await load(at('2027-01-01', 9), { s: HOME31 })).resort.message).toBe('Areál hlásí 80–100\u00a0cm sněhu (technický i přírodní).');
  });
  it('po zavření je dojeto, ne „nejezdí se“; další dny odhaduje do konce sezony', async () => {
    const { status } = await load(at(DNES, 20)), late = at(DNES, 20); expect(operationAt(late, late, status).phase).toBe('po'); expect(dayVerdict(DNES, late, status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto');
    expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true, day: ['sjezdovka:1', 'sjezdovka:2', 'sjezdovka:3', 'sjezdovka:4', 'vlek:t', 'vlek:h'], evening: [] }); expect(planFor(status, '2027-04-01')).toBeNull();
  });
  it('„teď zavřeno“ podle hodin stav nemění, přepínač celého areálu ano', async () => {
    const w = (closed: boolean, open: boolean) => edit(WEB, (p) => { Object.assign(p.resort_hours, { is_closed: closed, is_open_now: open, note: closed ? 'Kvůli oblevě nejezdíme' : null }); });
    expect((await load(NOON, { w: w(false, true) })).resort.pistes).toEqual((await load(NOON, { w: w(false, false) })).resort.pistes); clearCache();
    const r = await load(NOON, { w: w(true, false) }); expect(all(r.resort).every((x) => x === false)).toBe(true); expect(operationAt(NOON, NOON, r.status).phase).toBe('zavreno'); expect(r.resort.message).toContain('Na webu stojí: „Kvůli oblevě nejezdíme.“'); expect(r.sources[0]!.ok).toBe(true);
  });
  it('den bez hodin v kalendáři a výluka celého areálu mají přednost před zapomenutými přepínači', async () => {
    const a = await load(NOON, { h: edit(HOURS, (p) => { p.dayService.schedule.days[0].windows = []; }) }); expect(all(a.resort).every((x) => x === false)).toBe(true); expect(a.resort).toMatchObject({ plan: [], hoursDay: { from: '08:30', to: '16:00' } }); clearCache();
    const n = (over: object) => edit(HOURS, (p) => { p.notices = [{ starts_on: DNES, ends_on: '2027-01-02', note: 'Silný vítr', places: [], whole_area: true, closed: true, hours: null, ...over }]; });
    const b = await load(NOON, { h: n({}) }); expect(all(b.resort).some((x) => x)).toBe(false); expect(b.resort.message).toContain('„Silný vítr.“'); clearCache();
    const c = await load(NOON, { h: n({ whole_area: false, places: ['Kulaťák'] }) }); expect(states(c.resort.pistes)).toEqual(OPEN); expect(c.resort.message).not.toContain('vítr');
  });
  it('zavřený den dopředu se ukáže jako zavřený, ostatní zůstanou odhadem', async () => {
    const r = await load(NOON, { h: edit(HOURS, (p) => { p.dayService.schedule.days[2].windows = []; }) }), day = r.resort.plan.map((x) => [x.date, x.day.length, 'guess' in x]);
    expect(day.slice(0, 4)).toEqual([[DNES, 6, false], ['2026-12-31', 6, true], ['2027-01-01', 0, false], ['2027-01-02', 6, true]]); expect(r.resort.plan).toHaveLength(8);
    const t = at('2027-01-01', 12); expect(operationAt(t, NOON, r.status)).toMatchObject({ phase: 'zavreno' }); expect(operationAt(at(DNES, 17), at(DNES, 17), r.status).phase).toBe('po');
  });
  it('večerní lyžování platí jen na vypsané dny a svítí při něm Večerní a Triangl', async () => {
    const h = edit(HOURS, (p) => { p.eveningService = { schedule: { weekly: [], days: p.dayService.schedule.days.map((d: { date: string }, i: number) => ({ ...d, windows: i === 0 || i === 3 ? [{ from: 1080, to: 1230 }] : [] })) } }; });
    const { resort, status } = await load(NOON, { h }); expect(resort).toMatchObject({ hoursEvening: { from: '18:00', to: '20:30' }, eveningDays: [DNES, '2027-01-02'], plan: [] }); expect(eveningFor(status, DNES)).toEqual(['sjezdovka:4', 'vlek:t']); expect(eveningFor(status, '2026-12-31')).toEqual([]);
    const t = at(DNES, 19), op = operationAt(t, t, status); expect(op.phase).toBe('vecer'); expect(Object.keys(op.open).filter((k) => op.open[k]).sort()).toEqual(['sjezdovka:4', 'vlek:t']);
  });
  it('otevřené sjezdovky v létě jsou zapomenutá stránka', async () => {
    const r = await load(at('2027-06-10', 12)); expect(all(r.resort).every((x) => x === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, plan: [] }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('mimo zimu') });
    expect(doubt(parseState(WEB), '2027-04-10')).toBeNull(); expect(doubt(parseState(edit(WEB, (p) => { for (const x of [...p.slopes, ...p.lifts]) x.is_active = false; })), '2027-07-01')).toBeNull();
  });
  it('bez kalendáře a sněhu stačí stránka se stavem, bez ní zůstane známý seznam', async () => {
    const a = await load(NOON, { h: 503, s: 503 }); expect(states(a.resort.pistes)).toEqual(OPEN); expect(a.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, message: null, seasonEnd: null }); expect(a.sources[0]!.ok).toBe(true); clearCache();
    const b = await load(NOON, { w: 503, h: 503, s: 503 }); expect(b.resort).toMatchObject({ pistes: CATALOG.pistes, lifts: CATALOG.lifts, plan: [], message: null }); expect(all(b.resort).every((x) => x === null)).toBe(true); expect(b.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('mapa a kamery', () => {
  const n = JSON.parse(readFileSync('public/data/kuncice/sit.json', 'utf8')) as Network;
  it('sjezdovky a lanovky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((x) => x.difficulty)).toEqual(CATALOG.pistes.map((x) => x.difficulty));
    expect([...new Set(n.lamps.flatMap((x) => x.lights))]).toEqual(CATALOG.pistes.filter((x) => x.lit).map((x) => x.id));
  });
  it('sjezdovky začínají a končí u své lanovky', () => {
    const lift = (id: string) => n.lifts.find((x) => x.id === id)!.line, near = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (const x of n.pistes) { const l = lift(/^[12]$/.test(x.code) ? 'vlek:h' : 'vlek:t'), pts = x.lines.flat(); expect(Math.min(...pts.map((q) => near(q, l[0]!))), `${x.code} dole`).toBeLessThan(40); expect(Math.min(...pts.map((q) => near(q, l.at(-1)!))), `${x.code} nahoře`).toBeLessThan(60); }
  });
  it('kamery jsou jen odkazy a na mapě stojí jen ty, u kterých areál říká kde', () => { for (const c of kuncice.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://skikuncice.cz/webkamery' }); for (const c of n.cameras) expect(kuncice.cameras.map((x) => x.id)).toContain(c.id); expect(n.cameras.some((c) => c.id === 'skola')).toBe(false); });
  it('stanice z hřebene neplatí za sjezdovky', () => expect(kuncice.stations.map((s) => s.id)).toEqual(['vrchol', 'snih']));
});
