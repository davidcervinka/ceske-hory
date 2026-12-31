import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, applies, dolniMorava, eveningOn, evenings, hoursOn, liftStates, message, parseCell, parseLiftProse, parsePage } from '../../lib/strediska/dolni-morava.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network } from '../../src/shared/types.ts';
const H = readFileSync(new URL('./fixtures/dolni-morava/provozni-doby.html', import.meta.url), 'utf8');
const T = Date.parse('2026-12-30T11:00:00+01:00'), D = '2026-12-30', page = parsePage(H);
const swap = (a: string | RegExp, b: string) => { const x = H.replace(a, b); if (x === H) throw new Error(`v ukázce není ${String(a)}`); return x; };
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null = true) => a.filter((x) => x.open === open).map((x) => x.code).join(' ');
/** věty → stav vleků pro daný den, jako „A:1 B:0 C:?“ */
const said = (line: string, date = D) => [...parseLiftProse([line], date).said].map(([id, v]) => `${id.slice(5)}${v ? '+' : '-'}`).sort().join(' ');
const lifts = (html: string, date = D) => { const x = parsePage(html); return liftStates(parseLiftProse(x.lines, date).said, x.pistes, x.report.lifts).map((l) => `${l.code}${l.open === null ? '?' : l.open ? '+' : '-'}`).join(' '); };
const ALL = 'Přepravu zajišťují sedačkové lanovky Sněžník a Slon a vleky Slamník, Kamila a Ondráš', SLAMNIK = '(30. 12. vlek Slamník z důvodu namrzlého lana mimo provoz)';

