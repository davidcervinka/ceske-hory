/**
 * Herlíkovice a Bubákov (herlikovice.cz). Jedna stránka má stav, délky i čas poslední úpravy; tabulky doplňuje panel s oznámením nahoře na webu.
 * Zavírací doba se do stavu nepromítá: i v deset večer svítí u vleků „v provozu“, takže stav platí pro celý den a hodiny k němu bereme z hlavičky.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text as plain } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const HERLIKOVICE = 'https://www.herlikovice.cz', STAV = `${HERLIKOVICE}/zima/lyze-a-snowboard/`, VECER = `${HERLIKOVICE}/zima/vecerni-lyzovani/`, MAPA = 'https://intmap.holidayinfo.cz/webmap.php?mapname=herlikovice';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** „aktualizováno“ je čas poslední úpravy údajů, sám se neobnovuje; starší než tři dny už o dnešku nic neříká */
const STALE = 3 * DAY;
const DEN: Hours = { from: '08:30', to: '16:00' };
/** web odděluje číslo a jednotku entitou, kterou společný převod nezná */
const text = (html: string) => plain(html.replace(/&thinsp;/g, ' '));

/* ---------- známý seznam ---------- */
const HERL = 'Herlíkovice', BUB = 'Bubákov';
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, area: string, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (code: string, name: string, lengthM: number, perHour: number, area: string, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/**
 * Kódy, názvy, délky a kapacity z tabulek areálu z 30. 12. 2026; stav z tohoto seznamu nikdy neplyne.
 * Osvětlená je podle stránky o večerním lyžování Pětistovka s vlekem C. Sloupec „Večerní lyžování“ v tabulce má „ne“ u všech sjezdovek, i u ní, proto se jím nedáme splést.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Rodinná', 'cervena', 1505, HERL), p('2', 'Sportovní', 'cerna', 1155, HERL), p('3', 'Akademická', 'cervena', 590, HERL), p('4', 'Pětistovka', 'cervena', 710, HERL, true), p('4a', 'Objezdová', 'modra', 450, HERL), p('5', 'Lyžařská cesta', 'modra', 1025, HERL),
    p('6', 'Panoramatická', 'modra', 1150, BUB), p('7', 'Bubákov', 'cervena', 1200, BUB), p('8', 'Školní', 'modra', 820, BUB), p('9', 'Dětská', 'modra', 1530, BUB),
  ],
  lifts: [
    l('A', 'Lanová dráha Herlíkovice – Žalý', 1440, 1650, HERL, 4), l('B', 'Lyžařský vlek Herlíkovice MAX', 675, 1200, HERL), l('C', 'Lyžařský vlek Herlíkovice 500', 750, 900, HERL, null, true),
    l('E', 'Lanová dráha Bubákov', 1150, 2200, BUB, 4), l('F', 'Lyžařský vlek Bubákov I.', 400, 500, BUB), l('H', 'Lyžařský vlek Bubákov 800', 800, 620, BUB), l('K', 'Kabinová lanová dráha Bubákov', 175, 430, BUB),
  ],
};

/* ---------- stav ---------- */
/** areál má i mezistupně („střední - těžká“); u nich platí ta těžší, ať si nikdo nenaběhne */
const BARVA: Record<string, Difficulty> = { lehká: 'modra', 'lehká - střední': 'cervena', střední: 'cervena', 'střední - těžká': 'cerna', těžká: 'cerna' };
/** u kabinky počet míst web neuvádí */
const MISTA: Record<string, number | null> = { čtyřsedačka: 4, dvousedačka: 2, šestisedačka: 6, kabinka: null, vlek: null, kotva: null, poma: null, 'pohyblivý pás': null };
const DNY = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];
const bad = (what: string) => new Error(`herlikovice.cz: ${what}`);
const has = <T>(map: Record<string, T>, word: string, what: string): T => { const w = word.toLowerCase().replace(/\s*[–-]\s*/g, ' - '); if (!Object.hasOwn(map, w)) throw bad(`neznámý údaj „${word}“ (${what})`); return map[w]!; };
const int = (cell: string, re: RegExp, what: string): number => { const m = text(cell).replace(/\s/g, '').match(re); if (!m) throw bad(`neznámý údaj „${text(cell)}“ (${what})`); return Number(m[1]); };
/**
 * Přepínač je barevná třída, u vleků a v hlavičce i slovo. Musí spolu souhlasit; co neznáme, je chyba, ne „zavřeno“.
 * „provoz pá-ne“ platí jen v uvedené dny. „závod“ znamená trať otevřenou, ale ne pro veřejnost, to radši necháme bez dat. weekday 0 = pondělí
 */
