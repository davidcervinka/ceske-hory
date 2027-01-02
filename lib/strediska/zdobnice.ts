/**
 * Ski centrum Zdobnice (skizdobnice.cz). Stav sjezdovek a vleků je na stránce Sjezdovky a vleky; výška sněhu, provozní doba a novinky s datem na úvodní.
 * Stav říká jen obrázek otev1.png nebo zav1.png, bez popisku. Kdy se naposledy změnil, areál neuvádí a server to neposílá ani v hlavičce.
 * Je denní, ne okamžitý: 30. 12. 2026 ve 23:51 bylo v seznamu totéž co druhý den dopoledne. Jestli se zrovna jezdí, proto říká až provozní doba.
 * Teplotu z úvodní stránky nebereme: je u ní ikona OpenWeatherMap, teploměr v areálu to není.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { current } from './knezicky-vrch.ts';
import { merge } from './spindl.ts';
import { parseDates } from './spicak.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const ZDOBNICE = 'https://www.skizdobnice.cz', STAV = `${ZDOBNICE}/aktualne_sjezdvlek.php`;
const MIN = 60_000, DAY = 1440 * MIN;
/** každý den 9:00–16:00 podle novinky z 25. 12. 2026; platí, jen když se úvodní stránka nedá přečíst */
const HOURS: Hours = { from: '09:00', to: '16:00' };

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null });
const l = (code: string, name: string, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM: null, perHour: null, seats: null, open: null, lit });
/**
 * Názvy, čísla a délky ze seznamu areálu 31. 12. 2026, barvy z jeho mapy. Stav z tohoto seznamu nikdy neplyne.
 * Dětské jsou na mapě modré; svou barvu mají proto, že 50 m u provazových vleků samo o sobě neznamená, že se ve Zdobnici jezdí.
 * Večer se jezdí na Hlavní (stránka Sjezdovky a vleky) vlekem A (ceník má jen „Večerní vlek A“). Délky ani kapacity vleků areál neuvádí, pás je bez písmene.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'Hlavní', 'modra', 500, true), p('2', 'Parková', 'modra', 200), p('2a', 'Spojovací', 'modra', 200), p('3', 'Loučky', 'modra', 200), p('4', 'Valčenka', 'cervena', 650), p('5', 'Dětská', 'detska', 50), p('6', 'Dětské hřiště', 'detska', 50)],
  lifts: [l('A', 'Vlek TLV', true), l('B', 'Vlek EPV'), l('C', 'Vlek Swoboda'), l('D', 'Provazový vlek'), l('E', 'Provazový vlek školka'), l('P', 'Dětský pojízdný pás')],
};

const bad = (what: string) => new Error(`skizdobnice.cz: ${what}`);
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim(), capital = (s: string) => s.charAt(0).toLocaleUpperCase('cs') + s.slice(1);
/** Komentáře pryč (areál v nich nechává staré řádky) a každá mezera jen jedna: zmenšené HTML láme řádky i uvnitř značek. */
const flat = (html: string) => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ');

