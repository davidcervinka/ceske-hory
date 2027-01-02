/**
 * Harrachov, Čertova hora (skiareal.com). Web areálu je WordPress bez strojových dat: stav je jen obrázek, barva a slovo a každá trať a lanovka ho má na stránce vícekrát,
 * v rámečku „info“ a u svého popisu, pokaždé z jiné šablony. Proto bereme jen to, na čem se všechny kopie shodnou; rozpor nebo neznámé slovo = nevíme.
 * Stav platí pro celý den, OTEVŘENA svítí i hodiny po zavření; jestli se jezdí právě teď, rozhoduje provozní doba.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still, tube } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const HARRACHOV = 'https://skiareal.com', SJEZDOVKY = `${HARRACHOV}/sjezdovky/`, LANOVKY = `${HARRACHOV}/lanovky-a-vleky/`;
/** Teploměry areálu s časem měření. Areál je ukazuje v interaktivní mapě na své úvodní stránce; ta sama má jen teplotu bez času. */
export const TEPLOMERY = 'https://sah.x3w.cz/mapy/teploty/new';
/** provozní doba lanovek, jak ji areál uváděl 30. 12. 2026; použije se, jen když ji stránka zrovna nedá */
const MIN = 60_000, HOUR = 60 * MIN, HOURS: Hours = { from: '08:00', to: '16:00' };

/* ---------- známý seznam ---------- */
/** Čísla a písmena jsou z mapy areálu, délky a kapacity z jeho webu. Zákoutí na mapě značku nemá, Z je naše zkratka. */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, area: string, lit = false): PisteInfo => ({ id: `sjezdovka:${code.toLowerCase()}`, code, name, difficulty, lengthM, lit, open: null, area });
const l = (code: string, name: string, lengthM: number | null, perHour: number | null, seats: number | null, area: string, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit ? { lit } : {}) });
const RYZOVISTE = 'Rýžoviště', CENTRUM = 'Centrum', VEDLE = 'Amálka a Zákoutí';
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Červená I', 'cervena', 1640, RYZOVISTE), p('2', 'Modrá', 'modra', 2200, RYZOVISTE), p('3', 'Černá', 'cerna', 1259, RYZOVISTE),
    p('4', 'Červená II', 'cervena', 1850, CENTRUM), p('5', 'Osvětlenka', 'modra', 400, CENTRUM, true),
    // večer se na Amálce taky lyžuje (skiareal-amalka.cz), proto lit; stav ale neznáme ve dne ani večer
    p('7', 'Amálka', 'cervena', 360, VEDLE, true), p('Z', 'Zákoutí', 'modra', 200, VEDLE),
  ],
  lifts: [
    l('A', 'Lanovka Delta', 1303, 1800, 4, CENTRUM), l('B', 'Lanovka Alfa', 900, 2150, 4, RYZOVISTE), l('C', 'Vlek Doplik', 400, 450, null, CENTRUM, true),
    l('H', 'Vlek Amálka', null, null, null, VEDLE, true), l('Z', 'Vlek Zákoutí', null, null, null, VEDLE),
  ],
};
/** jméno na webu bez „Sjezdovka“, „Lanová dráha“ a „Lyžařský vlek“ → naše id; own = má svůj stav v rámečku i u popisu */
interface Known { id: string; own: boolean }
const JMENA: { pistes: Record<string, Known>; lifts: Record<string, Known> } = {
  pistes: { 'červená i': { id: 'sjezdovka:1', own: true }, 'modrá': { id: 'sjezdovka:2', own: true }, 'černá': { id: 'sjezdovka:3', own: true }, 'červená ii': { id: 'sjezdovka:4', own: true }, 'osvětlenka': { id: 'sjezdovka:5', own: true }, 'amálka': { id: 'sjezdovka:7', own: false }, 'zákoutí': { id: 'sjezdovka:z', own: false } },
  lifts: { delta: { id: 'vlek:a', own: true }, alfa: { id: 'vlek:b', own: true }, doplik: { id: 'vlek:c', own: true }, 'amálka': { id: 'vlek:h', own: false }, 'zákoutí': { id: 'vlek:z', own: false } },
};
/** která lanovka na trať vozí, kvůli provozní době */
const VOZI: Record<string, string> = { 'sjezdovka:1': 'vlek:b', 'sjezdovka:2': 'vlek:b', 'sjezdovka:3': 'vlek:b', 'sjezdovka:4': 'vlek:a', 'sjezdovka:5': 'vlek:c' };

