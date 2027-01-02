/**
 * Horský resort Buková hora (skibukovka.cz): Červená Voda a Čenkovice. Celý stav je na stránce Provozní doba, úvodní stránka k tomu říká, která strana hory jezdí a odkdy dokdy.
 * Čas aktualizace stránka nemá a server ho neposílá ani v hlavičce, takže zapomenutý stav uprostřed zimy nepoznáme. Hlídáme aspoň to, jestli si web sám neodporuje (doubt níž).
 */
import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import { parseDays } from './kouty.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const BUKOVKA = 'https://www.skibukovka.cz', PROVOZ = `${BUKOVKA}/cz/novinky/provozni-doba`;
const MIN = 60_000, HOURS: Hours = { from: '08:00', to: '16:00' }, VODA = 'Červená Voda', CENK = 'Čenkovice', AREAS = [VODA, CENK];

const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit: false, open: null, area });
const l = (area: string, code: string, name: string, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM: null, perHour: null, seats: null, open: null, area, ...x });
/**
 * Známý seznam. Názvy a délky jsou z tabulky na stránce Provozní doba, písmena lanovek a barvy z mapy areálu a ze stránek Lanovky a Sjezdovky.
 * Mlýnice a Třebovská jsou podle areálu červeno-modré, bereme tu těžší barvu. Délky a kapacity, které areál neuvádí, zůstávají prázdné.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(VODA, '1', 'Mlýnice', 'cervena', 2150), p(VODA, '2', 'Heroltická', 'modra', 2290), p(CENK, '3', 'Třebovská', 'cervena', 1000), p(CENK, '3a', 'K parkovišti', 'modra', 350), p(CENK, '4', 'Svitavská', 'modra', 900),
    p(VODA, '6', 'Dětská', 'modra', 450), p(VODA, '7', 'Kid park', 'modra', 200), p(VODA, '8', 'Spojení z Červené Vody do Čenkovic', 'modra', 100), p(CENK, '9', 'Spojení z Čenkovic do Červené Vody', 'modra', 200),
    p(CENK, '10', 'Spojení sjezdovek Svitavská a Třebovská', 'modra', 40),
  ],
  lifts: [
    l(VODA, 'A', 'Červená Voda – Buková hora', { lengthM: 1688, seats: 4 }), l(VODA, 'E', 'Kid park'),
    l(CENK, 'B', 'Čenkovice – Buková hora', { perHour: 1440, seats: 2 }), l(CENK, 'C', 'Svitava'), l(CENK, 'F', 'Přibližovací pás'),
  ],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const span = (s: string): Hours | null => { const m = s.match(/(\d{1,2})[:.](\d\d) ?(?:-|–|do|až) ?(\d{1,2})[:.](\d\d)/); return m && { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` }; };

/* ---------- stránka Provozní doba ---------- */
/** Znak i barva musí říkat totéž; cokoli jiného (třeba oranžový vykřičník) je „nevíme“, nikdy „zavřeno“. */
export function parseState(html: string): boolean | null {
  const c = (html.match(/<i\b[^>]*\bclass=["']([^"']*)["']/)?.[1] ?? '').split(/\s+/), on = c.includes('fa-check-circle'), off = c.includes('fa-times-circle'), green = c.includes('text-success'), red = c.includes('text-danger');
  return on && green && !off && !red ? true : off && red && !on && !green ? false : null;
}
/** Seznam lanovek na stránce písmena nemá, poznáváme je podle jména. */
const LANOVKY: [string, RegExp][] = [['A', /^lanova draha cervena voda\b/], ['B', /^lanova draha (?:cenkovic|trebovsk)/], ['C', /^(?:lyzarsky )?(?:vlek )?svitav/], ['E', /\bkid ?park$/], ['F', /^priblizovaci pas$/]];
const SEDACKA: [RegExp, number][] = [[/^dv\w+sedac/, 2], [/^troj\w*sedac/, 3], [/^ctyr\w*sedac/, 4], [/^sesti\w*sedac/, 6]];
export function parseLifts(html: string): LiftInfo[] {
  // o kus výš má stejné znaky blok Služby (půjčovna, restaurace); ten mezi lanovky nepatří
  const part = html.match(/<h2[^>]*>\s*Lanové dráhy a vleky\s*<\/h2>([\s\S]*?)<h2/)?.[1]; if (part === undefined) throw new Error('skibukovka.cz: na stránce chybí lanovky');
  const seen = new Set<string>(), out = [...part.matchAll(/<p[^>]*>\s*<strong>([\s\S]*?)<\/strong>([\s\S]*?)<\/p>/g)].map((m): LiftInfo => {
    const name = text(m[1]!), key = fold(name), code = LANOVKY.find(([, re]) => re.test(key))?.[0], known = CATALOG.lifts.find((x) => x.code === code && !seen.has(x.id));
    if (!name) throw new Error('skibukovka.cz: lanovka beze jména');
    const seats = SEDACKA.find(([re]) => re.test(fold(text(m[2]!).replace(/[()]/g, ''))))?.[1] ?? null, open = parseState(m[1]!);
    if (known) { seen.add(known.id); return { ...known, seats: seats ?? known.seats, open }; }
    // nový vlek přidáme bez písmene a bez strany, na mapě zatím nebude
    return { id: `vlek:${key.replace(/[^a-z0-9]+/g, '-')}`, code: '', name, lengthM: null, perHour: null, seats, open };
  });
  if (out.length < 3) throw new Error(`skibukovka.cz: na stránce je jen ${out.length} lanovek`);
  return out;
}
const COLS = ['Stav', 'Č.', 'Sjezdová trať', 'Převýšení', 'Délka', 'Več. lyž.'];
export function parsePistes(html: string): PisteInfo[] {
  const t = html.match(/<h2[^>]*>\s*Sjezdovky v provozu\s*<\/h2>[\s\S]*?<table[^>]*>([\s\S]*?)<\/table>/)?.[1]; if (t === undefined) throw new Error('skibukovka.cz: na stránce chybí sjezdovky');
  // první řádek má v šabloně <tr> dvakrát, proto dělíme podle začátků a prázdné kusy zahodíme
  const [head = [], ...rows] = t.split(/<tr\b[^>]*>/).map((r) => [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => c.length);
  if (head.length !== COLS.length || COLS.some((c, i) => text(head[i]!) !== c) || rows.some((r) => r.length !== COLS.length)) throw new Error('skibukovka.cz: tabulka sjezdovek má jiné sloupce');
  if (rows.length < 5) throw new Error(`skibukovka.cz: v tabulce je jen ${rows.length} sjezdovek`);
  return rows.flatMap((r): PisteInfo[] => {
    const code = text(r[1]!).toLowerCase(), known = CATALOG.pistes.find((x) => x.code === code), m = text(r[4]!).replace(/\s/g, '').match(/^(\d+)m$/);
    if (!/^\d{1,2}[a-z]?$/.test(code)) throw new Error(`skibukovka.cz: sjezdovka má divné číslo „${code}“`);
    // Obtížnost v tabulce není. Novou sjezdovku proto vynecháme, než ji doplníme do seznamu; barvu si nevymyslíme a kvůli ní nezahodíme stav ostatních.
    return known ? [{ ...known, name: text(r[2]!) || known.name, lengthM: m ? Number(m[1]) : known.lengthM, lit: fold(text(r[5]!)) === 'ano', open: parseState(r[0]!) }] : [];
  });
}
export interface Page { heading: string; hours: Hours | null; snow: { min: number; max: number } | null; news: string[]; pistes: PisteInfo[]; lifts: LiftInfo[] }
export function parsePage(html: string): Page {
  const pistes = parsePistes(html), lifts = parseLifts(html);
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw new Error('skibukovka.cz: stavu na stránce nerozumíme');
  // hned vedle visí v záhlaví i teplota, ale bez místa a času měření; tu neukazujeme
  const cm = html.match(/<\/svg>\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*cm\s*<\/div>/), min = Number(cm?.[1]), max = Number(cm?.[2] ?? cm?.[1]);
  return {
    heading: text(html.match(/<h3[^>]*>([^<]*Info:[\s\S]*?)<\/h3>/)?.[1] ?? ''), hours: span(text(html.match(/<p>\s*<a[^>]*>\s*Lanové dráhy\s*<\/a>([\s\S]*?)<\/p>/)?.[1] ?? '')), snow: cm && max >= min ? { min, max } : null,
    news: [...(html.match(/<section id="recent-posts-\d+"[\s\S]*?<\/section>/)?.[0] ?? '').matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => text(m[1]!)).filter(Boolean), pistes, lifts,
  };
}

/* ---------- úvodní stránka ---------- */
export type Sides = Record<string, { on: boolean | null; hours: Hours | null }>;
/** Rámeček „Provozní doba: Čenkovice (8:00 - 16:00), Červená Voda (8:00 - 16:00)“. Zapnutou stranu jsme viděli naživo, vypnutá je zatím jen ve stylech webu (prov-nespustena). */
export function parseHome(html: string): Sides {
  const out: Sides = {};
  for (const m of html.matchAll(/<span class="prov-span([^"]*)">([\s\S]*?)<\/span>/g)) {
    const s = text(m[2]!), area = AREAS.find((a) => s.startsWith(a)), on = /\bprov-spusten/.test(m[1]!), off = /\bprov-nespusten/.test(m[1]!);
    if (area) out[area] = { on: on === off ? null : on, hours: span(s) };
  }
  if (!Object.keys(out).length) throw new Error('skibukovka.cz: na úvodní stránce chybí provozní doba');
  return out;
}

