/**
 * Jizerské hory: Tanvaldský Špičák a Severák (skijizerky.cz). Každý areál má vlastní stránku se dvěma tabulkami, kódy tratí a vleků se v nich opakují, proto má Severák v id předponu „s“.
 * robots.txt webu chce pět vteřin mezi dotazy a ve dne nejvýš šest za minutu: stránky čteme po jedné s pauzou a držíme je pět minut.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const JIZERKY = 'https://www.skijizerky.cz', ZIMA = `${JIZERKY}/cz/zima`, MAPA = 'https://intmap.holidayinfo.cz/webmap.php?mapname=spicak';
const MIN = 60_000, HOUR = 60 * MIN;
/** pauza mezi dotazy na skijizerky.cz podle robots.txt; testy si ji vypnou */
export const pace = { gapMs: 5000 };
let last = 0, queue: Promise<unknown> = Promise.resolve();
function polite(url: string): Promise<string> {
  const p = queue.then(async () => { const wait = last + pace.gapMs - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); try { return await getText(url); } finally { last = Date.now(); } });
  queue = p.catch(() => {}); return p;
}

/* ---------- známý seznam ---------- */
export interface Part { key: 'spicak' | 'severak'; area: string; at: string; prefix: '' | 's'; url: string; hours: Hours }
export const SPICAK: Part = { key: 'spicak', area: 'Tanvaldský Špičák', at: 'na Tanvaldském Špičáku', prefix: '', url: `${ZIMA}/skiarena/skiareal-tanvaldsky-spicak`, hours: { from: '08:30', to: '16:00' } };
export const SEVERAK: Part = { key: 'severak', area: 'Severák', at: 'na Severáku', prefix: 's', url: `${ZIMA}/skiarena/skiareal-severak`, hours: { from: '09:00', to: '16:00' } };
const p = (a: Part, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${a.prefix}${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area: a.area });
const l = (a: Part, code: string, name: string, lengthM: number, perHour: number, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${a.prefix}${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area: a.area, ...(lit && { lit }) });
/** Kódy, názvy, délky a kapacity z tabulek areálu z 27. 12. 2026; stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SPICAK, '1', 'Turistická', 'modra', 1750), p(SPICAK, '2', 'Závodní', 'cervena', 1430), p(SPICAK, '3,5', 'Slalomák do Rukávu', 'cerna', 1480), p(SPICAK, '3,6', 'Slalomák', 'cervena', 1050), p(SPICAK, '4', 'Kostelní', 'cervena', 1080),
    p(SPICAK, '5', 'Rukáv', 'cervena', 1010), p(SPICAK, '6', 'Zalomená', 'modra', 580, true), p(SPICAK, '7', 'Pod lesem', 'cervena', 310), p(SPICAK, '8', 'Dětská', 'modra', 285), p(SPICAK, '9', 'Dětské hřiště Sun Kid', 'modra', 40),
    p(SEVERAK, '1', 'U Arniky I', 'modra', 320, true), p(SEVERAK, '2', 'U Arniky II', 'modra', 385, true), p(SEVERAK, '3', 'Kampa – Arnika', 'modra', 430), p(SEVERAK, '4', 'Kampa I', 'modra', 220), p(SEVERAK, '5', 'Kampa II', 'modra', 255), p(SEVERAK, '6', 'Dětský areál', 'modra', 80),
    p(SEVERAK, '7', 'Proti Arnice I', 'modra', 190), p(SEVERAK, '8', 'Proti Arnice II', 'modra', 200), p(SEVERAK, '9', 'Jih', 'cervena', 500), p(SEVERAK, '10', 'Přemostěná', 'cervena', 645), p(SEVERAK, '11', 'Spojovací', 'modra', 510), p(SEVERAK, '12', 'Loučky', 'modra', 430),
  ],
  lifts: [
    l(SPICAK, 'A', 'Špičák I – Lanová dráha', 1179, 2400, 4), l(SPICAK, 'B', 'Špičák II – Lanová dráha', 900, 2200, 4), l(SPICAK, 'C', 'Špičák II – Zalomený', 496, 900, null, true), l(SPICAK, 'D', 'Špičák I – Pod lesem', 290, 430), l(SPICAK, 'E', 'Špičák II – Dětský vlek', 246, 400),
    l(SPICAK, 'F', 'Špičák I – Přibližovák I', 90, 600), l(SPICAK, 'G', 'Špičák I – Přibližovák II', 90, 800), l(SPICAK, 'H', 'Špičák II – Pohyblivý pás', 50, 400), l(SPICAK, 'I', 'Špičák II – Pohyblivý pás Sun Kid', 30, 300),
    l(SEVERAK, 'A', 'U Arniky I – Poma F10', 256, 600, null, true), l(SEVERAK, 'B', 'U Arniky II – Poma F10', 256, 600, null, true), l(SEVERAK, 'C', 'Kampa I – Poma F10', 195, 430), l(SEVERAK, 'D', 'Kampa II – Poma F-S', 239, 600), l(SEVERAK, 'E', 'Proti Arnice – Pohyblivý pás Sun Kid', 51, 400),
    l(SEVERAK, 'F', 'Proti Arnice – Poma P', 150, 430), l(SEVERAK, 'G', 'Proti Arnice – Poma EPV', 176, 400), l(SEVERAK, 'H', 'Jih – Kotva VL500', 383, 720), l(SEVERAK, 'I', 'Zalomený – Poma H130/80', 541, 900), l(SEVERAK, 'J', 'Loučky – Poma F10', 172, 560), l(SEVERAK, 'K', 'Loučky – Poma F10', 233, 600),
  ],
};

/* ---------- stránka areálu ---------- */
const STAV: Record<string, boolean> = { 'v provozu': true, 'mimo provoz': false, otevřena: true, zavřena: false };
/** areál má i mezistupně („střední - těžká“); u nich platí ta těžší, ať si nikdo nenaběhne */
const BARVA: Record<string, Difficulty> = { lehká: 'modra', 'lehká - střední': 'cervena', střední: 'cervena', 'střední - těžká': 'cerna', těžká: 'cerna' };
const SEDADLA: [RegExp, number | null][] = [[/^dvousedačka$/, 2], [/^čtyřsedačka$/, 4], [/^šestisedačka$/, 6], [/^(vlek|kotva|poma|sunkid|pohyblivý pás)$/, null]];
function lookup<T>(map: Record<string, T>, word: string, what: string): T {
  const w = word.toLowerCase().replace(/\s*[–-]\s*/g, ' - ');
  if (!Object.hasOwn(map, w)) throw new Error(`skijizerky.cz: neznámý údaj „${word}“ (${what})`);
  return map[w]!;
}
const title = (cell: string) => text(cell).replace(/\s+-\s+/g, ' – ').replace(/\.$/, '');
const int = (cell: string, unit: RegExp, what: string): number => { const m = text(cell).replace(/\s/g, '').match(unit); if (!m) throw new Error(`skijizerky.cz: neznámý údaj „${text(cell)}“ (${what})`); return Number(m[1]); };
const yes = (cell: string, what: string) => lookup({ ano: true, ne: false }, text(cell), what);
interface Row { attr: string; cells: string[] }
function table(html: string, head: string, cols: number, min: number): Row[] {
  const i = html.search(new RegExp(`<div class="tabGen">\\s*<h2>${head}</h2>`)); if (i < 0) throw new Error(`skijizerky.cz: chybí tabulka „${head}“`);
  const body = html.slice(i, html.indexOf('</table>', i)), rows = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)]).filter((c) => c.length).map((c) => ({ attr: c[0]![1]!, cells: c.map((x) => x[2]!) }));
  if (rows.length < min) throw new Error(`skijizerky.cz: v tabulce „${head}“ je jen ${rows.length} řádků`);
  if (rows.some((r) => r.cells.length !== cols)) throw new Error(`skijizerky.cz: tabulka „${head}“ má jiné sloupce`);
  return rows;
}
/** slovo o stavu a zelené zvýraznění buňky si nesmí odporovat; neznámé slovo je chyba, ne „zavřeno“ */
function state(r: Row, what: string): boolean {
  const open = lookup(STAV, text(r.cells[0]!), what);
  if (/\btg-stav-on\b/.test(r.attr) !== open) throw new Error(`skijizerky.cz: stav „${text(r.cells[0]!)}“ a barva nesouhlasí (${what})`);
  return open;
}

