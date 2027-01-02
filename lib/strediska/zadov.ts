/**
 * Lyžařský areál Zadov (lazadov.cz): Kobyla, Churáňov a U Horejšů. Stránka „Sníh“ má hlavičku pro Kobylu a pod ní tabulky vleků a sjezdovek všech tří částí;
 * úvodní stránka říká ano nebo „něco jiného“ pro dnešek a zítřek. Je to ranní hlášení s časem, ne okamžitý stav: v noci na stránce pořád stojí, co jelo přes den.
 * Web posílá windows-1250 bez hlavičky a v robots.txt chce mezi dotazy 10 s, proto dvě mezipaměti s různou dobou a nikdy dva dotazy najednou.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { addDays, pragueTime } from '../../src/logic/format.ts';
import { cached, get } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';
import { merge } from './spindl.ts';

export const LA = 'https://www.lazadov.cz/la/', SNIH = `${LA}snih_zadov.asp`;
const MIN = 60_000, HOUR = 60 * MIN, DAY: Hours = { from: '08:30', to: '16:00' };
/** Crawl-delay z robots.txt */
const PAUSE = 10_000, SNIH_TTL = 15 * MIN, UVOD_TTL = HOUR;
/** Hlášení vychází každé ráno kolem půl osmé. Den a půl snese jedno vynechané ráno, starší už o dnešku nic neříká. */
const STALE = 36 * HOUR;
/** Do kdy ráno je normální, že na webu visí ještě včerejší hlášení */
const RANO = 9 * 60;

