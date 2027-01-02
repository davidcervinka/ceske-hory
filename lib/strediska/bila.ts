/**
 * Ski areál Bílá (skibila.cz). Stav vleků a sjezdovek, sníh i týdenní plán obou svahů jsou na jedné stránce.
 * Její „Aktualizováno“ patří počasí, ne stavu: stejný čas ukazuje i letní verze stránky. Kdy areál stránku opravdu upravil, říká pole modified ve veřejném rozhraní jeho WordPressu.
 * Týdenní plán říká jen to, který svah kdy jede, ne které sjezdovky. Plán provozu po dnech z něj proto neskládáme: bereme z něj večery a dny, kdy svah stojí.
 * Stav je denní, ne okamžitý: i pozdě večer zůstává u vleků to, co jelo přes den. Jestli se zrovna jezdí, proto říká až provozní doba.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, get, getText } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const BILA = 'https://www.skibila.cz', STAV = `${BILA}/zima/aktualni-stav/`, UPRAVENO = `${BILA}/wp-json/wp/v2/pages/134?_fields=modified_gmt`;
const MIN = 60_000, DAY = 1440 * MIN;
/** stránku upravují ručně a za stálého počasí to pár dní být nemusí; po dvou týdnech beze změny už jí nevěříme */
const STALE = 14 * DAY;
export const HOURS: Hours = { from: '08:30', to: '16:00' };

/* ---------- známý seznam ---------- */
const SEVER = 'Severní svah', JIH = 'Jižní svah';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number | null, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Z tabulek areálu z 30. 12. 2026; svahy podle stránky Sjezdovky a mapy areálu, osvětlení a vleky na večer podle stránky Večerní lyžování. Stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SEVER, '1', 'Červená FIS', 'cervena', 950), p(SEVER, '2', 'Zelená', 'cervena', 1050, true), p(SEVER, '3', 'Javořinka – Tréninková', 'cervena', 600, true), p(SEVER, '4', 'Modrá', 'modra', 800), p(SEVER, '5', 'Biskupská', 'modra', 700),
    p(JIH, '6', 'Jižní', 'modra', 700, true), p(JIH, '7', 'Jižní TLV', 'modra', 500, true), p(JIH, '8', 'Snowpark', 'modra', 250, true), p(JIH, '9', 'Miki', 'modra', 90, true),
  ],
  lifts: [
    l(SEVER, 'A', 'Lanovka Zbojník II.', 900, 2400, 6, true), l(SEVER, 'B', 'Vlek Javořinka', 780, 1050),
    l(JIH, 'C', 'Vlek Jih Zalomený', 700, 1050, null, true), l(JIH, 'D', 'Vlek Miki (dětský)', 100, 350), l(JIH, 'E', 'Pojízdný koberec Sun Kid 1', 35, null), l(JIH, 'F', 'Pojízdný koberec Sun Kid 2', 35, null), l(JIH, 'G', 'Pojízdný koberec Sun Kid 3', 35, null),
  ],
};

/* ---------- buňka stavu ---------- */
const STOJI = /mimo provoz|zavřen|přeruš|nejezd|nejed|neprovoz/i, hhmm = (h: string, m = '00') => `${h.padStart(2, '0')}:${m}`;
/** „8:30 - 16:00“, „9 - 14 hod.“; „600 - 700 m“ hodiny nejsou */
const SPAN = /(?<!\d)(\d{1,2})(?:[:.](\d\d))?\s*(?:[-–]|do)\s*(\d{1,2})(?:[:.](\d\d))?(?![\d:])/;
export function span(s: string): Hours | null {
  const m = s.match(SPAN); if (!m || (!m[4] && !/^\s*h/.test(s.slice(m.index! + m[0].length)))) return null;
  const h = { from: hhmm(m[1]!, m[2]), to: hhmm(m[3]!, m[4]) }; return Number(m[3]) <= 24 && toMinutes(h.from) < toMinutes(h.to) ? h : null;
}
/** note = slova areálu, která provoz omezují („sjízdné 600m“) */
export interface Cell { open: boolean | null; hours: Hours | null; note: string }
/** Rozhoduje třída buňky, místo ikony v ní totiž často stojí text. Neznámá třída je chyba, nesmí to vypadat jako „zavřeno“; „otevřeno“ s textem o zavření je neznámý stav. */
export function parseCell(attrs: string, inner: string, what: string): Cell {
  const c = attrs.match(/c-state-detail__([\w-]+)/)?.[1]; if (c !== 'open' && c !== 'close') throw new Error(`skibila.cz: neznámý stav „${c ?? ''}“ (${what})`);
  const t = text(inner), hours = c === 'open' ? span(t) : null;
  return { open: c === 'close' ? false : STOJI.test(t) ? null : true, hours, note: hours ? '' : t.replace(/(\d)\s*(k?m)\b/g, '$1 $2') };
}

