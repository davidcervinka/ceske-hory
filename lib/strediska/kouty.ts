/** Skiareál Kouty (kouty.cz). Sjezdovky mají na webu tabulku, o vlecích, provozní době a večerním lyžování píše areál jen pár vět na stránce Provozní doba. */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KOUTY = 'https://kouty.cz', MAPA = 'https://intmap.holidayinfo.cz/webmap.php?mapname=kouty_nd';
const MIN = 60_000, DAY = 86_400_000, HOURS: Hours = { from: '09:00', to: '16:00' };

const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null });
const l = (code: string, name: string, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM: null, perHour: null, seats: null, open: null, ...x });
/**
 * Známý seznam: čísla a písmena jsou z mapy areálu, názvy, délky a obtížnosti z tabulky sjezdovek, údaje o lanovce ze stránky Lanovka.
 * Délky a kapacity vleků areál nezveřejňuje. Dětský pás a lano u školy v provozních zprávách nejsou, proto tu chybí. Stav z tohoto seznamu nikdy neplyne.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Větrník', 'modra', 570), p('2', 'Medvědí', 'cervena', 2150), p('3', 'Hřebenovka', 'cervena', 2450), p('4', 'Večerník', 'modra', 420, true),
    p('5', 'Obrázek', 'modra', 650), p('6', 'Pohodová', 'modra', 3050), p('7', 'Freeride pod lanem', 'cervena', 590),
  ],
  // večer se jezdí jen na Večerníku a s ním jede jeho vlek
  lifts: [l('A', 'Lanovka Medvědí hora', { lengthM: 1933, perHour: 3200, seats: 6 }), l('B', 'Větrník'), l('C', 'Večerník', { lit: true }), l('D', 'Obrázek')],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const hhmm = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`;

/* ---------- tabulka sjezdovek ---------- */
/** Barvy puntíků podle stylů stránky. U dvoubarevných (modrá a červená, červená a černá) bereme těžší, sjezdovka takové úseky má. */
const DIFF: Record<string, Difficulty> = { 1: 'modra', 2: 'cervena', 3: 'cerna', 4: 'cervena', 5: 'cerna', 6: 'cerna' };
/** Puntík (1 a 2 zelený, 3 červený) a jeho popisek musí říkat totéž. Co neznáme nebo si odporuje, je null, nikdy „zavřeno“. */
export function parseState(cell: string): boolean | null {
  const cls = cell.match(/slope-status--(\d+)/)?.[1] ?? '', word = fold(text(cell.match(/title="([^"]*)"/)?.[1] ?? ''));
  const dot = cls === '1' || cls === '2' ? true : cls === '3' ? false : null, says = /^otevren[ao]?$/.test(word) ? true : /^u?zavren[ao]?$/.test(word) ? false : null;
  return dot === says ? dot : null;
}
export function parseTable(html: string): PisteInfo[] {
  const table = html.match(/<table class="slope-tab">([\s\S]*?)<\/table>/)?.[1] ?? '';
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1])).filter((c) => c.length);
  if (rows.length < 5) throw new Error(`kouty.cz: v tabulce je jen ${rows.length} sjezdovek`);
  const out = rows.map((c): PisteInfo => {
    // sloupec zasněžování vynecháváme: má všude „ne“, i když areál jinde o zasněžování píše
    if (c.length !== 7) throw new Error('kouty.cz: tabulka sjezdovek má jiné sloupce');
    const name = text(c[1]), known = CATALOG.pistes.find((x) => fold(x.name) === fold(name)), difficulty = DIFF[c[2].match(/slope-diff--(\d+)/)?.[1] ?? ''] ?? known?.difficulty;
    if (!name || !difficulty) throw new Error(`kouty.cz: neznámá obtížnost sjezdovky ${name || 'beze jména'}`);
    const slug = fold(name).replace(/[^a-z0-9]+/g, '-'), m = text(c[3]).replace(/\s/g, ''), night = fold(text(c[6]));
    return {
      ...(known ?? { id: `sjezdovka:${slug}`, code: name[0].toUpperCase(), name }), difficulty,
      lengthM: /^\d+$/.test(m) ? Number(m) : known?.lengthM ?? null, lit: night === 'ano' || (night !== 'ne' && !!known?.lit), open: parseState(c[0]),
    };
  });
  if (out.every((x) => x.open === null)) throw new Error('kouty.cz: stavu sjezdovek v tabulce nerozumíme');
  return out;
}