/* ---------- výluky v titulcích novinek ---------- */
const DNY = /\b(?:pondel\w*|uter\w*|stred[auy]|ctvrt\w*|pat(?:ek|ku)|sobot[auy]|nedel[ei])\s+/g, DATUM = String.raw`\d{1,2}\.(?: ?\d{1,2}\.)?`;
const VYPIS = new RegExp(String.raw`(?:\b(od|do) )?(${DATUM}(?: ?(?:-|az|do|a|,) ?${DATUM})*)`);
export interface Closure { title: string; days: string[]; areas: string[] }
/** „Dočasné přerušení provozu areálu od 22. 12. do 25. 12.“ → kterých z nejbližších deseti dní a které strany se týká. Bez konce („od 5. 1.“), u obnovení provozu ani u půjčovny neurčíme nic. */
export function parseClosures(news: string[], now: number): Closure[] {
  return news.flatMap((title): Closure[] => {
    const s = fold(title), c = /cenkovic/.test(s), v = /cerven[ae] vod/.test(s);
    if (!/prerusen|mimo provoz|uzavren|zavren|\bnejezd|nebude v provozu/.test(s) || !(c || v || /areal|resort|lanov/.test(s)) || /obnov|znovu|opet|restaur|pujcov|servis|skol|\bbar/.test(s)) return [];
    const m = s.replace(/\b20\d\d\b/g, '').replace(DNY, '').replace(/(\d{1,2}\. ?\d{1,2})(?![\d.])/g, '$1.').match(VYPIS), days = m && !(m[1] && /^\d{1,2}\.(?: ?\d{1,2}\.)?$/.test(m[2]!)) ? parseDays(m[2]!, now) : null;
    return days?.length ? [{ title, days, areas: c !== v ? [c ? CENK : VODA] : AREAS }] : [];
  });
}

