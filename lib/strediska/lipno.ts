/**
 * Skiareál Lipno (lipno.info). Stačí dvě stránky: tabulka sjezdovek a tabulka lanovek s provozní dobou; výška sněhu je v postranní liště obou.
 * Stav je denní, ne okamžitý: i dlouho po zavírací době web píše „Otevřeno“, kdy se opravdu jezdí, proto říká až provozní doba. Čas poslední změny areál neuvádí.
 * Areál bere stavy z holidayinfo.cz (Sitour CZ); tam se neptáme, čteme jen jeho vlastní web.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const LIPNO = 'https://www.lipno.info', TRATE = `${LIPNO}/zazitky/sjezdovky-na-lipne.html`, LANOVKY = `${LIPNO}/zazitky/lanove-drahy.html`;
const MIN = 60_000, DAY: Hours = { from: '08:30', to: '16:00' };

/* ---------- známý seznam ---------- */
const JIH = 'Jižní strana', SEVER = 'Severní strana';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Kódy, názvy, délky a kapacity z tabulek areálu z 30. 12. 2026, strany a večerní Jezerní z textu pod nimi; stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SEVER, '1', 'Promenádní', 'cervena', 930), p(SEVER, '2', 'Lišáka Foxe', 'modra', 1100), p(SEVER, '3', 'Dámská', 'modra', 1090), p(SEVER, '4', 'Pánská', 'cervena', 970), p(SEVER, '5', 'Střecha', 'cerna', 970), p(SEVER, '6', 'Snowpark', 'modra', 600),
    p(JIH, '7', 'Školní', 'modra', 1250), p(JIH, '8', 'Fox park', 'modra', 120), p(JIH, '9', 'Jezerní', 'modra', 1400, true), p(JIH, '9a', 'Spojovací', 'modra', 350),
    p(SEVER, '10', 'K Yettimu s měřeným slalomem', 'modra', 500), p(SEVER, '11', 'Vyhlídka', 'cervena', 1200), p(SEVER, '12a', 'Skicross I', 'cervena', 800), p(SEVER, '12b', 'Skicross II', 'modra', 800), p(SEVER, '13', 'Snowcross', 'cervena', 500), p(SEVER, '14', 'Lipenská', 'modra', 800),
  ],
  lifts: [
    l(JIH, 'A', 'Lanovka Lipno Express', 1220, 2400, 4, true), l(SEVER, 'B', 'Lanovka Promenádní', 871, 2000, 4), l(SEVER, 'C', 'Lanovka Střecha', 865, 2400, 4), l(SEVER, 'D', 'Lanovka Lipenská', 400, 1200, 2),
    l(JIH, 'E', 'Fox park pás', 38, 1200, null), l(JIH, 'F', 'Fox park pás', 28, 1200, null), l(JIH, 'G', 'Fox park pás', 70, 1200, null), l(JIH, 'H', 'Fox park pás', 45, 1200, null),
  ],
};
/** U Lipenské má tabulka 800 m, což je délka stejnojmenné sjezdovky; v zimní mapě areálu má lanovka 400 m a tolik měří i v terénu. Jiné číslo než 800 už webu věříme. */
const DELKA: Record<string, [web: number, skutecne: number]> = { 'vlek:d': [800, 400] };

/* ---------- dny ---------- */
/** dny v týdnu jako getUTCDay: 0 = neděle */
const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'], CELY = ['neděle', 'pondělí', 'úterý', 'středy', 'čtvrtka', 'pátku', 'soboty'];
const bare = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const dayNo = (word: string) => DNY.indexOf(bare(word).slice(0, 2));
export const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();
const span = (a: number, b: number): number[] => Array.from({ length: ((b - a + 7) % 7) + 1 }, (_, i) => (a + i) % 7);
/** „denně“, „PO - PÁ“, „SO + NE“, „pátek - sobota“; prázdná buňka = každý den, null = nerozumíme */
export function parseDays(cell: string): number[] | null {
  const t = cell.trim(); if (!t || /^denně$/i.test(t)) return span(1, 0);
  const words = t.split(/\s*(?:[-–+,/]|\sa\s)\s*/).map(dayNo); if (words.some((x) => x < 0) || words.length > 7) return null;
  return words.length === 2 && /[-–]/.test(t) ? span(words[0]!, words[1]!) : words;
}