export function state(cls: string, word: string, weekday: number, what: string): boolean | null {
  const on = cls === 'on' ? true : cls === 'off' ? false : null, w = word.toLowerCase().trim(), days = w.match(/^provoz (po|út|st|čt|pá|so|ne) ?[-–] ?(po|út|st|čt|pá|so|ne)$/);
  if (on === null) throw bad(`neznámý přepínač „${cls}“ (${what})`);
  if (days) { const a = DNY.indexOf(days[1]!), b = DNY.indexOf(days[2]!); return on && (a <= b ? weekday >= a && weekday <= b : weekday >= a || weekday <= b); }
  if (w === 'závod') return null;
  if (w === '') return on;
  const says = /^(v provozu|otevřena|část\. (provoz|uzavřena))$/.test(w) ? true : /^(mimo provoz|zavřena)$/.test(w) ? false : null;
  if (says === null) throw bad(`neznámý stav „${word.trim()}“ (${what})`);
  if (says !== on) throw bad(`stav „${word.trim()}“ a barva nesouhlasí (${what})`);
  return on;
}
const SW = /<span class="switch(?: sm)? ?([^"]*)"(?: title="([^"]*)")?/;
function table(html: string, caption: string, cols: number, min: number): string[][] {
  const i = html.indexOf(`<caption>${caption}</caption>`); if (i < 0) throw bad(`chybí tabulka „${caption}“`);
  const rows = [...html.slice(i, html.indexOf('</table>', i)).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => c.length);
  if (rows.length < min) throw bad(`v tabulce „${caption}“ je jen ${rows.length} řádků`);
  if (rows.some((c) => c.length !== cols)) throw bad(`tabulka „${caption}“ má jiné sloupce`);
  return rows;
}
const cell = (html: string, weekday: number, what: string) => { const m = html.match(SW); if (!m) throw bad(`chybí přepínač (${what})`); return state(m[1]!.trim(), text(m[2] ?? ''), weekday, what); };

const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = String.raw`${T}\s*(?:[–-]|do|až)\s*${T}`;
const span = (m: ArrayLike<string>): Hours => ({ from: `${m[0]!.padStart(2, '0')}:${m[1]}`, to: `${m[2]!.padStart(2, '0')}:${m[3]}` });
export interface Page {
  updatedAt: number; hours: Hours | null;
  /** znění provozní doby, když mu nerozumíme */
  hoursNote: string | null;
  snowCm: number | null; newCm: number | null;
  /** věty z panelu s oznámením nahoře na webu */
  panel: string[];
  pistes: PisteInfo[]; lifts: LiftInfo[];
}
/** Věty po odstavcích. Tečka za číslem větu nekončí („v pátek 1.1. a v sobotu“). */
export const sentences = (html: string): string[] => html.split(/<\/(?:p|h\d|li|div)>|<br[^>]*>/).flatMap((x) => text(x).split(/(?<=(?:\p{L}{2}|\))[.!?]+)\s+(?=\p{Lu})/u)).map((x) => x.trim()).filter((x) => /\p{L}/u.test(x));

