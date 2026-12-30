import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { bukovaHora, CATALOG, closurePlan, doubt, message, parseClosures, parseHome, parseLifts, parsePage, parsePistes, parseState } from '../../lib/strediska/bukova-hora.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { bukovaHora as nastaveni } from '../../src/strediska/bukova-hora.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/bukova-hora/${n}.html`, import.meta.url), 'utf8');
const WEB = fx('provoz'), HOME = fx('uvod'), ON = "<i class='fas fa-check-circle text-success'></i>", OFF = "<i class='fas fa-times-circle text-danger'></i>";
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-30', NOON = at(DNES, 12);
/** jiný znak u jedné sjezdovky (podle čísla) nebo lanovky (podle jména na stránce) */
const flip = (html: string, what: string, icon: string) => {
  const out = html.replace(new RegExp(String.raw`<i class='[^']*'></i>(</td>\s*<td class='2'>${what}</td>| ${what}</strong>)`), `${icon}$1`); if (out === html && !html.includes(icon)) throw new Error(`v ukázce není ${what}`); return out;
};
const all = (icon: string, html = WEB) => { const i = html.indexOf('Lanové dráhy a vleky\n'); return html.slice(0, i) + html.slice(i).replace(/<i class='fas [^']*'><\/i>/g, icon); };
const OPEN = { 1: true, 2: false, 3: true, '3a': false, 4: false, 6: false, 7: true, 8: false, 9: true, 10: false }, LIFTS = { A: true, B: true, C: false, E: true, F: false };

describe('stránka Provozní doba', () => {
  it('přečte stav, názvy a délky všech deseti sjezdovek', () => { const x = parsePistes(WEB); expect(states(x)).toEqual(OPEN); expect(x.map((p) => ({ ...p, open: null }))).toEqual(CATALOG.pistes); });
  it('lanovky pozná podle jména a služby nad nimi za lanovky nebere', () => {
    const x = parseLifts(WEB); expect(states(x)).toEqual(LIFTS); expect(x).toHaveLength(5); expect(x.map((l) => ({ ...l, open: null })).sort((a, b) => (a.code < b.code ? -1 : 1))).toEqual([...CATALOG.lifts].sort((a, b) => (a.code < b.code ? -1 : 1)));
  });
  it('znak a barva musí souhlasit, neznámý znak není „zavřeno“', () => {
    expect(parseState(ON)).toBe(true); expect(parseState(OFF)).toBe(false);
    for (const c of ['fas fa-check-circle text-danger', 'fas fa-times-circle text-success', 'fas fa-exclamation-circle text-warning', 'fas fa-check-circle', '']) expect(parseState(`<i class='${c}'></i>`), c).toBeNull();
    expect(parseState('')).toBeNull(); const half = "<i class='fas fa-adjust text-warning'></i>";
    expect(states(parsePistes(flip(WEB, '3', half)))).toEqual({ ...OPEN, 3: null }); expect(states(parseLifts(flip(WEB, 'Svitava', half)))).toEqual({ ...LIFTS, C: null });
  });
  it('všechno otevřené a všechno zavřené', () => { for (const [icon, v] of [[ON, true], [OFF, false]] as const) { const x = parsePage(all(icon)); expect([...x.pistes, ...x.lifts].every((y) => y.open === v)).toBe(true); } });
  it('večerní lyžování, nový vlek a nová sjezdovka', () => {
    expect(parsePistes(WEB.replace("<td class='7'>ne</td>", "<td class='7'>ano</td>"))[0]).toMatchObject({ code: '1', lit: true });
    expect(parseLifts(WEB.replace('Svitava</strong>', 'Vigona</strong>')).at(-2)).toEqual({ id: 'vlek:vigona', code: '', name: 'Vigona', lengthM: null, perHour: null, seats: null, open: false });
    const x = parsePistes(WEB.replace("<td class='2'>4</td>", "<td class='2'>11</td>")); expect(x).toHaveLength(9); expect(states(x)).not.toHaveProperty('11');   // barvu stránka neříká
  });
  it('hodiny lanovek, sníh, nadpis a titulky novinek', () => {
    const x = parsePage(WEB); expect(x).toMatchObject({ hours: { from: '08:00', to: '16:00' }, snow: { min: 35, max: 110 } }); expect(x.heading).toMatch(/Zimní sezona/); expect(x.news).toHaveLength(5); expect(x.news[0]).toBe('Dočasné přerušení provozu areálu od 22. 12. do 25. 12.');
    expect(parsePage(WEB.replace('35-110 cm', '40 cm')).snow).toEqual({ min: 40, max: 40 }); expect(parsePage(WEB.replace('35-110 cm', '- cm')).snow).toBeNull();
  });
  it('změněnou stránku odmítne', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí sjezdovky/); expect(() => parsePistes(WEB.replace('Převýšení', 'Sklon'))).toThrow(/jiné sloupce/); expect(() => parseLifts(WEB.replace(/<h2[^>]*>\s*Lanové dráhy a vleky/, '<h2>Doprava'))).toThrow(/chybí lanovky/);
    expect(() => parsePage(all("<i class='fas fa-question'></i>"))).toThrow(/nerozumíme/);
  });
});