/* ---------- co z toho platí ---------- */
/** Proč stránce celé nevěřit; null = nic podezřelého */
export function doubt(x: Page, closures: Closure[], date: string): string | null {
  const open = [...x.pistes, ...x.lifts].filter((y) => y.open), month = Number(date.slice(5, 7));
  if (/letni/.test(fold(x.heading))) return 'skibukovka.cz ukazuje letní provoz';
  if (x.pistes.some((y) => y.open) && month >= 5 && month <= 10) return 'skibukovka.cz hlásí otevřené sjezdovky i mimo zimu, stránka je nejspíš zapomenutá';
  const c = open.length ? closures.find((y) => y.days.includes(date) && y.areas.length === AREAS.length) : null;
  return c ? `skibukovka.cz píše „${c.title}“, v seznamu má ale otevřeno` : null;
}
/**
 * Plán po dnech areál nevede, ale výluku ohlásí dopředu i s daty. Jen kvůli ní vyplníme příští dny, jinak by mapa na zavřené dny slibovala totéž co dnes; ty ostatní zůstávají odhadem.
 * Prázdný = žádná ohlášená výluka, nebo dnes nic nejezdí a není podle čeho odhadovat.
 */
export function closurePlan(items: (PisteInfo | LiftInfo)[], closures: Closure[], date: string): (DayPlan & { guess?: true })[] {
  const run = items.filter((y) => y.open), day0 = Date.parse(`${date}T12:00:00Z`);
  if (!closures.some((c) => c.days.some((d) => d > date)) || !run.some((y) => y.id.startsWith('vlek:'))) return [];
  return Array.from({ length: 9 }, (_, i) => {
    const d = new Date(day0 + (i + 1) * 86_400_000).toISOString().slice(0, 10), off = closures.filter((c) => c.days.includes(d)).flatMap((c) => c.areas);
    if (AREAS.every((a) => off.includes(a))) return { date: d, day: [], evening: [] };
    return { date: d, day: run.filter((y) => !y.area || !off.includes(y.area)).map((y) => y.id), evening: [], guess: true as const };
  });
}
/** Jen čísla a titulek výluky; ostatní novinky areálu stav na svahu nepopisují. */
export function message(x: Page, closures: Closure[]): string | null {
  const { snow } = x, cm = snow && snow.max > 0 ? `Areál hlásí ${snow.min === snow.max ? '' : `${snow.min} až `}${snow.max} cm sněhu.` : '', c = closures[0]?.title.replace(/["„“”]/g, '');
  return [cm, c && `Na webu stojí: „${c}“`].filter(Boolean).join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [page, home] = await Promise.all([
    attempt(cached('bukova-hora:provoz', 5 * MIN, async () => parsePage(await getText(PROVOZ)))),
    attempt(cached('bukova-hora:uvod', 30 * MIN, async () => parseHome(await getText(`${BUKOVKA}/cz/`)))),
  ]);
  const x = val(page), sides = val(home) ?? {}, closures = parseClosures(x?.news ?? [], now), why = x && doubt(x, closures, date), all = [...(x?.pistes ?? []), ...(x?.lifts ?? [])];
  // Strana, kterou úvodní stránka nebo titulek výluky vypíná a seznam má otevřenou: nevíme, co z toho je novější. Druhé strany se to netýká.
  const split = x && !why ? AREAS.filter((a) => all.some((y) => y.open && y.area === a) && (sides[a]?.on === false || closures.some((c) => c.days.includes(date) && c.areas.includes(a)))) : [];
  const error = [err(page) ?? why, split.length && `skibukovka.cz si odporuje, jestli dnes jede ${split.join(' a ')}`].filter(Boolean).join('; ');
  // Hodiny mají na úvodní stránce obě strany zvlášť. Když se shodnou, platí pro celý areál, jinak je dostane každá strana svoje.
  const own = AREAS.map((a) => sides[a]?.hours ?? null), same = own[0] && own[1] && own[0].from === own[1].from && own[0].to === own[1].to ? own[0] : null, day = same ?? x?.hours ?? HOURS;
  const state = <Q extends PisteInfo | LiftInfo>(a: Q[]): Q[] => a.map((y) => {
    const h = same || !y.area ? null : sides[y.area]?.hours;
    return { ...y, ...(!x || why || (y.area && split.includes(y.area)) ? { open: null } : {}), ...(h && (h.from !== day.from || h.to !== day.to) ? { hours: { day: h, evening: null } } : {}) };
  });
  const pistes = state(merge(CATALOG.pistes, x?.pistes ?? null)), lifts = state(merge(CATALOG.lifts, x?.lifts ?? null));
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Horský resort Buková hora', url: PROVOZ, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      // Večer se podle tabulky nejezdí nikde a hodiny večera areál neuvádí. Konec sezony na webu taky není.
      hoursDay: day, hoursEvening: null, message: x && !why ? message(x, closures) : null, summed: true,
      pistes, lifts, plan: closurePlan([...pistes, ...lifts], closures, date), seasonEnd: null,
    },
    sources,
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const smart = (id: string) => live(`https://player.smartcams.cz/default.aspx?id=${id}`);
const cam = (id: string, name: string, place = 'Horský resort Buková hora', x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${BUKOVKA}/cz/novinky/kamery`, snapshot: null, allowed: false, ...x });

export const bukovaHora: Areal = {
  load,
  orp: '5305',   // Králíky, kde začíná čtyřsedačka z Červené Vody; Čenkovice i vrchol už patří pod Lanškroun
  stations: [
    // na témže hřebeni 4,6 km severně a o 40 m výš než horní stanice lanovek; měří jen teplotu a sníh
    { id: 'stred', name: 'Suchý vrch', elevation: 995, wsi: '0-203-0-10202014002', rainWsi: null },
    // v údolí na červenovodské straně, 8 km daleko a stejně vysoko jako dolní stanice čtyřsedačky; sníh neměří
    { id: 'dole', name: 'Králíky', elevation: 538, wsi: '0-203-0-10202005001', rainWsi: '0-203-0-10202005001' },
    { id: 'snih', name: 'Štíty', elevation: 432, wsi: '0-203-0-41002039001', rainWsi: null },
  ],
  cameras: [
    cam('cervena-voda', 'Červená Voda'), cam('cenkovice', 'Čenkovice', CENK, smart('fab98b31-1af7-482d-aab8-b44624fd670a')), cam('cervena-voda-bukova-hora', 'Červená Voda – Buková hora', VODA, smart('18ff9a2b-b6da-4498-805a-9c4c81a263be')),
    cam('svitavska-dole', 'Svitavská, nástup', CENK, smart('a382bb38-e446-49f4-8751-36d2a1f22917')), cam('svitavska-nahore', 'Svitavská, výstup', CENK, smart('35b633e0-78f8-492a-9f84-f1d8677477f8')), cam('trebovska-nahore', 'Třebovská, výstup', CENK, smart('ed4413ef-7f0d-4ec4-97c7-0aaffa7decb9')),
  ],
};