/* ---------- sjezdovky a vleky ---------- */
/** Rozhoduje název obrázku. Jiný nebo žádný je null, nikdy „zavřeno“. */
export function parseIcon(html: string): boolean | null {
  const f = html.match(/<img\b[^>]*?\bsrc ?= ?["']?[^"' >]*?([\w-]+)\.(?:png|gif|jpe?g|svg|webp)/i)?.[1]?.toLowerCase();
  return f === undefined ? null : /^otev\d*$/.test(f) ? true : /^zav\d*$/.test(f) ? false : null;
}
/** část stránky pod nadpisem „Sjezdovky“, „Vleky“, „Večerní lyžování“; řádek = tučný popis a obrázek */
function rows(html: string, title: string): { label: string; open: boolean | null }[] {
  const part = html.split(/<h6\b[^>]*>/i).slice(1).find((x) => text(x.split(/<\/h6>/i)[0]!) === title); if (part === undefined) throw bad(`na stránce chybí ${title.toLowerCase()}`);
  return part.split(/<tr\b/i).slice(1).map((r) => ({ label: text(r.match(/<strong\b[^>]*>(.*?)<\/strong>/i)?.[1] ?? '').replace(/ ?:$/, ''), open: parseIcon(r) })).filter((r) => r.label);
}
/** dny večerního lyžování 0 = pondělí; null = nerozumíme nebo chybí */
export interface Night { open: boolean | null; days: number[] | null; hours: Hours | null }
/** extra = řádky, které na mapě nemáme a u kterých neznáme ani barvu */
export interface List { pistes: PisteInfo[]; lifts: LiftInfo[]; extra: string[]; night: Night }
export function parseList(raw: string): List {
  const html = flat(raw), extra: string[] = [], pistes: PisteInfo[] = [];
  for (const r of rows(html, 'Sjezdovky')) {
    const m = r.label.match(/^(.+?)(?: (\d+) ?m)? ?\((\d{1,2}[a-z]?)\)$/i), code = m?.[3]!.toLowerCase(), known = CATALOG.pistes.find((x) => x.code === code);
    if (!m || !known) { extra.push(m?.[1] ?? r.label); continue; }
    // pod číslem 3 by najednou byla Parková: mapa by otevřenou ukázala jinou sjezdovku
    if (CATALOG.pistes.some((x) => x !== known && fold(x.name) === fold(m[1]!))) throw bad(`areál přečísloval sjezdovky, pod číslem ${code} je teď ${m[1]}`);
    pistes.push({ ...known, name: m[1]!, lengthM: m[2] ? Number(m[2]) : known.lengthM, open: r.open });
  }
  const lifts = rows(html, 'Vleky').map((r): LiftInfo => {
    const m = r.label.match(/^(.+?)(?: ?\(([A-Z])\))?$/)!, code = m[2] ?? (/pás/i.test(r.label) ? 'P' : fold(r.label).charAt(0).toUpperCase()), known = CATALOG.lifts.find((x) => x.code === code && (m[2] || /pás/i.test(r.label)));
    return { ...(known ?? { ...l(code, ''), id: `vlek:${fold(m[1]!).replace(/[^a-z0-9]+/g, '-')}` }), name: capital(m[1]!), open: r.open };
  });
  if (pistes.length < 4 || lifts.length < 3) throw bad(`v seznamu je jen ${pistes.length} sjezdovek a ${lifts.length} vleků`);
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw bad('stavu na stránce nerozumíme');
  let night: Night = { open: null, days: null, hours: null };
  // bez řádku o večeru platí seznam dál, jen večer neslibujeme
  try { const r = rows(html, 'Večerní lyžování')[0]; if (r) night = { open: r.open, days: parseDays(r.label.replace(/\(.*$/, '').replace(/^.*lyžování/i, '')), hours: parseSpan(r.label) }; } catch { /* část na stránce není */ }
  return { pistes, lifts, extra, night };
}

/* ---------- hodiny a dny v týdnu ---------- */
/** „9:00 - 16:00“ i s okolním textem; dva různé časy v jednom řádku jsou null */
export function parseSpan(s: string): Hours | null {
  const all = [...s.matchAll(/(?<!\d)(\d{1,2})[:.](\d\d) ?(?:[-–]|do) ?(\d{1,2})[:.](\d\d)(?!\d)/g)]; if (all.length !== 1) return null;
  const [, a, b, c, d] = all[0]!, h = { from: `${a!.padStart(2, '0')}:${b}`, to: `${c!.padStart(2, '0')}:${d}` }; return toMinutes(h.from) < toMinutes(h.to) && Number(c) <= 24 ? h : null;
}
const DNY = [/^po(ndělí)?$/, /^út(erý)?$/, /^st(ředa|ředu)?$/, /^čt(vrtek)?$/, /^pá(tek)?$/, /^so(bota|botu)?$/, /^ne(děle|děli)?$/];
/** „čt a so“, „út,st,čt,so“, „čt-so“. Jedno cizí slovo a nevěříme celému; samotné „ne“ může být neděle i zápor. */
export function parseDays(s: string): number[] | null {
  const words = s.toLowerCase().replace(/ ?[-–] ?/g, '-').split(/[,;+. ]+/).filter((w) => w && !/^(a|v|ve|každý|každou)$/.test(w)); if (!words.length || (words.length === 1 && words[0] === 'ne')) return null;
  if (words.length === 1 && words[0] === 'denně') return DNY.map((_, i) => i);
  const out = new Set<number>();
  for (const w of words) {
    const [a, b = a] = w.split('-').map((x) => DNY.findIndex((re) => re.test(x))); if (a! < 0 || b! < 0 || w.split('-').length > 2) return null;
    for (let i = a!; ; i = (i + 1) % 7) { out.add(i); if (i === b) break; }
  }
  return [...out].sort((a, b) => a - b);
}

/* ---------- úvodní stránka ---------- */
/** date = den, kdy zpráva vyšla (RRRR-MM-DD) */
export interface News { date: string; title: string; text: string }
export interface Home { hours: Hours | null; hoursNote: string | null; snow: string | null; nightDays: number[] | null; nightHours: Hours | null; news: News[] }
export function parseHome(raw: string): Home {
  const html = flat(raw), box: Record<string, string> = {};
  for (const m of html.matchAll(/<dt\b[^>]*>(.*?)<\/dt> ?<dd\b[^>]*>(.*?)<\/dd>/gi)) box[text(m[1]!)] ??= text(m[2]!);
  const time = box['Provozní doba'], cm = box['Sníh']?.match(/^(\d+)(?: ?[-–] ?(\d+))? ?cm$/), top = cm && Number(cm[2] ?? cm[1]); if (time === undefined) throw bad('na úvodní stránce chybí provozní doba');
  // titulek ve <font>, pod ním datum s časem a v dalším řádku text
  const news = [...html.matchAll(/<font\b[^>]*>(.*?)<\/font>.*?<strong\b[^>]*> ?(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})[\d: ]*<\/strong>.*?<td\b[^>]*>(.*?)(?=<\/td>|<tr\b|<\/table>)/gi)].map((m): News => ({ date: `${m[4]}-${m[3]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`, title: text(m[1]!), text: text(m[5]!) }));
  const hours = parseSpan(time);
  return { hours, hoursNote: hours ? null : time || null, snow: top ? (cm[2] && cm[2] !== cm[1] ? `${cm[1]}–${cm[2]}` : cm[1]!) : null, nightDays: parseDays(box['Večerní lyžování'] ?? ''), nightHours: parseSpan(box['Čas'] ?? ''), news: news.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)) };
}

