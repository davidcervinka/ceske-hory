/**
 * SKI Kunčice pod Králickým Sněžníkem (skikuncice.cz). Web běží na Inertii: co stránka ukazuje, veze i jako JSON v atributu data-page, takže nic nerozebíráme ze značek.
 * Podle webu se stav aktualizuje „každé ráno před otevřením“, kdy naposledy, ale neříká (ani v datech, ani v hlavičce odpovědi). Zapomenutý stav proto uprostřed zimy nepoznáme, jen mimo ni (doubt níž), a dataAt je null.
 */
import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KUNCICE = 'https://skikuncice.cz', STAV = `${KUNCICE}/sjezdovky-lanovky-a-vleky`, DOBA = `${KUNCICE}/provozni-doba`, UVOD = `${KUNCICE}/`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' }, WEB = 'skikuncice.cz';

const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, snowType: string, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType });
const l = (code: string, name: string, lengthM: number, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats: null, open: null, lit: false, ...x });
const TECH = 'technický sníh', PRIR = 'přírodní sníh';
/**
 * Známý seznam podle webu z 30. 12. 2026. Sjezdovky 1 a 2 se obě jmenují Hájovna, liší se jen číslem. Písmena lanovek jsou naše, areál žádná nemá; přepravní kapacitu neuvádí.
 * Večer se jezdí na „č. 4 Večerní“, a ta končí u Trianglu; víc světel web nezmiňuje.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Hájovna', 'modra', 550, TECH), p('2', 'Hájovna', 'modra', 550, TECH), p('3', 'Objízdná', 'modra', 800, TECH), p('4', 'Večerní', 'cervena', 600, TECH, true),
    p('5', 'Triangl', 'cervena', 550, TECH), p('6', 'Severní', 'cervena', 600, PRIR), p('7', 'Klopená', 'modra', 700, PRIR),
  ],
  lifts: [
    l('T', 'Lanová dráha Triangl', 600, { seats: 4, lit: true }), l('H', 'Vlek Hájovna', 550),
    // v tabulce „Dět. vlek“ a „Dětský vlek“; ten stometrový má na mapě areálu popisek „Lanový vlek“, tak je rozlišujeme i my
    l('L', 'Dětský lanový vlek', 100), l('D', 'Dětský vlek', 50), l('P', 'Dětský pás', 25),
  ],
};
/** lanovka podle názvu v datech, a kdyby ji areál přejmenoval, podle čísla záznamu; „Lanová dráha“ má Triangl schovaný v kolonce typ */
const LANOVKY: Record<string, string> = { 'Lanová dráha': 'vlek:t', 'Vlek Hájovna': 'vlek:h', 'Dět. vlek': 'vlek:l', 'Dětský vlek': 'vlek:d', 'Dětský pás': 'vlek:p' };
const ZAZNAM: Record<number, string> = { 5: 'vlek:t', 4: 'vlek:h', 3: 'vlek:l', 2: 'vlek:d', 1: 'vlek:p' };

/* ---------- data ve stránce ---------- */
/** component = název stránky v Inertii; když přijde jiná (údržba, přesměrování na úvod), nečteme z ní nic */
export function props<T>(html: string, component: string): T {
  const raw = html.match(/\bdata-page="([^"]*)"/)?.[1]; if (!raw) throw new Error(`${WEB}: ve stránce chybí data`);
  let j: { component?: string; props?: T }; try { j = JSON.parse(decode(raw)) as typeof j; } catch { throw new Error(`${WEB}: data ve stránce nejdou přečíst`); }
  if (j.component !== component || !j.props) throw new Error(`${WEB}: místo stránky ${component} přišla ${j.component ?? 'jiná'}`);
  return j.props;
}
const words = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.replace(/\s+/g, ' ').trim() : null);
const metres = (x: unknown): number | null => (typeof x === 'number' && x > 0 ? x : null);
/** Cokoli jiného než ano a ne je „nevíme“, nikdy „zavřeno“. */
const flag = (x: unknown): boolean | null => (typeof x === 'boolean' ? x : null);