/* ---------- známý seznam ---------- */
const KOBYLA = 'Kobyla', CHURANOV = 'Churáňov', HOREJSU = 'U Horejšů';
/** Večer se u Horejšů jezdí jen po dohodě a hlavička se známým provozem patří Kobyle; denní hodiny jsou ze stránky „Sníh Churáňov“ z 30. 12. 2026. */
const HOREJSU_HOURS = { day: DAY, evening: null };
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area, ...(area === HOREJSU && { hours: HOREJSU_HOURS }) });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }), ...(area === HOREJSU && { hours: HOREJSU_HOURS }) });
/**
 * Názvy, délky, kapacity a obtížnosti z tabulky stavu, čísla a písmena ze stránky Sjezdové lyžování, obojí 30. 12. 2026. Stav z tohoto seznamu nikdy neplyne.
 * Večer se podle ní jezdí na obou stranách Kobyly, na malém vleku a v dětském parku; vlek lyžařské školy v ceníku večerního lyžování není.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(KOBYLA, '1', 'Pucalka', 'modra', 800, true), p(KOBYLA, '2', 'U můstků', 'cervena', 750, true), p(KOBYLA, '3', 'Do ráje', 'cervena', 500), p(KOBYLA, '4', 'Kobyla pravá část - Krátká', 'modra', 220, true), p(KOBYLA, '5', 'Kobyla dětský park', 'modra', 100, true),
    p(CHURANOV, '6', 'Sedačka - Rukáv', 'cervena', 1100), p(CHURANOV, '7', 'Sedačka - Bočna', 'modra', 700), p(HOREJSU, '8', 'U Horejšů', 'modra', 350, true),
  ],
  lifts: [
    l(KOBYLA, 'A', 'Lanová dráha Zadov - Kobyla', 750, 2200, 4, true), l(KOBYLA, 'B', 'Kobyla P1 pravý', 210, 550, null, true), l(KOBYLA, 'D', 'Lyžařská škola Zadov 1', 108, 500, null), l(KOBYLA, 'E', 'Pohyblivý pás Kobyla', 20, 1200, null, true),
    l(CHURANOV, 'F', 'Lanová dráha Zadov - Churáňov', 890, 363, 1), l(HOREJSU, 'G', 'U Horejšů', 350, 700, null), l(HOREJSU, 'H', 'Lyžařská škola Zadov 2', 70, 500, null),
  ],
};

/* ---------- dny ---------- */
const two = (x: string) => x.padStart(2, '0'), bare = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay(), DNY = ['ned', 'pon', 'ute', 'str', 'ctv', 'pat', 'sob'];
/** „3. 1.“ bez roku = nejbližší takový den; 30. února = null */
function near(d: string, m: string, today: string): string | null {
  const y = Number(today.slice(0, 4)), t = Date.parse(today);
  const best = [y - 1, y, y + 1].map((x) => `${x}-${two(m)}-${two(d)}`).filter((x) => new Date(Date.parse(x)).toJSON()?.slice(0, 10) === x).sort((a, b) => Math.abs(Date.parse(a) - t) - Math.abs(Date.parse(b) - t))[0];
  return best ?? null;
}
interface Rule { from: string | null; to: string | null; days: number[] }
/** „8.30 - 16 hod.“, „18.00 - 21.00“ */
export function parseHours(s: string): Hours | null {
  const m = s.match(/(\d{1,2})(?:[.:](\d\d))?\s*[-–]\s*(\d{1,2})(?:[.:](\d\d))?(?!\d|\.\s*\d)/); if (!m || Number(m[1]) >= Number(m[3]) || Number(m[3]) > 24) return null;
  return { from: `${two(m[1]!)}:${m[2] ?? '00'}`, to: `${two(m[3]!)}:${m[4] ?? '00'}` };
}
/** Večery slovy: „denně až do 3. 1.; od 4. 1. denně kromě pondělí“. Musíme rozumět každému slovu, jinak null: „po dohodě“ ani „podle počasí“ není slib. */
export function parseEvenings(s: string, today: string): Rule[] | null {
  const out: Rule[] = [], D = String.raw`(\d{1,2})\. ?(\d{1,2})\.(?: ?20\d\d)?`;
  for (const part of bare(s).replace(/^\d{1,2}(?:[.:]\d\d)? ?[-–] ?\d{1,2}(?:[.:]\d\d)? ?(?:hod\.?)?/, '').split(/;|,(?= ?od \d)/)) {
    let t = part.replace(/^[\s,]+|[\s,]+$/g, ''), from: string | null = null, to: string | null = null, bad = false; if (!t) continue;
    const take = (re: RegExp, use: (m: RegExpMatchArray) => void) => { const m = t.match(re); if (m) { use(m); t = t.replace(re, ' ').replace(/\s+/g, ' ').trim(); } };
    const day = (a: string, b: string) => { const x = near(a, b, today); if (!x) bad = true; return x; };
    take(new RegExp(`(?:^| )od ${D}`), (m) => { from = day(m[1]!, m[2]!); }); take(new RegExp(`(?:^| )(?:az )?do ${D}`), (m) => { to = day(m[1]!, m[2]!); });
    let off: number[] = [];
    take(/(?: |^|, ?)(?:krome|mimo) (\p{L}+(?:(?:, ?| a )\p{L}+)*)$/u, (m) => { off = m[1]!.split(/, ?| a /).map((w) => DNY.indexOf(w.slice(0, 3))); if (off.includes(-1)) bad = true; });
    if (bad || t.replace(/,$/, '') !== 'denne') return null;
    out.push({ from, to, days: [0, 1, 2, 3, 4, 5, 6].filter((d) => !off.includes(d)) });
  }
  return out.length ? out : null;
}
/** podle ceníku se večer jezdí „denně, mimo pondělí a 24. 12.“; v hlavičce o Štědrém dnu nic není */
const STEDRY = '-12-24';
const inRules = (rules: Rule[], date: string) => !date.endsWith(STEDRY) && rules.some((r) => r.days.includes(weekday(date)) && (!r.from || date >= r.from) && (!r.to || date <= r.to));