/* ---------- stav ---------- */
const look = <T>(map: Record<string, T>, key: string): T | null => (Object.hasOwn(map, key) ? map[key]! : null);
/** Zavřenou lanovku jsme na webu ještě neviděli; MIMO PROVOZ je odhad, který projde, jen když souhlasí i obrázek a barva. */
const SLOVA: Record<string, boolean> = { 'OTEVŘENA': true, 'V PROVOZU': true, 'UZAVŘENA': false, 'MIMO PROVOZ': false };
const BARVY: Record<string, boolean> = { '#4cd964': true, red: false };
const OBRAZKY: Record<string, boolean> = { 'open-e1728544268852.png': true, 'close.png': false };
/** obrázek, barva a slovo musí říkat totéž, jinak nevíme */
export function parseState(img: string, color: string, word: string): boolean | null {
  const a = look(OBRAZKY, img.split('/').at(-1)!), b = look(BARVY, color.trim().toLowerCase()), c = look(SLOVA, text(word).toUpperCase());
  return a === b && b === c ? a : null;
}
const agree = (all: (boolean | null)[]): boolean | null => (all.length > 0 && all.every((x) => x === all[0]) ? all[0]! : null);
/** „8:00 - 16:00“ i „16:00 : 20:00“. Večerní stránka má místo neznámých hodin 00:00 – 00:00, to provozní doba není. */
export function parseSpan(s: string | undefined): Hours | null {
  const m = text(s ?? '').match(/^(\d{1,2})[:.]([0-5]\d)\s*[-–:]\s*(\d{1,2})[:.]([0-5]\d)$/); if (!m) return null;
  const from = `${m[1]!.padStart(2, '0')}:${m[2]}`, to = `${m[3]!.padStart(2, '0')}:${m[4]}`;
  return from < to && to <= '24:00' ? { from, to } : null;
}

/* ---------- stránky Sjezdovky a Lanovky a vleky ---------- */
const IMG = String.raw`<img\s[^>]*?src=['"]([^'"]*)['"][^>]*>`, SPAN = String.raw`<span style=['"]color:([^;'"]*);?['"]>([^<]*)<\/span>`;
/** rámeček začíná odstavcem „obrázek + jméno“, popis nadpisem h3; úsek sahá k dalšímu takovému začátku, aby se nikdy nepřečetl stav souseda */
const START = new RegExp(String.raw`<p[^>]*>\s*${IMG}\s*([^<>]*[^<>\s])\s*<\/p>|<h3 class="sc_item_title[^>]*>([^<]*)<\/h3>`, 'g');
const V_RAMECKU = new RegExp(String.raw`<div class="wpb_text_column[^"]* status"\s*>\s*<div class="wpb_wrapper">\s*<p[^>]*>\s*${SPAN}\s*<\/p>`);
const U_POPISU = new RegExp(String.raw`<div class="col-container">\s*<div[^>]*>\s*<p[^>]*>\s*<strong>\s*${IMG}\s*${SPAN}`);
const VECER_U_POPISU = new RegExp(String.raw`Večerní lyžování:\s*${IMG}\s*<strong>\s*${SPAN}([^<]*)<\/strong>`);
interface Copy { info: boolean; name: string; open: boolean | null; /** má u sebe čitelný stav, i kdyby mu nebylo rozumět */ state: boolean; part: string }
function copies(raw: string): Copy[] {
  const html = raw.replace(/<!--[\s\S]*?-->/g, ''), all = [...html.matchAll(START)];
  return all.flatMap((m, i): Copy[] => {
    const part = html.slice(m.index + m[0].length, all[i + 1]?.index), info = m[3] === undefined;
    const name = text(info ? m[2]! : m[3]!).replace(/^(sjezdovka|lanová dráha|lyžařský vlek)\s+/i, '').replace(/\.$/, '').toLowerCase();
    const s = part.match(info ? V_RAMECKU : U_POPISU);
    // obrázek s popiskem nebo nadpis, u kterého žádný stav není, k tratím nepatří
    if (!name || (info && !s && look(OBRAZKY, m[1]!.split('/').at(-1)!) === null)) return [];
    return [{ info, name, part, state: !!s, open: !s ? null : info ? parseState(m[1]!, s[1]!, s[2]!) : parseState(s[1]!, s[2]!, s[3]!) }];
  });
}
const VECER = 'večerní lyžování';
/** id → stav. Amálku a Zákoutí provozuje někdo jiný a web areálu u nich má jediný stav bez rámečku; nevíme, že ho někdo mění, proto zůstává neznámý. */
function states(all: Copy[], names: Record<string, Known>, what: string): Map<string, boolean | null> {
  const strange = all.find((c) => c.state && c.name !== VECER && !look(names, c.name));
  if (strange) throw new Error(`skiareal.com: neznámé jméno „${strange.name}“ (${what})`);
  const own = Object.entries(names).filter(([, k]) => k.own), out = new Map<string, boolean | null>(Object.values(names).map((k) => [k.id, null]));
  for (const [name, { id }] of own) {
    const mine = all.filter((c) => c.name === name);
    if (!mine.some((c) => c.info) || !mine.some((c) => !c.info)) throw new Error(`skiareal.com: ${what} vypadá jinak, u „${name}“ chybí stav v rámečku nebo u popisu`);
    out.set(id, agree(mine.map((c) => c.open)));
  }
  // jedna nejasná trať je výjimka, většina znamená jinou stránku
  if (own.filter(([, k]) => out.get(k.id) === null).length * 2 > own.length) throw new Error(`skiareal.com: ${what}, stavu nerozumíme`);
  return out;
}
export const parsePistes = (html: string): Map<string, boolean | null> => states(copies(html), JMENA.pistes, 'stránka se sjezdovkami');

