import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, HARRACHOV, harrachov, message, parseHome, parseLifts, parsePistes, parseSensor, parseSpan, parseState, toStations } from '../../lib/strediska/harrachov.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
import { harrachov as R } from '../../src/strediska/harrachov.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/harrachov/${n}.html`, import.meta.url), 'utf8');
const S = fx('sjezdovky'), L = fx('lanovky'), U = fx('uvod'), T = fx('teplomer');
const at = (hhmm: string, day = '2026-12-30') => Date.parse(`${day}T${hhmm}:00+01:00`), DAY = at('11:00');

/** přepíše stav jedné trati nebo vleku: v rámečcích (info), u popisu (detail), nebo všude; tak vypadá zavřená i na skutečné stránce */
type Look = [img: string, color: string, word: string];
const OFF: Look = ['close.png', 'red', 'UZAVŘENA'], ON: Look = ['open-e1728544268852.png', '#4cd964', 'OTEVŘENA'];
const esc = (s: string) => s.replace(/[.]/g, '\\.');
const info = (h: string, name: string, [img, color, word]: Look, g = 'g') => h.replace(new RegExp(`(<p[^>]*><img src='[^']*/)[^/']*('[^>]*>\\s*${esc(name)}</p>[\\s\\S]*?color:)[^;']*(;'>)[^<]*`, g), `$1${img}$2${color}$3${word}`);
const detail = (h: string, name: string, [img, color, word]: Look) => h.replace(new RegExp(`(<h3[^>]*>${esc(name.replace(/^o/, 'O'))}\\.?</h3>[\\s\\S]*?<img src='[^']*/)[^/']*('[^>]*> *<span style='color:)[^;']*(;'>)[^<]*`), `$1${img}$2${color}$3${word}`);
const turn = (h: string, name: string, x: Look) => detail(info(h, name, x), name.replace(/\.$/, ''), x);
const by = (m: Map<string, boolean | null>, v: boolean | null) => [...m].filter(([, x]) => x === v).map(([k]) => k.split(':')[1]);
const MAIN = ['Sjezdovka Modrá', 'Sjezdovka Červená I.', 'Sjezdovka Černá', 'Sjezdovka Červená II.', 'osvětlenka'], LIFTS = ['Lanová dráha Delta', 'Lanová dráha Alfa', 'Lyžařský vlek Doplik'];