/* ---------- věty na stránce Provozní doba ---------- */
const JEDE = /v provozu|\bjezdi|\bjede|\bjedou|otevren/, STOJI = /mimo provoz|\bnejed|\bnejezd|\bstoji|zavren|\b(?:neni|nejsou) v provozu/;
/** o jiném dni nebo s podmínkou: z takové věty dnešní stav neplyne */
const JINDY = /\b(?:bude|budou|nebude|nebudou|od|do|zitra|pozitri|vcera|planuj\w*|pripravuj\w*|pokud|krome|vyjma|vyjimk\w*)\b|\d/;
const VLEK: [string, RegExp][] = [['vlek:a', /\blanovk/], ['vlek:b', /\bvetrnik/], ['vlek:c', /\bvecernik/], ['vlek:d', /\bobraz(?:ek|k)/]];
/**
 * Které vleky jedou, z vět jako „V provozu sjezdovky – …, lanovka a vleky – lanovka Medvědí hora, vlek Větrník a Večerník“.
 * Vlek, který věta nejmenuje, má stav null, ne „zavřeno“: tatáž věta vynechává i sjezdovku Obrázek, kterou má tabulka otevřenou, takže mlčení nic nedokazuje.
 * Zavřený je, jen když to areál napíše („mimo provoz“, „jede pouze…“). Když si věty odporují, je to taky null.
 */
export function parseLifts(lines: string[]): LiftInfo[] {
  const said = new Map<string, Set<boolean>>(), say = (id: string, open: boolean) => said.set(id, (said.get(id) ?? new Set()).add(open));
  for (const s of lines.flatMap((x) => fold(x).replace(/(?:az )?do odvolani/g, '').split(/[.!;] */))) {
    const stoji = STOJI.test(s), jede = JEDE.test(s.replace(/(?:mimo provoz|(?:neni|nejsou) v provozu)/g, ''));
    if (stoji === jede || JINDY.test(s)) continue;
    // Větrník, Večerník a Obrázek jsou i sjezdovky, proto čteme jen část věty o vlecích; „lanovka a vleky –“ je v ní nadpis, ne lanovka
    const part = s.split(/(?=\bsjezdovk|\btrat)/).map((x) => x.slice(Math.max(0, x.search(/\blanovk|\bvlek/)))).filter((x) => /^(?:lanovk|vlek)/.test(x)).join(' ').replace(/lanovk\w* a vlek\w* ?[-:]/g, ' ');
    const named = VLEK.filter(([, re]) => re.test(part)).map(([id]) => id);
    // „vleky mimo provoz“ platí pro všechny; „v provozu vleky“ beze jmen ne, to může být i jeden
    const all = /\bvsechny (?:lanovky a )?vleky/.test(s) || (stoji && /\bvleky/.test(part) && !named.some((x) => x !== 'vlek:a'));
    for (const [id] of VLEK) if (named.includes(id) || (all && (id !== 'vlek:a' || /\bvsechny lanovky a/.test(s)))) say(id, jede);
    if (jede && named.length && /\b(?:pouze|jen|jenom)\b/.test(s)) for (const [id] of VLEK) if (!named.includes(id)) say(id, false);
  }
  return CATALOG.lifts.map((x) => { const v = said.get(x.id); return { ...x, open: v?.size === 1 ? [...v][0] : null }; });
}

const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(String.raw`(?:\bod )?${T} ?(?:-|do) ?${T}(?: ?h(?:od(?:in)?)?\b\.?)?`), DNY = ['nedel', 'pondel', 'uter', 'stred', 'ctvrt', 'pat', 'sobot'];
const span = (s: string): Hours | null => { const m = s.match(SPAN); return m && { from: hhmm(m[1], m[2]), to: hhmm(m[3], m[4]) }; };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** „27.-30.12., 1.-2.1.“, „pátek a sobota“ nebo „denně“ → dny od dneška na deset dní dopředu; null = tomu nerozumíme. Rok areál nepíše, bereme nejbližší. */
export function parseDays(raw: string, now: number): string[] | null {
  const today = Date.parse(`${prague(now).date}T12:00:00Z`), next = Array.from({ length: 10 }, (_, i) => today + i * DAY), s = raw.trim();
  if (/^(?:denne|kazdy den)$/.test(s)) return next.map(iso);
  const parts = s.replace(/[,;:\s]+$/, '').replace(/([a-z])\.$/, '$1').split(/ ?[,;] ?| a (?=\S)/).map((x) => x.trim()).filter(Boolean), days = parts.map((x) => DNY.findIndex((d) => new RegExp(`^(?:kazd\\w+ |v |ve )?${d}[a-z]{0,3}$`).test(x)));
  if (parts.length && days.every((d) => d >= 0)) return next.filter((t) => days.includes(new Date(t).getUTCDay())).map(iso);
  const near = (d: number, m: number) => { const y = new Date(today).getUTCFullYear(); return [y - 1, y, y + 1].map((x) => Date.UTC(x, m - 1, d, 12)).sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0]; };
  const hit = new Set<string>(); let month = 0;   // „27., 28. a 30.12.“: měsíc je až u posledního dne, proto čteme odzadu
  for (const x of parts.reverse()) {
    const m = x.match(/^(?:od )?(\d{1,2})\.(?: ?(\d{1,2})\.)?(?: ?(?:-|az|do) ?(\d{1,2})\.(?: ?(\d{1,2})\.)?)?$/); if (!m) return null;
    const last = m[3] ? Number(m[4] ?? month) : 0, first = Number(m[2] ?? (m[3] ? last : month)); if (!first || first > 12 || last > 12) return null;
    const a = near(Number(m[1]), first), b = m[3] ? near(Number(m[3]), last) : a; month = first;
    if (b < a || b - a > 120 * DAY) return null;
    for (const t of next) if (t >= a && t <= b) hit.add(iso(t));
  }
  return parts.length ? [...hit].sort() : null;
}

