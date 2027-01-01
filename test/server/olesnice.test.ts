import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { headline } from '../../lib/og.ts';
import { CATALOG, CENIK, FACEBOOK, olesnice, parseBar, parseNights, STAV } from '../../lib/strediska/olesnice.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { bestDays } from '../../src/logic/nejlepsi.ts';
import { operationAt } from '../../src/logic/state.ts';
import { dayVerdict, rateDay } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/olesnice/${n}.html`, import.meta.url), 'utf8');
/** vzorky z pátku 1. 1. 2027 ve 23 hodin; web areál naposledy vydal ve 22:15 */
const WEB = fx('uvod'), CENA = fx('cenik'), VYDANO = 'Fri, 01 Jan 2027 21:15:25 GMT';
const SO = '2027-01-02', NE = '2027-01-03', at = (d: string, h: number) => pragueTime(d, h), NOON = at(SO, 12);
const swap = (a: string, b: string, html = WEB) => { if (!html.includes(a)) throw new Error(`vzorek neobsahuje ${a}`); return html.replace(a, b); };
const BAR = 'SKIAREÁL V PROVOZU 8:30 - 16:00 | VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ | LYŽAŘSKÁ ŠKOLA V PROVOZU | PŮJČOVNA V PROVOZU', pruh = (s: string) => swap(BAR, s), VECER = swap('VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ', 'VEČERNÍ LYŽOVÁNÍ V PROVOZU');
const all = (r: Status['resort']) => [...r.pistes, ...r.lifts].map((x) => x.open);

describe('pruh se stavem', () => {
  it('přečte areál, hodiny, večer, školu a půjčovnu', () => {
    const b = { open: true, hours: { from: '08:30', to: '16:00' }, night: false, school: true, rental: true };
    expect(parseBar(WEB)).toEqual(b); expect(parseBar(WEB.replace(/\s+/g, ' '))).toEqual(b); expect(parseBar(WEB.replace(/<[^>]+>/g, (t) => t.replace(/ /g, '\n')))).toEqual(b);
    expect(parseBar(CENA)).toEqual(b); expect(parseBar(VECER).night).toBe(true);
  });
  it('jiné znění téhož', () => {
    expect(parseBar(pruh('Skiareál je v provozu od 9:00 do 15:30'))).toEqual({ open: true, hours: { from: '09:00', to: '15:30' }, night: null, school: null, rental: null });
    for (const s of ['SKIAREÁL MIMO PROVOZ', 'Skiareál je mimo provoz', 'SKIAREÁL UZAVŘEN', 'Skiareál není v provozu']) expect(parseBar(pruh(s)).open, s).toBe(false);
    expect(parseBar(swap('VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ', 'VEČERNÍ LYŽOVÁNÍ V PROVOZU 17:00 - 20:00')).night).toBe(true);
  });
  it('čemu nerozumí, to není „zavřeno“', () => {
    for (const s of ['SKIAREÁL V PROVOZU OD PÁTKU | PŮJČOVNA V PROVOZU', 'SKIAREÁL V PROVOZU JEN O VÍKENDU', 'SKIAREÁL V PROVOZU OD 15. 1.']) expect(() => parseBar(pruh(s)), s).toThrow(/nerozumíme/);
    for (const s of ['', 'PŘIPRAVUJEME SEZONU', 'PŮJČOVNA V PROVOZU']) expect(() => parseBar(pruh(s)), s).toThrow(/chybí pruh/);
    expect(parseBar(swap('VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ', 'VEČERNÍ LYŽOVÁNÍ OD PÁTKU')).night).toBeNull(); expect(() => parseBar('<html>údržba</html>')).toThrow(/chybí pruh/);
  });
  it('pruh schovaný v komentáři neplatí', () => expect(() => parseBar(WEB.replace(/<p class="text-white">[\s\S]*?<\/p>/, '<!-- $& -->'))).toThrow(/chybí pruh/));
});

it('večery podle ceníku', () => {
  expect(parseNights(CENA)).toEqual({ days: [2, 4, 5], hours: { from: '17:00', to: '20:00' } }); expect(parseNights(swap('(ST, PÁ, SO)', '(PÁ a SO)', CENA)).days).toEqual([4, 5]);
  expect(() => parseNights(WEB)).toThrow(/v ceníku chybí/); expect(() => parseNights(swap('17:00 – 20:00', '3 hodiny', CENA))).toThrow(/v ceníku chybí/);
});

it('seznam na webu a na mapě je tentýž', () => {
  const n = JSON.parse(readFileSync('public/data/olesnice/sit.json', 'utf8')) as Network, key = (x: { id: string; code: string; name: string }) => `${x.id} ${x.code} ${x.name}`;
  expect(n.pistes.map((x) => `${key(x)} ${x.difficulty}`)).toEqual(CATALOG.pistes.map((x) => `${key(x)} ${x.difficulty}`)); expect(n.lifts.map(key)).toEqual(CATALOG.lifts.map(key));
  // osvětlení stojí jen u sjezdovky, kterou tu vedeme jako večerní
  expect([...new Set(n.lamps.flatMap((x) => x.lights))]).toEqual(CATALOG.pistes.filter((x) => x.lit).map((x) => x.id));
});

describe('celé načtení', () => {
  beforeEach(() => clearCache()); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  async function load(now: number, x: { w?: string | number; c?: string | number; vydano?: string | null } = {}) {
    clearCache(); vi.useFakeTimers({ now, toFake: ['Date'] });
    const pages: Record<string, string | number> = { [STAV]: x.w ?? WEB, [CENIK]: x.c ?? CENA }, mod = x.vydano === undefined ? new Date(now - 3_600_000).toUTCString() : x.vydano;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { const p = pages[url] ?? 404; return typeof p === 'number' ? new Response('', { status: p }) : new Response(p, { status: 200, headers: mod ? { 'last-modified': mod } : {} }); }));
    const r = await olesnice.load(now), status: Status = { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources }; return { ...r, status, src: r.sources[0]! };
  }
  const said = (now: number, s: Status, f = fixtureForecast(now)) => { const v = dayVerdict(SO, now, s, f), o = headline(s, now, f); return [v.title, ...v.reasons, o.title, o.sub].join(' | '); };

  it('areál jede: řekneme to, ale žádnou sjezdovku ani vlek za otevřené nevydáváme', async () => {
    const r = await load(NOON, { vydano: VYDANO }); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2); expect(r.resort.pistes).toEqual(CATALOG.pistes); expect(r.resort.lifts).toEqual(CATALOG.lifts);
    expect(r.resort).toMatchObject({ plan: [], hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, seasonEnd: null, summed: true }); expect(r.resort.eveningDays).toBeUndefined();
    expect(r.resort.unknown).toEqual({ running: true, why: 'Které sjezdovky a\u00a0vleky jedou, areál na webu nepíše.', more: 'Než vyrazíte, zkuste', link: { name: 'Facebook areálu', url: FACEBOOK } });
    expect(r.resort.message).toBe('Večerní lyžování je teď podle webu mimo provoz, v ceníku ho areál má ve středu, v pátek a v sobotu 17:00–20:00. V provozu jsou i půjčovna a lyžařská škola.');
    expect(r.src).toMatchObject({ id: 'areal', ok: true, fetchedAt: NOON, dataAt: Date.parse(VYDANO) }); expect(r.src.error).toBeUndefined();
  });
  it('titulek přes den: jezdí se; sjezdovky jsou neznámé, ne zavřené', async () => {
    for (const [h, phase, title] of [[7, 'pred', /^Dnes se jezdí/], [12, 'den', /^(Jezdí se|Dnes)/], [15.5, 'den', /^(Jezdí se|Dnes)/]] as const) {
      const now = at(SO, h), { status } = await load(now), op = operationAt(now, now, status), f = fixtureForecast(now), v = dayVerdict(SO, now, status, f);
      expect(op).toMatchObject({ phase, running: false, open: {} }); expect(rateDay(SO, now, status, null).title).toBe('Dnes se jezdí'); expect(v.title).not.toMatch(/slibné|nic moc|nevypadá/); if (v.level !== 'skvele' && v.level !== 'spisne') expect(v.title).toMatch(title);
      expect(headline(status, now, f)).toEqual({ title: 'Dnes se jezdí', sub: 'Areál hlásí provoz 8:30–16:00' }); expect(said(now, status)).not.toMatch(/nejezdí|dojeto|mimo provoz|0 z/);
    }
  });
  it('po zavření a na další dny provoz netvrdí', async () => {
    const now = at(SO, 18), { status } = await load(now), f = fixtureForecast(now), v = dayVerdict(SO, now, status, f); expect(operationAt(now, now, status).phase).toBe('po'); expect(v.title).toBe('Dnes už je zavřeno'); expect(v.reasons[0]).toMatch(/^Zítra /); expect(said(now, status)).not.toMatch(/nejezdí|dojeto/);
    const o = headline(status, now, f); expect(o.title).toMatch(/^Nejlíp /); expect(o.sub).toMatch(/^Zítra 8:30–16:00: /); expect(headline(status, now).title).toBe('Zítra zatím bez dat');
    const zitra = rateDay(NE, now, status, f); expect(zitra.title).not.toMatch(/jezdí|jezdit/); expect(zitra.reasons[0]).toBe('Plán provozu na tenhle den areál zatím nezveřejnil.'); expect(bestDays([SO, NE, '2027-01-04'], NOON, status, f)).not.toBeNull();
  });
  it('večer v provozu: svítí se na sjezdovce s lampami, vleky neznáme', async () => {
    for (const [h, phase, title] of [[16.5, 'pauza', 'Večer se jezdí od 17:00'], [18, 'vecer', 'Večerní lyžování do 20:00'], [20.5, 'po', 'Dnes už je zavřeno']] as const) {
      const now = at(SO, h), { status } = await load(now, { w: VECER }), op = operationAt(now, now, status), f = fixtureForecast(now); expect(status.resort).toMatchObject({ hoursEvening: { from: '17:00', to: '20:00' }, eveningDays: [SO], message: 'V provozu jsou i půjčovna a lyžařská škola.' });
      expect(op.phase).toBe(phase); expect(dayVerdict(SO, now, status, f).title).toBe(title); if (phase === 'po') continue;
      expect(op.open).toEqual({ 'sjezdovka:1': true, 'sjezdovka:2': false, 'sjezdovka:3': false, 'sjezdovka:4': false, 'sjezdovka:s': false, 'vlek:c': false, 'vlek:d': false, 'vlek:e': false });
      expect(headline(status, now, f)).toEqual({ title: 'Dnes se jezdí i večer', sub: 'Areál hlásí večerní lyžování 17:00–20:00' }); expect(operationAt(at(NE, 18), now, status).phase).toBe('po');
    }
  });
  it('večer mimo dny z ceníku neslibujeme, jen řekneme, co kde stojí', async () => {
    const now = at(NE, 12), r = await load(now, { w: VECER }); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.message).toMatch(/^Večerní lyžování areál hlásí v provozu, v ceníku ho má ve středu, v pátek a v sobotu 17:00–20:00\./);
    expect((await load(at(SO, 12), { w: VECER, c: 500 })).resort.eveningDays).toEqual([SO]);   // bez ceníku platí opsané dny
  });
  it('mimo provoz platí pro všechny sjezdovky a vleky', async () => {
    const r = await load(NOON, { w: pruh('SKIAREÁL MIMO PROVOZ | VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ | LYŽAŘSKÁ ŠKOLA MIMO PROVOZ | PŮJČOVNA MIMO PROVOZ') }); expect(all(r.resort).every((x) => x === false)).toBe(true); expect(r.resort.unknown).toBeUndefined(); expect(r.resort.message).toBeNull();
    expect(operationAt(NOON, NOON, r.status).phase).toBe('zavreno'); expect(rateDay(SO, NOON, r.status, fixtureForecast(NOON)).title).toBe('Dnes se nejezdí');
  });
  it('dva týdny starý web nic nedokazuje', async () => {
    const now = at('2027-01-20', 12), r = await load(now, { vydano: VYDANO }); expect(all(r.resort).every((x) => x === null)).toBe(true); expect(r.src).toMatchObject({ ok: false, error: 'web areálu se naposledy změnil 1.\u00a01.' });
    expect(r.resort.unknown).toMatchObject({ why: 'Web areálu se naposledy změnil 1.\u00a01., jestli se jezdí, z\u00a0něj nepoznáme.' }); expect(r.resort.unknown!.running).toBeUndefined(); expect(r.resort.message).toBeNull(); expect(rateDay('2027-01-20', now, r.status, null).title).not.toMatch(/jezdí/);
    expect((await load(at('2027-01-14', 12), { vydano: VYDANO })).resort.unknown!.running).toBe(true); expect((await load(now, { vydano: null })).src).toMatchObject({ ok: true, dataAt: null });
  });
  it('výpadek a nesrozumitelný pruh jsou neznámo', async () => {
    for (const w of [500, '<html>údržba</html>', pruh('SKIAREÁL V PROVOZU OD PÁTKU')]) { const r = await load(NOON, { w }); expect(all(r.resort).every((x) => x === null)).toBe(true); expect(r.src).toMatchObject({ ok: false, dataAt: null }); expect(r.src.error).toMatch(/skiolesnice\.cz/); expect(r.resort.unknown).toBeUndefined(); }
  });
});