const BARVA: Record<string, Difficulty> = { blue: 'modra', red: 'cervena', black: 'cerna' }, SNIH: Record<string, string> = { snowmaking: TECH, natural: PRIR };
interface RawSlope { number?: string | number; name?: string; difficulty?: { value?: string }; length_m?: number; snow_type?: { value?: string }; is_active?: unknown }
interface RawLift { id?: number; name?: string; type?: string; length_m?: number; capacity_per_hour?: number | null; is_active?: unknown }
interface RawState { slopes?: RawSlope[]; lifts?: RawLift[]; resort_hours?: { hours?: string; is_closed?: unknown; note?: string | null; change?: string | null; change_note?: string | null; evening?: string } }
/**
 * is_active je provoz dne, ne okamžiku: v 23:55 i po půlnoci zůstalo u všeho, co ten den jelo, true. Neříká tedy „teď jede“, ale „dnes jezdí“, a po zavření se nesmaže.
 * Podle hodin se řídí jen is_open_now, proto ho nečteme vůbec. is_closed se s večerem nemění, znamená celý areál mimo provoz (před sezonou, po ní, výluka).
 */
export interface State { pistes: PisteInfo[]; lifts: LiftInfo[]; closed: boolean; hours: Hours | null; note: string | null; change: string | null; evening: string | null }
const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(String.raw`${T}\s*[-–]\s*${T}`);
const span = (s: string | null): Hours | null => { const m = s?.match(SPAN); return m ? { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` } : null; };
export function parseState(html: string): State {
  const x = props<RawState>(html, 'StatusPage'), r = x.resort_hours ?? {};
  if (!Array.isArray(x.slopes) || x.slopes.length < 5) throw new Error(`${WEB}: na stránce je jen ${x.slopes?.length ?? 0} sjezdovek`);
  if (!Array.isArray(x.lifts) || x.lifts.length < 3) throw new Error(`${WEB}: na stránce je jen ${x.lifts?.length ?? 0} lanovek a vleků`);
  const pistes = x.slopes.map((s): PisteInfo => {
    const code = String(s.number ?? '').trim().toLowerCase(), name = words(s.name), known = CATALOG.pistes.find((k) => k.code === code), d = s.difficulty?.value ?? '', difficulty = Object.hasOwn(BARVA, d) ? BARVA[d]! : known?.difficulty;
    if (!/^\d{1,2}[a-z]?$/.test(code) || !name) throw new Error(`${WEB}: seznam sjezdovek vypadá jinak`);
    if (!difficulty) throw new Error(`${WEB}: neznámá obtížnost „${d}“ (${code} ${name})`);
    return { id: `sjezdovka:${code}`, code, name, difficulty, lengthM: metres(s.length_m) ?? known?.lengthM ?? null, lit: known?.lit ?? false, open: flag(s.is_active), snowCm: null, snowType: SNIH[s.snow_type?.value ?? ''] ?? null };
  });
  const lifts = x.lifts.map((s): LiftInfo => {
    const name = words(s.name), id = LANOVKY[name ?? ''] ?? ZAZNAM[s.id ?? 0], known = CATALOG.lifts.find((k) => k.id === id);
    if (!name || !s.id) throw new Error(`${WEB}: seznam lanovek vypadá jinak`);
    const base = known ?? l(String(s.id), name, 0);   // nová lanovka: číslo jejího záznamu místo písmene
    return { ...base, lengthM: metres(s.length_m) ?? known?.lengthM ?? null, perHour: metres(s.capacity_per_hour), open: flag(s.is_active) };
  });
  if ([...pistes, ...lifts].every((y) => y.open === null)) throw new Error(`${WEB}: stavu na stránce nerozumíme`);
  return { pistes, lifts, closed: r.is_closed === true, hours: span(words(r.hours)), note: words(r.note), change: [words(r.change), words(r.change_note)].filter(Boolean).join(' – ') || null, evening: words(r.evening) };
}

/* ---------- provozní doba ---------- */
interface RawDay { date: string; windows?: { from: number; to: number }[]; note?: string | null }
interface RawService { schedule?: { days?: RawDay[] } }
interface RawHours { season?: { starts_on?: string | null; ends_on?: string | null } | null; dayService?: RawService | null; eveningService?: RawService | null; notices?: { starts_on?: string; ends_on?: string; note?: string | null; whole_area?: unknown; closed?: unknown }[] }
/** den → hodiny; null = areál na ten den žádné nevypsal, má zavřeno. Dny, které v kalendáři nejsou, neznáme. */
export type Calendar = Map<string, Hours | null>;
export interface Timetable { day: Calendar; evening: Calendar; seasonEnd: string | null; notices: { from: string; to: string; note: string | null }[] }
const DATE = /^\d{4}-\d\d-\d\d$/, clock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function calendar(s: RawService | null | undefined): Calendar {
  const out: Calendar = new Map();
  for (const d of s?.schedule?.days ?? []) {
    if (!DATE.test(d.date) || !Array.isArray(d.windows)) throw new Error(`${WEB}: kalendář provozu vypadá jinak`);
    const w = d.windows.filter((x) => Number.isInteger(x.from) && Number.isInteger(x.to) && x.from >= 0 && x.from < x.to && x.to <= 1440);
    if (w.length !== d.windows.length) throw new Error(`${WEB}: hodinám v kalendáři provozu nerozumíme`);
    out.set(d.date, w.length ? { from: clock(Math.min(...w.map((x) => x.from))), to: clock(Math.max(...w.map((x) => x.to))) } : null);
  }
  return out;
}
/** Kalendář na osm dní dopředu pro „Lanovku a vleky“. Večerní služba je teď null; až ji areál vypíše, má mít stejný tvar (podle skriptu stránky, naživo jsme ji neviděli). */
export function parseHours(html: string): Timetable {
  const x = props<RawHours>(html, 'OperatingHours'), day = calendar(x.dayService), end = x.season?.ends_on ?? '';
  if (!day.size) throw new Error(`${WEB}: ve stránce chybí kalendář provozu`);
  return {
    day, evening: calendar(x.eveningService), seasonEnd: DATE.test(end) ? end : null,
    // jen výluky celého areálu; zavřená hospoda sem nepatří
    notices: (x.notices ?? []).flatMap((n) => (n.closed === true && n.whole_area === true && DATE.test(n.starts_on ?? '') && DATE.test(n.ends_on ?? '') ? [{ from: n.starts_on!, to: n.ends_on!, note: words(n.note) }] : [])),
  };
}

/* ---------- sníh ---------- */
export interface Snow { depth: string | null; kind: string | null; fresh: string | null }
/** Jedno číslo za celý areál („80-100 cm“), k jednotlivým sjezdovkám ho proto nepřipisujeme. */
export function parseSnow(html: string): Snow {
  const s = props<{ snowReport?: { snow_depth?: string | null; snow_type?: string | null; new_snow?: string | null } | null }>(html, 'Homepage').snowReport;
  if (s === undefined) throw new Error(`${WEB}: na úvodní stránce chybí sněhové zpravodajství`);
  const cm = (x: unknown) => { const m = words(x)?.match(/^(\d{1,3})(?: ?[-–] ?(\d{1,3}))? ?cm$/); return m && Number(m[2] ?? m[1]) > 0 ? `${m[1]}${m[2] ? `–${m[2]}` : ''}\u00a0cm` : null; };
  const kind = words(s?.snow_type)?.toLowerCase().replace(/ ?\/ ?/g, ' i ') ?? null;
  return { depth: cm(s?.snow_depth), kind: kind && /^\p{L}[\p{L} ]*$/u.test(kind) ? kind : null, fresh: cm(s?.new_snow) };
}

/* ---------- zpráva dne z úvodu ---------- */
export interface News { at: number; lines: string[] }
/** Areál ji vydává ráno s datem a časem („LYŽUJEME OD 8.30! …“). Jiný tvar než dnes znamená žádnou zprávu, sníh ze stejné stránky tím neztratíme. */
export function parseNews(html: string): News[] {
  const { news } = props<{ news?: { title?: unknown; content?: unknown; published_at?: unknown }[] | null }>(html, 'Homepage');
  return (Array.isArray(news) ? news : []).flatMap((n) => {
    const at = typeof n.published_at === 'string' ? Date.parse(n.published_at) : NaN, body = typeof n.content === 'string' ? n.content.split(/<\/(?:p|li|h\d|div)>|<br[^>]*>/).map(text) : [];
    // „8.30! Silvestrovská“ dělí vykřičník, „č. 3 Objízdná“ tečka nedělí
    return Number.isNaN(at) ? [] : [{ at, lines: [words(n.title) ?? '', ...body].flatMap((x) => x.split(/(?<=[!?]|\p{L}{2}\.)\s+(?=\p{Lu})/u)).map((x) => x.trim()).filter((x) => /\p{L}/u.test(x)) }];
  });
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** slova, ze kterých se skládá výčet toho, co jede: „V provozu lanovka Triangl a sjezdovky č. 3 Objízdná a č. 4 Večerní“ */
const VYCET = new Set([...[...CATALOG.pistes, ...CATALOG.lifts].flatMap((x) => fold(x.name).split(' ')), 'v', 'provozu', 'jsou', 'je', 'a', 'i', 'c', 'lanovka', 'lanovky', 'vlek', 'vleky', 'sjezdovka', 'sjezdovky']);
/** web píše zprávu velkými písmeny; ve větě malými vrátíme velké písmeno místním jménům */
function calm(s: string): string {
  const letters = s.replace(/[^\p{L}]/gu, ''); if (letters.replace(/[^\p{Lu}]/gu, '').length < letters.length * 0.6) return s;
  return s.toLowerCase().replace(/(?<!\p{L})(?:kulaťák|triangl|hájovn|kunčic|králick|sněžník|štědr|nov(?=ý rok|ého roku))/gu, (x) => x[0]!.toUpperCase() + x.slice(1)).replace(/^\P{L}*\p{L}/u, (x) => x.toUpperCase());
}
/**
 * Co z dnešní zprávy stránka sama neukazuje. Vynecháme výčet otevřených sjezdovek, otevírací dobu shodnou s kalendářem, pozdravy a odkazy na web; titulek, který text jen opakuje, taky.
 * Starší zprávu nebereme vůbec, areál ji na úvodu nechává viset.
 */
export function today(news: News[], day: Hours, now: number): string | null {
  const { date } = prague(now), tokens = (s: string): string[] => fold(s).match(/[a-z]+|\d+/g) ?? [], usual = [day.from, day.to].map((x) => x.replace(/^0/, ''));
  const lines = news.filter((n) => prague(n.at).date === date && n.at <= now).flatMap((n) => n.lines).filter((s) => {
    const times = [...s.matchAll(/(\d{1,2})[:.](\d\d)/g)].map((m) => `${Number(m[1])}:${m[2]}`), rest = tokens(s).filter((w) => !/^\d+$/.test(w));
    if (/^(?:aktuální informace|sledujte|těšíme se|více (?:na|info)|přejeme)|\S@\S|(?:\d{3} ?){3}/iu.test(s) || (!times.length && rest.every((w) => VYCET.has(w)))) return false;
    return !(times.length && times.every((t) => usual.includes(t)) && /^(?:dnes )?(?:lyzujeme|jezdime|v provozu|otevreno|od|do|a|az|denne|hod|\s|\W|\d)+$/.test(fold(s)));
  });
  const kept = lines.filter((s, i) => { const w = tokens(s).filter((x) => x.length > 2 || /\d/.test(x)); return !lines.some((o, k) => k !== i && (k > i || tokens(o).length > tokens(s).length) && w.every((x) => tokens(o).includes(x))); });
  return shorten(kept.map((s) => sentence(calm(s))).join(' '), 200);
}

/* ---------- dohromady ---------- */
/** Proč je dnes celý areál mimo provoz; null = není. Kalendář a výluky mají datum, přepínače u sjezdovek ne: když jsou po uzavření ještě zapnuté, jsou to zbytky. */
export function shut(s: State, t: Timetable | null, date: string): { note: string | null } | null {
  const n = t?.notices.find((x) => x.from <= date && date <= x.to);
  return n ? { note: n.note } : s.closed || t?.day.get(date) === null ? { note: s.note } : null;
}
/** Čas poslední změny web neuvádí, zapomenutou stránku tak prozradí jen roční doba. */
export const doubt = (s: State, date: string): string | null => { const m = Number(date.slice(5, 7)); return m >= 5 && m <= 10 && [...s.pistes, ...s.lifts].some((x) => x.open) ? `${WEB} hlásí otevřené sjezdovky i mimo zimu, stránka je nejspíš zapomenutá` : null; };
/** guess = den dopředu: kalendář říká jen to, že areál jezdí, ne na čem; předpokládáme totéž co dnes */
type Plan = DayPlan & { guess?: true };
/** Plán potřebujeme, jen když je v kalendáři zavřený den: jinak appka sama počítá, že další dny pojede totéž co dnes. Když dnes nic nejede, o dalších dnech nevíme nic. */
export function toPlan(pistes: PisteInfo[], lifts: LiftInfo[], t: Timetable, date: string): Plan[] {
  const days = [...t.day].filter(([d]) => d >= date).sort(([a], [b]) => (a < b ? -1 : 1)), closed = (d: string) => t.day.get(d) === null || t.notices.some((n) => n.from <= d && d <= n.to), all = [...pistes, ...lifts].filter((x) => x.open);
  if (days[0]?.[0] !== date || !days.some(([d]) => closed(d)) || !lifts.some((x) => x.open)) return [];
  return days.map(([d]): Plan => (closed(d) ? { date: d, day: [], evening: [] } : { date: d, day: all.map((x) => x.id), evening: t.evening.get(d) ? all.filter((x) => x.lit).map((x) => x.id) : [], ...(d > date && { guess: true as const }) }));
}
const sentence = (s: string) => s.replace(/["„“”]/g, '').replace(/[^.!?]$/, '$&.');
/** Zprávu skládáme: sníh z čísel, změnu provozu a dnešní zprávu z úvodu doslova. */
export function message(s: State | null, snow: Snow | null, off: { note: string | null } | null, news: string | null = null): string | null {
  const said = shorten([off ? off.note : s?.note, s?.change].filter((x): x is string => !!x).map(sentence).join(' '), 200);
  return [
    snow?.depth && `Areál hlásí ${snow.depth} sněhu${snow.kind ? ` (${snow.kind})` : ''}${snow.fresh ? `, nový sníh ${snow.fresh}` : ''}.`,
    said && `Na webu stojí: „${said}“`,
    news && `Areál dnes píše: „${news}“`,
    s?.evening && !off && `Večerní lyžování podle webu: ${sentence(s.evening)}`,
  ].filter(Boolean).join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [stav, doba, uvod] = await Promise.all([
    attempt(cached('kuncice:stav', 5 * MIN, async () => parseState(await getText(STAV)))),
    attempt(cached('kuncice:doba', 30 * MIN, async () => parseHours(await getText(DOBA)))),
    attempt(cached('kuncice:uvod', 30 * MIN, async () => { const html = await getText(UVOD); return { snow: parseSnow(html), news: parseNews(html) }; })),
  ]);
  const s = val(stav), t = val(doba), off = s && shut(s, t, date), why = s && !off ? doubt(s, date) : null, error = err(stav) ?? why ?? undefined;
  const state = <Q extends PisteInfo | LiftInfo>(a: Q[]): Q[] => a.map((x) => (off ? { ...x, open: false } : why ? { ...x, open: null } : x));
  const pistes = state(merge(CATALOG.pistes, s?.pistes ?? null)), lifts = state(merge(CATALOG.lifts, s?.lifts ?? null));
  // když je dnes zavřeno, platí hodiny nejbližšího dne, na který je areál vypsal
  const next = (c: Calendar | undefined) => c?.get(date) ?? [...(c ?? [])].filter(([d, h]) => d > date && h).sort(([a], [b]) => (a < b ? -1 : 1))[0]?.[1] ?? null;
  const evening = next(t?.evening), nights = [...(t?.evening ?? [])].filter(([d, h]) => h && d >= date).map(([d]) => d).sort();
  const home = val(uvod), hoursDay = next(t?.day) ?? s?.hours ?? HOURS;
  const sources: SourceInfo[] = [{ id: 'areal', name: 'SKI Kunčice', url: STAV, ok: !error, fetchedAt: at(stav), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay, hoursEvening: evening, ...(evening ? { eveningDays: nights } : {}),
      message: s && !why ? message(s, home?.snow ?? null, off, home && today(home.news, hoursDay, now)) : null, summed: true, pistes, lifts, plan: s && t && !why ? toPlan(pistes, lifts, t, date) : [], seasonEnd: t?.seasonEnd ?? null,
    },
    sources,
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, n: number, place = 'Triangl'): CameraDef => ({ id, name, place, pageUrl: `${KUNCICE}/webkamery`, snapshot: (w) => `${KUNCICE}/storage/webcams/${n}${w <= 400 ? '-thumb' : ''}.webp`, allowed: true });

export const kuncice: Areal = {
  load,
  orp: '7111',   // Šumperk
  stations: [
    // 4,7 km severovýchodně na hřebeni, o 56 m výš než Kunčická hora; platí jen pro ni, u sjezdovek (607 až 749 m) zůstává předpověď. Stanice přímo v Kunčicích je v číselníku ČHMÚ, ale žádná data neposílá.
    { id: 'vrchol', name: 'Paprsek', elevation: 999, wsi: '0-203-0-41001017002', rainWsi: '0-203-0-11704' },
    // sníh v údolí pro mapu; 8 km jihovýchodně
    { id: 'snih', name: 'Františkov', elevation: 548, wsi: '0-203-0-41001034001', rainWsi: null },
  ],
  cameras: [cam('triangl-dole', 'Dolní stanice lanovky Triangl', 2), cam('triangl-nahore', 'Horní stanice lanovky Triangl', 1), cam('triangl-parkoviste', 'Parkoviště u Trianglu', 3), cam('hajovna', 'Areál Hájovna', 4, 'Hájovna'), cam('skola', 'Lyžařská škola', 6, 'Hájovna')],
};