/* ---------- večerní lyžování ---------- */
const plus = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10), weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
const NE = /(?<!\p{L})(?:ne(?:bude|jede|jezd|kon|prob|lyž)\p{L}*|bez večer\p{L}*|zruš\p{L}*|přeruš\p{L}*|ukonč\p{L}*)/iu, OD = /(?<!\p{L})od(?: \p{L}+)? \d{1,2}\. ?\d/iu;
/** Věty zprávy i s titulkem. Tečka za datem větu nekončí, za časem ano („do 20:30. Na Nový rok…“). */
const sentences = (n: News, title = true): string[] => [...(title ? [n.title] : []), ...n.text.split(/(?<=(?:\p{L}{2}|\)|\d:\d\d)[.!?]+)\s+(?=\p{Lu})/u)].filter((s) => /\p{L}/u.test(s));
/** Co říká jedna zpráva o večeru dne: jede, nejede, null = o dni mluví, ale nerozumíme jí, undefined = nic. */
export function said(n: News, date: string): boolean | null | undefined {
  let out: boolean | null | undefined;
  for (const s of sentences(n)) {
    if (!/večern/i.test(s)) continue;
    const days = [...new Set([...parseDates(s, n.date), ...(/(?<!\p{L})dnes(?!\p{L})/iu.test(s) ? [n.date] : []), ...(/(?<!\p{L})zítra(?!\p{L})/iu.test(s) ? [plus(n.date, 1)] : [])])];
    if (NE.test(s)) {
      // „Večerní lyžování ukončeno.“ bez data platí od vydání zprávy dál
      if (!days.length ? date >= n.date : days.includes(date)) return days.length > 1 && /(?<!\p{L})(?:jede|jezdí|bude|pojede|proběhne|začín\p{L}*)(?!\p{L})/iu.test(s) ? null : false;
    // „od 5. 1. pravidelně každý čtvrtek“: první den je začátek, ne večer
    } else if (days.includes(date) && !(days.length === 1 && OD.test(s))) out = true;
  }
  return out;
}
/** days = večery na deset dní dopředu; torn = dny nejbližšího týdne, které má jen jedna ze dvou stránek a zpráva o nich mlčí */
export interface Evenings { hours: Hours | null; days: string[]; torn: { home: string[]; list: string[] } }
/**
 * Dny večerního lyžování píše areál na dvou místech a 31. 12. 2026 si odporovala (úvodní stránka út, st, čt a so, seznam sjezdovek jen čt a so).
 * Přednost má zpráva s datem. Bez ní platí jen den, na kterém se shodnou obě stránky; co má jen jedna, neslibujeme a řekneme to ve zprávě.
 */