/** running null = areál o dnešním večeru nic jednoznačného neříká */
export interface Evening { running: boolean | null; hours: Hours | null }
export interface Lifts { open: Map<string, boolean | null>; hours: Map<string, Hours>; evening: Evening }
export function parseLifts(html: string): Lifts {
  const all = copies(html), open = states(all, JMENA.lifts, 'stránka s lanovkami'), hours = new Map<string, Hours>();
  for (const c of all) { const k = look(JMENA.lifts, c.name), h = !c.info && k?.own ? parseSpan(c.part.match(/Provozní doba:\s*<strong>([^<]*)<\/strong>/)?.[1]) : null; if (h) hours.set(k!.id, h); }
  // večer: rámeček „Večerní lyžování“ a řádek u vleku Doplik, který ho zajišťuje, musí souhlasit ve stavu i v hodinách
  const box = all.filter((c) => c.name === VECER), d = all.find((c) => !c.info && c.name === 'doplik')?.part.match(VECER_U_POPISU);
  const running = agree([...(box.length ? box.map((c) => c.open) : [null]), d ? parseState(d[1]!, d[2]!, d[3]!) : null]);
  const spans = [...box.map((c) => parseSpan(c.part.match(/<p[^>]*>(\s*\d{1,2}:\d\d[^<]*)<\/p>/)?.[1])), parseSpan(d?.[4])], h = spans[0] ?? null;
  const same = h !== null && spans.every((x) => x?.from === h.from && x.to === h.to);
  return { open, hours, evening: running !== true ? { running, hours: null } : same ? { running, hours: h } : { running: null, hours: null } };
}