/* ---------- stránka „Sníh“ ---------- */
const attr = (tag: string) => tag.match(/class=["']([\w-]+)/)?.[1] ?? '';
const rowsOf = (html: string) => [...html.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)].map((m) => ({ mark: attr(m[1]!), cells: [...m[2]!.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map((c) => ({ cls: attr(c[1]!), html: c[2]! })) }));
const table = (html: string, cls: string): string => { const m = html.match(new RegExp(`<table[^>]*class=["']${cls}["'][^>]*>([\\s\\S]*?)</table>`)); if (!m) throw new Error(`lazadov.cz: chybí tabulka ${cls}`); return m[1]!; };
const int = (s: string): number | null => { const m = s.replace(/\s/g, '').match(/^(\d+)(?:m|os\.\/hod\.)$/); return m ? Number(m[1]) : null; };
const key = (s: string) => bare(s).replace(/[^a-z0-9]/g, '');
/** Slovo, obrázek i barva řádku musí říkat totéž. Cokoli jiného je „nevíme“, ne „zavřeno“. */
const SLOVA: Record<string, [open: boolean, icon: string]> = { 'v provozu': [true, 'vlek_provoz_1'], 'mimo provoz': [false, 'vlek_provoz_2'], otevrena: [true, 'sjezd_stav_2'], zavrena: [false, 'sjezd_stav_3'] };
export function parseState(word: string, iconHtml: string, mark: string): boolean | null {
  const s = Object.hasOwn(SLOVA, bare(word)) ? SLOVA[bare(word)]! : null, icon = iconHtml.match(/icons\/(\w+)\.gif/)?.[1];
  return s && s[1] === icon && mark === (s[0] ? 'vprovozu' : 'mimo') ? s[0] : null;
}
const BARVA: Record<string, Difficulty> = { sjezd_obtiz_1: 'modra', sjezd_obtiz_2: 'cervena' };

/** Řádky tabulky přiřazené ke známému seznamu podle názvu: kódy web nemá. Co neznáme, jen ohlásíme, na mapě by to nemělo kam patřit. */
function items<T extends PisteInfo | LiftInfo>(html: string, kind: 'vleky' | 'sjezdovky', known: T[], make: (old: T, cell: (name: string) => string, open: boolean | null) => T): { list: T[]; odd: string[] } {
  const list: T[] = [], odd: string[] = [];
  for (const { mark, cells } of rowsOf(table(html, `tab_${kind}`))) {
    const cell = (name: string) => cells.find((c) => c.cls === `${kind === 'vleky' && name === 'stav' ? 'vlek' : kind}_${name}`)?.html ?? '', name = text(cell('nazev')); if (!name) continue;
    const old = known.find((x) => key(x.name) === key(name)); if (!old) { odd.push(name); continue; }
    list.push(make(old, cell, parseState(text(cell('status')), cell('stav'), mark)));
  }
  if (list.length < known.length / 2) throw new Error(`lazadov.cz: v tabulce ${kind} je jen ${list.length} známých řádků`);
  if (list.every((x) => x.open === null)) throw new Error(`lazadov.cz: nerozumíme stavům v tabulce ${kind}`);
  return { list, odd };
}

export interface Snih {
  dataAt: number | null;
  /** ikona „V provozu“ u Kobyly; null = neznáme ji */
  running: boolean | null;
  hoursDay: Hours | null; evening: string; snow: [number, number] | null; note: string; nordic: string;
  pistes: PisteInfo[]; lifts: LiftInfo[];
  /** řádky, které v našem seznamu nejsou */
  odd: string[];
}
export function parseSnih(html: string): Snih {
  const rows = rowsOf(table(html, 'tab_snih')).map((r) => r.cells.map((c) => c.html)).filter((c) => c.length === 2), head = (name: string) => rows.find((c) => bare(text(c[0]!)) === bare(name))?.[1] ?? '', say = (name: string) => text(head(name));
  if (!/kobyla/i.test(say('Areál'))) throw new Error('lazadov.cz: hlavička není pro Kobylu');
  const time = say('Aktualizace').match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(?:20)?(\d\d)\s*-\s*(\d{1,2}):(\d\d)/), sign = head('V provozu').match(/alt=["']\s*(ano|ne)\b/i)?.[1]?.toLowerCase(), cm = say('Výška sněhové pokrývky').match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*cm$/);
  const v = items(html, 'vleky', CATALOG.lifts, (old, c, open) => ({ ...old, lengthM: int(text(c('delka'))) ?? old.lengthM, perHour: int(text(c('kapacita'))) ?? old.perHour, open }));
  const s = items(html, 'sjezdovky', CATALOG.pistes, (old, c, open) => ({ ...old, difficulty: BARVA[c('obtiznost').match(/icons\/(\w+)\.gif/)?.[1] ?? ''] ?? old.difficulty, lengthM: int(text(c('delka'))) ?? old.lengthM, open }));
  return {
    dataAt: time ? pragueTime(`20${time[3]}-${two(time[2]!)}-${two(time[1]!)}`, Number(time[4]) + Number(time[5]) / 60) : null,
    running: sign ? sign === 'ano' : null, hoursDay: parseHours(say('Provozní doba vleků')), evening: say('Večerní provozní doba'),
    snow: cm ? [Number(cm[1]), Number(cm[2] ?? cm[1])] : null, note: say('Poznámka'), nordic: say('Stav běžeckých tratí'),
    pistes: merge(CATALOG.pistes, s.list), lifts: merge(CATALOG.lifts, v.list), odd: [...s.odd, ...v.odd],
  };
}

/* ---------- úvodní stránka: dnes a zítra ---------- */
/** Datum → ano. Jiná ikona než „ano“ se zatím neukázala, proto null = web to nepotvrzuje, nikdy „zavřeno“. */
export interface Uvod { day: Record<string, true | null>; evening: Record<string, true | null> }
export function parseUvod(html: string): Uvod {
  const rows = rowsOf(table(html, 'ttab-1')).map((r) => r.cells), dates = (rows[0] ?? []).slice(1, 3).map((c) => { const m = text(c.html).match(/^(\d{1,2})\. ?(\d{1,2})\. ?(20\d\d)$/); return m ? `${m[3]}-${two(m[2]!)}-${two(m[1]!)}` : null; });
  if (!dates.some(Boolean)) throw new Error('lazadov.cz: přehled o provozu je bez dat');
  const pick = (re: RegExp) => { const row = rows.find((c) => re.test(bare(text(c[0]?.html ?? '')))); if (!row) throw new Error('lazadov.cz: v přehledu o provozu chybí Kobyla'); return Object.fromEntries(dates.flatMap((d, i) => (d ? [[d, /class="icon-yes"/.test(row[i + 1]?.html ?? '') ? true : null]] : []))) as Record<string, true | null>; };
  return { day: pick(/^areal kobyla - denni/), evening: pick(/^areal kobyla - vecerni/) };
}

/* ---------- co z toho ukážeme ---------- */
/** Dny s večerním lyžováním na dva týdny dopředu: slib slovy, který přehled na úvodní stránce (dnes a zítra) nezpochybňuje. Když větě nerozumíme, platí jen dny, které tam mají „ano“. */
export function evenings(s: Snih, u: Uvod | null, date: string): string[] {
  const rules = parseEvenings(s.evening, date);
  return Array.from({ length: 15 }, (_, i) => addDays(date, i)).filter((d) => (rules ? inRules(rules, d) && (!u || !(d in u.evening) || u.evening[d]) : !!u?.evening[d]));
}
const sentence = (x: string) => (/[.!?]$/.test(x) ? x : `${x}.`), short = (date: string) => `${Number(date.slice(8))}.\u00a0${Number(date.slice(5, 7))}.`;
/** Poznámka areálu v uvozovkách, za ní co hlavička a přehled říkají navíc. Větu o ceníku vynecháváme. */
export function message(s: Snih, u: Uvod | null, now: number): string | null {
  const { date, minutes } = prague(now), out: string[] = [], morning = s.dataAt === null ? date : prague(s.dataAt).date, tomorrow = addDays(date, 1);
  if (morning < date && minutes >= RANO) out.push(`Dnešní hlášení areál zatím nevydal, stav je z\u00a0${short(morning)}`);
  const note = shorten(s.note.replace(/["„“”]/g, '').split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter((x) => !/^Ceny\b/.test(x)).join(' '), 130);
  if (note) out.push(`„${/…$/.test(note) ? note : sentence(note)}“`);
  if (s.snow) out.push(`Na Kobyle areál hlásí ${s.snow[0] === s.snow[1] ? s.snow[0] : `${s.snow[0]} až ${s.snow[1]}`} cm sněhu.`);
  if (u && tomorrow in u.day) out.push(u.day[tomorrow] ? `Zítra má Kobyla potvrzený ${u.evening[tomorrow] ? 'denní i večerní' : 'denní'} provoz.` : 'Zítřejší provoz na Kobyle web areálu zatím nepotvrzuje.');
  if (s.nordic) out.push(`Běžecké tratě: ${sentence(s.nordic)}`);
  return shorten(out.join(' '));
}

/* ---------- načtení ---------- */
/** stránka je ve windows-1250 a server to neříká, r.text() by z háčků udělal otazníky */
async function page(url: string): Promise<string> {
  const r = await get(url); if (!r.ok) throw new Error(`${new URL(url).host} vrátil ${r.status}`);
  return new TextDecoder('windows-1250').decode(await r.arrayBuffer());
}
async function load(now: number): Promise<ResortData> {
  const snih = await attempt(cached('zadov:snih', SNIH_TTL, async () => parseSnih(await page(SNIH)))), s = val(snih);
  // Úvodní stránku jen tehdy, když od dotazu na „Sníh“ uběhlo aspoň 10 s a další na něj hned nepřijde; když „Sníh“ mlčí, web neobtěžujeme vůbec. Jinak se tahle půlka doplní při příštím dotazu.
  const uvod = await attempt(cached('zadov:uvod', UVOD_TTL, async () => {
    const age = Date.now() - (at(snih) ?? 0); if (err(snih) || age < PAUSE || age > SNIH_TTL - PAUSE) throw new Error('příště');
    return parseUvod(await page(LA));
  })), u = val(uvod);

  const date = prague(now).date, stale = !!s && s.dataAt !== null && now - s.dataAt > STALE, off = s?.running === false;
  // hlavička „mimo provoz“ a otevřená Kobyla v tabulce si odporují: nevíme
  const clash = off && [...s!.pistes, ...s!.lifts].some((x) => x.area === KOBYLA && x.open);
  const state = <T extends PisteInfo | LiftInfo>(a: T[]): T[] => a.map((x) => (stale || s?.dataAt === null || (clash && x.area === KOBYLA) ? { ...x, open: null } : x));
  const days = s && !stale && !off ? evenings(s, u, date) : [], hours = s && days.length ? parseHours(s.evening) : null;
  const error = [err(snih), s && s.dataAt === null && 'lazadov.cz: u hlášení chybí čas', stale && `lazadov.cz neaktualizoval stav od ${short(prague(s!.dataAt!).date)}`, clash && 'lazadov.cz: hlavička a tabulka si u Kobyly odporují', s?.odd.length && `lazadov.cz: neznámá položka ${s.odd.join(', ')}`].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Lyžařský areál Zadov', url: SNIH, ok: !error, fetchedAt: at(snih), dataAt: s?.dataAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: s?.hoursDay ?? DAY, hoursEvening: hours, ...(hours && { eveningDays: days }), message: s && !stale ? message(s, u, now) : null, summed: true,
      pistes: s ? state(s.pistes) : CATALOG.pistes, lifts: s ? state(s.lifts) : CATALOG.lifts,
      // na zítřek areál potvrzuje jen celé části, ne jednotlivé tratě; konec sezony neuvádí
      plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Svolení ukazovat snímky nemáme, proto jen odkazy. */
const za = (n: number) => still(`https://www.lazadov.cz/cam/za${n}/image.jpg`);
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${LA}webcam.asp`, snapshot: null, allowed: false, ...x });

export const zadov: Areal = {
  load,
  orp: '3116',   // Vimperk
  stations: [
    // přímo na Churáňovském vrchu, sníh ale neměří
    { id: 'vrchol', name: 'Churáňov', elevation: 1118, wsi: '0-20000-0-11457', rainWsi: '0-20000-0-11457' },
    // necelých pět kilometrů daleko na náhorní pláni; je to mrazová kotlina, proto z ní bereme jen sníh, teplotu ne
    { id: 'snih', name: 'Horská Kvilda', elevation: 1052, wsi: '0-203-0-11494', rainWsi: null },
  ],
  cameras: [
    cam('kobyla', 'Kobyla', KOBYLA, za(1)), cam('kobyla-nahore', 'Kobyla, horní stanice', KOBYLA, za(5)), cam('pucalka', 'Sjezdovka Pucalka', KOBYLA, za(2)), cam('mustek', 'Pohled z můstku', KOBYLA, za(8)),
    cam('churanov-nahore', 'Churáňov, horní stanice', CHURANOV, za(3)), cam('skola', 'Lyžařská škola', 'Zadov', za(4)),
  ],
};