export function evenings(night: Night, home: Home | null, date: string): Evenings {
  const a = night.open ? night.days : null, b = home ? home.nightDays : a, days: string[] = [], torn: Evenings['torn'] = { home: [], list: [] };
  for (let i = 0; i < 10; i++) {
    const d = plus(date, i), wd = weekday(d), inList = !!a?.includes(wd), inHome = !!b?.includes(wd), word = home?.news.map((n) => (n.date <= date ? said(n, d) : undefined)).find((x) => x !== undefined);
    // vypnutý obrázek u večera platí pro dnešek víc než starší zpráva
    if (word === undefined ? inList && inHome : word && (i || night.open !== false)) days.push(d);
    if (word === undefined && i < 7 && a && b && inList !== inHome) torn[inHome ? 'home' : 'list'].push(d);
  }
  const h = night.hours, g = home?.nightHours ?? h;
  // liší-li se i hodiny, platí jen to, co je v obou
  const hours = h && g ? { from: h.from > g.from ? h.from : g.from, to: h.to < g.to ? h.to : g.to } : h ?? g;
  return { hours: days.length && hours && hours.from < hours.to ? hours : null, days, torn };
}

/* ---------- proč stavu nevěřit ---------- */
const KONEC = /(?:ukončil\p{L}*|ukončen(?:ou|[aéoý])?|skončil\p{L}*)(?!\p{L}) (?:jsme )?(?:(?:zimní|lyžařsk\p{L}*) )?sez[oó]n|sez[oó]n\p{L}* (?:\p{L}+ ){0,3}(?:ukončen[aoy]?|skončil\p{L}*)(?!\p{L})/iu, ZAVRENO = /(?:středisko|areál) je (?:(?!otevř)[^\s,;]+ ){0,4}(?:mimo provoz|u?zavřen[oý]?(?!\p{L}))/iu;
/** Platí zpráva o konci nebo zavření v daný den? „Sezóna bude ukončena 21. 3.“ začne platit 22. 3., „areál je dnes zavřen“ jen ten den. */
const over = (n: News, date: string) => sentences(n).some((s) => {
  const days = [...parseDates(s, n.date), ...(/(?<!\p{L})dnes(?!\p{L})/iu.test(s) ? [n.date] : [])];
  return KONEC.test(s) ? days.every((d) => d < date) : ZAVRENO.test(s) && (!days.length || days.includes(date) || (OD.test(s) && days.every((d) => d <= date)));
});
/** Konec sezony areál napíše do novinek. Když po něm v seznamu zůstanou otevřené sjezdovky, je zapomenutý. */
export function doubt(x: List, home: Home | null, date: string): string | null {
  if (![...x.pistes, ...x.lifts].some((y) => y.open)) return null;
  const month = Number(date.slice(5, 7)), n = home?.news[0]; if (month >= 5 && month <= 10) return 'skizdobnice.cz hlásí otevřené sjezdovky i mimo zimu, stránka je nejspíš zapomenutá';
  return n && over(n, date) ? `skizdobnice.cz má v seznamu otevřené sjezdovky, ale podle zprávy z ${dm(n.date)} se nejezdí` : null;
}