/* ---------- stav ---------- */
/** true a false platí každý den; seznam dní = „Otevřeno“ se značkou, že se jezdí jen v tyhle dny (na konci zimy „provoz-pa-ne“) */
type Mark = boolean | number[];
/** Rozhoduje popisek, značka s ním ale musí souhlasit. Co neznáme, je chyba: nesmí to vypadat jako „zavřeno“. */
export function parseState(cell: string, what: string): Mark {
  const title = cell.match(/title="([^"]*)"/)?.[1]?.trim() ?? '', key = cell.match(/provoz__(?:sjezdovky|lanovky)--([\w-]+)/)?.[1] ?? '', bad = () => new Error(`lipno.info: neznámý stav „${title}“, značka „${key}“ (${what})`);
  const open = { otevřeno: true, 'v provozu': true, zavřeno: false, 'mimo provoz': false }[title.toLowerCase()], days = key.match(/^provoz-([a-z]{2})-([a-z]{2})$/)?.slice(1).map((d) => DNY.indexOf(d));
  const yes = key === 'otevrena' || key === 'v-provozu';
  if (open === undefined) throw bad();
  if (!open) { if (yes) throw bad(); return false; }
  if (yes) return true;
  if (!days || days.some((d) => d < 0)) throw bad();
  return span(days[0]!, days[1]!);
}
type Item<T> = Omit<T, 'open'> & { state: Mark };
const settle = <T extends { open: boolean | null }>(list: Item<T>[], date: string): T[] => list.map(({ state, ...x }) => ({ ...x, open: typeof state === 'boolean' ? state : state.includes(weekday(date)) }) as unknown as T);