describe('tabulka sjezdovek', () => {
  it('stav, délka, obtížnost a osvětlení', () => {
    expect(page.pistes).toHaveLength(11); expect(codes(page.pistes)).toBe('1 1a 2a 3 5a 5b 5c 6'); expect(codes(page.pistes, false)).toBe('1b 2 4');
    expect(page.pistes[1]).toEqual({ id: 'sjezdovka:1a', code: '1a', name: 'Velký Slon', difficulty: 'cervena', lengthM: 1200, lit: false, open: true, area: 'U Slona' });
    expect(page.pistes.filter((x) => x.lit).map((x) => x.code)).toEqual(['2a']);
    expect(page.fun).toEqual(['Snow cross trail', 'Snowpark']);
  });
  it('smíšená obtížnost má barvu těžší části', () => {
    expect(Object.fromEntries(page.pistes.map((x) => [x.code, x.difficulty]))).toMatchObject({ '1': 'modra', '1a': 'cervena', '2': 'cerna', '3': 'cervena' });
    expect(() => parsePage(swap('class="diff diff--1" title="lehká"', 'class="diff" title="extrémní"').replace('1 - Ondráš', '9 - Nová'))).toThrow(/neznámá obtížnost/);
  });
  it('ikona a slovo musí říkat totéž, jinak nevíme', () => {
    const first = (html: string) => parsePage(html).pistes[0]!.open, icon = 'status--2" title="Otevřena"';
    expect(first(swap(icon, 'status--3" title="Otevřena"'))).toBeNull(); expect(first(swap(icon, 'status--2" title="Zavřena"'))).toBeNull();
    expect(first(swap(icon, 'status--5" title="Připravuje se"'))).toBeNull(); expect(first(swap(icon, 'status--3" title="Zavřena"'))).toBe(false);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/jen 0 sjezdovek/);
    expect(() => parsePage(swap('<td>600</td>', ''))).toThrow(/jiné sloupce/);
    expect(() => parsePage(swap('class="status status--2"', 'class="stav"'))).toThrow(/chybí stav/);
    expect(() => parsePage(swap('1 - Ondráš', 'Ondráš'))).toThrow(/nečitelný název/);
  });
  it('známý seznam odpovídá tabulce i mapě', () => {
    expect(page.pistes.map((x) => ({ ...x, open: null }))).toEqual(CATALOG.pistes);
    const net = JSON.parse(readFileSync(new URL('../../public/data/dolni-morava/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
    const cams = new Set(dolniMorava.cameras.map((c) => c.id)); expect(net.cameras.length).toBeGreaterThan(0); expect(net.cameras.every((c) => cams.has(c.id))).toBe(true);
  });
});

describe('které vleky jezdí', () => {
  it('výjimka s datem platí jen ten den', () => {
    const line = `${ALL} ${SLAMNIK}`;
    expect(said(line, '2026-12-30')).toBe('a+ b+ c+ d+ e-'); expect(said(line, '2026-12-31')).toBe('a+ b+ c+ d+ e+'); expect(said(line, '2026-12-29')).toBe('a+ b+ c+ d+ e+');
    expect(parseLiftProse([line], D).notes).toEqual(['30. 12. vlek Slamník z důvodu namrzlého lana mimo provoz']); expect(parseLiftProse([line], '2026-12-31').notes).toEqual([]);
  });
  it('data v různých zápisech i přes Nový rok', () => {
    const on = (s: string) => ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map((d) => { const x = applies(s, d); return x === null ? '?' : x ? '1' : '0'; }).join('');
    expect(on('vlek stojí')).toBe('11111'); expect(on('30. a 31. 12.')).toBe('11000'); expect(on('30. 12. - 2. 1.')).toBe('11110'); expect(on('30.-31.12.2026')).toBe('11000');
    expect(on('do 1. 1. 2027')).toBe('11100'); expect(on('od 1. 1.')).toBe('00111'); expect(on('zítra')).toBe('?????'); expect(on('v sobotu')).toBe('?????');
  });
  it('jméno sjezdovky není jméno vleku', () => {
    expect(said('V provozu jsou sjezdovky Slamník, Vyhlídková 1, 2 a 3, Sněžník B, Kamila, Velký Slon a Ondráš')).toBe('');
    expect(said('V provozu je lanovka Sněžník, sjezdovka Kamila a vlek Ondráš')).toBe('b+ c+');
    expect(said('Od lanovky Sněžník dojdete na Stezku v oblacích')).toBe('');
  });
  it('čemu nerozumí, to neuvádí', () => {
    expect(said('Vlek Kamila jezdí jen odpoledne')).toBe(''); expect(said('V provozu je lanovka Sněžník od 10:00')).toBe(''); expect(said('Lanovka U Slona pojede podle počasí')).toBe('');
    expect(said('V provozu je lanovka Sněžník, vlek Ondráš je mimo provoz')).toBe('');   // jedna věta, dvě tvrzení
    expect([...parseLiftProse(['V provozu je vlek Kamila', 'Vlek Kamila je mimo provoz'], D).said]).toEqual([]);
    expect(said('Lanovka Sněžník je mimo provoz')).toBe('b-'); expect(said('Všechny lanovky a vleky jsou mimo provoz')).toBe('a- b- c- d- e-');
    expect(said(`${ALL}, celodenně 8:30 - 16:00`)).toBe('a+ b+ c+ d+ e+');
  });
  it('dětské vleky doplní počet, když zbývá jediná možnost', () => {
    expect(lifts(H)).toBe('A+ B+ C+ D+ E- F+ G+ H+');
    expect(lifts(swap('7 v&nbsp;provozu', '4 v&nbsp;provozu'))).toBe('A+ B+ C+ D+ E- F- G- H-');
    expect(lifts(swap('7 v&nbsp;provozu', '6 v&nbsp;provozu'))).toBe('A+ B+ C+ D+ E- F? G? H?');
  });
  it('když počet nebo tabulka větě odporují, radši nic', () => {
    expect(lifts(swap('7 v&nbsp;provozu', '2 v&nbsp;provozu'))).toBe('A? B? C? D? E- F? G? H?');
    expect(lifts(swap('7 v&nbsp;provozu', '8 v&nbsp;provozu'))).toBe('A+ B+ C+ D+ E? F+ G+ H+');
    expect(lifts(swap('7 v&nbsp;provozu', '0 v&nbsp;provozu'))).toBe('A- B- C- D- E- F- G- H-');
    expect(lifts(swap('<span class="thin">8</span>', '<span class="thin">9</span>'))).toBe('A+ B+ C+ D+ E- F? G? H?');
    // den po výjimce píše věta, že Slamník jede, ale jeho sjezdovka je v tabulce zavřená
    expect(lifts(H, '2026-12-31')).toBe('A+ B+ C+ D+ E? F? G? H?');
    expect(lifts(swap(/<p>Přepravu zajišťují[\s\S]*?<\/p>/, '<p>Těšíme se na vás.</p>'))).toBe('A? B? C? D? E? F? G? H?');
  });
});

describe('provozní doba', () => {
  it('večer podle rozpisu a dne v týdnu', () => {
    const e = (d: string) => eveningOn(page, d)?.to ?? null;
    expect(['2026-12-25', '2026-12-31', '2027-01-02', '2027-01-04', '2027-01-06', '2027-02-01', '2027-02-02'].map(e)).toEqual([null, '21:00', '21:00', null, '21:00', '21:00', null]);
    expect(hoursOn(page.table, 'day', D)).toEqual({ from: '08:30', to: '16:00' });
    expect(hoursOn(page.table, 'day', '2027-04-10')).toBeNull(); expect(hoursOn(page.table, 'evening', '2027-12-30')).toBeNull();   // mimo tabulku a jiná sezona
    expect(eveningOn(parsePage(swap('užijete <strong>denně', 'bude 30. 12. mimo provoz <strong>denně')), D)).toBeNull();
  });
  it('večery na dva týdny dopředu: po 2. lednu jen středa, pátek a sobota, od února i pondělí', () => {
    const E = { from: '18:00', to: '21:00' }, days = (x: typeof page, d: string) => evenings(x, d)?.days.map((y) => y.slice(5)).join(' ');
    expect(evenings(page, '2026-12-31')).toEqual({ hours: E, usual: null, days: ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-06', '2027-01-08', '2027-01-09', '2027-01-13'] }); expect(days(page, '2027-01-31')).toBe('02-01 02-03 02-05 02-06 02-08 02-10 02-12 02-13');
    expect(evenings(page, '2027-04-10')).toBeNull();   // mimo tabulku
    const off = (s: string) => days(parsePage(swap(/<p><strong>Večerní lyžování[\s\S]*?<\/p>/, `<p>${s}</p>`)), '2026-12-31'); expect(off('Dnes večerní lyžování nebude.')).toBe('01-01 01-02 01-06 01-08 01-09 01-13'); expect(off('1. 1. 2027 večerní lyžování nebude.')).toBe('12-31 01-02 01-06 01-08 01-09 01-13');
  });
  it('dnešní delší večer neplatí pro ostatní dny a další různé hodiny neslíbí', () => {
    const x = { ...page, table: { ...page.table!, evening: page.table!.evening.map((c, i) => (i === 0 ? parseCell('26. - 30. 12. 18:00 - 21:00 ----- 31. 12. 18:00 - 23:00') : i === 1 ? parseCell('1. - 2. 1. 18:00 - 21:00 ----- ST, PÁ, SO 18:00 - 20:00') : c)) } };
    expect(evenings(x, '2026-12-31')).toEqual({ hours: { from: '18:00', to: '23:00' }, usual: { from: '18:00', to: '21:00' }, days: ['2026-12-31', '2027-01-01', '2027-01-02'] });
  });
  it('buňce, které nerozumí celé, nevěří', () => {
    expect(parseCell('denně 8:30 - 16:00')).toEqual([{ from: null, to: null, days: null, hours: { from: '08:30', to: '16:00' } }]);
    expect(parseCell('PÁ - NE 9:00 - 15:00')?.[0]?.days).toEqual([0, 5, 6]); expect(parseCell('31. 12. MIMO PROVOZ')?.[0]?.hours).toBeNull();
    expect(parseCell('dle počasí 18:00 - 21:00')).toBeNull(); expect(parseCell('18:00 - 21:00 po dohodě')).toBeNull(); expect(parseCell('-----')).toBeNull();
  });
  it('zpráva z čísel a dnešní výjimky, bez reklamních vět', () => {
    const m = message(page, parseLiftProse(page.lines, D).notes)!; expect(m).toContain('Areál hlásí 60 až 120 cm sněhu (technický) a otevřených 7,5 z 10 km tratí.'); expect(m).toContain('„vlek Slamník z důvodu namrzlého lana mimo provoz“'); expect(m).not.toMatch(/Lyžujeme|30\. 12\./);
  });
});

describe('načtení', () => {
  const serve = (b: string | number) => vi.stubGlobal('fetch', vi.fn(async () => (typeof b === 'number' ? new Response('', { status: b }) : new Response(b))));
  beforeEach(() => clearCache()); afterEach(() => { vi.unstubAllGlobals(); });
  it('jedna stránka, stav, hodiny a zdroj', async () => {
    serve(H); const r = await dolniMorava.load(T); expect(fetch).toHaveBeenCalledTimes(1);
    expect(codes(r.resort.pistes)).toBe('1 1a 2a 3 5a 5b 5c 6'); expect(codes(r.resort.lifts)).toBe('A B C D F G H'); expect(codes(r.resort.lifts, false)).toBe('E');
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, plan: [], seasonEnd: null });
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]);
  });
  it('v neděli 3. ledna už večer nesvítí a večerní hodiny jsou z nejbližšího večera', async () => {
    serve(H); const now = pragueTime('2026-12-31', 11.5), { resort, sources } = await dolniMorava.load(now), s = { generatedAt: now, resort, serlich: null, stations: [], sources };
    const phase = (d: string) => operationAt(pragueTime(d, 19.25), now, s).phase; expect(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06'].map(phase)).toEqual(['vecer', 'vecer', 'vecer', 'po', 'po', 'po', 'vecer']);
    clearCache(); const r = await dolniMorava.load(pragueTime('2027-01-03', 11)); expect(r.resort).toMatchObject({ hoursEvening: { from: '18:00', to: '21:00' }, eveningDays: ['2027-01-06', '2027-01-08', '2027-01-09', '2027-01-13', '2027-01-15', '2027-01-16'] });
  });
  it('když web areálu neodpovídá nebo se změnil, je stav neznámý', async () => {
    for (const b of [503, '<html></html>']) {
      clearCache(); serve(b); const r = await dolniMorava.load(T);
      expect(r.sources[0]).toMatchObject({ ok: false }); expect(r.sources[0]!.error).toBeTruthy(); expect(r.resort.pistes).toHaveLength(11); expect(r.resort.lifts).toHaveLength(8);
      expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort.message).toBeNull(); expect(r.resort.hoursEvening).toBeNull();
    }
  });
  it('loňskou sezonu nevydává za letošek', async () => {
    serve(H); const r = await dolniMorava.load(Date.parse('2027-11-20T11:00:00+01:00'));
    expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('2026/2027') }); expect([...r.resort.pistes, ...r.resort.lifts].every((x) => x.open === null)).toBe(true); expect(r.resort.message).toBeNull();
  });
  it('kamery jsou jen odkazy na stránku areálu', () => {
    expect(dolniMorava.cameras).toHaveLength(10); expect(dolniMorava.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl === 'https://www.dolnimorava.cz/web-kamery')).toBe(true);
  });
});