export function parsePage(html: string, weekday: number): Page {
  const u = text(html.match(/<p class="page-subtitle">([\s\S]*?)<\/p>/)?.[1] ?? '').match(/^aktualizováno: (\d{1,2})\. ?(\d{1,2})\. ?(\d{4}) ?\/ ?(\d{1,2}):(\d\d)$/), two = (s: string) => s.padStart(2, '0');
  const updatedAt = u && pragueStamp(`${u[3]}${two(u[2]!)}${two(u[1]!)}`, `${two(u[4]!)}${u[5]}00`); if (!updatedAt) throw bad('stav nemá čas aktualizace');
  const i = html.indexOf('<nav class="areal-statusbar">'), bar = i < 0 ? '' : html.slice(i, html.indexOf('</nav>', i)), first = bar.match(/<figure>([\s\S]*?)<\/figure>/)?.[1] ?? '', sw = first.match(SW);
  if (!sw) throw bad('v hlavičce chybí stav areálu');
  // „mimo provoz“ u celého areálu platí i pro vleky, které zůstaly v tabulce zapnuté
  const runs = state(sw[1]!.trim(), text(first.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? ''), weekday, 'celý areál'), all = <X extends { open: boolean | null }>(x: X): X => (runs === false ? { ...x, open: false } : x);
  const time = text(first.match(/<figcaption>([\s\S]*?)<\/figcaption>/)?.[1] ?? ''), h = time.match(new RegExp(`^${SPAN}$`)), snow = text(bar.match(/class="icon snowheight">([\s\S]*?)<\/a>/)?.[1] ?? '').match(/^(\d+)? ?cm ?\/ ?(\d+)? ?cm$/);
  const pistes = table(html, 'Sjezdovky', 7, 5).map((c): PisteInfo => {
    const code = text(c[1]!).toLowerCase(), id = `sjezdovka:${code}`, what = `sjezdovka ${code}`, known = CATALOG.pistes.find((x) => x.id === id);
    if (!/^\d{1,2}[a-z]?$/.test(code)) throw bad(`neznámý kód „${text(c[1]!)}“ (Sjezdovky)`);
    return all({ ...(known ?? { id, code, snowCm: null, snowType: null }), name: text(c[2]!).replace(/ - /g, ' – '), difficulty: has(BARVA, text(c[3]!), what), lengthM: int(c[6]!, /^(\d+)m$/, what), lit: has({ ano: true, ne: false }, text(c[5]!), what) || !!known?.lit, open: cell(c[0]!, weekday, what) });
  });
  const lifts = table(html, 'Lanovky a vleky', 6, 4).map((c): LiftInfo => {
    const code = text(c[1]!).toUpperCase(), id = `vlek:${code.toLowerCase()}`, what = `vlek ${code}`, known = CATALOG.lifts.find((x) => x.id === id);
    if (!/^[A-Z]\d?$/.test(code)) throw bad(`neznámý kód „${text(c[1]!)}“ (Lanovky a vleky)`);
    return all({ ...(known ?? { id, code }), name: text(c[2]!).replace(/ - /g, ' – '), lengthM: int(c[5]!, /^(\d+)m$/, what), perHour: int(c[4]!, /^(\d+)os\.\/h$/, what), seats: has(MISTA, text(c[3]!), what), open: cell(c[0]!, weekday, what) });
  });
  const j = html.indexOf('<div class="infopanel-content"'), panel = j < 0 ? '' : html.slice(j, html.indexOf('</aside>', j)).replace(/^<[^>]*>/, '');
  return { updatedAt, hours: h ? span(h.slice(1)) : null, hoursNote: h ? null : time || null, snowCm: snow?.[1] ? Number(snow[1]) : null, newCm: Number(snow?.[2] ?? 0) || null, panel: sentences(panel), pistes, lifts };
}

