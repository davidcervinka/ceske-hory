import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, bublava, doubt, extend, message, parseLifts, parseNews, parsePage, parsePistes, parseState, parseWeek, readSign, weekOf } from '../../lib/strediska/bublava.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { bublava as nastaveni } from '../../src/strediska/bublava.ts';

const WEB = readFileSync(new URL('./fixtures/bublava/provoz.html', import.meta.url), 'utf8');
/** 31. 12. 2026: aktuality na úvodní stránce a týdenní rozpis, na který vedou */
const fx = (n: string) => readFileSync(new URL(`./fixtures/bublava/${n}.html`, import.meta.url), 'utf8'), AKTUALITY = fx('aktuality'), WEEK = fx('jak-pojedeme'), WEB31 = WEB.replace('30. 12. 2026 07:59', '31. 12. 2026 08:01').replace('</body>', `${AKTUALITY}</body>`);
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-30', NOON = at(DNES, 12);
const OPEN = { 1: false, 2: false, 3: false, 4: true, 5: false, 6: false, 7: true }, LIFTS = { A: false, B: false, C: true, D: false, E: false, F1: false, F2: true };
const SIGN = 'Areál v provozu 28/12-3/1 do 17:00, večerní 2/1 do 20:00', say = (s: string, html = WEB) => html.replace(SIGN, s);
/** jedna položka jinak: tečka a slovo v seznamu, slovo v okně s podrobnostmi */
const flip = (html: string, key: string, dot: string, word: string, detail: string | null = word) => {
  const li = new RegExp(`<li data-facility-key="${key}">[\\s\\S]*?</li>`), id = html.match(li)![0].match(/data-facility-open="([^"]+)"/)![1]!;
  const out = html.replace(li, (m) => m.replace(/rounded-full bg-(?:emerald-500|slate-300)("><\/span>\s*)[^<]*/, `rounded-full bg-${dot}$1${word}\n`));
  return detail === null ? out : out.replace(new RegExp(`(<template id="${id}">[\\s\\S]*?<dt>Stav</dt>\\s*<dd>)[^<]*`), `$1${detail}`);
};
const ALL = [...CATALOG.lifts.map((x) => `lift:${x.code}`), ...CATALOG.pistes.map((x) => `slope:${x.code}`)];
const every = (html: string, on: boolean) => ALL.reduce((h, k) => flip(h, k, on ? 'emerald-500' : 'slate-300', k.startsWith('lift') ? (on ? 'V provozu' : 'Mimo provoz') : on ? 'Otevřená' : 'Zavřená'), html);

describe('seznam sjezdovek a vleků', () => {
  it('přečte stav, délku, obtížnost a večerní lyžování všech sedmi sjezdovek', () => { const x = parsePistes(WEB); expect(states(x)).toEqual(OPEN); expect(x.map((p) => ({ ...p, open: null }))).toEqual(CATALOG.pistes); });
  it('přečte stav, délku a kapacitu všech sedmi vleků, služby vynechá', () => { const x = parseLifts(WEB); expect(states(x)).toEqual(LIFTS); expect(x.map((l) => ({ ...l, open: null }))).toEqual(CATALOG.lifts); expect(WEB).toContain('data-facility-key="sluzba:'); });
  it('tečka, slovo a podrobnosti musí souhlasit, neznámé slovo není „zavřeno“', () => {
    expect(parseState('lift', 'emerald-500', 'V provozu', 'V provozu')).toBe(true); expect(parseState('lift', 'slate-300', 'Mimo provoz', null)).toBe(false); expect(parseState('slope', 'emerald-500', 'OTEVŘENÁ', 'Otevřená')).toBe(true); expect(parseState('slope', 'slate-300', 'Zavřená', 'Zavřená')).toBe(false);
    for (const [dot, w, d] of [['slate-300', 'Otevřená', 'Otevřená'], ['emerald-500', 'Zavřená', null], ['emerald-500', 'Otevřená', 'Zavřená'], ['amber-500', 'Připravujeme', 'Připravujeme'], ['slate-300', 'Upravuje se', null], ['', 'Zavřená', null], ['slate-300', '', null], ['slate-300', 'Mimo provoz', null]] as const) expect(parseState('slope', dot, w, d), `${dot} ${w} ${d}`).toBeNull();
    expect(states(parsePistes(flip(WEB, 'slope:2', 'amber-500', 'Upravuje se')))).toEqual({ ...OPEN, 2: null }); expect(states(parseLifts(flip(WEB, 'lift:C', 'emerald-500', 'V provozu', 'Mimo provoz')))).toEqual({ ...LIFTS, C: null });
  });
  it('všechno otevřené a všechno zavřené', () => { for (const on of [true, false]) { const x = parsePage(every(WEB, on)); expect([...x.pistes, ...x.lifts].map((p) => p.open)).toEqual(ALL.map(() => on)); } });
  it('novou sjezdovku přidá, změněnou stránku odmítne', () => {
    const li = WEB.match(/<li data-facility-key="slope:5">[\s\S]*?<\/li>/)![0], plus = WEB.replace(li, li + li.replaceAll('slope:5', 'slope:8').replace('data-facility-code="5"', 'data-facility-code="8"').replaceAll('Velký Bleiberg', 'Nová'));
    expect(parsePistes(plus).find((p) => p.id === 'sjezdovka:8')).toMatchObject({ code: '8', name: 'Nová', difficulty: 'cerna', lengthM: 450, open: false, lit: false });
    expect(parsePistes(WEB.replaceAll('<dd>Modrá</dd>', '<dd>Lehoučká</dd>')).find((p) => p.code === '3')?.difficulty).toBe('modra'); expect(() => parsePistes(plus.replaceAll('<dd>Černá</dd>', '<dd>Divoká</dd>'))).toThrow(/neznámá obtížnost sjezdovky 8/);
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí čas/); expect(() => parsePage(WEB.replaceAll('slope:', 'svah:'))).toThrow(/seznam sjezdovek/); expect(() => parsePage(WEB.replaceAll('emerald-500', 'green-500').replaceAll('slate-300', 'gray-300'))).toThrow(/nerozumíme/); expect(() => parsePage(WEB.replace('Aktualizováno', 'Stav'))).toThrow(/chybí čas/);
  });
});

describe('rámeček s provozem', () => {
  const x = parsePage(WEB), read = (s: string, now = NOON) => readSign(s, now);
  it('přečte čas úpravy, hodiny a sníh; teploty nebere', () => {
    expect(x).toMatchObject({ updatedAt: at(DNES, 7 + 59 / 60), sign: SIGN, shut: false, day: { from: '09:00', to: '17:00' }, night: null, snowCm: 40, freshCm: 0, snowType: 'Vlhký' }); expect(JSON.stringify(x)).not.toContain('temp');
    expect(parsePage(WEB.replace('Večerní lyžování zavřeno', 'Večerní lyžování 17:00–20:00')).night).toEqual({ from: '17:00', to: '20:00' });
  });
  it('z nápisu pozná období provozu a dny večerního lyžování, i přes Nový rok', () => {
    expect(read(SIGN)).toEqual({ until: '2027-01-03', to: '17:00', nights: { days: ['2027-01-02'], to: '20:00' }, clear: true }); expect(read(SIGN, at('2027-01-02', 18))).toMatchObject({ until: '2027-01-03', nights: { days: ['2027-01-02'] } });
    expect(read(SIGN, at('2027-01-03', 10)).nights).toBeNull(); expect(read('Areál v provozu 28.12.-3.1. do 17:00')).toEqual({ until: '2027-01-03', to: '17:00', nights: null, clear: true }); expect(read('Areál v provozu')).toEqual({ until: null, to: null, nights: null, clear: true });
  });
  it('čemu nerozumí, z toho nic neodvodí', () => {
    for (const s of ['Areál mimo provoz', 'Kvůli větru jede jen Dětský park', 'Areál v provozu 28/12-3/1 do 17:00, večerní lyžování zrušeno', 'Areál v provozu 28/12-3/1 do 17:00, večerní podle počasí do 20:00']) expect(read(s), s).toMatchObject({ nights: null, clear: false });
  });
  it('zprávu skládá z čísel, neznámý nápis opíše', () => {
    const say2 = (over: object, now = NOON) => { const y = { ...x, ...over }; return message(y, readSign(y.sign, now), now); };
    expect(say2({})).toBe('Areál uvádí na sjezdovkách 40\u00a0cm vlhkého sněhu. Provoz je vypsaný do 3.\u00a01., večerní lyžování na 2.\u00a01. do 20.00.'); expect(say2({}, at('2027-01-03', 10))).toMatch(/Provoz je vypsaný do 3\.\u00a01\.$/);
    expect(say2({ freshCm: 5, snowType: 'Přírodní', sign: 'Areál v provozu, večerní 2/1 do 20:00' })).toBe('Areál uvádí na sjezdovkách 40\u00a0cm přírodního sněhu a 5\u00a0cm nového. Večerní lyžování je vypsané na 2.\u00a01. do 20.00.'); expect(say2({ snowCm: null, sign: '' })).toBeNull();
    expect(say2({ snowType: null, sign: 'Kvůli větru jede jen Dětský park.' })).toBe('Na webu areálu stojí: „Kvůli větru jede jen Dětský park“. Areál uvádí na sjezdovkách 40\u00a0cm sněhu.');
  });
  it('zapomenutou nebo rozporuplnou stránku pozná', () => {
    const why = (html: string, now: number) => { const y = parsePage(html); return doubt(y, readSign(y.sign, now), now); };
    expect(why(WEB, NOON)).toBeNull(); expect(why(WEB, at('2027-01-03', 16))).toBeNull(); expect(why(WEB, at('2027-01-04', 8))).toBe('bublava.cz má provoz vypsaný jen do 3.\u00a01.');
    expect(why(WEB.replace('30. 12. 2026 07:59', '4. 1. 2027 07:59'), at('2027-01-04', 9))).toBeNull(); expect(why(say('Areál v provozu'), at('2027-01-02', 7))).toBeNull(); expect(why(say('Areál v provozu'), at('2027-01-02', 9))).toBe('bublava.cz neaktualizovala stav sjezdovek od 30.\u00a012.');
    expect(why(say('Areál v provozu 28/12-28/2 do 17:00'), at('2027-01-07', 9))).toMatch(/neaktualizovala/); expect(why(say('Areál mimo provoz'), NOON)).toMatch(/odporují/); expect(why(WEB.replace('Dnes 09:00–17:00', 'Dnes zavřeno'), NOON)).toMatch(/odporují/); expect(why(every(say('Areál mimo provoz'), false), NOON)).toBeNull();
  });
});

describe('aktualita „Jak pojedeme…“', () => {
  const NOW = at('2026-12-31', 11.5), DEN = { from: '09:00', to: '17:00' }, plan = parseWeek(WEEK, NOW), line = (a: string, b: string) => [...parseWeek(WEEK.replace(a, b), NOW).keys()].map((d) => d.slice(5)), S = readSign(SIGN, NOW);
  it('na úvodní stránce najde jen týdenní rozpis', () => {
    expect(parseNews(AKTUALITY)).toEqual([{ url: 'https://www.bublava.cz/cs/novinky/jak-pojedeme-41-1012027', title: 'Jak pojedeme 4.1.-10.1.2027' }]); expect(parsePage(WEB).news).toEqual([]);
    expect(weekOf('Jak pojedeme 28.12.-3.1.2027', NOW)).toEqual({ from: '2026-12-28', to: '2027-01-03' }); for (const t of ['Jak pojedeme o víkendu', 'Jak pojedeme 4.1.-10.1.2026', 'Jak pojedeme 10.1.-4.1.2027', 'Jak pojedeme 31.2.-3.3.']) expect(weekOf(t, NOW), t).toBeNull();
  });
  it('přečte hodiny na sedm dní; čemu nerozumí, k tomu žádné nedá', () => {
    expect([...plan]).toEqual([4, 5, 6, 7, 8, 9, 10].map((d) => [`2027-01-${String(d).padStart(2, '0')}`, d === 9 ? { from: '09:00', to: '20:00' } : DEN]));
    expect(line('Sobota 9. 1.', 'Neděle 9. 1.')).not.toContain('01-09'); expect(line('Sobota 9. 1. |', 'Sobota 9. 1. podle počasí')).not.toContain('01-09'); expect(line('Neděle 10. 1.', 'Neděle 17. 1.')).toHaveLength(6); expect(line('4.–8. 1. |', 'Všední dny')).toEqual(['01-09', '01-10']); expect(line('9:00–20:00', '9:00–20:00, půjčovna 8:30–17:00')).not.toContain('01-09');
    expect(line('Otevírací doba:', 'Půjčovna:')).toEqual([]); expect(() => parseWeek('<html>údržba</html>', NOW)).toThrow(/vypadá jinak/);
  });
  it('navazuje na nápis a končí prvním dnem, který chybí', () => {
    expect(extend(S, plan, NOW)).toEqual({ until: '2027-01-10', to: '17:00', nights: { days: ['2027-01-02', '2027-01-09'], to: '20:00' }, clear: true }); expect(extend(S, new Map([...plan].filter(([d]) => d !== '2027-01-06')), NOW).until).toBe('2027-01-05'); expect(extend(S, new Map([...plan].slice(1)), NOW).until).toBe('2027-01-03');
    const zmatek = readSign('Kvůli větru jede jen Dětský park', NOW); expect(extend(zmatek, plan, NOW)).toEqual(zmatek);
  });
  it('dny s jinými hodinami řekne ve zprávě', () => {
    const e = extend(S, new Map([...plan, ['2027-01-06', { from: '09:00', to: '15:00' }], ['2027-01-08', { from: '09:00', to: '21:00' }]]), NOW); expect(e.odd).toEqual(['6.\u00a01. se jezdí 9.00–15.00.', '8.\u00a01. se jezdí i večer do 21.00.']); expect(e.nights!.days).toEqual(['2027-01-02', '2027-01-09']); expect(message(parsePage(WEB), e, NOW)).toMatch(/6\.\u00a01\. se jezdí 9\.00–15\.00\. 8\./);
  });
});

describe('celé středisko', () => {
  const load = async (now: number, web: string | number = WEB, week: string | number = 404) => { vi.stubGlobal('fetch', vi.fn(async (u: string) => { const b = String(u).includes('/novinky/') ? week : web; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); })); const r = await bublava.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  const on = (t: number, status: Status) => { const op = operationAt(t, t, status); return [op.phase, Object.keys(op.open).filter((k) => op.open[k]).sort().join(' ')]; };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav z jedné stránky', async () => {
    const r = await load(NOON); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '17:00' }, hoursEvening: { from: '17:00', to: '20:00' }, eveningDays: ['2027-01-02'], summed: true, plan: [], seasonEnd: null }); expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: at(DNES, 7 + 59 / 60) })]);
  });
  it('dnes se jezdí do pěti a po zavření je dojeto, ne zavřeno', async () => {
    const { status } = await load(NOON), day = 'sjezdovka:4 sjezdovka:7 vlek:c vlek:f2'; expect(on(NOON, status)).toEqual(['den', day]); expect(on(at(DNES, 8), status)[0]).toBe('pred'); expect(on(at(DNES, 18), status)).toEqual(['po', '']);
    expect(dayVerdict(DNES, at(DNES, 18), status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto'); expect(eveningFor(status, '2026-12-31')).toEqual([]); expect(planFor(status, '2027-01-02')).toMatchObject({ guess: true, evening: ['sjezdovka:4', 'sjezdovka:7', 'vlek:c', 'vlek:f2'] });
  });
  it('druhého ledna se jezdí i večer, ať jsou hodiny vypsané zvlášť, nebo v kuse', async () => {
    for (const html of [WEB, WEB.replace('Dnes 09:00–17:00', 'Dnes 09:00–20:00'), WEB.replace('Večerní lyžování zavřeno', 'Večerní lyžování 17:00–20:00')]) {
      const now = at('2027-01-02', 18), { status, resort } = await load(now, html); expect(resort).toMatchObject({ hoursDay: { from: '09:00', to: '17:00' }, hoursEvening: { from: '17:00', to: '20:00' }, eveningDays: ['2027-01-02'] });
      expect(on(now, status)).toEqual(['vecer', 'sjezdovka:4 sjezdovka:7 vlek:c vlek:f2']); expect(on(at('2027-01-02', 20.5), status)[0]).toBe('po'); expect(eveningFor(status, '2027-01-03')).toEqual([]); clearCache();
    }
  });
  it('provoz na další týden doplní z aktuality, dotaz navíc je jediný', async () => {
    const r = await load(at('2026-12-31', 11.5), WEB31, WEEK); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2); expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '17:00' }, hoursEvening: { from: '17:00', to: '20:00' }, eveningDays: ['2027-01-02', '2027-01-09'], plan: [] }); expect(r.resort.message).toMatch(/Provoz je vypsaný do 10\.\u00a01\., večerní lyžování na 2\.\u00a01\. a 9\.\u00a01\. do 20\.00\.$/);
    clearCache(); const bez = await load(at('2026-12-31', 11.5), WEB31, 500); expect(bez.resort.eveningDays).toEqual(['2027-01-02']); expect(bez.resort.message).toMatch(/do 3\.\u00a01\./); expect(bez.sources[0]!.ok).toBe(true);
  });
  it('čtvrtého ledna drží stav podle aktuality i se starým nápisem, devátého svítí', async () => {
    const po = await load(at('2027-01-04', 12), WEB31, WEEK); expect(po.sources[0]!.ok).toBe(true); expect(on(at('2027-01-04', 12), po.status)[0]).toBe('den'); expect(on(at('2027-01-04', 19.25), po.status)[0]).toBe('po'); clearCache();
    const so = await load(at('2027-01-09', 18), WEB31.replace('31. 12. 2026 08:01', '9. 1. 2027 08:01').replace('Dnes 09:00–17:00', 'Dnes 09:00–20:00'), WEEK); expect(so.resort).toMatchObject({ hoursDay: { from: '09:00', to: '17:00' }, eveningDays: ['2027-01-09'] }); expect(on(at('2027-01-09', 18), so.status)).toEqual(['vecer', 'sjezdovka:4 sjezdovka:7 vlek:c vlek:f2']);
  });
  it('bez vypsaných dnů se večer nejezdí', async () => { const r = await load(NOON, say('Areál v provozu 28/12-3/1 do 17:00')); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.eveningDays).toBeUndefined(); });
  it('zapomenuté stránce nevěří a řekne proč', async () => {
    const r = await load(at('2027-01-04', 12)); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('jen do') });
  });
  it('po zavření celého areálu se nejezdí', async () => { const r = await load(NOON, every(say('Areál mimo provoz'), false)); expect(on(NOON, r.status)[0]).toBe('zavreno'); expect(r.resort.message).toMatch(/^Na webu areálu stojí: „Areál mimo provoz“\./); expect(r.sources[0]!.ok).toBe(true); });
  it('výpadek webu vrátí známý seznam bez stavu', async () => { const r = await load(NOON, 503); expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '17:00' }, hoursEvening: null, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') }); });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/bublava/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    const lit = CATALOG.pistes.filter((p) => p.lit).map((p) => p.id); expect([...new Set(n.lamps.flatMap((l) => l.lights))].sort()).toEqual(lit);
  });
  it('kamery uvádějí jako zdroj web areálu a všechny stojí na mapě', () => { expect(bublava.cameras).toHaveLength(4); for (const c of bublava.cameras) expect(c).toMatchObject({ pageUrl: 'https://www.bublava.cz/cs#webcamery' }); expect(n.cameras.map((c) => c.id).sort()).toEqual(bublava.cameras.map((c) => c.id).sort()); });
  it('stanice jsou jen na sníh, teplotu cizího kopce nevydáváme za zdejší', () => { for (const s of bublava.stations) expect(s).toMatchObject({ id: 'snih', rainWsi: null }); });
  it('popis se vejde do vyhledávače', () => { expect(nastaveni.description.length).toBeLessThanOrEqual(165); expect(nastaveni.description).not.toMatch(/[<>"]/); });
});
