/** Výtah ze stavu a předpovědi jednoho střediska pro úvodní stránku a pravidla, podle kterých se střediska řadí. Hodnocení i věty jsou stejné jako na stránce střediska. */
import type { Forecast, Nordic, Status } from '../shared/types.ts';
import type { DayBrief, Overview, PlaceBrief, Runs } from '../shared/prehled.ts';
import type { Stredisko } from '../strediska/typy.ts';
import { HOUR, addDays, clock, dayKey, outOf, parseHour, plural, pragueTime } from './format.ts';
import { bestDays } from './nejlepsi.ts';
import { lastOnMap, nordicLead, spotsLine, stateLine, wordLead } from './nordic.ts';
import { blind, eveningFor, planFor, runs, stateAt } from './state.ts';
import { dayVerdict, rateDay, type VerdictLevel } from './verdict.ts';

const isLift = (id: string) => id.startsWith('vlek:'), isPiste = (id: string) => id.startsWith('sjezdovka:');
const span = (h: { from: string; to: string }) => `${clock(parseHour(h.from))}–${clock(parseHour(h.to))}`;

/** jestli se ten den jezdí; co nevíme, to není „nejede“ */
function runsOn(s: Status, date: string, today: boolean, level: VerdictLevel): Runs {
  if (runs(s, date)) return 'jede';
  if (blind(s, date) && !planFor(s, date)) return 'nevime';
  if (level === 'zavreno' || (s.resort.seasonEnd && date > s.resort.seasonEnd)) return 'nejede';
  if (today) return 'jede';
  const plan = planFor(s, date); return !plan ? 'nevime' : plan.guess ? 'asi' : 'jede';
}
const weather = (v: ReturnType<typeof rateDay>) => ({ brief: v.brief ?? null, rank: v.rank == null ? null : Math.round(v.rank * 100) / 100, ...(v.windy ? { windy: true as const } : {}) });
function dayBrief(date: string, now: number, s: Status, f: Forecast | null): DayBrief {
  const today = date === dayKey(now), v = today ? dayVerdict(date, now, s, f) : rateDay(date, now, s, f), rate = today ? rateDay(date, now, s, f) : v, how = runsOn(s, date, today, v.level);
  const known = s.resort.pistes.some((p) => p.open !== null), plan = planFor(s, date), evening = eveningFor(s, date), night = (!today && s.resort.eveningUsual) || s.resort.hoursEvening;
  const pistes = today && known ? s.resort.pistes.filter((p) => p.open).length : plan ? plan.day.filter(isPiste).length : null;
  // vleky u areálu, který hlásí jen provoz jako celek, neznáme; stačí osvětlená sjezdovka
  const lit = !!night && (evening.some(isLift) || (evening.length > 0 && runs(s, date)));
  return { date, runs: how, level: v.level, title: v.title, pistes: how === 'nejede' ? 0 : how === 'nevime' ? null : pistes, ...weather(rate), ...(lit ? { evening: span(night) } : {}) };
}
/** sníh v přírodě: stanice nejblíž výšce horní stanice; ta hluboko v údolí o areálu nic neříká */
function nature(s: Status, r: Stredisko, now: number): PlaceBrief['snow']['nature'] {
  const near = s.stations.filter((x) => x.snowCm !== null && x.at !== null && now - x.at < 6 * HOUR && x.elevation > r.levels.dole.elevation - 150), top = r.trailsOnly ? r.levels.vrchol.elevation : r.levels.nahore.elevation;
  const x = near.sort((a, b) => Math.abs(a.elevation - top) - Math.abs(b.elevation - top))[0]; return x ? { cm: x.snowCm!, elevation: x.elevation } : null;
}
function trails(n: Nordic | null, r: Stredisko, now: number): PlaceBrief['trails'] {
  const by = r.nordic?.report, word = n?.report; if (!n) return null;
  if (by) { if (!word) return null; const l = wordLead(word, now, by); return { title: l.title, note: stateLine(word) ?? l.reasons[0] ?? null, at: word.at, ...(word.byDay ? { byDay: true as const } : {}) }; }
  const at = lastOnMap(n) ?? n.summary.lastGroomedAt; return at === null ? null : { title: nordicLead(n, null, now).title, note: spotsLine(n.sections, r.nordic?.spots ?? [], now), at };
}
/** u kterých středisek víme, kdy se upravovaly stopy */
export const knowsTrails = (r: Pick<Stredisko, 'nordic'>): boolean => !!r.nordic && (!r.nordic.report || !!r.nordic.report.live);