/* ---------- tabulky ---------- */
const cells = (row: string) => [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]!), rowsOf = (table: string) => [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => cells(m[1]!));
function table(html: string, head: string, cols: number, min: number): string[][] {
  const t = [...html.matchAll(/<table class="[^"]*\btableProvoz\b[^"]*">([\s\S]*?)<\/table>/g)].map((m) => m[1]!).find((x) => text(x.slice(0, x.indexOf('</thead>'))).includes(head));
  if (!t) throw new Error(`lipno.info: chybí tabulka „${head}“`);
  const rows = rowsOf(t.slice(t.indexOf('</thead>'))).filter((r) => r.length);   // hlavička a součet mají buňky th
  if (rows.length < min) throw new Error(`lipno.info: v tabulce „${head}“ je jen ${rows.length} řádků`);
  if (rows.some((r) => r.length !== cols)) throw new Error(`lipno.info: tabulka „${head}“ má jiné sloupce`);
  return rows;
}
const int = (cell: string, unit: string): number | null => { const m = text(cell).replace(/\s/g, '').match(new RegExp(`^(\\d+)${unit}$`)); return m ? Number(m[1]) : null; };
/** číslo sněhu z postranní lišty; v létě tam není */
export const parseSnow = (html: string): number | null => { const m = html.match(/vlocka\.svg"[^>]*alt="Sníh"[^>]*>\s*(\d+)\s*<small>\s*cm/); return m ? Number(m[1]) : null; };
/** Obtížnost podle popisku; mezistupeň „lehká - střední“ bereme jako těžší z obou. Značka 6 je Střecha: popisek má stejný, areál ji ale v textu i na mapě vede jako černo-modrou a nejtěžší. */
const BARVA: Record<string, Difficulty> = { lehká: 'modra', 'lehká - střední': 'cervena', střední: 'cervena', 'střední - těžká': 'cerna', těžká: 'cerna' };
const byCode = <T extends { code: string }>(a: T, b: T) => a.code.localeCompare(b.code, 'cs', { numeric: true });

export interface Pistes { snowCm: number | null; pistes: Item<PisteInfo>[] }
export function parsePistes(html: string): Pistes {
  const pistes = table(html, 'Sjezdovka', 6, 8).map((c): Item<PisteInfo> => {
    const code = text(c[1]!).toLowerCase(), id = `sjezdovka:${code}`, { open: _, ...known } = CATALOG.pistes.find((x) => x.id === id) ?? p('', code, '', 'modra', 0), old = known.name ? known : null;
    const title = c[2]!.match(/title="([^"]*)"/)?.[1]?.trim() ?? '', mark = c[2]!.match(/Obtiznost--(\d+)/)?.[1], difficulty = mark === '6' ? 'cerna' : BARVA[title.toLowerCase()] ?? old?.difficulty;
    if (!difficulty) throw new Error(`lipno.info: neznámá obtížnost „${title}“ (sjezdovka ${code})`);
    const { area, ...rest } = known;
    return { ...rest, ...(area && { area }), name: text(c[3]!), difficulty, lengthM: int(c[5]!, 'm') ?? old?.lengthM ?? null, state: parseState(c[0]!, `sjezdovka ${code}`) };
  });
  return { snowCm: parseSnow(html), pistes: pistes.sort(byCode) };
}

/* ---------- provozní doba ---------- */
/** řádek tabulky „Otevírací doba“; from a to = RRRR-MM-DD, null = bez omezení. off = dny MM-DD, kdy večer podle poznámky nejezdí */
interface When { from: string | null; to: string | null; days: number[] }
interface Row extends When { hours: Hours; evening: boolean; note: string }
/** odd = řádky, kterým nerozumíme, slovy webu */
export interface Timetable { rows: Row[]; off: string[]; odd: (When & { text: string })[] }
const two = (x: string) => x.padStart(2, '0'), DATUM = String.raw`(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}|\d{2})`, iso = (m: string[]) => `${m[2]!.length === 2 ? `20${m[2]}` : m[2]}-${two(m[1]!)}-${two(m[0]!)}`;
/** „27.6.26 - 30.8.26“, „28.9.2026“, „od 3.1.27“; text bez číslic („V provozu“) nic neomezuje, null = nerozumíme */
function parseRange(cell: string): [string | null, string | null] | null {
  if (!/\d/.test(cell)) return [null, null];
  const m = cell.match(new RegExp(`^(od\\s+|do\\s+)?${DATUM}(?:\\s*[-–]\\s*${DATUM})?$`, 'i')); if (!m) return null;
  const a = iso(m.slice(2, 5)), word = bare(m[1] ?? '').trim();
  return m[5] ? [a, iso(m.slice(5, 8))] : word === 'od' ? [a, null] : word === 'do' ? [null, a] : [a, a];
}
export function parseTimetable(html: string): Timetable {
  const out: Timetable = { rows: [], off: [], odd: [] }; let range: ReturnType<typeof parseRange> = [null, null];
  for (const c of rowsOf(html).map((r) => r.map(text))) {
    if (c.length !== 3) continue;
    const [when = '', days = '', what = ''] = c as [string, string, string], all = `${when} ${what}`, m = what.match(/^(\d{1,2})[.:](\d\d)\s*[-–]\s*(\d{1,2})[.:](\d\d)/);
    if (/mimo provoz/i.test(all) && /večer/i.test(all)) {
      // „24.12. a 31.12 - večerní lyžování mimo provoz“; rok schválně nečteme, loňská poznámka má platit radši moc než málo
      const off = [...(m ? what.slice(m[0].length) : all).matchAll(/(\d{1,2})\.\s*(\d{1,2})(?!\d|:)/g)].map((d) => `${two(d[2]!)}-${two(d[1]!)}`); out.off.push(...off);
      if (!m || !off.length) continue;   // bez dat je večer zrušený úplně
    }
    if (when) range = parseRange(when);   // prázdná první buňka = pořád stejné období
    const d = parseDays(days);
    if (!m || !range || !d) { out.odd.push({ from: range?.[0] ?? null, to: range?.[1] ?? null, days: d ?? span(1, 0), text: c.filter(Boolean).join(', ') }); continue; }
    const note = what.slice(m[0].length).trim();
    out.rows.push({ from: range[0], to: range[1], days: d, hours: { from: `${two(m[1]!)}:${m[2]}`, to: `${two(m[3]!)}:${m[4]}` }, evening: Number(m[1]) >= 16, note: /mimo provoz/i.test(note) ? '' : note });
  }
  return out;
}
/** hodiny pro jeden den; přesnější datum má přednost před obdobím a období před „denně“ */
export function hoursOn(t: Timetable | undefined, date: string): { day: Hours | null; evening: Hours | null; note: string } {
  const valid = (r: When) => r.days.includes(weekday(date)) && (!r.from || r.from <= date) && (!r.to || r.to >= date), rank = (r: When) => (r.from && r.from === r.to ? 2 : r.from || r.to ? 1 : 0);
  const pick = (evening: boolean) => (t?.rows ?? []).filter((r) => r.evening === evening && valid(r)).sort((a, b) => rank(b) - rank(a))[0], d = pick(false), e = pick(true), odd = t?.odd.find(valid);
  // večer s poznámkou, které nerozumíme, neslibujeme; její znění ukáže zpráva
  return { day: d?.hours ?? null, evening: e && !e.note && !t!.off.includes(date.slice(5)) ? e.hours : null, note: e?.note ? `Večerní lyžování podle webu: ${clock(e.hours)}, ${e.note}.` : !d && odd ? `Provozní doba podle webu: ${odd.text}.` : '' };
}

export interface Lifts { snowCm: number | null; summer: boolean; lifts: Item<LiftInfo>[]; hours: Record<string, Timetable> }
export function parseLifts(html: string): Lifts {
  const lifts = table(html, 'Lanovka / vlek', 7, 4).map((c): Item<LiftInfo> => {
    const code = text(c[1]!).toUpperCase(), id = `vlek:${code.toLowerCase()}`, { open: _, ...known } = CATALOG.lifts.find((x) => x.id === id) ?? l('', code, '', 0, 0, null), { area, ...rest } = known, L = int(c[5]!, 'm'), fix = DELKA[id];
    return { ...rest, ...(area && { area }), name: text(c[4]!).replace(/^Lanová dráha /, 'Lanovka '), lengthM: fix && L === fix[0] ? fix[1] : L ?? (known.lengthM || null), perHour: int(c[6]!, 'os\\./h') ?? (known.perHour || null), state: parseState(c[0]!, `lanovka ${code}`) };
  });
  const hours: Lifts['hours'] = {};
  for (const m of html.matchAll(/<table class="table table-striped">([\s\S]*?)<\/table>/g)) {
    const head = text(m[1]!.match(/<th[^>]*>([\s\S]*?)<\/th>/)?.[1] ?? '').toLowerCase(), x = lifts.find((q) => q.name.startsWith('Lanovka ') && head === q.name.toLowerCase().replace('lanovka', 'lanová dráha'));
    if (x) hours[x.id] = parseTimetable(m[1]!);
  }
  return { snowCm: parseSnow(html), summer: /Přepnout na zimu/.test(html), lifts: lifts.sort(byCode), hours };
}

const clock = (h: Hours) => `${h.from.replace(/^0/, '').replace(':', '.')}–${h.to.replace(/^0/, '').replace(':', '.')}`;
const ahead = (date: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${date}T12:00:00Z`) + (i + 1) * 24 * 60 * MIN).toISOString().slice(0, 10));
/** Zprávu dne areál nemá, skládáme ji z tabulek. Jen to, co stránka neukazuje jinde: sníh, lanovky s jinou dobou a dny bez večerního lyžování. */
export function message(t: Pistes | null, v: Lifts | null, date: string): string | null {
  const out: string[] = [], a = v?.hours['vlek:a'], main = hoursOn(a, date), cm = v?.snowCm ?? t?.snowCm, runs = (x: Item<LiftInfo>) => x.state !== false;
  if (v?.summer) out.push('Web areálu je přepnutý na letní provoz.');
  if (cm) out.push(`Areál hlásí ${cm} cm sněhu.`);
  for (const x of v?.lifts ?? []) { const own = hoursOn(v!.hours[x.id], date).day; if (runs(x) && own && main.day && clock(own) !== clock(main.day)) out.push(`${x.name} jezdí ${clock(own)}.`); }
  const evenings = (d: string) => (a?.rows.some((r) => r.evening) && a.off.includes(d.slice(5)) ? d : null);
  if (evenings(date)) out.push('Dnes večer se nelyžuje.'); else if (evenings(ahead(date, 1)[0]!)) out.push('Zítra se večer nelyžuje.');
  for (const days of new Set([...(t?.pistes ?? []), ...(v?.lifts ?? [])].flatMap((x) => (typeof x.state === 'boolean' ? [] : [x.state.join()])))) { const d = days.split(',').map(Number); out.push(`Část areálu jezdí jen ${days === '6,0' ? 'o víkendu' : `od ${CELY[d[0]!]} do ${CELY[d.at(-1)!]}`}.`); }
  if (main.note) out.push(main.note);
  return shorten(out.join(' '));
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const [trate, lanovky] = await Promise.all([attempt(cached('lipno:trate', 5 * MIN, async () => parsePistes(await getText(TRATE)))), attempt(cached('lipno:lanovky', 5 * MIN, async () => parseLifts(await getText(LANOVKY))))]);
  const t = val(trate), v = val(lanovky), date = prague(now).date, main = hoursOn(v?.hours['vlek:a'], date), day = main.day ?? DAY;
  // vlastní hodiny jen lanovce, která jezdí jinak než Lipno Express; večer jezdí jen on
  const own = (x: LiftInfo): LiftInfo => { const h = hoursOn(v?.hours[x.id], date).day; return h && clock(h) !== clock(day) ? { ...x, hours: { day: h, evening: null } } : x; };
  // web počítá s tím, že zítra bude jako dnes; Silvestr a další dny bez večera mu proto řekneme
  // a když se dnes večer nejezdí, vezmeme hodiny z nejbližšího večera, ať je vidět aspoň ten zítřejší
  const next = [date, ...ahead(date, 14)], eve = (d: string) => hoursOn(v?.hours['vlek:a'], d).evening, night = next.map(eve).find(Boolean) ?? null, off = night ? next.filter((d) => !eve(d)) : [];
  const error = [err(trate), err(lanovky)].filter(Boolean).join('; '), fetched = [at(trate), at(lanovky)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Lipno', url: TRATE, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: night, ...(off.length && { eveningOff: off }), message: message(t, v, date), summed: true,
      pistes: t ? settle<PisteInfo>(t.pistes, date) : CATALOG.pistes, lifts: (v ? settle<LiftInfo>(v.lifts, date) : CATALOG.lifts).map(own),
      // plán po dnech ani konec sezony areál nezveřejňuje
      plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, page: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Skiareál Lipno', pageUrl: `${LIPNO}/webkamery-na-lipne/${page}.html`, snapshot: null, allowed: false, ...x });

export const lipno: Areal = {
  load,
  orp: '3103',   // Český Krumlov
  // Blízko areálu sníh ani teplotu nikdo neměří. Vyšší Brod leží v údolí 7 km daleko a o 180 m níž než dolní stanice, proto z něj bereme jen sníh v krajině a za teplotu na svahu ho nevydáváme.
  stations: [{ id: 'snih', name: 'Vyšší Brod', elevation: 559, wsi: '0-203-0-11549', rainWsi: null }],
  cameras: [
    cam('express-nahore', 'Výstup lanovky Lipno Express', '10-vystup-lanovky-lipno-express'), cam('yetti', 'Restaurant U Yettiho', '14-restaurant-u-yettiho'), cam('stezka', 'Stezka korunami stromů', '5-stezka-korunami-stromu'),
    cam('areal', 'Areál Lipno', '15-areal-lipno'), cam('kralovstvi-lesa', 'Království lesa', '13-kralovstvi-lesa', live('https://g0.ipcamlive.com/player/player.php?alias=5afd345fa07a3')),
  ],
};