describe('sjezdovky', () => {
  it('30. 12.: jede Modrá, Červená II a Osvětlenka, o Amálce a Zákoutí nic nevíme', () => {
    const m = parsePistes(S); expect([by(m, true), by(m, false), by(m, null)]).toEqual([['2', '4', '5'], ['1', '3'], ['7', 'z']]);
  });
  it('Amálka a Zákoutí jsou neznámé, i kdyby u nich stálo cokoliv', () => {
    for (const x of [ON, OFF]) expect(by(parsePistes(detail(detail(S, 'Sjezdovka Amálka', x), 'Sjezdovka Zákoutí', x)), null)).toEqual(['7', 'z']);
  });
  it('všechno otevřené a všechno zavřené', () => {
    const all = (x: Look) => parsePistes(MAIN.reduce((h, n) => turn(h, n, x), S));
    expect(by(all(ON), true)).toEqual(['1', '2', '3', '4', '5']); expect(by(all(OFF), false)).toEqual(['1', '2', '3', '4', '5']);
  });
  it('když se kopie stavu rozejdou, nevíme', () => {
    expect(parsePistes(info(S, 'Sjezdovka Modrá', OFF)).get('sjezdovka:2')).toBeNull();            // rámečky proti popisu
    expect(parsePistes(info(S, 'Sjezdovka Modrá', OFF, '')).get('sjezdovka:2')).toBeNull();          // jen první ze dvou rámečků
    expect(parsePistes(detail(S, 'Sjezdovka Modrá', OFF)).get('sjezdovka:2')).toBeNull();            // jen popis
    const m = parsePistes(detail(S, 'Sjezdovka Modrá', OFF)); expect(by(m, true)).toEqual(['4', '5']);  // ostatních se to netýká
  });
  it('obrázek, barva a slovo musí říkat totéž', () => {
    expect([parseState('/a/open-e1728544268852.png', '#4CD964', ' Otevřena '), parseState('/a/open-e1728544268852.png', '#4cd964', 'V PROVOZU'), parseState('close.png', 'red', 'UZAVŘENA'), parseState('close.png', 'red', 'MIMO PROVOZ')]).toEqual([true, true, false, false]);
    for (const x of [['open-e1728544268852.png', 'red', 'OTEVŘENA'], ['close.png', '#4cd964', 'UZAVŘENA'], ['close.png', 'red', 'OTEVŘENA'], ['pause.png', 'orange', 'PŘESTÁVKA'], ['close.png', 'red', 'constructor'], ['', '', '']] as Look[]) expect(parseState(...x)).toBeNull();
    expect(parsePistes(turn(S, 'Sjezdovka Modrá', ['open-e1728544268852.png', '#4cd964', 'ČÁSTEČNĚ'])).get('sjezdovka:2')).toBeNull();
  });
  it('při změně stránky spadne, nehlásí zavřeno ani otevřeno', () => {
    expect(() => parsePistes('<html>údržba</html>')).toThrow(/vypadá jinak/);
    expect(() => parsePistes(S.replaceAll('open-e1728544268852.png', 'on.png').replaceAll('close.png', 'off.png'))).toThrow(/nerozumíme/);
    expect(() => parsePistes(S.replaceAll('sc_item_title', 'nadpis'))).toThrow(/chybí stav/);
    expect(() => parsePistes(S.replaceAll('<h3 class="sc_item_title', '<h4 class="sc_item_title'))).toThrow(/chybí stav/);
    expect(() => parsePistes(S.replaceAll('Sjezdovka Černá', 'Sjezdovka Fialová'))).toThrow(/neznámé jméno „fialová“/);
    expect(() => parsePistes(L)).toThrow(/neznámé jméno/);
  });
  it('trať bez rámečku se stavem si nepůjčí stav od sousedky', () => {
    const cut = S.replace(/(Sjezdovka Červená I\.<\/p>\s*)<div class="wpb_text_column[^>]*status" >[\s\S]*?<\/div>\s*<\/div>/, '$1'); expect(cut).not.toBe(S);
    expect(parsePistes(cut).get('sjezdovka:1')).toBeNull();
  });
  it('obrázek s popiskem nebo nadpis bez stavu nevadí', () => {
    expect(by(parsePistes(`<p><img src='/a/skibus.png' width='30'/> Skibus</p><h3 class="sc_item_title x">Aktivity</h3>${S}`), true)).toEqual(['2', '4', '5']);
  });
});