describe('úvodní stránka', () => {
  it('každá strana zvlášť, vypnutá podle třídy ze stylů webu', () => {
    const on = { on: true, hours: { from: '08:00', to: '16:00' } }; expect(parseHome(HOME)).toEqual({ 'Červená Voda': on, 'Čenkovice': on });
    expect(parseHome(HOME.replace('prov-spusten', 'prov-nespustena'))).toEqual({ 'Červená Voda': on, 'Čenkovice': { ...on, on: false } }); expect(parseHome(HOME.replace('prov-spusten', 'prov-jinak'))['Čenkovice']!.on).toBeNull();
    expect(() => parseHome('<html></html>')).toThrow(/chybí provozní doba/);
  });
});

describe('výluky v titulcích', () => {
  const days = (t: string, d = '2026-12-20') => parseClosures([t], at(d, 12)).map((c) => [c.days[0], c.days.at(-1), c.areas.join('+')].join(' '));
  it('od–do, s dny v týdnu i rokem, celý areál i jedna strana', () => {
    expect(days('Dočasné přerušení provozu areálu od 22. 12. do 25. 12.')).toEqual(['2026-12-22 2026-12-25 Červená Voda+Čenkovice']); expect(days('Od pondělí 21. 12. do pátku 25. 12. 2026 bude areál mimo provoz')).toEqual(['2026-12-21 2026-12-25 Červená Voda+Čenkovice']);
    expect(days('Čenkovice 28. 12. mimo provoz')).toEqual(['2026-12-28 2026-12-28 Čenkovice']); expect(days('Lanovka v Červené Vodě uzavřena 30.12. - 2.1.', '2026-12-30')).toEqual(['2026-12-30 2027-01-02 Červená Voda']);
  });
  it('minulou, neurčitou ani cizí výluku nebere', () => {
    expect(days('Dočasné přerušení provozu areálu od 22. 12. do 25. 12.', DNES)).toEqual([]);
    for (const t of ['Areál mimo provoz od 28. 12.', 'Přerušení provozu půjčovny 22. 12.', 'Změna provozní doby od soboty 19. 12. 2026', 'Obnovení přerušeného provozu areálu 26. 12.', 'Areál dnes mimo provoz', 'Restaurace na Bukové hoře uzavřena 23. 12.']) expect(days(t), t).toEqual([]);
    expect(parseClosures(parsePage(WEB).news, NOON)).toEqual([]);
  });
});

describe('co z toho platí', () => {
  const x = parsePage(WEB), why = (html: string, d = DNES) => { const y = parsePage(html); return doubt(y, parseClosures(y.news, at(d, 12)), d); };
  it('dnešní stránka je v pořádku', () => { expect(why(WEB)).toBeNull(); expect(why(WEB, '2027-04-02')).toBeNull(); });
  it('léto, zapomenutá stránka a výluka, které seznam odporuje', () => {
    expect(why(WEB.replace('Zimní sezona', 'Letní sezona'))).toMatch(/letní/); expect(why(WEB, '2027-06-10')).toMatch(/mimo zimu/); expect(why(all(OFF), '2027-06-10')).toBeNull();
    expect(why(WEB, '2026-12-23')).toMatch(/přerušení provozu.*má ale otevřeno/); expect(why(all(OFF), '2026-12-23')).toBeNull();
  });
  it('zpráva: výška sněhu a titulek platné výluky', () => {
    expect(message(x, [])).toBe('Areál hlásí 35 až 110 cm sněhu.'); expect(message({ ...x, snow: { min: 40, max: 40 } }, [])).toBe('Areál hlásí 40 cm sněhu.'); expect(message({ ...x, snow: null }, [])).toBeNull();
    expect(message(x, parseClosures(x.news, at('2026-12-21', 12)))).toBe('Areál hlásí 35 až 110 cm sněhu. Na webu stojí: „Dočasné přerušení provozu areálu od 22. 12. do 25. 12.“');
  });
});