/* ---------- zpráva ---------- */
const dm = (date: string) => `${Number(date.slice(8))}.\u00a0${Number(date.slice(5, 7))}.`, KDY = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'];
const listed = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} a ${a.at(-1)}` : a[0] ?? '');
/** Větu o večerech, které stránka ukazuje sama a stejně, necitujeme. Kde se s ní rozchází (jiný den, jiné hodiny), zůstane. */
function shown(s: string, n: News, home: Home, eve: Evenings | null, date: string): boolean {
  if (!eve?.hours || !/večern/i.test(s)) return false;
  const days = parseDates(s, n.date).filter((d) => d >= date), spans = [...s.matchAll(/(\d{1,2})[:.](\d\d) ?(?:do|až|-|–) ?(\d{1,2})[:.](\d\d)/g)].map((m) => `${m[1]!.padStart(2, '0')}:${m[2]}-${m[3]!.padStart(2, '0')}:${m[4]}`);
  return days.length > 0 && days.every((d) => said({ ...n, title: '', text: s }, d) === eve.days.includes(d)) && spans.every((x) => [home.hours ?? HOURS, eve.hours!].some((h) => x === `${h.from}-${h.to}`));
}
/** Věty bez data („Škola je v provozu“) platí nejvýš dva dny, věty s datem, dokud den nepřejde. Datum vydání k citaci patří, areál v ní píše „dnes“ a „zítra“. */
export function quote(home: Home | null, now: number, eve: Evenings | null = null): string | null {
  const n = home?.news[0], { date } = prague(now); if (!n || n.date > date) return null;
  const live = sentences(n, false).filter((s) => !shown(s, n, home, eve, date)).filter((s) => (/\d{1,2}\. ?\d{1,2}\./.test(s) ? current(s, now) : n.date >= plus(date, -2))), body = live.length ? shorten(live.map((s) => s.replace(/[^.!?]$/, '$&.')).join(' '), 300) : null;
  return body && `Zpráva z ${dm(n.date)}: „${body.replace(/["„“”]/g, '')}“`;
}
export function message(x: List | null, home: Home | null, eve: Evenings | null, now: number): string | null {
  const out: string[] = [], torn = (days: string[], where: string, not: string) => days.length && out.push(`${capital(where)} má areál večerní lyžování i ${listed(days.map((d) => `${KDY[weekday(d)]} ${dm(d)}`))}, ${not} ne.`);
  // obyčejná mezera před cm: podle ní „O datech“ pozná, že výška sněhu je ve zprávě
  if (home?.snow) out.push(`Areál hlásí ${home.snow} cm sněhu.`);
  if (home?.hoursNote) out.push(`Provozní doba podle webu: ${home.hoursNote.replace(/[^.!?]$/, '$&.')}`);
  const q = quote(home, now, eve); if (q) out.push(q);
  if (eve) { torn(eve.torn.home, 'na úvodní stránce', 'v seznamu sjezdovek'); torn(eve.torn.list, 'v seznamu sjezdovek', 'na úvodní stránce'); }
  if (x?.extra.length) out.push(`V seznamu sjezdovek je i ${listed(x.extra)}, na mapě ale chybí.`);
  return out.join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [list, front] = await Promise.all([
    // den je v klíči: včerejší stránka v mezipaměti nesmí po půlnoci rozhodovat o dnešku
    attempt(cached(`zdobnice:stav:${date}`, 5 * MIN, async () => parseList(await getText(STAV)))),
    attempt(cached('zdobnice:uvod', 15 * MIN, async () => parseHome(await getText(`${ZDOBNICE}/`)))),
  ]);
  const x = val(list), home = val(front), why = x && doubt(x, home, date), ok = x && !why ? x : null, error = err(list) ?? why ?? undefined, eve = ok && evenings(ok.night, home, date);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Ski centrum Zdobnice', url: STAV, ok: !error, fetchedAt: at(list), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: home?.hours ?? HOURS, hoursEvening: eve?.hours ?? null, ...(eve?.hours && { eveningDays: eve.days }),
      message: message(ok, home, eve, now), summed: true, pistes: merge(CATALOG.pistes, ok?.pistes ?? null), lifts: merge(CATALOG.lifts, ok?.lifts ?? null),
      plan: [], seasonEnd: null,   // co který den pojede, ani poslední den sezony areál předem nepíše; v ceníku je jen období cen
    },
    sources,
  };
}

/** Každá kamera má na webu areálu vlastní stránku s archivem; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, dir: string, file: string): CameraDef => ({ id, name, place: 'Ski centrum Zdobnice', pageUrl: `${ZDOBNICE}/kam/${dir}/kam1.php`, ...still(`${ZDOBNICE}/kam/${file}.jpg`) } as CameraDef);

export const zdobnice: Areal = {
  load,
  orp: '5213',   // Rychnov nad Kněžnou, ověřeno bodovým dotazem do ČÚZK u stanic vleků A i C a v číselníku ČSÚ
  // Stanice ČHMÚ přímo ve Zdobnici (671 m) měří jen srážky. Teplotu proto ukazujeme z předpovědi a z okolí bereme jen přírodní sníh pro mapu, tři stanice 6 až 9 km daleko, níž i výš než areál.
  stations: [
    { id: 'snih', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: null },
    { id: 'snih', name: 'Deštné', elevation: 656, wsi: '0-203-0-11674', rainWsi: null },
    { id: 'snih', name: 'Rokytnice v Orlických horách', elevation: 577, wsi: '0-203-0-11676', rainWsi: null },
  ],
  cameras: [cam('hlavni', 'Sjezdovka Hlavní', 'Archiv2', 'kamera000M'), cam('valcenka', 'Sjezdovka Valčenka', 'Archiv', 'kamera2000M'), cam('zdobnice', 'Kamera Zdobnice', 'Archiv1', 'hdkamera000M')],
};