export function placeBrief(r: Stredisko, now: number, s: Status, f: Forecast | null, n: Nordic | null = null): PlaceBrief {
  const today = dayKey(now), hours = f?.levels.nahore.hours, last = hours?.length ? hours[hours.length - 1]!.t : 0;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i)).filter((d, i) => i === 0 || pragueTime(d, 12) <= last || s.resort.plan.some((p) => p.date === d));
  const top = stateAt(now, now, s, f).levels[r.trailsOnly ? 'vrchol' : 'nahore'], open = s.resort.pistes.filter((p) => p.open && p.snowCm != null).map((p) => p.snowCm!), src = s.sources.find((x) => x.id === (r.trailsOnly ? 'chmu' : 'areal')), best = bestDays(dates, now, s, f);
  return {
    slug: r.slug, at: src?.fetchedAt ?? null, hours: r.trailsOnly ? null : span(s.resort.hoursDay), pistes: s.resort.pistes.length,
    snow: { pistes: open.length ? [Math.min(...open), Math.max(...open)] : null, nature: nature(s, r, now) },
    temp: top.temp === null ? null : { value: Math.round(top.temp * 10) / 10, at: top.source === 'mereno' ? top.at : null },
    // mapa jen pro běžky žádný provoz nemá, zbývá počasí
    days: dates.map((d) => (r.trailsOnly ? { date: d, runs: 'nevime' as const, level: 'neznamo' as const, title: '', pistes: null, ...weather(rateDay(d, now, s, f)) } : dayBrief(d, now, s, f))), best: best && { short: best.short, dates: best.days.map((d) => d.date) },
    ...(knowsTrails(r) ? { trails: trails(n, r, now) } : {}),
  };
}