/* ---------- úvodní stránka: zpráva a sníh ---------- */
const DIAKRITIKA: Record<string, string> = { acute: '\u0301', caron: '\u030C', ring: '\u030A', uml: '\u0308' };
/** zprávu vkládá editor s pojmenovanými znaky (&aacute;, &scaron;) */
const letters = (s: string): string => s.replace(/&([a-z])(acute|caron|ring|uml);/gi, (_, a: string, d: string) => (a + DIAKRITIKA[d.toLowerCase()]!).normalize('NFC'));
/** provozní dobu, vlek Doplik a večerní lyžování ukazujeme jinde na stránce, pozdrav není zpráva */
const VEDLEJSI = /^(provozní doba|lyžařský vlek doplik v provozu|večerní lyžování do|těšíme se)/i;
export interface Home { news: string[]; snow: string | null; fresh: number | null; type: string | null; pause: { from: string; to: string } | null }
/** Zpráva je celá vložená stránka s vlastní hlavičkou, text začíná až za jejím <body>. */
export function parseHome(raw: string): Home {
  const box = raw.match(/<div class="title">Aktuální informace<\/div>[\s\S]{0,2000}?<body>([\s\S]*?)<\/body>/)?.[1], cond = raw.match(/<div class="title">Aktuální podmínky<\/div>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/)?.[1];
  if (box === undefined || cond === undefined) throw new Error('skiareal.com: na úvodní stránce chybí aktuální informace nebo podmínky');
  const f = (label: string) => text(cond.match(new RegExp(`${label}\\s*<strong>([^<]*)</strong>`))?.[1] ?? '');
  const snow = f('Výška sněhu na sjezdovkách').match(/^(\d{1,3})(?:\s*[–-]\s*(\d{1,3}))? cm$/), fresh = f('Nový sníh').match(/^(\d{1,3}) cm$/)?.[1], type = f('Typ sněhu').toLowerCase();
  const news = [...box.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(letters(m[1]!))).filter((x) => x && !VEDLEJSI.test(x));
  const pause = text(raw.match(/<strong>(V \d\d:\d\d - \d\d:\d\d může být přestávka v provozu LV-Doplik[^<]*)<\/strong>/)?.[1] ?? '').match(/(\d\d:\d\d) - (\d\d:\d\d)/);
  return { news, snow: snow && Number(snow[1]) > 0 ? (snow[2] ? `${snow[1]}–${snow[2]}` : snow[1]!) : null, fresh: fresh ? Number(fresh) : null, type: /^\p{L}[\p{L} ]{2,29}$/u.test(type) ? type : null, pause: pause && { from: pause[1]!, to: pause[2]! } };
}
const hour = (s: string) => s.replace(/^0/, '').replace(':', '.');
/** zpráva areálu v uvozovkách, pak naše věty z údajů, které nejdou ukázat u jednotlivých tratí */
export function message(h: Home | null, evening: Evening | null): string | null {
  const said = shorten((h?.news ?? []).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' '))?.replace(/["„“”]/g, '');
  return [
    said && `„${said}“`,
    h?.snow && `Na sjezdovkách areál uvádí ${h.snow} cm sněhu${h.type ? ` (${h.type})` : ''}${h.fresh ? `, z toho ${h.fresh} cm nového` : ''}.`,
    evening?.running && h?.pause && `Vlek Doplik může mít od ${hour(h.pause.from)} do ${hour(h.pause.to)} přestávku kvůli úpravě trati.`,
    evening?.running === null && 'Jestli se dnes lyžuje i večer, z webu areálu teď nepoznáme.',
  ].filter(Boolean).join(' ') || null;
}

/* ---------- teploměry ---------- */
export interface Sensor { at: number; temp: number }
/** stránka jednoho teploměru; popis musí sedět, aby se vrchol nespletl s údolím */
export function parseSensor(html: string, label: string): Sensor {
  const f = (k: string) => text(html.match(new RegExp(`<font class='${k}'>([^<]*)</font>`))?.[1] ?? ''), t = f('aktu').match(/^(-?\d{1,2}(?:\.\d+)?)\s*(?:&deg;|°)C$/)?.[1], d = f('datum').match(/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/);
  const when = d && pragueStamp(`${d[3]}${d[2]}${d[1]}`, `${d[4]}${d[5]}00`);
  if (f('popis') !== label || t === undefined || !when || Math.abs(Number(t)) > 45) throw new Error(`sah.x3w.cz: teploměr „${label}“ nejde přečíst`);
  return { at: when, temp: Number(t) };
}
/** Horní teploměr stojí na vrcholu u stanice Delty; dolní u její spodní stanice nastoupí, jen když mlčí ČHMÚ. Výšky z terénu ČÚZK. Starší než tři hodiny neukazujeme. */
export function toStations(top: Sensor | null, low: Sensor | null, now: number): StationReading[] {
  const one = (id: 'stred' | 'dole', name: string, elevation: number, s: Sensor | null): StationReading[] => (s && now - s.at < 3 * HOUR && s.at - now < 10 * MIN ? [{ id, name, elevation, owner: 'areal', at: s.at, temp: s.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }] : []);
  return [...one('stred', 'Čertova hora', 1022, top), ...one('dole', 'Lanovka Delta', 666, low)];
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const page = <T>(key: string, ttl: number, url: string, parse: (html: string) => T) => attempt(cached(`harrachov:${key}`, ttl, async () => parse(await getText(url))));
  const [pistes, lifts, home, top, low] = await Promise.all([
    page('sjezdovky', 5 * MIN, SJEZDOVKY, parsePistes), page('lanovky', 5 * MIN, LANOVKY, parseLifts), page('uvod', 30 * MIN, `${HARRACHOV}/`, parseHome),
    page('vrchol', 10 * MIN, `${TEPLOMERY}/deltavrh.php`, (h) => parseSensor(h, 'Vrchol ČH')), page('delta', 10 * MIN, `${TEPLOMERY}/delta.php`, (h) => parseSensor(h, 'LD Delta')),
  ]);
  // Stránka nemá čas aktualizace a cache při výpadku vrací i starší data: co jsme stáhli jiný den, o dnešku nic neříká.
  const today = <T>(t: typeof pistes | typeof lifts, v: T | null): T | null => { const f = at(t); return f !== null && (prague(f).date === prague(now).date || now - f < 30 * MIN) ? v : null; };
  const ps = today(pistes, val(pistes)), ls = today(lifts, val(lifts)), own = (id: string): Hours => ls?.hours.get(id) ?? HOURS;
  // hodiny areálu jsou od první do poslední lanovky; která jezdí jinak, má vlastní
  const main = ['vlek:a', 'vlek:b', 'vlek:c'].map(own), day: Hours = { from: main.map((h) => h.from).sort()[0]!, to: main.map((h) => h.to).sort().at(-1)! }, evening = ls?.evening ?? null;
  const at2 = <T extends PisteInfo | LiftInfo>(x: T, open: boolean | null): T => { const lift = VOZI[x.id] ?? x.id, h = ls?.hours.get(lift); return { ...x, open, ...(h && (h.from !== day.from || h.to !== day.to) ? { hours: { day: h, evening: x.lit ? evening?.hours ?? null : null } } : {}) }; };
  const error = [err(pistes), err(lifts)].filter(Boolean).join('; '), stamps = [at(pistes), at(lifts)].filter((x) => x !== null);
  // kdy areál stav naposledy změnil, web neříká, proto dataAt: null
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Sportovní areál Harrachov', url: SJEZDOVKY, ok: !error, fetchedAt: stamps.length ? Math.min(...stamps) : null, dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: evening?.hours ?? null, message: message(val(home), evening), summed: true,
      pistes: CATALOG.pistes.map((x) => at2(x, ps?.get(x.id) ?? null)), lifts: CATALOG.lifts.map((x) => at2(x, ls?.open.get(x.id) ?? null)),
      // plán po dnech ani konec sezony areál neuvádí
      plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(top), val(low), now),
  };
}