/** Areál píše velkými písmeny; do zprávy dáme běžnou větu a vlastním jménům velké písmeno vrátíme. */
function calm(s: string): string {
  if (s !== s.toUpperCase()) return s;
  const low = s.toLowerCase().replace(/(?<![\p{L}])(větrník|večerník|obrázek|obrázk|medvědí|hřebenovk|pohodov|kout)/gu, (x) => x[0].toUpperCase() + x.slice(1));
  return low[0].toUpperCase() + low.slice(1);
}
const VYHRADA = /mimo provoz|zavren|\bnejed|\bnejezd|\bnebud|zrusen|omezen|prerusen|z duvodu|kvuli|\bpouze\b/;
export interface Doba { lifts: LiftInfo[]; hours: Hours | null; evening: { days: string[]; hours: Hours | null } | null; message: string | null }
/** Jen blok nad pokladnami: níž jsou otevírací doby pokladen (i ty večerní), půjčovny a restaurací, a ty s lyžováním nesouvisí. */
export function parseDoba(html: string, now: number): Doba {
  const from = html.search(/data-edgtf-anchor="provoznidoba"/), end = html.search(/<h\d[^>]*>(?:\s|<[^>]+>)*POKLADNY/i);
  if (from < 0 || end < from) throw new Error('kouty.cz: stránka s provozní dobou vypadá jinak');
  const lines = [...html.slice(from, end).matchAll(/<(p|h\d)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => text(m[2])).filter(Boolean), days = new Set<string>(), notes: string[] = [];
  let hours: Hours | null = null, night: Hours | null = null, seen = false;
  for (const line of lines) {
    const s = fold(line), e = s.match(/vecerni (?:lyzovani|provoz)(.*)$/)?.[1];
    if (e !== undefined) {
      const rest = e.replace(SPAN, ' ').replace(/ na (?:sjezdovce )?vecernik\w*/, ' ').replace(/^[\s:,-]+/, '').replace(/\s+/g, ' '), d = parseDays(rest, now);
      seen = true; if (d) { d.forEach((x) => days.add(x)); night ??= span(e); } else notes.push(line);   // čemu nerozumíme, to nepočítáme, jen ocitujeme
    } else if (/provozni doba/.test(s) && /lanovk|sjezdov|areal/.test(s)) hours ??= span(s);
    else if (VYHRADA.test(s) && /lanovk|vlek|sjezdov|areal|provoz|lyzovan/.test(s)) notes.push(line);
  }
  return { lifts: parseLifts(lines), hours, evening: seen ? { days: [...days].sort(), hours: night } : null, message: notes.length ? shorten(notes.map((x) => calm(x).replace(/[^.!?]$/, '$&.')).join(' ')) : null };
}
/** Hodiny večerního lyžování jsou v ceníku u večerního skipasu: „Večerní (18:00 – 21:00)“ */
export function parseEvening(html: string): Hours {
  const cell = [...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => fold(text(m[1]))).find((x) => /^vecerni\b/.test(x) && SPAN.test(x));
  if (!cell) throw new Error('kouty.cz: v ceníku chybí hodiny večerního lyžování');
  return span(cell)!;
}

/* ---------- výška sněhu z mapy areálu ---------- */
/** Mapu má areál na stránce Sjezdovky a výšku sněhu píše jen do ní. Nic jiného z ní nebereme, stav tratí a vleků čteme z webu areálu. */
export interface Snow { min: number; max: number; at: number }
export function parseSnow(html: string): Snow {
  const o = html.match(/"locwinter":\{"base":(\{[^{}]*\})/)?.[1] ?? '', f = (k: string) => o.match(new RegExp(`"${k}":"\\s*([^"]*?)\\s*"`))?.[1] ?? '';
  const cm = [f('snowheight_min'), f('snowheight_max')].map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : null)), d = f('_dt_change'), t = pragueStamp(d.slice(0, 8), d.slice(8));
  if (cm[0] === null || !cm[1] || cm[0] > cm[1] || t === null) throw new Error('intmap.holidayinfo.cz: v mapě chybí výška sněhu');
  return { min: cm[0], max: cm[1], at: t };
}
/** Čas je poslední úprava celého záznamu; starší než dnešní uvedeme s datem, po týdnu už číslo nic neříká. */
export function snowNote(s: Snow | null, now: number): string | null {
  if (!s || now - s.at > 7 * DAY || s.at - now > 10 * MIN) return null;
  const day = prague(s.at).date, [, m, d] = day.split('-').map(Number), cm = `${s.min === s.max ? s.max : `${s.min}–${s.max}`}\u00a0cm sněhu`;
  return day === prague(now).date ? `Areál hlásí na sjezdovkách ${cm}.` : `Na sjezdovkách bylo podle areálu ${d}.\u00a0${m}. ${cm}.`;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  // den je v klíči: večerní dny se počítají od dneška, včerejší výsledek by po půlnoci neplatil
  const { date } = prague(now), [table, doba, price, map] = await Promise.all([
    attempt(cached('kouty:sjezdovky', 5 * MIN, async () => parseTable(await getText(`${KOUTY}/sjezdovky/`)))),
    attempt(cached(`kouty:doba:${date}`, 5 * MIN, async () => parseDoba(await getText(`${KOUTY}/provozni-doba/`), now))),
    attempt(cached('kouty:cenik', 60 * MIN, async () => parseEvening(await getText(`${KOUTY}/cenik/`)))),
    attempt(cached('kouty:mapa', 60 * MIN, async () => parseSnow(await getText(MAPA)))),
  ]);
  const d = val(doba); let pistes = merge(CATALOG.pistes, val(table)), lifts = d?.lifts ?? CATALOG.lifts;
  const errors = [err(table), err(doba)];
  if (pistes.some((x) => x.open) && !lifts.some((x) => x.open)) {
    // bez jediného jedoucího vleku by web tvrdil, že areál stojí; to by u otevřených sjezdovek nebyla pravda, tak raději nevíme nic
    if (d) errors.push('kouty.cz: z vět o provozu nejde poznat, které vleky jedou');
    pistes = pistes.map((x) => ({ ...x, open: null })); lifts = lifts.map((x) => ({ ...x, open: null }));
  } else if (pistes.every((x) => x.open === false)) lifts = lifts.map((x) => ({ ...x, open: x.open ? null : x.open }));   // všechno zavřené: věta o vlecích je nejspíš stará
  const error = errors.filter(Boolean).join('; '), fetched = [at(table), at(doba)].filter((x): x is number => x !== null);
  // kdy areál stav naposledy změnil, na stránkách není
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Kouty', url: `${KOUTY}/sjezdovky/`, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt: null, ...(error ? { error } : {}) }];
  const message = [d?.message, snowNote(val(map), now)].filter(Boolean).join(' ') || null;
  const evening = d?.evening?.days.length ? d.evening.hours ?? val(price) : null;
  return {
    resort: {
      hoursDay: d?.hours ?? HOURS, hoursEvening: evening, ...(evening && { eveningDays: d!.evening!.days }), message, summed: true,
      pistes, lifts, plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Skiareál Kouty', pageUrl: `${KOUTY}/webkamery/`, snapshot: null, allowed: false, ...x });

export const kouty: Areal = {
  load,
  orp: '7111',   // Šumperk
  stations: [
    // Mravenečník stanici nemá. Malý Děd je 6 km severovýchodně přes údolí Divoké Desné, výškou se ale liší jen o 23 m; u čísel je vždy jeho jméno.
    { id: 'vrchol', name: 'Malý Děd', elevation: 1367, wsi: '0-203-0-20201004002', rainWsi: null },
    // jen sníh pro mapu; teplotu poblíž lanovky nikdo z ČHMÚ neměří, platí pro ni předpověď
    { id: 'snih', name: 'Červenohorské sedlo', elevation: 1010, wsi: '0-203-0-20404066002', rainWsi: null },
    // ČHMÚ ji vede jako „Dlouhé stráně, Kouty nad Desnou“; vrchol téhož jména má ale 1353 m, u 765 m by to mátlo
    { id: 'snih', name: 'Kouty nad Desnou', elevation: 765, wsi: '0-203-0-41001061001', rainWsi: null },
  ],
  cameras: [cam('medvedi-hora', 'Medvědí hora'), cam('lanovka', 'Přístup k lanovce'), cam('pohodova', 'Pohodová', still(`${KOUTY}/kamery/kamera5/000.jpg`)), cam('k-snowparku', 'K Snowparku', still(`${KOUTY}/kamery/kamera3/000.jpg`)), cam('namesti', 'Náměstí Kouty, Balanc park', still(`${KOUTY}/kamery/kamera4/000.jpg`))],
};