/* ---------- pořadí a souhrny ---------- */
const ORDER: Record<VerdictLevel, number> = { skvele: 0, dobre: 1, jdeto: 2, spisne: 3, neznamo: 4, zavreno: 5 };
const GROUP: Record<Runs, number> = { jede: 0, asi: 0, nevime: 1, nejede: 2 };
export const dayOf = (p: PlaceBrief | undefined, date: string): DayBrief | undefined => p?.days.find((d) => d.date === date);
/** centimetry pro řazení: na sjezdovkách, a kde je areál nepíše, v přírodě */
export const snowCm = (p: PlaceBrief | undefined): number => p?.snow.pistes?.[1] ?? p?.snow.nature?.cm ?? -1;
export type Sort = 'podminky' | 'sjezdovky' | 'snih';
/** Při stejném hodnocení rozhoduje počasí a velikost dohromady: dvakrát víc sjezdovek v provozu váží jako čtvrt bodu počasí. Velký areál ve vichřici tak nepředběhne menší, kde tolik nefouká. */
const merit = (d: DayBrief) => (d.rank ?? 1.5) + Math.log2(1 + (d.pistes ?? 3)) / 4;
/** Nejdřív kde se jezdí, pak kde to nevíme, nakonec co stojí. Uvnitř hodnocení dne, pak počasí s počtem sjezdovek. */
export function compare(a: PlaceBrief | undefined, b: PlaceBrief | undefined, date: string, sort: Sort = 'podminky'): number {
  const x = dayOf(a, date), y = dayOf(b, date), group = (d: DayBrief | undefined) => (d ? GROUP[d.runs] : 1), first = group(x) - group(y); if (first) return first;
  const level = (x ? ORDER[x.level] : 4) - (y ? ORDER[y.level] : 4) || (y ? merit(y) : 0) - (x ? merit(x) : 0), pistes = (y?.pistes ?? -1) - (x?.pistes ?? -1);
  return sort === 'sjezdovky' ? pistes || level : sort === 'snih' ? snowCm(b) - snowCm(a) || level : level;
}
/** „ve 31“, ale „v 15“: dvě až čtyři, dvanáct až čtrnáct a všechno od dvaceti do čtyřiceti devíti */
export const within = (n: number) => `${[2, 3, 4, 12, 13, 14].includes(n) || (n >= 20 && n < 50) ? 've' : 'v'} ${n}`;
/** „Bílá, Lipno a Zadov“ */
export const listOf = <T>(x: T[]): (T | string)[] => x.flatMap((y, i) => (i === 0 ? [y] : [i === x.length - 1 ? ' a ' : ', ', y]));
export interface Totals { all: number; running: number; unknown: number; good: number; windy: number; evening: number }
/** všechna čísla vycházejí ze seznamu středisek; o kterém nemáme data, to je „nevíme“ */
export function totals(all: number, places: PlaceBrief[], date: string): Totals {
  const d = places.map((p) => dayOf(p, date)).filter((x) => x !== undefined), on = d.filter((x) => x.runs === 'jede' || x.runs === 'asi');
  return { all, running: on.length, unknown: all - d.length + d.filter((x) => x.runs === 'nevime').length, good: on.filter((x) => x.level === 'skvele' || x.level === 'dobre').length, windy: on.filter((x) => x.windy).length, evening: on.filter((x) => x.evening).length };
}
export interface Answer { where: string; /** kam ten den, nejvýš tři; když někde vychází dobře, tak jen tam */ top: PlaceBrief[]; wind: string | null }
/** Odpověď pod nadpisem: kde všude se jezdí, kde to vychází nejlíp a jestli na většině míst nehrozí vítr. Co stojí, neříkáme; u kolika to nevíme, ano. */
export function answer(all: number, places: PlaceBrief[], date: string, now: number): Answer {
  const t = totals(all, places, date), today = date === dayKey(now), guess = places.some((p) => dayOf(p, date)?.runs === 'asi');
  if (!t.running) return { where: t.unknown === all ? 'Provoz se teď nedaří zjistit.' : t.unknown ? 'Provoz na tenhle den zatím neznáme.' : `${today ? 'Dnes' : 'Ten den'} podle areálů nejezdí žádné středisko.`, top: [], wind: null };
  const on = places.filter((p) => { const d = dayOf(p, date); return d && GROUP[d.runs] === 0; }).sort((a, b) => compare(a, b, date)), good = on.filter((p) => ORDER[dayOf(p, date)!.level] <= ORDER.dobre);
  const rest = t.unknown ? `, u ${t.unknown} ${today ? 'stav neznáme' : 'provoz zatím neznáme'}` : '';
  return {
    where: `${today ? 'Jezdí se' : guess ? 'Nejspíš se jezdí' : 'Má se jezdit'} ${within(t.running)} ${outOf(t.running, all).slice(`${t.running} `.length)} ${plural(all, 'střediska', 'středisek', 'středisek')}${rest}.`,
    top: (good.length ? good : on).slice(0, 3), wind: t.windy > t.running / 2 ? `Na většině míst ${today ? 'fouká nebo má foukat' : 'má foukat'}, lanovky můžou stát.` : null,
  };
}
/** Den, který ukázat po otevření: když už se skoro nikde nejezdí, jde o zítřek. */
export function firstDay(o: Overview, now: number): string {
  const today = dayKey(now), open = o.places.filter((p) => p.hours && dayOf(p, today)?.runs === 'jede'); if (!open.length) return today;
  const left = open.filter((p) => pragueTime(today, parseHour(p.hours!.split('–')[1]!)) - now >= 1.5 * HOUR); return left.length ? today : addDays(today, 1);
}