const T = String.raw`(\d{1,2})[.:](\d\d)\s*[–-]\s*(\d{1,2})[.:](\d\d)`, span = (m: string[]): Hours => ({ from: `${m[0]!.padStart(2, '0')}:${m[1]}`, to: `${m[2]!.padStart(2, '0')}:${m[3]}` });
/** večer: hodiny a dny, kdy platí, jako MM-DD; from může být v prosinci a to v lednu. dayNote a eveningNote = znění webu, když mu nerozumíme: ukáže se ve zprávě a stav tratí kvůli němu nezmizí */
export interface Evening { hours: Hours; from: string; to: string }
export interface Page { hours: Hours | null; evening: Evening | null; dayNote: string | null; eveningNote: string | null; snowCm: number | null; news: string[]; pistes: PisteInfo[]; lifts: LiftInfo[] }
/** „DENNĚ 8.30–16.00 + 26.-31.12. 17.00–20.00“ */
export function parseHours(line: string): Pick<Page, 'hours' | 'evening' | 'dayNote' | 'eveningNote'> {
  const [day = '', ...rest] = line.split('+'), d = day.match(new RegExp(T)), extra = rest.join('+').trim();
  const m = extra.match(new RegExp(String.raw`^(?:(\d{1,2})\.\s*(?:(\d{1,2})\.)?\s*[–-]\s*)?(\d{1,2})\.\s*(\d{1,2})\.\s+${T}$`)), md = (mo: string, da: string) => `${mo.padStart(2, '0')}-${da.padStart(2, '0')}`;
  const evening = m ? { from: md(m[2] ?? m[4]!, m[1] ?? m[3]!), to: md(m[4]!, m[3]!), hours: span(m.slice(5)) } : null;
  return { hours: d ? span(d.slice(1)) : null, evening, dayNote: d ? null : day.trim() || 'neuvedeno', eveningNote: extra && !evening ? extra : null };
}
/** date = RRRR-MM-DD */
export function eveningOn(e: Evening | null, date: string): Hours | null {
  if (!e) return null; const d = date.slice(5);
  return (e.from <= e.to ? d >= e.from && d <= e.to : d >= e.from || d <= e.to) ? e.hours : null;
}