/** Kamery běží na YouTube a na serveru areálu; svolení ukazovat snímky nemáme, proto jen odkazy na stránku, kde je areál ukazuje. */
const RYZ = 'https://sah.x3w.cz/dl/kamera_img/', yt = (title: string) => tube(LANOVKY, new RegExp(`title="${title}[^"]*"[^>]*youtube\\.com/embed/([\\w-]{11})`, 'i'));
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: LANOVKY, snapshot: null, allowed: false, ...x });

export const harrachov: Areal = {
  load,
  orp: '5108',   // Tanvald
  stations: [
    // Nový Svět, 1 km severně od spodní stanice Delty a skoro stejně vysoko
    { id: 'dole', name: 'Harrachov', elevation: 675, wsi: '0-203-0-11606', rainWsi: '0-203-0-11606' },
    // 6 km východně a o sto metrů výš než Čertova hora; tam sníh nikdo neměří, proto z ní bereme jen výšku sněhu pro mapu
    { id: 'snih', name: 'Dvoračky', elevation: 1115, wsi: '0-203-0-10501021001', rainWsi: null },
  ],
  cameras: [cam('vrchol', 'Vrchol Čertovy hory', 'horní stanice lanovek', yt('Vrchol Čertovy hory')), cam('delta-dole', 'Lanovka v centru', 'spodní stanice Delty', yt('Lanovka v Centru')), cam('alfa-dole', 'Lanovka Rýžoviště', 'spodní stanice Alfy', still(`${RYZ}ld_alfa000.jpg`)), cam('alfa-nahore', 'Lanovka Rýžoviště, výstup', 'horní stanice Alfy', still(`${RYZ}vr-alfa000.jpg`)), cam('cervena-1', 'Sjezdovka Červená 1', 'u lanovky Rýžoviště', still(`${RYZ}cervena1-v000.jpg`)), cam('doplik', 'Vlek Doplik', 'Osvětlenka', yt('Lyžařský vlek Dop+lik'))],
};
