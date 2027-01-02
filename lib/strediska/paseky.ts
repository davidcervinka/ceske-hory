/**
 * Skiareál Paseky nad Jizerou (skipaseky.cz). Celý stav je na jedné stránce: dole tabulky s časem poslední aktualizace, které areálu dodává Sitour CZ (Holidayinfo), nahoře ručně psaná zpráva s vlastním datem.
 * Stav platí pro celý den, „v provozu“ svítí i ve tři čtvrtě na dvanáct v noci; jestli se jezdí právě teď, rozhoduje provozní doba.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import { calm, sentences } from './herlikovice.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const PASEKY = 'https://www.skipaseky.cz', STAV = `${PASEKY}/cs/aktualne-z-arealu`, VECER = `${PASEKY}/cs/ski-areal/vecerni-lyzovani`;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Tabulky i zpráva nesou datum poslední úpravy. Starší než tři dny už o dnešku nic neříkají. */
const STALE = 3 * DAY;
const HOURS: Hours = { from: '08:00', to: '16:00' };
const bad = (what: string) => new Error(`skipaseky.cz: ${what}`);

/* ---------- známý seznam ---------- */
/** strany areálu podle lanovek; parkoviště P1 patří k lanovce Paseky, P4 k Pizáru */
const PAS = 'Paseky', PIZ = 'Pizár';
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, area: string, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (code: string, name: string, lengthM: number, perHour: number, area: string, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Opsáno z tabulek areálu 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. Večer se jezdí jen na Johance s vlekem B. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Prdecká magistrála', 'modra', 1600, PAS), p('2', 'Potůček', 'cervena', 600, PAS), p('3', 'Víťova', 'cervena', 1250, PAS),
    p('4', 'Strýčkova', 'cervena', 900, PIZ), p('5', 'Jindrovka I.', 'cervena', 800, PIZ), p('6', 'Jindrovka II.', 'cervena', 800, PIZ), p('7', 'Turistická', 'modra', 1150, PIZ), p('8', 'Superturistická', 'modra', 1350, PIZ),
    p('9', 'Zvonička', 'cervena', 1200, PAS), p('10', 'Johanka', 'modra', 230, PAS, true), p('11', 'Pepíček', 'modra', 190, PIZ),
  ],
  lifts: [
    l('A', 'LD Paseky', 1150, 2200, PAS, 4), l('B', 'Dětský vlek Johanka', 280, 400, PAS, null, true), l('C', 'LD Pizár', 750, 2240, PIZ, 4),
    l('D', 'Dětský vlek Pepíček', 190, 400, PIZ), l('E', 'Dětský pás u P4', 50, 1200, PIZ), l('F', 'Dětský pás u P1', 45, 1200, PAS),
  ],
};