export function parsePage(html: string, a: Part): Page {
  // hlavička webu opakuje hodiny obou areálů, proto čteme až rámeček toho pravého
  const i = html.indexOf('<section class="areal-info">'), info = i < 0 ? '' : html.slice(i, html.indexOf('</section>', i));
  if (!text(info).includes(a.area)) throw new Error(`skijizerky.cz: stránka není o areálu ${a.area}`);
  const time = info.match(/class="ai-lmi[^"]*">\s*<i class="tip">([\s\S]*?)<\/i>/)?.[1], cm = text(info).match(/(\d+) cm Výška sněhu/)?.[1];
  if (time === undefined) throw new Error('skijizerky.cz: chybí provozní doba');
  const known = <X extends { id: string }>(list: X[], id: string) => list.find((x) => x.id === id);
  const pistes = table(html, 'Sjezdové tratě', 8, 5).map((r): PisteInfo => {
    const c = r.cells, code = text(c[1]!).replace(/\s/g, ''), id = `sjezdovka:${a.prefix}${code}`, what = `${a.area}, sjezdovka ${code}`;
    return { ...(known(CATALOG.pistes, id) ?? { id, code, snowCm: null, snowType: null, area: a.area }), name: title(c[2]!), difficulty: lookup(BARVA, text(c[3]!), what), lengthM: int(c[4]!, /^(\d+)m$/, what), lit: yes(c[7]!, what), open: state(r, what) };
  });
  const lifts = table(html, '(?:Lanovka a vleky|Vleky|Lanovky a vleky)', 7, 5).map((r): LiftInfo => {
    const c = r.cells, code = text(c[1]!).toUpperCase(), id = `vlek:${a.prefix}${code.toLowerCase()}`, what = `${a.area}, vlek ${code}`, type = text(c[4]!).toLowerCase(), seats = SEDADLA.find(([re]) => re.test(type));
    if (!seats) throw new Error(`skijizerky.cz: neznámý druh vleku „${type}“ (${what})`);
    const { lit: _, ...base } = known(CATALOG.lifts, id) ?? { id, code, area: a.area, lit: false };
    return { ...base, name: title(c[2]!), lengthM: int(c[3]!, /^(\d+)m$/, what), perHour: int(c[5]!, /^(\d+)os\.\/h$/, what), seats: seats[1], open: state(r, what), ...(yes(c[6]!, what) && { lit: true }) };
  });
  const flash = html.match(/<section class="bleskovka">([\s\S]*?)<\/section>/)?.[1] ?? '';
  return { ...parseHours(text(time)), snowCm: cm ? Number(cm) : null, news: [...flash.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((x) => text(x[1]!)).filter(Boolean), pistes, lifts };
}

const clock = (h: Hours) => `${h.from.replace(/^0/, '').replace(':', '.')}–${h.to.replace(/^0/, '').replace(':', '.')}`;
/** Jede se, když jede aspoň jeden areál: od dřívějšího otevření do pozdějšího zavření. */
export const widest = (a: Hours | null, b: Hours | null): Hours | null => (a && b ? { from: a.from < b.from ? a.from : b.from, to: a.to > b.to ? a.to : b.to } : a ?? b);
/** denní provoz střediska: areál, kterému dnes nejede ani jeden vlek, do něj nemluví */
function dayHours(sp: Page | null, se: Page | null): Hours {
  const a = sp?.hours ?? SPICAK.hours, b = se?.hours ?? SEVERAK.hours, idle = (x: Page | null) => !!x && x.lifts.every((l) => l.open === false);
  return idle(sp) && !idle(se) ? b : idle(se) && !idle(sp) ? a : widest(a, b)!;
}
/** Stránka ukazuje provoz celého střediska; areál, který jezdí jinak, má hodiny u svých tratí a řekne je i tahle zpráva. Věty o běžném provozu a večeru z ní vynecháme, stránka je ukazuje sama. */
export function message(sp: Page | null, se: Page | null): string | null {
  const out: string[] = [], base = dayHours(sp, se);
  for (const [a, x] of [[SPICAK, sp], [SEVERAK, se]] as const) if (x?.hours && clock(x.hours) !== clock(base)) out.push(`${a.area} jezdí ${clock(x.hours)} hod.`);
  const snow = ([[SPICAK, sp], [SEVERAK, se]] as const).filter(([, x]) => x?.snowCm).map(([a, x]) => `${a.at} ${x!.snowCm} cm`);
  if (snow.length) out.push(`Areál hlásí sníh: ${snow.join(', ')}.`);
  for (const [a, x] of [[SPICAK, sp], [SEVERAK, se]] as const) {
    if (x?.dayNote) out.push(`Provozní doba ${a.at} podle webu: ${x.dayNote}.`);
    if (x?.eveningNote) out.push(`Večer ${a.at}: ${x.eveningNote}.`);
  }
  for (const n of [...(sp?.news ?? []), ...(se?.news ?? [])]) if (!/večerní lyžování|denní provoz/iu.test(n)) out.push(/[.!?]$/.test(n) ? n : `${n}.`);
  return shorten([...new Set(out)].join(' '));
}

/* ---------- mapa areálu: čidlo u kamery a čas poslední změny údajů ---------- */
/** „20261227“ a „234236“ v pražském čase */
export function pragueStamp(date: string, clock: string): number | null {
  const m = `${date}${clock}`.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/); if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number], utc = Date.UTC(y, mo - 1, d, h, mi, s), z = prague(utc);
  return utc - (Date.parse(`${z.date}T${z.hhmm}:00Z`) - Math.floor(utc / MIN) * MIN);
}
export interface MapData { changedAt: number | null; sensor: { at: number; temp: number } | null }
/** Špičák I, spodní stanice; v mapě má kamera 2184 výšku 550 m, teplotu a čas měření. Čidla bez času (stránka webkamer) neukazujeme. */
export function parseMap(html: string): MapData {
  const i = html.indexOf('mapdata:'); if (i < 0) throw new Error('intmap.holidayinfo.cz: v mapě chybí data');
  const part = html.slice(i), cam = part.match(/"2184":\{[^{}]*\}/)?.[0], f = (k: string) => cam?.match(new RegExp(`"${k}":"([^"]*)"`))?.[1] ?? '', ch = part.match(/"locwinter":\{"base":\{[^{}]*"_dt_change":"(\d{8})(\d{6})"/);
  const temp = /^-?\d+(\.\d+)?$/.test(f('teplota')) ? Number(f('teplota')) : null, t = pragueStamp(f('datum'), f('cas'));
  return { changedAt: ch ? pragueStamp(ch[1]!, ch[2]!) : null, sensor: temp !== null && t !== null && temp > -45 && temp < 45 ? { at: t, temp } : null };
}
const toStations = (m: MapData | null, now: number): StationReading[] => (m?.sensor && now - m.sensor.at < 3 * HOUR && m.sensor.at - now < 10 * MIN ? [{
  id: 'dole', name: 'Špičák, spodní stanice', elevation: 550, owner: 'areal', at: m.sensor.at, temp: m.sensor.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [],
}] : []);

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const page = (a: Part) => attempt(cached(`jizerky:${a.key}`, 5 * MIN, async () => parsePage(await polite(a.url), a)));
  const [spicak, severak, map] = await Promise.all([page(SPICAK), page(SEVERAK), attempt(cached('jizerky:mapa', 15 * MIN, async () => parseMap(await getText(MAPA))))]);
  const sp = val(spicak), se = val(severak), date = prague(now).date, live = <K extends 'pistes' | 'lifts'>(k: K) => [...(sp?.[k] ?? []), ...(se?.[k] ?? [])] as Page[K];
  const day = dayHours(sp, se), eve = (x: Page | null) => eveningOn(x?.evening ?? null, date), evening = widest(eve(sp), eve(se));
  // hodiny jen k areálu, který jezdí jinak než středisko jako celek
  const own = <X extends PisteInfo | LiftInfo>(list: X[]): X[] => list.map((x) => { const a = x.area === SEVERAK.area ? SEVERAK : SPICAK, y = a === SEVERAK ? se : sp, hours = { day: y?.hours ?? a.hours, evening: eve(y) }; return JSON.stringify(hours) === JSON.stringify({ day, evening }) ? x : { ...x, hours }; });
  const error = [err(spicak), err(severak)].filter(Boolean).join('; '), fetched = [at(spicak), at(severak)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiaréna Jizerky', url: SPICAK.url, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt: val(map)?.changedAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: evening, message: message(sp, se), summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes: own(merge(CATALOG.pistes, live('pistes'))), lifts: own(merge(CATALOG.lifts, live('lifts'))), plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(map), now),
  };
}

/** Kamery běží přes holidayinfo.cz; svolení ukazovat snímky zatím nemáme, proto jen odkazy. */
const cam = (a: Part, id: string, name: string): CameraDef => ({ id, name, place: a.area, pageUrl: `${ZIMA}/webkamery/webkamery-${a === SPICAK ? 'tanvaldsky-spicak' : 'severak'}`, snapshot: null, allowed: false });

export const jizerky: Areal = {
  load,
  orp: '5108',   // Tanvald
  stations: [
    // Rozmezí je křižovatka magistrály na náhorní plošině; srážky a vítr neměří, déšť proto bere ze Smědavy
    { id: 'vrchol', name: 'Rozmezí', elevation: 993, wsi: '0-203-0-10501061001', rainWsi: '0-203-0-20410001101' },
    { id: 'stred', name: 'Smědava', elevation: 834, wsi: '0-203-0-20410001101', rainWsi: '0-203-0-20410001101' },
    // Josefův Důl měří jen sníh a déšť. Krásná Máří sníh měří taky, ale na větrné skále: mívá ho čtvrtinu proti Rozmezí, mapě by křivku pokazila.
    { id: 'snih', name: 'Josefův Důl', elevation: 623, wsi: '0-203-0-10501060001', rainWsi: null },
  ],
  cameras: [
    cam(SPICAK, 'spicak-dole', 'Špičák I, spodní stanice'), cam(SPICAK, 'spicak-vrchol', 'Špičák, vrchol'), cam(SPICAK, 'spicak2-dole', 'Špičák II, spodní stanice'), cam(SPICAK, 'slalomak', 'Slalomák'), cam(SPICAK, 'turisticka', 'Turistická sjezdovka'),
    cam(SEVERAK, 'severak-arnika', 'Severák, U Arniky'), cam(SEVERAK, 'severak-kampa', 'Severák, Kampa'), cam(SEVERAK, 'severak-jih', 'Severák, Jih'),
  ],
};