/* ---------- večerní lyžování ---------- */
/** Večer v konkrétní dny (from = to), v období, nebo opakovaně ve dny v týdnu; from null = bez data. days: 0 = pondělí, null = denně */
export interface Evening { hours: Hours; dates: { from: string | null; to: string | null; days: number[] | null }[] }
const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
const DEN_V_TYDNU = ['pondělí', 'úter(?:ý|ek)', 'střed[au]', 'čtvrtek', 'pátek', 'sobot[au]', 'neděl[ei]'], WD = DEN_V_TYDNU.join('|');
const dayIndex = (word: string) => DEN_V_TYDNU.findIndex((d) => new RegExp(`^${d}$`).test(word));
const isEvening = (s: string) => /večerní(?:ho|m)? lyžován/iu.test(s), hasTime = (s: string) => new RegExp(SPAN).test(s);
const cancelled = (s: string) => /zruš|nekon|neprob|nebude|nejezd|odvol|ukonč|přeruš/iu.test(s) || (/mimo provoz/iu.test(s) && !/poklad/iu.test(s));
/** „v pátek 1.1. a v sobotu 2.1. v čase 18:00 - 21:00 hod.“, „od 26.12. do 31.12.“, „každý pátek a sobotu“. Čemu nerozumíme celému, to je null: radši žádný večer než špatný. */
export function parseEvening(sentence: string, now: number): Evening | null {
  const times = [...sentence.matchAll(new RegExp(SPAN, 'g'))]; if (times.length !== 1 || cancelled(sentence) || /kromě|mimo|vyjma/iu.test(sentence)) return null;
  let s = sentence.replace(times[0]![0], ' ').toLowerCase(), broken = false; const dates: Evening['dates'] = [], year = Number(prague(now).date.slice(0, 4));
  // rok v panelu nebývá, bereme nejbližší; když nesedí den v týdnu, je v datu překlep a nevěříme mu
  const iso = (d: string, m: string, y: string | undefined, wd?: string) => {
    const t = (y ? [Number(y)] : [year - 1, year, year + 1]).map((x) => Date.UTC(x, Number(m) - 1, Number(d), 12)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]!, r = new Date(t).toISOString().slice(0, 10);
    if (Number(r.slice(8)) !== Number(d) || (wd && dayIndex(wd) !== weekdayOf(r))) broken = true; return r;
  };
  const D = String.raw`(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})?`, each = /každ|vždy|pravideln/.test(s);
  s = s.replace(new RegExp(String.raw`(\d{1,2})\. ?(?:(\d{1,2})\. ?(\d{4})?)? ?(?:[–-]|do|až) ?${D}`, 'g'), (_, a, b, y1, c, d, y2) => { const to = iso(c, d, y2); let from = iso(a, b ?? d, y1 ?? (b ? undefined : y2)); if (from > to && !y1) from = `${Number(from.slice(0, 4)) - 1}${from.slice(4)}`; dates.push({ from, to, days: null }); return ' '; });
  s = s.replace(new RegExp(String.raw`(?:(${WD}) )?${D}`, 'g'), (_, wd, a, b, y) => { const d = iso(a, b, y, wd); dates.push({ from: d, to: d, days: null }); return ' '; });
  const days = [...s.matchAll(new RegExp(WD, 'g'))].map((m) => dayIndex(m[0]));
  if (/\d{1,2}\./.test(s) || broken) return null;   // zbylo datum, které jsme nepřečetli celé
  if (days.length) { if (!each || dates.some((d) => d.from === d.to)) return null; if (dates.length) for (const d of dates) d.days = days; else dates.push({ from: null, to: null, days }); }
  else if (!dates.length) { if (!/denně|každý den/.test(s)) return null; dates.push({ from: null, to: null, days: null }); }
  return { hours: span(times[0]!.slice(1)), dates };
}
/** date = RRRR-MM-DD */
export const eveningOn = (e: Evening | null, date: string): Hours | null => (e?.dates.some((d) => (d.from === null || (date >= d.from && date <= d.to!)) && (d.days === null || d.days.includes(weekdayOf(date)))) ? e.hours : null);
/** Panel nahoře na webu má přednost, sama stránka o večerním lyžování na něj odkazuje. note = znění webu, kterému nerozumíme; undefined = o večeru se tu nepíše */
export function readEvening(list: string[], now: number): { evening: Evening | null; note: string | null } | undefined {
  const said = list.filter(isEvening), off = said.find(cancelled), when = said.filter(hasTime); if (off) return { evening: null, note: off };
  if (!when.length) return undefined;
  const e = when.length === 1 ? parseEvening(when[0]!, now) : null; return { evening: e, note: e ? null : when.join(' ') };
}
/** jen obsah stránky, ať se do něj nepletou novinky z patičky */
export function parseEveningPage(html: string): string[] {
  const i = html.indexOf('<article class="page-detail">'); if (i < 0) throw bad('stránka o večerním lyžování vypadá jinak');
  return sentences(html.slice(i, html.indexOf('</article>', i)));
}