describe('lanovky a večer', () => {
  it('30. 12.: Delta, Alfa i Doplik jedou, večer od 16 do 20', () => {
    const r = parseLifts(L); expect([by(r.open, true), by(r.open, false), by(r.open, null)]).toEqual([['a', 'b', 'c'], [], ['h', 'z']]);
    expect([...r.hours]).toEqual(['a', 'b', 'c'].map((x) => [`vlek:${x}`, { from: '08:00', to: '16:00' }]));
    expect(r.evening).toEqual({ running: true, hours: { from: '16:00', to: '20:00' } });
  });
  it('zavřená lanovka; slovo, které neznáme, není „zavřeno“', () => {
    expect(parseLifts(turn(L, 'Lanová dráha Alfa', ['close.png', 'red', 'MIMO PROVOZ'])).open.get('vlek:b')).toBe(false);
    expect(parseLifts(turn(L, 'Lanová dráha Alfa', ['close.png', 'red', 'VÍTR'])).open.get('vlek:b')).toBeNull();
    expect(() => parseLifts(LIFTS.reduce((h, n) => turn(h, n, ['close.png', 'red', 'VÍTR']), L))).toThrow(/nerozumíme/);
  });
  const row = (h: string, x: string, span: string) => h.replace(/(Večerní lyžování:\s*<img src='[^']*\/)[^/']*('[^>]*><strong> <span style='color:)[^;']*(;'>)[^<]*(<\/span>)[^<]*/, `$1${x === 'on' ? ON[0] : OFF[0]}$2${x === 'on' ? ON[1] : OFF[1]}$3${x === 'on' ? 'V PROVOZU' : 'UZAVŘENO'}$4 ${span}`);
  it('večer se nejezdí jen tehdy, když to říkají obě místa', () => {
    const off = turnEvening(L, OFF); expect(parseLifts(off).evening).toEqual({ running: null, hours: null });
    expect(parseLifts(row(off, 'off', '')).evening).toEqual({ running: null, hours: null });   // UZAVŘENO neznáme
    expect(parseLifts(row(off, 'off', '').replace('UZAVŘENO', 'UZAVŘENA')).evening).toEqual({ running: false, hours: null });
  });
  it('hodiny 00:00, různé hodiny nebo chybějící rámeček: o večeru nevíme', () => {
    expect(parseSpan('00:00 – 00:00')).toBeNull(); expect(parseSpan('00:00 : 00:00')).toBeNull(); expect(parseSpan('20:00 - 16:00')).toBeNull(); expect(parseSpan('od rána')).toBeNull();
    expect([parseSpan('8:00 - 16:00'), parseSpan(' 16:00 : 20:00')]).toEqual([{ from: '08:00', to: '16:00' }, { from: '16:00', to: '20:00' }]);
    for (const h of [L.replaceAll('16:00 : 20:00', '00:00 : 00:00'), row(L, 'on', '16:00 : 21:00'), L.replaceAll('> Večerní lyžování</p>', '>&nbsp;</p>')]) { expect(h).not.toBe(L); expect(parseLifts(h).evening).toEqual({ running: null, hours: null }); }
  });
});
const turnEvening = (h: string, x: Look) => info(h, 'Večerní lyžování', x);

describe('úvodní stránka', () => {
  const h = parseHome(U);
  it('zpráva bez opakovaných údajů, sníh a přestávka vleku', () => {
    expect(h).toEqual({
      news: ['Lyžujeme na Červené II do centra a na modré sjezdovce v Ryžovišti!', 'Lanové dráhy na Čertovu horu v provozu denně a pouze pro lyžaře', 'Skibus zdarma pro držitele Harrachovcard'],
      snow: '50–70', fresh: null, type: 'mokrý', pause: { from: '16:25', to: '16:50' },
    });
    expect(message(h, { running: true, hours: null })).toBe('„Lyžujeme na Červené II do centra a na modré sjezdovce v Ryžovišti! Lanové dráhy na Čertovu horu v provozu denně a pouze pro lyžaře. Skibus zdarma pro držitele Harrachovcard.“ Na sjezdovkách areál uvádí 50–70 cm sněhu (mokrý). Vlek Doplik může mít od 16.25 do 16.50 přestávku kvůli úpravě trati.');
  });
  it('nový sníh jen s číslem, nula a pomlčka nejsou výška', () => {
    const cond = (snow: string, fresh: string) => message({ ...parseHome(U.replace('50 &#8211; 70 cm', snow).replace('<strong> cm<', `<strong>${fresh} cm<`)), news: [] }, null);
    expect([cond('80 cm', '12'), cond('0 cm', ''), cond('-', '')]).toEqual(['Na sjezdovkách areál uvádí 80 cm sněhu (mokrý), z toho 12 cm nového.', null, null]);
  });
  it('o přestávce píšeme, jen když se večer jezdí; nejistý večer přiznáme', () => {
    expect(message(h, { running: false, hours: null })).not.toMatch(/Doplik/);
    expect(message(null, { running: null, hours: null })).toBe('Jestli se dnes lyžuje i večer, z webu areálu teď nepoznáme.'); expect(message(null, null)).toBeNull();
    expect(() => parseHome('<html></html>')).toThrow(/chybí/);
  });
});

describe('teploměry', () => {
  it('teplota s časem měření; jiný popis neprojde', () => {
    expect(parseSensor(T, 'Vrchol ČH')).toEqual({ at: at('23:18'), temp: -0.3 });
    expect(() => parseSensor(T, 'LD Delta')).toThrow(/nejde přečíst/); expect(() => parseSensor(T.replace('-0.3', '--'), 'Vrchol ČH')).toThrow(); expect(() => parseSensor(T.replace('30.12.2026', ''), 'Vrchol ČH')).toThrow();
  });
  it('starší než tři hodiny neukazujeme', () => {
    const s = parseSensor(T, 'Vrchol ČH');
    expect(toStations(s, s, at('23:30')).map((x) => [x.id, x.name, x.owner, x.temp, x.snowCm])).toEqual([['stred', 'Čertova hora', 'areal', -0.3, null], ['dole', 'Lanovka Delta', 'areal', -0.3, null]]);
    expect(toStations(s, null, at('03:00', '2026-12-31'))).toEqual([]); expect(toStations(s, null, at('20:00'))).toEqual([]);
  });
});

describe('známý seznam', () => {
  it('délky a kapacity sedí s webem areálu', () => {
    const page = (h: string, title: string, label: string) => { const m = h.match(new RegExp(`<h3[^>]*>${esc(title)}\\.?</h3>[\\s\\S]*?</div>\\n</div>\\n</div>`))![0].match(new RegExp(`${label}\\s*:?\\s*<strong>([\\d\\s]+)`)); return m ? Number(m[1]!.replace(/\s/g, '')) : null; };
    for (const x of CATALOG.pistes) expect([x.name, x.lengthM]).toEqual([x.name, page(S, x.name === 'Osvětlenka' ? x.name : `Sjezdovka ${x.name}`, 'Délka')]);
    for (const x of CATALOG.lifts) { const t = x.name.replace('Lanovka', 'Lanová dráha').replace('Vlek', 'Lyžařský vlek'); expect([x.name, x.lengthM, x.perHour]).toEqual([x.name, page(L, t, 'Délka'), page(L, t, 'Přepravní kapacita')]); }
  });
  it('mapa má tytéž sjezdovky a vleky', () => {
    const n = JSON.parse(readFileSync(new URL('../../public/data/harrachov/sit.json', import.meta.url), 'utf8')) as Network;
    expect(n.pistes.map((x) => [x.id, x.code, x.name, x.difficulty])).toEqual(CATALOG.pistes.map((x) => [x.id, x.code, x.name, x.difficulty]));
    expect(n.lifts.map((x) => [x.id, x.code, x.name])).toEqual(CATALOG.lifts.map((x) => [x.id, x.code, x.name]));
    expect(n.cameras.map((x) => x.id)).toEqual(harrachov.cameras.map((x) => x.id));
    expect(new Set(n.lamps.flatMap((x) => x.lights))).toEqual(new Set(['sjezdovka:5']));
  });
  it('kamery jsou jen odkazy', () => { for (const c of harrachov.cameras) { expect(c.allowed).toBe(false); expect(c.snapshot).toBeNull(); expect(c.pageUrl).toBe(`${HARRACHOV}/lanovky-a-vleky/`); } });
});

describe('načtení', () => {
  const asked: string[] = [];
  const serve = (over: Partial<Record<'S' | 'L' | 'U' | 'T', string | number>> = {}) => vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u); const x = u.includes('sjezdovky') ? (over.S ?? S) : u.includes('lanovky') ? (over.L ?? L) : u.includes('teploty') ? (over.T ?? (u.includes('deltavrh') ? T : T.replace('Vrchol ČH', 'LD Delta').replace('-0.3', '2.1'))) : (over.U ?? U);
    return typeof x === 'number' ? new Response('', { status: x }) : new Response(x);
  });
  const status = (d: Awaited<ReturnType<typeof harrachov.load>>, now: number) => ({ generatedAt: now, resort: d.resort, serlich: null, stations: d.stations ?? [], sources: d.sources }) as Status;
  beforeEach(() => { clearCache(); asked.length = 0; vi.useFakeTimers({ now: DAY, toFake: ['Date'] }); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('složí stav, večer a zdroj bez času aktualizace', async () => {
    serve(); const d = await harrachov.load(DAY);
    expect(asked).toHaveLength(5); expect(d.resort.hoursDay).toEqual({ from: '08:00', to: '16:00' }); expect(d.resort.hoursEvening).toEqual({ from: '16:00', to: '20:00' }); expect(d.resort.plan).toEqual([]);
    expect(d.sources).toEqual([{ id: 'areal', name: 'Sportovní areál Harrachov', url: `${HARRACHOV}/sjezdovky/`, ok: true, fetchedAt: DAY, dataAt: null }]);
    expect([...d.resort.pistes, ...d.resort.lifts].some((x) => x.hours)).toBe(false);
  });
  it('den, večer i po zavření: co je neznámé, není zavřené, a v noci netvrdíme, že se dnes nejezdilo', async () => {
    serve(); const s = status(await harrachov.load(DAY), DAY), op = (t: string) => operationAt(at(t), at(t), s), on = (t: string, v: boolean | undefined) => ['1', '2', '3', '4', '5', '7', 'z'].filter((x) => op(t).open[`sjezdovka:${x}`] === v);
    expect(['07:00', '11:00', '17:00', '21:00'].map((t) => op(t).phase)).toEqual(['pred', 'den', 'vecer', 'po']);
    expect([on('11:00', true), on('11:00', false), on('11:00', undefined)]).toEqual([['2', '4', '5'], ['1', '3'], ['7', 'z']]);
    // večer svítí jen Osvětlenka; na Amálce se večer taky lyžuje a její stav neznáme
    expect([on('17:00', true), on('17:00', undefined)]).toEqual([['5'], ['7']]); expect(op('17:00').open['vlek:c']).toBe(true); expect(op('17:00').open['vlek:a']).toBe(false); expect(op('17:00').open['vlek:h']).toBeUndefined();
  });
  it('lanovka s jinou provozní dobou ji má i na svých sjezdovkách', async () => {
    serve({ L: L.replace(/(Lanová dráha Alfa<\/h3>[\s\S]*?Provozní doba:\s*<strong>)8:00 - 16:00/, '$19:00 - 15:00') });
    const { resort } = await harrachov.load(DAY), own = { day: { from: '09:00', to: '15:00' }, evening: null };
    expect(resort.hoursDay).toEqual({ from: '08:00', to: '16:00' });
    expect([...resort.pistes, ...resort.lifts].filter((x) => x.hours).map((x) => [x.id, x.hours])).toEqual([['sjezdovka:1', own], ['sjezdovka:2', own], ['sjezdovka:3', own], ['vlek:b', own]]);
  });
  it('když web neodpoví, zůstane seznam bez stavu a zdroj hlásí chybu', async () => {
    serve({ S: 503, L: 503, U: 503, T: 503 }); const d = await harrachov.load(DAY);
    expect(d.resort.pistes).toEqual(CATALOG.pistes); expect(d.resort.lifts).toEqual(CATALOG.lifts); expect(d.sources[0]).toMatchObject({ ok: false, fetchedAt: null, error: 'skiareal.com vrátil 503; skiareal.com vrátil 503' });
    expect([d.resort.message, d.resort.hoursEvening, d.stations]).toEqual([null, null, []]);
  });
  it('jedna nečitelná stránka nestrhne druhou', async () => {
    serve({ S: S.replaceAll('OTEVŘENA', 'JEDE').replaceAll('UZAVŘENA', 'STOJÍ') }); const d = await harrachov.load(DAY);
    expect(d.resort.pistes.every((x) => x.open === null)).toBe(true); expect(d.resort.lifts.filter((x) => x.open)).toHaveLength(3); expect(d.sources[0]!.error).toMatch(/nerozumíme/);
  });
  it('stav stažený včera o dnešku nic neříká', async () => {
    serve(); await harrachov.load(DAY); serve({ S: 503, L: 503 }); const next = at('09:00', '2026-12-31'); vi.setSystemTime(next);
    const d = await harrachov.load(next); expect([...d.resort.pistes, ...d.resort.lifts].every((x) => x.open === null)).toBe(true); expect(d.resort.hoursEvening).toBeNull(); expect(d.sources[0]!.ok).toBe(false);
  });
});

it('nastavení střediska: texty a popis', () => {
  expect(R.description.length).toBeLessThanOrEqual(165); expect(harrachov.orp).toBe('5108'); expect(R.views.slice(0, 2).map((v) => v.id)).toEqual(['areal', 'celek']);
});