/* ---------- tabulky ---------- */
const look = <T>(map: Record<string, T>, key: string): T | null => (Object.hasOwn(map, key) ? map[key]! : null);
const SLOVA: Record<string, boolean> = { 'v provozu': true, 'otevřená': true, 'mimo provoz': false, 'zavřená': false }, IKONY: Record<string, boolean> = { 'provoz-vprovozu.png': true, 'provoz-mimoprovoz.png': false };
const BARVY: Record<string, Difficulty> = { 'sjezdovka-modra.png': 'modra', 'sjezdovka-cervena.png': 'cervena', 'sjezdovka-cerna.png': 'cerna' };
const icon = (cell: string): string => cell.match(/<img[^>]*\ssrc="[^"]*?([^"/?]+)(?:\?[^"]*)?"/)?.[1] ?? '', word = (cell: string, k: 'alt' | 'title') => decode(cell.match(new RegExp(`<img[^>]*\\s${k}="([^"]*)"`))?.[1] ?? '').trim().toLowerCase();
/** Obrázek, popisek i nápověda musí říkat totéž. Neznámý obrázek, jiné slovo nebo rozpor = nevíme, nikdy ne „zavřeno“. */
export function parseState(cell: string): boolean | null {
  const a = look(IKONY, icon(cell)), b = look(SLOVA, word(cell, 'alt')), c = look(SLOVA, word(cell, 'title'));
  return a === b && b === c ? a : null;
}
/** nadpis, odstavec s provozní dobou a řádky tabulky pod ním */
function table(html: string, heading: string, cols: number, min: number): { intro: string; rows: string[][] } {
  const m = html.match(new RegExp(`<h3[^>]*>\\s*${heading}\\s*</h3>([\\s\\S]*?)<table[^>]*>([\\s\\S]*?)</table>`)); if (!m || /<h3/.test(m[1]!)) throw bad(`chybí tabulka „${heading}“`);
  const rows = [...m[2]!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => c.length);
  if (rows.length < min) throw bad(`v tabulce „${heading}“ je jen ${rows.length} řádků`);
  if (rows.some((c) => c.length !== cols)) throw bad(`tabulka „${heading}“ má jiné sloupce`);
  return { intro: text(m[1]!), rows };
}
/** „LD Paseky <span>(Leitner SA4)</span>“ → jméno a poznámka v závorce zvlášť */
const named = (cell: string) => ({ name: text(cell.replace(/<span[\s\S]*?<\/span>/g, ' ')), note: text(cell.match(/<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '') });
const num = (cell: string): number | null => { const n = Number(text(cell).replace(/ /g, '')); return Number.isInteger(n) && n > 0 ? n : null; };
/**
 * Řádek tabulky → položka seznamu. Rozhoduje jméno, teprve pak písmeno: areál vleky přeznačuje (ve zprávě nahoře má Pepíček E a pás u P1 písmeno D, v tabulce a na mapě D a F),
 * a kdyby totéž udělal v tabulce, rozsvítila by se na mapě jiná čára.
 */
function match<T extends { id: string; code: string; name: string }>(known: T[], rows: { code: string; name: string }[]): (T | undefined)[] {
  const by = rows.map((r) => known.find((k) => k.name.toLowerCase() === r.name.toLowerCase())), taken = new Set(by);
  return by.map((k, i) => k ?? known.find((x) => x.code === rows[i]!.code && !taken.has(x)));
}
const areaOf = (s: string) => (/Paseky/.test(s) ? PAS : /Pizár/.test(s) ? PIZ : undefined);

const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = String.raw`${T}\s*(?:[–-]|do|až)\s*${T}`;
const span = (s: string): Hours | null => { const all = [...s.matchAll(new RegExp(SPAN, 'g'))].map((m): Hours => ({ from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` })), h = all[0]; return h && h.from < h.to && all.every((x) => x.from === h.from && x.to === h.to) ? h : null; };
export interface Page {
  updatedAt: number; hours: Hours | null;
  /** výška sněhu za celý areál ze záhlaví webu */
  snowCm: number | null;
  /** areál má v záhlaví vypnutý provoz nebo to píše ve zprávě */
  off: boolean;
  /** ručně psaná zpráva: kdy ji areál upravil (bez data čas tabulek, když je z textu vidět, že je čerstvá), její věty a zvlášť ty o večerním lyžování */
  notice: { at: number | null; lines: string[]; night: string[] };
  pistes: PisteInfo[]; lifts: LiftInfo[];
}
/** ze zprávy bez data nebo starší než tři dny nebereme hodiny, výšky sněhu ani pokyny; rozpis večerů platí na celou sezonu */
const isFresh = (at: number | null, now: number) => at !== null && now - at < STALE;
const two = (s: string) => s.padStart(2, '0');
/** nejbližší rok k dnešku, když ho areál nenapíše; neplatné datum = null */
function iso(d: string, m: string, y: string | undefined, now: number): string | null {
  const t = (y ? [Number(y)] : [-1, 0, 1].map((k) => Number(prague(now).date.slice(0, 4)) + k)).map((x) => Date.UTC(x, Number(m) - 1, Number(d), 12)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]!, r = new Date(t).toISOString().slice(0, 10);
  return Number(r.slice(8)) === Number(d) && Number(r.slice(5, 7)) === Number(m) ? r : null;
}
/** dny, které věta jmenuje („1. 1. 2027 bude skiareál…“), z rozmezí poslední */
const dates = (s: string, now: number): string[] => [...s.matchAll(/(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?/g)].flatMap((m) => iso(m[1]!, m[2]!, m[3], now) ?? []);
const shift = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Řádek „Upraveno…“ areál někdy smaže. Zprávě pak věříme, jen když sama mluví o těchhle dnech: jmenuje den od včerejška do týdne dopředu, počítáno od aktualizace tabulek. */
const current = (lines: string[], updatedAt: number): boolean => { const d = prague(updatedAt).date; return lines.some((s) => dates(s, updatedAt).some((x) => x >= shift(d, -1) && x <= shift(d, 7))); };
const NIGHT = /(?:noční|večerní)\p{L}* lyžov/iu;
export function parsePage(raw: string, now: number): Page {
  // v poznámce šablony zůstala vypnutá souhrnná tabulka s vlastním stavem, výškou sněhu a hodinami
  const html = raw.replace(/<!--[\s\S]*?-->/g, ''), u = html.match(/Datum poslední aktualizace:\s*(\d{1,2})\. ?(\d{1,2})\. ?(\d{4}), ?(\d{1,2}):(\d\d)/), updatedAt = u && pragueStamp(`${u[3]}${two(u[2]!)}${two(u[1]!)}`, `${two(u[4]!)}${u[5]}00`);
  if (!updatedAt) throw bad('tabulky nemají čas aktualizace');
  const L = table(html, 'Lanovky a lyžařské vleky', 6, 4), S = table(html, 'Sjezdovky', 4, 6);
  const lr = L.rows.map((c) => ({ c, code: text(c[1]!).toUpperCase(), ...named(c[2]!) })), pr = S.rows.map((c) => { const { name, note } = named(c[1]!), m = name.match(/^(\d{1,2}[a-z]?)\. ?(.+)$/); if (!m) throw bad(`sjezdovka bez čísla („${name}“)`); return { c, code: m[1]!, name: m[2]!, note }; });
  if (lr.some((x) => !/^[A-Z]\d?$/.test(x.code) || !x.name)) throw bad('vlek bez písmena nebo jména');
  const lk = match(CATALOG.lifts, lr), pk = match(CATALOG.pistes, pr);
  const lifts = lr.map(({ c, code, name }, i): LiftInfo => ({ ...(lk[i] ?? { id: `vlek:${code.toLowerCase()}`, area: areaOf(name) }), code, name, lengthM: num(c[3]!), perHour: num(c[4]!), seats: Number(icon(c[0]!).match(/^piktogram-lanovka(\d)\.png$/)?.[1]) || null, open: parseState(c[5]!) }));
  const pistes = pr.map(({ c, code, name, note }, i): PisteInfo => {
    const known = pk[i], difficulty = look(BARVY, icon(c[0]!)) ?? known?.difficulty; if (!difficulty) throw bad(`neznámá obtížnost (sjezdovka ${code})`);
    return { ...(known ?? { id: `sjezdovka:${code}`, lit: false, snowCm: null, snowType: null }), code, name, difficulty, lengthM: num(c[2]!), open: parseState(c[3]!), area: areaOf(note) ?? known?.area };
  });
  // jeden nejasný stav je výjimka, samé nejasné znamenají jinou stránku
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw bad('stavu sjezdovek a vleků nerozumíme');

  const i = html.indexOf('id="aktualne"'), end = html.indexOf('<div class="uk-section', i), all = i < 0 ? [] : sentences(html.slice(html.indexOf('>', i) + 1, end < 0 ? undefined : end)).flatMap((s) => s.split(/(?<=["“”]\.) (?=\p{Lu})/u)), n = all.findIndex((s) => /^(?:noční|večerní) lyžování$/i.test(s));
  const stamp = all.map((s) => s.match(/^Upraveno:? (\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?(?: ?,| v)? (\d{1,2})[:.](\d\d)/)).find(Boolean), day = stamp && iso(stamp[1]!, stamp[2]!, stamp[3], now);
  const lines = (n < 0 ? all : all.slice(0, n)).filter((s) => !NIGHT.test(s)), head = lines.find((s) => /^(?:ski)?areál\P{L}/iu.test(s) && s === s.toUpperCase()) ?? '';
  // „Upraveno“ v jiném tvaru datum má, jen ho neumíme přečíst; to není totéž jako žádné
  const at = day ? pragueStamp(day.replaceAll('-', ''), `${two(stamp![4]!)}${stamp![5]}00`) : !all.some((s) => /^upraveno/i.test(s)) && current(lines, updatedAt) ? updatedAt : null, fresh = isFresh(at, now);
  return {
    updatedAt, hours: (fresh ? span(head) : null) ?? span(L.intro), snowCm: Number(text(html).match(/Výška sněhu: ?(\d{1,3}) ?cm/)?.[1]) || null,
    off: /picto-switch-off\b/.test(html) || (fresh && /^(?:ski)?areál.{0,20}(?:mimo provoz|zavřen)/i.test(head)),
    notice: { at, lines, night: [...all.slice(0, n < 0 ? undefined : n).filter((s) => NIGHT.test(s)), ...(n < 0 ? [] : all.slice(n + 1))] }, pistes, lifts,
  };
}

/* ---------- výška sněhu ze zprávy ---------- */
/** „technicky zasněženou (cca 80 cm) červenou sjezdovkou Víťova (3)“ → výška u té jedné sjezdovky. Věta o dvou tratích nebo se dvěma výškami nic neurčuje. */
export function parseDepths(lines: string[]): Map<string, { cm: number; tech: boolean }> {
  const out = new Map<string, { cm: number; tech: boolean }>();
  for (const s of lines) {
    const cm = [...s.matchAll(/(\d{1,3}) ?cm/g)], who = CATALOG.pistes.filter((x) => s.includes(`${x.name} (${x.code})`));
    if (cm.length === 1 && who.length === 1) out.set(who[0]!.id, { cm: Number(cm[0]![1]), tech: /technick/i.test(s) });
  }
  return out;
}

/* ---------- večerní lyžování ---------- */
/** from = první večer, null = už běží; days: 0 = pondělí */
export interface Evening { hours: Hours; from: string | null; days: number[] }
const DNY = ['pondělí', 'úter(?:ý|ek|ky|ka)', 'střed[auy]', 'čtvrt(?:ek|ky|ka)', 'pát(?:ek|ky|ku)', 'sobot[auy]', 'neděl[ei]'], WD = DNY.join('|'), dayIndex = (w: string) => DNY.findIndex((d) => new RegExp(`^${d}$`).test(w));
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const weekdayOf = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
/** „Noční lyžování bude spuštěno od soboty 2. ledna 2027, probíhá vždy ve středu - pátek - sobotu od 16:30 do 20:30.“ Čemu nerozumíme celému, to je null: radši žádný večer než špatný. undefined = o večeru se tu nepíše */
export function parseEvening(night: string[], now: number): Evening | null | undefined {
  if (!night.length) return undefined;
  const s = night.join(' ').toLowerCase(), hours = span(s), rule = night.find((x) => /vždy|každ|pravideln|denně/i.test(x))?.toLowerCase() ?? '';
  if (!hours || /zruš|nekon|neprob|nebude|nejezd|odvol|ukonč|přeruš|mimo provoz|kromě|vyjma/.test(s)) return null;
  const dates = [...s.matchAll(new RegExp(String.raw`(?:(${WD}) )?(\d{1,2})\. ?(?:(\d{1,2})\.|(${MESICE.join('|')})) ?(\d{4})?`, 'g'))].map((m) => ({ wd: m[1], date: iso(m[2]!, m[3] ?? String(MESICE.indexOf(m[4]!) + 1), m[5], now), before: s.slice(0, m.index) }));
  // jediné datum smí být začátek; den v týdnu u něj musí sedět, jinak je v něm překlep
  if (dates.length > 1 || dates.some((d) => !d.date || (d.wd && dayIndex(d.wd) !== weekdayOf(d.date)) || !/(?:spuštěn|z[aá]h[aá]j|začín|začn|startuj)\p{L}*(?: (?:od|v|ve|dne))*\s*$/u.test(d.before))) return null;
  const list = rule.replace(new RegExp(String.raw`^.*?(?=vždy|každ|pravideln|denně)`), ''), days = [...list.matchAll(new RegExp(WD, 'g'))].map((m) => dayIndex(m[0]));
  // „středa - pátek“ může být rozmezí i výčet; tři dny spojené pomlčkami jsou výčet, stejně to píše i stránka o večerním lyžování
  if (days.length === 2 && new RegExp(`(?:${WD}) ?[–-] ?(?:${WD})`).test(list)) return null;
  const every = !days.length && /denně|každý den|každý večer/.test(list); if (!days.length && !every) return null;
  return { hours, from: dates[0]?.date ?? null, days: every ? [0, 1, 2, 3, 4, 5, 6] : [...new Set(days)].sort() };
}
/** jen obsah stránky, ať se do něj nepletou nabídka a patička; ceny a skupiny k termínům nepatří */
export function parseEveningPage(raw: string): string[] {
  const html = raw.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, ''), i = html.indexOf('<main'), all = i < 0 ? [] : html.slice(html.indexOf('>', i) + 1, html.indexOf('</main>', i)).split(/<\/(?:p|h\d|li|div)>|<br[^>]*>/).map(text); if (!all.some((s) => NIGHT.test(s))) throw bad('stránka o večerním lyžování vypadá jinak');
  return all.filter((s) => !/cena|skupin/i.test(s) && (NIGHT.test(s) || new RegExp(`^${SPAN}$`).test(s)));
}
/** večery na deset dní dopředu od dneška */
export const eveningDays = (e: Evening, now: number): string[] => { const today = Date.parse(`${prague(now).date}T12:00:00Z`); return Array.from({ length: 10 }, (_, k) => new Date(today + k * DAY).toISOString().slice(0, 10)).filter((d) => (!e.from || d >= e.from) && e.days.includes(weekdayOf(d))); };

/* ---------- zpráva ---------- */
const clock = (h: string) => h.replace(/^0/, '').replace(':', '.'), KDY = ['v\u00a0pondělí', 'v\u00a0úterý', 've středu', 've čtvrtek', 'v\u00a0pátek', 'v\u00a0sobotu', 'v\u00a0neděli'];
/** nadpisy, omluvy a věty o tom, co jede: to stránka ukazuje sama. Vynecháváme i větu o dětských vlecích, protože v ní mají jiná písmena než v tabulce a na mapě. */
const ROUTINE = /^(?:upraveno|mapa otevřených|(?:ski)?areál\P{L}|v\u0020provozu |spodní stanice|dětsk|pojízdn|vleky? [a-f]\P{L})|omlouv|je níže/iu;
/** 0 = co nejde, omezení a parkování; 1 = dnešek a zítřek; 2 = ostatní; 3 = testování lyží a akce */
function rank(s: string, today: string, now: number): number {
  if (/testov|závod|\bakce\b|program/iu.test(s)) return 3;
  return /nejezd|nejede|uzavřen|zavřen|mimo provoz|omezen|park(?:ov|uj)|\bP\d\b/iu.test(s) ? 0 : dates(s, now).some((d) => d === today || d === shift(today, 1)) ? 1 : 2;
}
/** „Vlek E a F již není strojově upravován“: písmena platí jen uvnitř zprávy, tabulka i mapa mají jiná. Najdeme si v ní, co znamenají, a řekneme to jménem; když to nejde, větu vynecháme. */
export function ungroomed(lines: string[]): string | null {
  const say = lines.map((s) => s.match(/(?:^|\. )Vleky? ([A-F])(?: a ([A-F]))? (?:již |už )?(?:není|nejsou) strojově (?:upravován|upraven)[aoy]?(?: z důvodu (malé sněhové pokrývky))?\.?$/iu)).find(Boolean); if (!say) return null;
  const names = [say[1], say[2]].filter(Boolean).map((c) => { const m = lines.join(' ').match(new RegExp(`(dětský vlek \\p{Lu}\\p{L}+|pojízdný pás) \\(${c!.toUpperCase()}\\)(?: u parkoviště P?(\\d))?`, 'iu')); return m && (/^pojízdný/i.test(m[1]!) ? m[2] && `dětský pás u\u00a0P${m[2]}` : `d${m[1]!.slice(1)}`); });
  return names.every((x): x is string => !!x) ? `${names.join(' a\u00a0').replace(/^d/, 'D')} už areál strojově neupravuje${say[3] ? ', je tam málo sněhu' : ''}.` : null;
}
const LIMIT = 300;
export function message(x: Page, e: Evening | null | undefined, now: number): string | null {
  const today = prague(now).date, out: string[] = [], cite: string[] = [];
  if (e) out.push(`Večer se jezdí na Johance ${e.from && e.from > today ? `od ${Number(e.from.slice(8))}.\u00a0${Number(e.from.slice(5, 7))}. ` : ''}${e.days.length === 7 ? 'denně' : `vždy ${e.days.map((d) => KDY[d]).join(', ').replace(/, ([^,]*)$/, ' a\u00a0$1')}`} od ${clock(e.hours.from)} do ${clock(e.hours.to)}.`);
  // čemu o večeru nerozumíme, to ocitujeme
  else if (e === null) cite.push(...x.notice.night.filter((s) => NIGHT.test(s) && !/^\P{Ll}+$/u.test(s)));
  const fresh = isFresh(x.notice.at, now), end = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
  if (x.snowCm && !(fresh && parseDepths(x.notice.lines).size)) out.push(`Areál hlásí ${x.snowCm}\u00a0cm sněhu.`);
  const items: { s: string; at: number }[] = []; let last: (typeof items)[number] | null = null;
  if (fresh) for (const raw of x.notice.lines) {
    const s = calm(raw.replace(/^upozornění! */i, '').replace(/^\*+ */, '')), d = dates(s, now), at = rank(s, today, now);
    // „Sjezdovka je oficiálně uzavřena“ bez předchozí věty neříká která
    if (/^(?:sjezdovka|lanovka) (?:je|není|bude) /i.test(s)) { if (last) { last.s = `${end(last.s)} ${s}`; last.at = Math.min(last.at, at); } continue; }
    last = s && !ROUTINE.test(s) && !(d.length && d.every((y) => y < today)) ? { s, at } : null; if (last) items.push(last);
  }
  // Bereme je od nejdůležitější; ta, která se už nevejde, uvolní místo kratší. Tři znaky padnou na mezeru a uvozovky.
  const own = out.join(' '), vlek = fresh ? ungroomed(x.notice.lines) : null, by = (a: number, b: number) => items.filter((y) => y.at >= a && y.at <= b).sort((y, z) => y.at - z.at).map((y) => y.s);
  const queue = [...new Set([...cite, ...by(0, 0), ...(vlek ? [vlek] : []), ...by(1, 3)].map(end))]; let left = LIMIT - own.length - 3;
  const pick = queue.filter((y) => y.length < left && (left -= y.length + 1) >= 0);
  // vlastní věty bez uvozovek, slova areálu v nich
  const quote = pick.filter((y) => y !== vlek).join(' ') || (!pick.length && queue.length && shorten(queue[0]!, left));
  return [own, quote && `„${quote}“`, vlek && pick.includes(vlek) && vlek].filter(Boolean).join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const page = await attempt(cached('paseky:stav', 5 * MIN, async () => parsePage(await getText(STAV), now))), x = val(page);
  const stale = !!x && now - x.updatedAt > STALE, clash = !!x && x.off && [...x.pistes, ...x.lifts].some((y) => y.open), ok = x && !stale && !clash ? x : null;
  // stálou stránku o večerech čteme, jen když aktuální zpráva o nich mlčí
  let eve = ok ? parseEvening(ok.notice.night, now) : null; if (eve === undefined) eve = parseEvening(val(await attempt(cached('paseky:vecer', HOUR, async () => parseEveningPage(await getText(VECER))))) ?? [], now) ?? undefined;
  const depths = ok && isFresh(ok.notice.at, now) ? parseDepths(ok.notice.lines) : new Map<string, never>(), known = <Q extends { open: boolean | null }>(a: Q[]): Q[] => (ok ? a : a.map((y) => ({ ...y, open: null })));
  const nights = eve ? eveningDays(eve, now) : [];
  const error = [err(page), stale && `skipaseky.cz neaktualizoval stav sjezdovek od ${prague(x.updatedAt).date}`, clash && 'skipaseky.cz hlásí areál mimo provoz, v tabulkách má ale otevřeno'].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Paseky', url: STAV, ok: !error, fetchedAt: at(page), dataAt: x?.updatedAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: x?.hours ?? HOURS, hoursEvening: eve && nights.length ? eve.hours : null, ...(nights.length ? { eveningDays: nights } : {}), message: ok ? message(ok, eve, now) : null, summed: true,
      pistes: known(merge(CATALOG.pistes, x?.pistes ?? null)).map((y) => { const d = depths.get(y.id); return d ? { ...y, snowCm: d.cm, snowType: d.tech ? 'technický sníh' : null } : y; }), lifts: known(merge(CATALOG.lifts, x?.lifts ?? null)),
      plan: [], seasonEnd: null,   // plán po dnech ani konec sezony areál nezveřejňuje
    },
    sources,
  };
}

/** Kamery běží přes netair.net; svolení ukazovat snímky nemáme, proto jen odkazy na stránku areálu. */
const net = (id: string) => live(`https://cams-1.netair.net/paseky-nad-jizerou-${id}/embed.html`);
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${PASEKY}/cs/ski-areal/kamery`, snapshot: null, allowed: false, ...x });

export const paseky: Areal = {
  load,
  orp: '5104',   // Jilemnice
  stations: [
    // 2,5 km severozápadně od horní stanice lanovky Paseky a jen o 30 m níž; měří teplotu, vlhkost a sníh
    { id: 'stred', name: 'Příchovice', elevation: 830, wsi: '0-203-0-10501066001', rainWsi: null },
    // 5 km jižně, výškou odpovídá spodku sjezdovek; teplotu neměří, bereme z ní jen sníh pro mapu. Dolní stanici lanovek žádné měření neodpovídá, tam platí předpověď
    { id: 'snih', name: 'Vysoké nad Jizerou', elevation: 695, wsi: '0-203-0-10501078001', rainWsi: null },
  ],
  cameras: [cam('paseky-dole', 'LD Paseky, dolní stanice', 'u parkoviště P1', net('vlek-dolni-stanice')), cam('paseky', 'LD Paseky', 'lanovka Paseky', net('vlek-lanovka')), cam('pizar-dole', 'LD Pizár, dolní stanice', 'u parkoviště P4', net('pizar-dolni-stanice')), cam('turisticka', 'Sjezdovka Turistická', 'Pizár', net('pizar-bosna')), cam('panorama', 'Panorama areálu', 'Skiareál Paseky', net('vlek-garaz'))],
};