/* ---------- zpráva ---------- */
/** web křičí velkými písmeny; ve zprávě by to rušilo */
export function calm(s: string): string {
  const letters = s.replace(/[^\p{L}]/gu, ''), up = letters.replace(/[^\p{Lu}]/gu, '').length; if (up < letters.length * .6) return s;
  return s.toLowerCase().replace(/(?<=(?:vlek|lanovk|lanov|sjezdovk)\p{L}*(?: dráh\p{L}*)? )[a-k](?!\p{L})/gu, (x) => x.toUpperCase()).replace(/(?<!\p{L})(herlíkovic|bubákov|žal(?=ý|ém)|krkonoš|pětistovk)/gu, (x) => x[0]!.toUpperCase() + x.slice(1)).replace(/^\P{L}*\p{L}/u, (x) => x.toUpperCase());
}
const clock = (h: Hours) => `${h.from.replace(/^0/, '').replace(':', '.')}–${h.to.replace(/^0/, '').replace(':', '.')}`;
const dm = (iso: string) => `${Number(iso.slice(8))}.\u00a0${Number(iso.slice(5, 7))}.`;
/** nejbližší večery; ten dnešní ukazuje stránka sama */
function ahead(e: Evening, today: string): string | null {
  const next = e.dates.filter((d) => d.to === null || d.to > today).slice(0, 4); if (!next.length) return null;
  const KDY = ['pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu', 'neděli'], say = next.map((d) => { const wd = d.days ? `vždy v ${d.days.map((x) => KDY[x]).join(' a ')}` : '', r = d.from === null ? '' : d.from === d.to ? dm(d.from) : `od ${dm(d.from)} do ${dm(d.to!)}`; return [r, wd].filter(Boolean).join(' ') || 'denně'; });
  return `Večer se na Pětistovce lyžuje ${say.length > 1 ? `${say.slice(0, -1).join(', ')} a ${say.at(-1)}` : say[0]}, ${clock(e.hours)} hod.`;
}
/** věty, které stránka ukazuje sama, nebo jsou jen o prodeji skipasů */
const ROUTINE = new RegExp(String.raw`^(skiareál\P{L}[^.!?]*v provozu[.!]?|(důležité )?upozornění!*|denní (provoz|lyžování) (v čase )?${SPAN}( hod)?[.!]?|.*(e-shop|skiosek|prodejní sloupek).*|během večerního lyžování pokladn.*)$`, 'iu');
export function message(x: Page | null, eve: ReturnType<typeof readEvening>, now: number): string | null {
  if (!x) return null;
  const out: string[] = [], end = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`), cards = x.panel.some((s) => /bezhotovost|platb\p{L}* možn\p{L}* (pouze|jen) .*kart/iu.test(s));
  for (const s of x.panel) if (!ROUTINE.test(s) && !(isEvening(s) && (hasTime(s) || cancelled(s))) && !/bezhotovost|platb\p{L}* možn\p{L}* (pouze|jen) .*kart/iu.test(s)) out.push(end(calm(s)));
  if (x.hoursNote) out.push(`Provozní doba podle webu: ${end(x.hoursNote)}`);
  if (x.snowCm) out.push(`Areál hlásí na sjezdovkách ${x.snowCm}\u00a0cm sněhu${x.newCm ? `, z toho ${x.newCm}\u00a0cm nového` : ''}.`);
  const next = eve?.evening && ahead(eve.evening, prague(now).date); if (next) out.push(next);
  if (eve?.note) out.push(end(calm(eve.note)));
  if (cards) out.push('V pokladně se platí jen kartou.');
  return shorten([...new Set(out)].join(' '));
}

/* ---------- mapa areálu: čidla u kamer ---------- */
/** Teplotu i výšku u kamery uvádí interaktivní mapa na webu areálu. Žalý má čidlo i dole, to ale teď neměří. */
const CIDLA = [{ cam: '2165', id: 'stred', name: 'Žalý, horní stanice', elevation: 1009 }, { cam: '3119', id: 'dole', name: 'Bubákov, dolní stanice', elevation: 556 }] as const;
export interface Sensor { cam: string; at: number; temp: number }
export function parseMap(html: string): Sensor[] {
  const i = html.indexOf('mapdata:'); if (i < 0) throw new Error('intmap.holidayinfo.cz: v mapě chybí data');
  const part = html.slice(i);
  return CIDLA.flatMap(({ cam }): Sensor[] => {
    const o = part.match(new RegExp(`"${cam}":\\{[^{}]*\\}`))?.[0] ?? '', f = (k: string) => o.match(new RegExp(`"${k}":"([^"]*)"`))?.[1] ?? '';
    const temp = /^-?\d+(\.\d+)?$/.test(f('teplota')) ? Number(f('teplota')) : null, t = pragueStamp(f('datum'), f('cas'));
    return temp !== null && t !== null && temp > -45 && temp < 45 ? [{ cam, at: t, temp }] : [];
  });
}
const toStations = (list: Sensor[], now: number): StationReading[] => CIDLA.flatMap(({ cam, ...st }) => { const s = list.find((x) => x.cam === cam); return s && now - s.at < 3 * HOUR && s.at - now < 10 * MIN ? [{ ...st, owner: 'areal' as const, at: s.at, temp: s.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }] : []; });

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const date = prague(now).date, wd = weekdayOf(date);
  const [page, night, map] = await Promise.all([
    // den v klíči: „provoz pá-ne“ po půlnoci znamená něco jiného
    attempt(cached(`herlikovice:stav:${date}`, 5 * MIN, async () => parsePage(await getText(STAV), wd))),
    attempt(cached('herlikovice:vecer', HOUR, async () => parseEveningPage(await getText(VECER)))),
    attempt(cached('herlikovice:mapa', 15 * MIN, async () => parseMap(await getText(MAPA)))),
  ]);
  const x = val(page), stale = !!x && now - x.updatedAt > STALE, known = <X extends { open: boolean | null }>(a: X[]): X[] => (stale ? a.map((y) => ({ ...y, open: null })) : a);
  // starý panel o dnešku nic neříká; stránku o večerech bereme, jen když v panelu nic není, a nesrozumitelný text z ní do zprávy nedáváme
  const said = x && !stale ? readEvening(x.panel, now) : undefined, eve = said ?? (stale ? undefined : { evening: readEvening(val(night) ?? [], now)?.evening ?? null, note: null });
  // večery vypisuje areál po dnech, i dopředu; předáme všechny, ať je vidět i zítřek
  const nights = Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${date}T12:00:00Z`) + i * 24 * HOUR).toISOString().slice(0, 10)).filter((d) => eveningOn(eve?.evening ?? null, d));
  const error = [err(page), stale && `herlikovice.cz neaktualizoval stav sjezdovek od ${prague(x.updatedAt).date}`].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Herlíkovice', url: STAV, ok: !error, fetchedAt: at(page), dataAt: x?.updatedAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: x?.hours ?? DEN, hoursEvening: nights.length ? eve!.evening!.hours : null, ...(nights.length && { eveningDays: nights }), message: stale ? null : message(x, eve, now), summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes: known(merge(CATALOG.pistes, x?.pistes ?? null)), lifts: known(merge(CATALOG.lifts, x?.lifts ?? null)), plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(map) ?? [], now),
  };
}

/** Kamery běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy. */
/** výřez ze snímku, který areál drží na svém webu a průběžně ho přepisuje */
const shot = (hash: string) => still(`${HERLIKOVICE}/media/thumbs/cache/${hash}_gallery_1-1.jpg`);
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${HERLIKOVICE}/zima/webkamery/`, snapshot: null, allowed: false, ...x });

export const herlikovice: Areal = {
  load,
  orp: '5215',   // Vrchlabí
  stations: [
    // na Žalém ČHMÚ nic nemá; sníh pro mapu je ze stanic přes údolí, nahoře Hanapetrova paseka, dole Vrchlabí. Strážné měří jen déšť.
    { id: 'snih', name: 'Hanapetrova paseka', elevation: 875, wsi: '0-203-0-10101019002', rainWsi: null },
    { id: 'snih', name: 'Vrchlabí', elevation: 482, wsi: '0-203-0-11637', rainWsi: null },
  ],
  cameras: [cam('zaly-nahore', 'Žalý, horní stanice', HERL, shot('558aa764da06615ab7cfbbc3e3fb909b')), cam('zaly-dole', 'Žalý, dolní stanice', HERL, shot('6c9e5850ec98dd27e0b662929def36ef')), cam('bubakov-nahore', 'Bubákov, horní stanice', BUB, shot('ec5837d088f4b653ce8f59146a9638b1')), cam('bubakov-dole', 'Bubákov, dolní stanice', BUB, shot('a1610d733b9e8e9e99802093618f0573'))],
};