/* ---------- tabulky ---------- */
/** Web stránku někdy posílá zmenšenou a láme řádky i uvnitř značek (<table⏎class=…>). Na mezerách proto nesmí záležet. */
const flat = (html: string) => html.replace(/\s+/g, ' ');
type Row = { attrs: string; inner: string }[];
const cellsOf = (row: string, tag: string): Row => [...row.matchAll(new RegExp(`<${tag}([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1]!, inner: m[2]! }));
/** tabulku poznáme podle hlavičky: běžecké trasy mají stejnou třídu jako sjezdovky, ale jiné sloupce */
function table(html: string, head: string[], min: number): Row[] {
  for (const [, t] of flat(html).matchAll(/<table class="[^"]*c-state-detail__table\b[^"]*">([\s\S]*?)<\/table>/g)) {
    const end = t!.indexOf('</thead>'), th = cellsOf(t!.slice(0, end), 'th').map((x) => text(x.inner)); if (th.join('|') !== head.join('|')) continue;
    const rows = [...t!.slice(end).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => cellsOf(m[1]!, 'td')).filter((r) => r.length > 1);   // mezery mezi řádky mají jednu buňku
    if (rows.length < min) throw new Error(`skibila.cz: v tabulce „${head[2]}“ je jen ${rows.length} řádků`);
    if (rows.some((r) => r.length !== head.length)) throw new Error('skibila.cz: tabulka má jiné sloupce');
    return rows;
  }
  throw new Error(`skibila.cz: chybí tabulka se sloupci ${head.join(', ')}`);
}
const int = (cell: string, unit: string): number | null => { const m = text(cell).replace(/\s/g, '').match(new RegExp(`^(\\d+)${unit}`)); return m ? Number(m[1]) : null; };
const nameOf = (cell: string) => text(cell).replace(/ - /g, ' – ');
const BARVA: Record<string, Difficulty> = { easy: 'modra', medium: 'cervena', hard: 'cerna' };
export type Item<T> = Omit<T, 'open'> & { cell: Cell };
const known = <T extends { id: string; open: boolean | null }>(list: T[], id: string): Omit<T, 'open'> | null => { const x = list.find((k) => k.id === id); if (!x) return null; const { open: _, ...rest } = x; return rest; };

export function parseLifts(html: string): Item<LiftInfo>[] {
  return table(html, ['Stav', 'Označení', 'Název', 'Délka', 'Kapacity'], 4).map((c): Item<LiftInfo> => {
    const code = text(c[1]!.inner).toUpperCase(), id = `vlek:${code.toLowerCase()}`, old = known(CATALOG.lifts, id);
    return { ...(old ?? { id, code, seats: null }), name: nameOf(c[2]!.inner), lengthM: int(c[3]!.inner, 'm') ?? old?.lengthM ?? null, perHour: int(c[4]!.inner, 'os') ?? old?.perHour ?? null, cell: parseCell(c[0]!.attrs, c[0]!.inner, `vlek ${code}`) };
  });
}
export function parsePistes(html: string): Item<PisteInfo>[] {
  return table(html, ['Stav', 'Označení', 'Název', 'Obtížnost', 'Délka'], 5).map((c): Item<PisteInfo> => {
    const code = text(c[1]!.inner).toLowerCase(), id = `sjezdovka:${code}`, old = known(CATALOG.pistes, id), difficulty = BARVA[c[3]!.attrs.match(/__diff-(\w+)/)?.[1] ?? ''] ?? old?.difficulty;
    if (!difficulty) throw new Error(`skibila.cz: neznámá obtížnost „${text(c[3]!.inner)}“ (sjezdovka ${code})`);
    return { ...(old ?? { id, code, lit: false, snowCm: null, snowType: null }), name: nameOf(c[2]!.inner), difficulty, lengthM: int(c[4]!.inner, 'm') ?? old?.lengthM ?? null, cell: parseCell(c[0]!.attrs, c[0]!.inner, `sjezdovka ${code}`) };
  });
}

/* ---------- plán na týden ---------- */
const DNY = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle'];
type Part = 'den' | 'večer';
/** řádky „Sever - den“ až „Jih - večer“, sedm buněk od pondělí */
export type Week = Record<'Sever' | 'Jih', Record<Part, Cell[]>>;
export function parseWeek(html: string): Week {
  const rows = table(html, ['', ...DNY], 4), row = (side: string, part: Part) => {
    const r = rows.find((x) => text(x[0]!.inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '').toLowerCase() === `${side} - ${part}`.toLowerCase()); if (!r) throw new Error(`skibila.cz: v plánu na týden chybí řádek „${side} - ${part}“`);
    return r.slice(1).map((c, i) => parseCell(c.attrs, c.inner, `${side} ${part}, ${DNY[i]}`));
  };
  return { Sever: { den: row('Sever', 'den'), večer: row('Sever', 'večer') }, Jih: { den: row('Jih', 'den'), večer: row('Jih', 'večer') } };
}
const iso = (t: number) => new Date(t).toISOString().slice(0, 10), noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
/** 0 = pondělí */
const dow = (date: string) => (new Date(noon(date)).getUTCDay() + 6) % 7, monday = (date: string) => iso(noon(date) - dow(date) * DAY);
/** „večerní na vleku za hotelem Bauer do 30.12. 2026“: od kdy do kdy se podle úvodní věty lyžuje večer; bez roku bereme nejbližší datum */
export interface Season { from: string | null; to: string | null }
export function parseSeason(intro: string, now: number): Season {
  const s = intro.slice(Math.max(0, intro.search(/večer/i))), date = (word: string) => {
    const m = /večer/i.test(s) && s.match(new RegExp(String.raw`(?<!\p{L})${word}\s+(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(\d{4}))?`, 'iu')); if (!m) return null;
    const y = new Date(now).getUTCFullYear(), t = (m[3] ? [Number(m[3])] : [y - 1, y, y + 1]).map((x) => Date.UTC(x, Number(m[2]) - 1, Number(m[1]), 12)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]!;
    return iso(t);
  };
  return { from: date('od'), to: date('do') };
}
const stopped = (row: Cell[]) => row.some((c) => c.open === false && /odvol|přeruš/i.test(c.note));
/**
 * Lyžuje se na svahu ten den večer? Tabulka má jen dny v týdnu bez data, platí tedy každý týden. Výjimkou je řádek s „Do odvolání přerušeno“:
 * dny před přerušením patří jen týdnu, ve kterém ho areál napsal, a příští týden už neplatí. Večer navíc nesmí odporovat datu v úvodní větě.
 */
function lit(week: Week, side: keyof Week, date: string, season: Season, editedAt: number | null): Hours | null {
  const row = week[side].večer, c = row[dow(date)]!; if (!c.open || (season.to && date > season.to) || (season.from && date < season.from)) return null;
  return stopped(row) && !season.to && (editedAt === null || monday(prague(editedAt).date) !== monday(date)) ? null : c.hours;
}

/* ---------- co z plánu říct ---------- */
const SVAHY = ['Sever', 'Jih'] as const;
/** výslovně zavřený den; otevřená buňka v přerušeném řádku z minulého týdne je neznámá, ne zavřená */
export const off = (week: Week, side: keyof Week, date: string) => week[side].den[dow(date)]!.open === false;
const next = (date: string, n = 1) => iso(noon(date) + n * DAY), dm = (date: string) => `${Number(date.slice(8))}.\u00a0${Number(date.slice(5, 7))}.`;
/** „31. 12. a 2. 1.“, „4. 1. až 8. 1.“ */
export function listDays(dates: string[]): string {
  const groups: string[][] = []; for (const d of dates) { const g = groups.at(-1); if (g && next(g.at(-1)!) === d) g.push(d); else groups.push([d]); }
  const parts = groups.flatMap((g) => (g.length > 2 ? [`${dm(g[0]!)} až ${dm(g.at(-1)!)}`] : g.map(dm))); return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} a ${parts.at(-1)}` : parts[0] ?? '';
}
/** Dny z týdenního plánu, kdy svah přes den stojí. Web na ně nemá vlastní pole, patří proto do zprávy, a to s datem. */
export function pauses(week: Week, date: string, editedAt: number | null): string[] {
  const days = Array.from({ length: 7 }, (_, i) => next(date, i)), when = (side: keyof Week): string => {
    const dates = days.filter((d) => off(week, side, d)); if (!dates.length || !stopped(week[side].den)) return listDays(dates);
    if (editedAt === null || monday(prague(editedAt).date) !== monday(date)) return 'do odvolání';   // od kdy, to po konci týdne z tabulky nejde poznat
    const rest = days.slice(0, 7 - dow(date)), first = rest.findIndex((d) => off(week, side, d));
    return first >= 0 && rest.slice(first).every((d) => off(week, side, d)) ? `${first ? `od ${dm(rest[first]!)} ` : ''}do odvolání` : listDays(dates);
  }, [sever, jih] = SVAHY.map(when), say = (who: string, w: string) => `${who} podle týdenního plánu není v provozu ${w}.`;
  return sever && sever === jih ? [say('Celý areál', sever)] : [sever && say(SEVER, sever), jih && say(JIH, jih)].filter((x): x is string => !!x);
}
/** Večery po dnech: které svahy a v kolik. Bez plánu po dnech umí web jen jeden druh večera, ostatní dny řekne zpráva. */
type Evening = { date: string; sides: { side: keyof Week; hours: Hours }[] };
export function evenings(week: Week, date: string, season: Season, editedAt: number | null): { main: Evening | null; days: string[]; other: Evening[] } {
  const all = Array.from({ length: 8 }, (_, i) => next(date, i)).map((d): Evening => ({ date: d, sides: SVAHY.flatMap((side) => { const hours = lit(week, side, d, season, editedAt); return hours ? [{ side, hours }] : []; }) })).filter((e) => e.sides.length);
  const main = all[0] ?? null, same = (e: Evening) => JSON.stringify(e.sides) === JSON.stringify(main?.sides); return { main, days: all.filter(same).map((e) => e.date), other: all.filter((e) => !same(e)) };
}

/* ---------- celá stránka ---------- */
export interface Page { lifts: Item<LiftInfo>[]; pistes: Item<PisteInfo>[]; week: Week | null; snow: string | null; fresh: number | null; intro: string; notes: string[] }
const OMEZENI = /omezen|mimo provoz|zavřen|přeruš|nejezd|nejed|nebud|zruš|důvod|kvůli|pouze|jenom?\b/i;
export function parsePage(source: string): Page {
  const html = flat(source);
  const box = (title: string) => { const h = html.match(new RegExp(String.raw`<h2[^>]*>\s*${title}\s*</h2>\s*<p>([\s\S]*?)</p>`)); return h ? text(h[1]!) : ''; };
  const cm = (name: string) => text(html.match(new RegExp(String.raw`<td[^>]*>\s*${name}\s*</td>\s*<td>([\s\S]*?)</td>`))?.[1] ?? '').match(/^(\d+)(?:\s*[-–]\s*(\d+))?\s*cm$/);
  const s = cm('Sníh na sjezdovkách'), top = s && Number(s[2] ?? s[1]);
  let week: Week | null = null; try { week = parseWeek(html); } catch { /* stav platí i bez plánu, že chybí, řekne zpráva */ }
  return {
    lifts: parseLifts(html), pistes: parsePistes(html), week, snow: s && top ? (s[2] && s[2] !== s[1] ? `${s[1]}–${s[2]}` : s[1]!) : null, fresh: Number(cm('Nový sníh')?.[1] ?? NaN) || null,
    // první věta stojí hned nad plánem na týden, její nadpis je reklamní a může se měnit
    intro: text(html.slice(0, Math.max(0, html.indexOf('c-state-detail__table--opening'))).match(/c-state-detail__heading">[\s\S]*?<p>([\s\S]*?)<\/p>(?![\s\S]*<p>)/)?.[1] ?? ''), notes: [box('Lanovky a vleky'), box('Sjezdovky')].filter((x) => OMEZENI.test(x)),
  };
}

const clock = (h: Hours) => `${h.from.replace(/^0/, '').replace(':', '.')}–${h.to.replace(/^0/, '').replace(':', '.')}`;
const lower = (s: string) => s.charAt(0).toLocaleLowerCase('cs') + s.slice(1), dot = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
/** Zprávu dne areál nemá, skládáme ji z tabulek: jen omezení, která stránka neukazuje jinde. */
export function message(x: Page, date: string, season: Season, editedAt: number | null): string | null {
  const out: string[] = [], all = [...x.lifts, ...x.pistes.map((i) => ({ ...i, name: `Sjezdovka ${i.name}` }))], part = all.filter((i) => i.cell.note && (i.cell.open !== false || /\d/.test(i.cell.note)));
  // obyčejná mezera před cm: podle ní „O datech“ pozná, že výška sněhu je ve zprávě
  if (x.snow) out.push(`Areál hlásí ${x.snow} cm sněhu na sjezdovkách${x.fresh ? `, z toho ${x.fresh} cm nového` : ''}.`);
  if (x.week) out.push(...pauses(x.week, date, editedAt));
  out.push(...x.notes.map((n) => `„${dot(n)}“`), ...all.filter((i) => i.cell.hours).map((i) => `${i.name} jezdí ${clock(i.cell.hours!)}.`));
  if (part.length) out.push(`${part.map((i, n) => `${n ? lower(i.name) : i.name}: ${i.cell.note.replace(/\.$/, '')}`).join(', ')}.`);
  if (!x.week) out.push('Týdenní plán s večerním lyžováním se z webu areálu teď nedaří přečíst.');
  else {
    const rows = [x.week.Sever.večer, x.week.Jih.večer], { days, other } = evenings(x.week, date, season, editedAt), on = (d: string) => days.includes(d) || other.some((e) => e.date === d), zitra = next(date);
    if (rows.some(stopped) && !on(zitra)) out.push(on(date) ? `Od ${dm(zitra)} je večerní lyžování do odvolání přerušené.` : 'Večerní lyžování je do odvolání přerušené.');
    else if (!on(date) && season.to && date > season.to && rows.some((r) => r[dow(date)]!.open)) out.push('Jestli se dnes jezdí i večer, z webu areálu nejde poznat, tabulka a text si odporují.');
    if (other.length) out.push(`Jiný večerní provoz: ${other.map((e) => `${dm(e.date)} ${e.sides.map((v) => `${v.side === 'Sever' ? SEVER : JIH} ${clock(v.hours)}`).join(' a ')}`).join(', ')}.`);
  }
  return shorten(out.join(' '), 380);
}

/* ---------- načtení ---------- */
/** kdy areál stránku se stavem naposledy uložil; čas je v UTC bez pásma */
export function parseEdited(json: unknown): number {
  const s = (json as { modified_gmt?: unknown } | null)?.modified_gmt, t = typeof s === 'string' ? Date.parse(`${s}Z`) : NaN; if (!Number.isFinite(t)) throw new Error('skibila.cz: chybí čas poslední úpravy');
  return t;
}
const sidesOf = (area?: string): readonly (keyof Week)[] => (area === SEVER ? ['Sever'] : area === JIH ? ['Jih'] : SVAHY);
export function build(x: Page, now: number, editedAt: number | null): ResortData['resort'] {
  const { date, minutes } = prague(now), season = parseSeason(x.intro, now), w = x.week, day = w && SVAHY.map((s) => w[s].den[dow(date)]!.hours).find(Boolean) || span(x.intro) || HOURS;
  const { main, days } = w ? evenings(w, date, season, editedAt) : { main: null, days: [] }, evening = main?.sides[0]!.hours ?? null, stoji = (area?: string) => !!w && sidesOf(area).every((s) => off(w, s, date));
  // Zavřel areál tabulku až po konci provozu? Pak to do příštího rána může znamenat jen noc: dnešek neznáme a „nejezdí se“ by nebyla pravda.
  const e = editedAt === null ? null : prague(editedAt), night = !!e && e.minutes >= toMinutes(day.to) && (e.date === date || (next(e.date) === date && minutes < toMinutes(day.from)));
  const unsure = night && !stoji() && x.lifts.every((i) => i.cell.open === false);
  const settle = <T extends LiftInfo | PisteInfo>({ cell: c, ...i }: Item<T>): T => {
    const sides = sidesOf(i.area), mine = w && sides.map((s) => w[s].den[dow(date)]!.hours).find(Boolean), late = main?.sides.find((v) => sides.includes(v.side))?.hours ?? null, only = !!late && i.lit && main!.date === date && stoji(i.area);
    // vlastní hodiny: omezené v buňce, svah s jinou dobou, svah jen na večer; osvětlený svah bez večera musí mít večer výslovně null, jinak by ho web večer rozsvítil
    const own = c.hours ?? (only ? late : mine && clock(mine) !== clock(day) ? mine : null), lit = i.lit ? late : null, differs = evening && i.lit && (!late || clock(late) !== clock(evening));
    return { ...i, open: unsure ? null : c.open && stoji(i.area) && !only ? false : c.open, ...((own || differs) && { hours: { day: own ?? day, evening: lit } }) } as unknown as T;
  };
  // plan zůstává prázdný: areál říká, který svah kdy jede, ne které sjezdovky, takže další dny jen odhadujeme podle dneška
  return { hoursDay: day, hoursEvening: evening, ...(evening && { eveningDays: days }), message: message(x, date, season, editedAt), summed: true, pistes: x.pistes.map(settle), lifts: x.lifts.map(settle), plan: [], seasonEnd: null };
}
async function load(now: number): Promise<ResortData> {
  const [page, edited] = await Promise.all([
    attempt(cached('bila:stav', 5 * MIN, async () => parsePage(await getText(STAV)))),
    attempt(cached('bila:upraveno', 15 * MIN, async () => { const r = await get(UPRAVENO); if (!r.ok) throw new Error(`skibila.cz vrátil ${r.status}`); return parseEdited(await r.json()); })),
  ]);
  // bez času úpravy se obejdeme, jen neověříme stáří a nevíme, ke kterému týdnu přerušený plán patří
  const x = val(page), dataAt = val(edited), stale = dataAt !== null && now - dataAt > STALE, resort = x && build(x, now, dataAt), known = <T extends { open: boolean | null }>(a: T[]): T[] => (stale ? a.map((i) => ({ ...i, open: null })) : a);
  const error = [err(page), stale && `skibila.cz neaktualizoval stav sjezdovek od ${prague(dataAt).date}`].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Ski areál Bílá', url: STAV, ok: !error, fetchedAt: at(page), dataAt, ...(error ? { error } : {}) }];
  return { resort: resort ? { ...resort, pistes: known(resort.pistes), lifts: known(resort.lifts), ...(stale && { hoursEvening: null, message: null }) } : { hoursDay: HOURS, hoursEvening: null, message: null, ...CATALOG, plan: [], seasonEnd: null }, sources };
}

/** Všechny kamery jsou na jedné stránce a běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy. */
/** Dvojka (Jižní) a čtyřka (vrchol) 2. 1. 2027 nefungovaly: jedna ukazovala starý noční snímek, druhá jen oznámení. Zůstávají proto odkazem. */
const shot = (n: number) => still(`${BILA}/wp-content/themes/custom/cams/kamery_${n}_odkaz_na_aktualizovany_obrazek.jpg`);
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Ski areál Bílá', pageUrl: `${BILA}/online-kamery/`, snapshot: null, allowed: false, ...x });

export const bila: Areal = {
  load,
  orp: '8107',   // Frýdlant nad Ostravicí
  stations: [
    // 1,4 km jižně od horní stanice lanovky a o 56 m níž; srážky neměří, ty jsou ze Salajky 3,5 km odtud
    { id: 'stred', name: 'Kavalčanky', elevation: 711, wsi: '0-203-0-20301004002', rainWsi: '0-203-0-11793' },
    // přímo v Bílé žádná stanice není; Polaň leží 2,5 km východně v bočním údolí, o 73 m výš než dolní stanice
    { id: 'dole', name: 'Polaň', elevation: 613, wsi: '0-203-0-20301006002', rainWsi: null },
  ],
  cameras: [cam('panorama', 'Bílá panorama', shot(0)), cam('dolni-stanice', 'Spodní stanice lanové dráhy', shot(1)), cam('jizni', 'Jižní sjezdovka a parkoviště'), cam('skola', 'Škola Sun Ski', shot(3)), cam('vrchol', 'Vrchol hory Zbojnická')],
};