describe('celé středisko', () => {
  const serve = (x: { w?: string | number; h?: string | number } = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const b = u.endsWith('/provozni-doba') ? x.w ?? WEB : u.endsWith('/cz/') ? x.h ?? HOME : 404;
    return typeof b === 'number' ? new Response('', { status: b }) : new Response(b);
  }));
  const load = async (now: number, x = {}) => { serve(x); const r = await bukovaHora.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status }; };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav ze dvou stránek a čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: null, message: 'Areál hlásí 35 až 110 cm sněhu.', summed: true, plan: [], seasonEnd: null }); expect(r.resort.pistes.some((p) => p.hours)).toBe(false);
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
  });
  it('přes den jede, po čtvrté je dojeto, zítřek je odhad', async () => {
    const { status } = await load(NOON); expect(operationAt(NOON, NOON, status)).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); const late = at(DNES, 20);
    expect(operationAt(late, late, status).phase).toBe('po'); expect(dayVerdict(DNES, late, status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto'); expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true });
  });
  it('ohlášená výluka: na zavřené dny neslibuje dnešní provoz', async () => {
    const now = at('2026-12-20', 12), { status, resort } = await load(now); expect(resort.message).toMatch(/Na webu stojí: „Dočasné přerušení/); expect(planFor(status, '2026-12-20')).toBeNull(); expect(operationAt(now, now, status).known).toBe('hlaseni');
    expect(planFor(status, '2026-12-21')).toMatchObject({ guess: true, day: expect.arrayContaining(['vlek:a', 'sjezdovka:3']) }); expect(planFor(status, '2026-12-23')).toEqual({ date: '2026-12-23', day: [], evening: [] }); expect(planFor(status, '2026-12-26')).toMatchObject({ guess: true });
    const one = closurePlan([...resort.pistes, ...resort.lifts], parseClosures(['Čenkovice 23. 12. mimo provoz'], now), '2026-12-20').find((d) => d.date === '2026-12-23'); expect(one).toMatchObject({ guess: true, day: ['sjezdovka:1', 'sjezdovka:7', 'vlek:a', 'vlek:e'] });
  });
  it('během výluky: zavřený seznam platí, otevřenému nevěří', async () => {
    const now = at('2026-12-23', 12), a = await load(now, { w: all(OFF) }); expect(a.sources[0]!.ok).toBe(true); expect(a.resort.plan).toEqual([]); expect(operationAt(now, now, a.status).phase).toBe('zavreno'); clearCache();
    const b = await load(now); expect([...b.resort.pistes, ...b.resort.lifts].every((y) => y.open === null)).toBe(true); expect(b.resort.message).toBeNull(); expect(b.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('má ale otevřeno') });
  });
  it('jednu stranu úvodní stránka vypíná a seznam má otevřenou: nevíme jen u ní', async () => {
    const h = HOME.replace('prov-spusten', 'prov-nespustena'), r = await load(NOON, { h }); expect(states(r.resort.lifts)).toEqual({ A: true, E: true, B: null, C: null, F: null }); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('Čenkovice') }); clearCache();
    const shut = ['3', '9', 'Lanová dráha Čenkovice - Buková hora'].reduce((w, c) => flip(w, c, OFF), WEB), q = await load(NOON, { h, w: shut }); expect(q.sources[0]!.ok).toBe(true); expect(states(q.resort.lifts)).toEqual({ ...LIFTS, B: false });
  });
  it('každá strana s vlastními hodinami', async () => {
    const r = await load(NOON, { h: HOME.replace('(8:00 - 16:00)', '(9:00 - 15:00)') }), own = { day: { from: '09:00', to: '15:00' }, evening: null };
    expect(r.resort.hoursDay).toEqual({ from: '08:00', to: '16:00' }); expect(r.resort.lifts.find((l) => l.code === 'B')!.hours).toEqual(own); expect(r.resort.lifts.find((l) => l.code === 'A')!.hours).toBeUndefined(); clearCache();
    expect((await load(NOON, { h: HOME.replaceAll('(8:00 - 16:00)', '(8:00 - 12:00)') })).resort.hoursDay).toEqual({ from: '08:00', to: '12:00' });
  });
  it('výpadek úvodní stránky nevadí, výpadek stavu vrátí známý seznam', async () => {
    const a = await load(NOON, { h: 503 }); expect(a.sources[0]!.ok).toBe(true); expect(states(a.resort.lifts)).toEqual(LIFTS); clearCache();
    const b = await load(NOON, { w: 503, h: 503 }); expect(b.resort).toMatchObject({ hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: null, message: null, plan: [], pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(b.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: expect.stringContaining('503') });
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/bukova-hora/sit.json', 'utf8')) as Network;
  it('sjezdovky a lanovky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string }[]) => a.map(({ id, code }) => `${id} ${code}`).sort(); expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts));
    expect(n.pistes.map((p) => [p.id, p.name, p.difficulty])).toEqual(CATALOG.pistes.map((p) => [p.id, p.name, p.difficulty]));
  });
  it('kamery jsou jen odkazy', () => { for (const c of bukovaHora.cameras) expect(c).toMatchObject({ allowed: false, snapshot: null, pageUrl: 'https://www.skibukovka.cz/cz/novinky/kamery' }); for (const c of n.cameras) expect(bukovaHora.cameras.map((x) => x.id)).toContain(c.id); });
  it('popis se vejde do vyhledávače', () => expect(nastaveni.description.length).toBeLessThanOrEqual(160));
});
