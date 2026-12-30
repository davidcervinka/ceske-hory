/**
 * Skiareál Plešivec (plesivec.cz; plesivec.eu je jiná firma). Stav sjezdovek a lanovek je ve dvou tabulkách na jedné stránce, provozní doba a večerní lyžování
 * v Aktualitách, sníh na stránce Počasí. Kdy se co změnilo, areál nikde nepíše, stáří stavu proto neznáme; datum v hlavičce webu je jen dnešek.
 * Web si na dvou místech odporuje:
 *  - Stránka „Provozní doby“ říká, že lanovka Abertamy jezdí jen o víkendu. Aktuality mají každodenní provoz a ve středu 30. 12. 2026 ji tabulka měla v provozu, takže Provozní doby zůstaly z prosince. Nečteme je.
 *  - Sloupec „Večerní lyžování“ v tabulce má „Ne“ i u Renaty, kde se od 28. 12. večer jezdí, i u Hany, která má na webu vlastní večerní ceník. Nikdo ho neudržuje, večer proto bereme z Aktualit a ze stránky Večerní lyžování.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const PLESIVEC = 'https://www.plesivec.cz', STAV = `${PLESIVEC}/zima/sjezdovky-a-lanovky/`, AKTUALNE = `${PLESIVEC}/areal-a-z/aktualne-z-arealu/`, VECER = `${PLESIVEC}/zima/vecerni-lyzovani/`, POCASI = `${PLESIVEC}/areal-a-z/pocasi/`;
/** mapa, kterou má areál vloženou na stránce se sjezdovkami; bereme z ní jen teploměry */
export const MAPA = 'https://intmap.holidayinfo.cz/webmap.php?mapname=plesivec';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const HOURS: Hours = { from: '09:00', to: '16:00' };

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null });
const l = (code: string, name: string, lengthM: number, perHour: number, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null });
/** Kódy, názvy, délky a kapacity z tabulek areálu z 30. 12. 2026, osvětlení podle stránky Večerní lyžování; stav z tohoto seznamu nikdy neplyne. Mapa areálu má u kotvy D ještě Magdu a Veroniku, tabulka je nevede. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'Hana', 'cervena', 1820, true), p('2', 'Milena', 'cervena', 1230), p('3', 'Jitka', 'cerna', 905), p('4', 'Aida', 'cerna', 1100), p('5', 'Pavla', 'modra', 1550), p('6', 'Renata', 'modra', 450, true), p('7', 'Daniela', 'modra', 1020)],
  lifts: [
    l('A', 'Lanovka Pstruží', 1500, 2400, 4), l('B', 'Lanovka Modesgrund', 800, 2400, 4), l('C', 'Lanovka Abertamy', 500, 2381, 4), l('D', 'Lyžařský vlek', 300, 800), l('E', 'Přibližovací vlek', 50, 1200),
    l('F1', 'Pohyblivý koberec', 30, 1200), l('F2', 'Pohyblivý koberec', 82, 1200), l('F3', 'Pohyblivý koberec', 30, 1200), l('F4', 'Pohyblivý pás', 42, 1200),
  ],
};
/** Lanovka, která vozí na sjezdovku, podle mapy areálu: Hana končí u Pstruží, Renata u Abertam, ostatní na Modesgrundu. Večer areál jmenuje jen sjezdovku. */
const VOZI: Record<string, string> = { 1: 'vlek:a', 2: 'vlek:b', 3: 'vlek:b', 4: 'vlek:b', 5: 'vlek:b', 6: 'vlek:c' };

/* ---------- tabulky ---------- */
/** Stav je jen barva puntíku a stejné číslo znamená v každé tabulce něco jiného: 2 je u lanovek „stojí“, u sjezdovek „otevřená“ (potvrzují to styly webu). Jiné číslo jsme neviděli, je to „nevíme“. */
const STATE = { cableway: { 1: true, 2: false }, skislope: { 2: true, 3: false } } as const;
/** Puntík obtížnosti podle stylů webu; u dvoubarevných (modrá a červená, červená a černá) platí ta těžší, ať si nikdo nenaběhne. */
const BARVA: Record<string, Difficulty> = { 2: 'modra', 3: 'modra', 4: 'cervena', 5: 'cervena', 6: 'cerna', 7: 'cerna' };
const SEDADLA: [RegExp, number][] = [[/^dvousedač/i, 2], [/^trojsedač/i, 3], [/^čtyřsedač/i, 4], [/^šestisedač/i, 6]];
function table(html: string, cls: keyof typeof STATE, cols: number, min: number): string[][] {
  const i = html.indexOf(`<table class="${cls}">`); if (i < 0) throw new Error(`plesivec.cz: chybí tabulka ${cls}`);
  // řádky s názvem oddílu a hlavičkou nemají puntík
  const rows = [...html.slice(i, html.indexOf('</table>', i)).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => /\boperation\b/.test(c[0] ?? ''));
  if (rows.length < min) throw new Error(`plesivec.cz: v tabulce ${cls} je jen ${rows.length} řádků`);
  if (rows.some((r) => r.length !== cols)) throw new Error(`plesivec.cz: tabulka ${cls} má jiné sloupce`);
  return rows;
}
function state(cell: string, cls: keyof typeof STATE): boolean | null {
  const map: Record<string, boolean> = STATE[cls], n = cell.match(/\boperation(\d+)\b/)?.[1] ?? ''; return Object.hasOwn(map, n) ? map[n]! : null;
}
/** jeden zvláštní řádek snese, víc jich znamená, že areál stránku předělal */
function readable<T extends { open: boolean | null }>(rows: T[], cls: string): T[] {
  const odd = rows.filter((x) => x.open === null).length; if (odd > 2) throw new Error(`plesivec.cz: v tabulce ${cls} nerozumíme stavu na ${odd} řádcích`); return rows;
}
const metres = (cell: string): number | null => { const s = text(cell).replace(/\s/g, ''); return /^\d+$/.test(s) ? Number(s) : null; };

export interface Page { pistes: PisteInfo[]; lifts: LiftInfo[] }
export function parsePage(html: string): Page {
  const lifts = table(html, 'cableway', 6, 6).map((c): LiftInfo => {
    const code = text(c[1]!).toUpperCase(), id = `vlek:${code.toLowerCase()}`, known = CATALOG.lifts.find((x) => x.id === id), type = text(c[3]!);
    return { id, code, name: text(c[2]!).replace(/^LD /, 'Lanovka '), lengthM: metres(c[4]!) ?? known?.lengthM ?? null, perHour: metres(c[5]!) ?? known?.perHour ?? null, seats: SEDADLA.find(([re]) => re.test(type))?.[1] ?? null, open: state(c[0]!, 'cableway') };
  });
  const pistes = table(html, 'skislope', 8, 5).map((c): PisteInfo => {
    const code = text(c[1]!).toLowerCase(), id = `sjezdovka:${code}`, known = CATALOG.pistes.find((x) => x.id === id), difficulty = BARVA[c[3]!.match(/skidiff-(\d+)/)?.[1] ?? ''] ?? known?.difficulty;
    if (!code || !difficulty) throw new Error(`plesivec.cz: neznámá obtížnost sjezdovky ${code || 'bez čísla'}`);
    return { id, code, name: text(c[2]!), difficulty, lengthM: metres(c[4]!) ?? known?.lengthM ?? null, lit: known?.lit ?? false, open: state(c[0]!, 'skislope'), snowCm: null, snowType: null };
  });
  return { pistes: readable(pistes, 'skislope'), lifts: readable(lifts, 'cableway') };
}

/* ---------- věty o provozu ---------- */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
/** řádky textu tak, jak je oddělil areál; prázdný řádek odděluje odstavce */
const lines = (html: string): string[] => html.replace(/\s+/g, ' ').split(/<br\s*\/?>|<\/(?:p|div|li|ul|h\d)>/i).map((x) => text(x).replace(/^[-–•*]\s*/, ''));
const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(String.raw`(?:\bod )?${T} ?(?:-|do) ?${T}`);
const span = (folded: string): Hours | null => { const m = folded.match(SPAN); return m ? { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` } : null; };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** dny v týdnu jako getUTCDay: 0 = neděle */
const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'], DEN = String.raw`(?:(?:pondel|uter|stred|ctvrt|pat|sobot|nedel)[a-z]*|po|ut|st|ct|pa|so|ne)`;
/** „každodenní“, „o víkendu“, „st - so“, „pátek a sobota“; undefined = o dnech tam nic není */
export function weekdays(folded: string): number[] | undefined {
  if (/kazdodenn|kazdy den|denne/.test(folded)) return [0, 1, 2, 3, 4, 5, 6];
  if (/vikend/.test(folded)) return [6, 0];
  const no = (w: string) => DNY.indexOf(w.slice(0, 2)), out = new Set<number>();
  for (const m of folded.matchAll(new RegExp(String.raw`\b(${DEN})\b(?: ?(?:-|az|do) ?(${DEN})\b)?`, 'g'))) { const a = no(m[1]!), n = m[2] ? (no(m[2]) - a + 7) % 7 : 0; for (let i = 0; i <= n; i++) out.add((a + i) % 7); }
  return out.size ? [...out] : undefined;
}
const DATUM = String.raw`(?:${DEN} )?(\d{1,2})\. ?(\d{1,2})\.(?: ?(?:20\d\d))?`;
/** Večerní lyžování: days = dny od dneška na čtrnáct dní dopředu, pistes = čísla sjezdovek */
export interface Evening { days: string[]; hours: Hours | null; pistes: string[] }
/** „Od pondělí 28. 12. do soboty 2. 1. / Sjezdovka č. 6 – Renata / Každý den od 18:00 do 21:00“. Co následuje po „MIMO PROVOZ“, neplatí. null = večerní provoz text neslibuje nebo mu nerozumíme. */
export function parseEvening(text: string[], date: string): Evening | null {
  const today = Date.parse(`${date}T12:00:00Z`), y = Number(date.slice(0, 4)), pistes = new Set<string>(); let on = true, hours: Hours | null = null, from = -Infinity, to = Infinity, dated = 0, week: number[] | undefined;
  // rok areál jednou píše a jednou ne; platí nejbližší takový den
  const near = (d: string, m: string) => [y - 1, y, y + 1].map((q) => Date.UTC(q, Number(m) - 1, Number(d), 12)).sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0]!;
  for (const raw of text) {
    const s = fold(raw);
    if (/mimo provoz|zavren|zrusen|nejezdi/.test(s)) on = false; else if (/v provozu|otevren/.test(s)) on = true;
    if (!on) continue;
    for (const m of s.matchAll(/sjezdov\w* ?(?:c\. ?)?(\d+[a-z]?)\b/g)) pistes.add(m[1]!);
    const r = s.match(new RegExp(String.raw`(od |do )?${DATUM}(?: ?(?:-|az|do) ?${DATUM})?`));
    if (r) { dated++; const a = near(r[2]!, r[3]!), b = r[4] ? near(r[4], r[5]!) : null; if (b !== null) [from, to] = [a, b]; else if (r[1] === 'od ') from = a; else if (r[1] === 'do ') to = a; else [from, to] = [a, a]; }
    hours ??= span(s); week ??= weekdays(s.replace(SPAN, ' ').replace(new RegExp(DATUM, 'g'), ' '));
  }
  // dvě různá období neumíme rozdělit mezi sjezdovky; bez dat i bez dnů v týdnu nevíme, kdy to platí
  if (!pistes.size || !hours || dated > 1 || (!dated && !week)) return null;
  const days = Array.from({ length: 14 }, (_, i) => today + i * DAY).filter((t) => t >= from && t <= to && (week?.includes(new Date(t).getUTCDay()) ?? true)).map(iso);
  return days.length ? { days, hours, pistes: [...pistes].sort() } : null;
}
/** Večer píše areál na dvou stránkách. Když ho mají obě, musí se shodnout na sjezdovce i hodinách a platí jen dny, které jsou v obou. */
export function agree(a: Evening | null, b: Evening | null): Evening | null {
  if (!a || !b) return a ?? b;
  const days = a.days.filter((d) => b.days.includes(d)); return days.length && a.pistes.join() === b.pistes.join() && JSON.stringify(a.hours) === JSON.stringify(b.hours) ? { ...a, days } : null;
}
export function parseEveningPage(html: string, date: string): Evening | null {
  // nadpis je na stránce dvakrát, v záhlaví a nad textem
  const i = html.lastIndexOf('<h1'), end = html.indexOf('<br class="cleaner"/>', i); if (i < 0 || end < 0 || !/Večerní lyžování/i.test(html.slice(i, i + 80))) throw new Error('plesivec.cz: stránka o večerním lyžování vypadá jinak');
  return parseEvening(lines(html.slice(html.indexOf('</h1>', i) + 5, end)), date);
}

/* ---------- Aktuality ---------- */
const VYHRADA = /\bnejed|\bnejezd|\bnebud|zrusen|omezen|prerusen|z duvodu|kvuli|mimo provoz .*(?:lanovk|sjezdov|vlek)|(?:lanovk|sjezdov|vlek).* mimo provoz/;
/** hours a days = denní provoz lanovek; days undefined = areál dny nepíše. park = doba dětského parku. title = titulek novinky z dneška. */
export interface News { hours: Hours | null; days: number[] | undefined; park: Hours | null; evening: Evening | null; notes: string[]; title: string | null }
export function parseNews(html: string, date: string): News {
  const from = html.search(/<h2>\s*AKTUÁLNĚ Z AREÁLU/i), to = html.search(/<h2>\s*NOVINKY/i); if (from < 0 || to < from) throw new Error('plesivec.cz: Aktuality vypadají jinak');
  const all = lines(html.slice(html.indexOf('</h2>', from) + 5, to)), blocks: string[][] = [[]];
  for (const x of all) if (x) blocks.at(-1)!.push(x); else if (blocks.at(-1)!.length) blocks.push([]);
  const day = blocks.find((b) => /provoz/.test(fold(b[0] ?? '')) && span(fold(b[0]!)) && b.some((x) => /^(?:lanovk|sjezdovk)/.test(fold(x)))), head = fold(day?.[0] ?? ''), night = blocks.find((b) => /^vecerni lyzovani/.test(fold(b[0] ?? '')));
  const park = all.map(fold).find((x) => /detsky park/.test(x) && SPAN.test(x));
  const item = html.slice(to).match(/<li class="news--item[^"]*"[\s\S]*?<div class="date">([^<]*)<\/div>\s*<div class="title">([^<]*)<\/div>/), d = item?.[1]!.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  return {
    hours: day ? span(head) : null, days: weekdays(head.replace(SPAN, ' ')), park: park ? span(park) : null, evening: night ? parseEvening(night, date) : null,
    notes: blocks.filter((b) => b !== night).flat().filter((x) => VYHRADA.test(fold(x))),
    title: d && `${d[3]}-${d[2]!.padStart(2, '0')}-${d[1]!.padStart(2, '0')}` === date ? text(item![2]!) || null : null,
  };
}

/* ---------- sníh ---------- */
export interface Snow { cm: number | null; type: string | null; min: number | null; max: number | null; off: number | null }
export function parseSnow(html: string): Snow {
  const i = html.indexOf('class="wSnow"'); if (i < 0) throw new Error('plesivec.cz: na stránce Počasí chybí sníh');
  const s = text(html.slice(html.indexOf('>', i) + 1, i + 900)), n = (re: RegExp) => { const m = s.match(re); return m ? Number(m[1]) : null; };
  return { cm: n(/^(\d+)\s*cm/), type: s.match(/^\d+\s*cm\s+(\p{L}+)/u)?.[1]?.toLowerCase() ?? null, min: n(/Min\. výška sněhu na sjezdovkách\s+(\d+)\s*cm/), max: n(/Max\. výška sněhu na sjezdovkách\s+(\d+)\s*cm/), off: n(/mimo sjezdovky\s+(\d+)\s*cm/) };
}

/* ---------- zpráva ---------- */
/** Areál píše velkými písmeny; do zprávy dáme běžnou větu a vlastním jménům velké písmeno vrátíme. */
function calm(s: string): string {
  if (s !== s.toUpperCase()) return s;
  const low = s.toLowerCase().replace(/(?<!\p{L})(plešiv|pstruž|abertam|modesgrund|han[auyě]|milen|jitk|jitc|aid[auyě]|pavl|renat|daniel|krušn)/gu, (x) => x[0]!.toUpperCase() + x.slice(1)); return low[0]!.toUpperCase() + low.slice(1);
}
const DRUH: Record<string, string> = { technický: 'technického sněhu', přírodní: 'přírodního sněhu' }, clock = (h: Hours) => `${h.from.replace(/^0/, '').replace(':', '.')}–${h.to.replace(/^0/, '').replace(':', '.')}`;
const CELY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
/** Skládáme ji z údajů, které stránka jinde neukazuje. Kdy areál výšku sněhu změřil, nepíše. */
export function message(n: News | null, s: Snow | null): string | null {
  const out: string[] = [], dot = (x: string) => (/[.!?]$/.test(x) ? x : `${x}.`);
  if (n) out.push(...n.notes.map((x) => dot(calm(x))));
  if (n?.days && n.days.length < 7) out.push(`Lanovky podle webu areálu jezdí jen v tyto dny: ${[...n.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => CELY[x]).join(', ')}.`);
  if (n?.title) out.push(`Dnešní novinka areálu: ${dot(calm(n.title))}`);
  if (s) {
    const depth = s.min && s.max && s.min < s.max ? `${s.min} až ${s.max}` : s.cm ? String(s.cm) : null;
    if (depth) out.push(`Areál uvádí na sjezdovkách ${depth} cm ${DRUH[s.type ?? ''] ?? 'sněhu'}${s.off !== null ? `, mimo ně ${s.off} cm` : ''}.`);
  }
  if (n?.park && n.hours && clock(n.park) !== clock(n.hours)) out.push(`Dětský park jezdí ${clock(n.park)}.`);
  return shorten(out.join(' '));
}

/* ---------- teploměry z mapy areálu ---------- */
export interface Sensor { cam: string; elevation: number; at: number; temp: number }
export function parseMap(html: string): Sensor[] {
  const i = html.indexOf('mapdata:'); if (i < 0) throw new Error('intmap.holidayinfo.cz: v mapě chybí data');
  return [...html.slice(i).matchAll(/"(\d+)":\{("nadm_vyska":[^{}]*)\}/g)].flatMap((m) => {
    const f = (k: string) => m[2]!.match(new RegExp(`"${k}":"([^"]*)"`))?.[1] ?? '', t = pragueStamp(f('datum'), f('cas')), v = f('teplota');
    return t !== null && f('temp_status') === 'CHECKED' && /^-?\d+(\.\d+)?$/.test(v) && Math.abs(Number(v)) < 45 ? [{ cam: m[1]!, elevation: Number(f('nadm_vyska')), at: t, temp: Number(v) }] : [];
  });
}
/**
 * Bereme jen dvě čidla na vrcholu, u kterých název, výška na webu areálu i výška v mapě sedí s terénem. Náměstíčko má na webu 940 m a v mapě 710 m, Pstruží na webu 781 m, i když lanovka tam začíná v 708 m:
 * nevíme, kde visí. Výšku proto hlídáme i u těch dvou, čísla kamer už areál jednou přehodil.
 */
const MISTA: { id: 'vrchol' | 'stred'; cam: string; name: string; elevation: number }[] = [{ id: 'vrchol', cam: '2129', name: 'Plešivec', elevation: 1020 }, { id: 'stred', cam: '3142', name: 'Lanovka Pstruží', elevation: 1014 }];
export function toStations(all: Sensor[], now: number): StationReading[] {
  return MISTA.flatMap(({ id, cam, name, elevation }) => {
    const s = all.find((x) => x.cam === cam && Math.abs(x.elevation - elevation) <= 10 && now - x.at < 3 * HOUR && x.at - now < 10 * MIN);
    return s ? [{ id, name, elevation, owner: 'areal' as const, at: s.at, temp: s.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }] : [];
  });
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  // den je v klíči: večerní dny se počítají od dneška, včerejší výsledek by po půlnoci neplatil
  const { date } = prague(now), [page, news, eve, snow, map] = await Promise.all([
    attempt(cached('plesivec:stav', 5 * MIN, async () => parsePage(await getText(STAV)))),
    attempt(cached(`plesivec:aktualne:${date}`, 30 * MIN, async () => parseNews(await getText(AKTUALNE), date))),
    attempt(cached(`plesivec:vecer:${date}`, 60 * MIN, async () => parseEveningPage(await getText(VECER), date))),
    attempt(cached('plesivec:pocasi', 60 * MIN, async () => parseSnow(await getText(POCASI)))),
    attempt(cached('plesivec:mapa', 30 * MIN, async () => parseMap(await getText(MAPA)))),
  ]);
  const s = val(page), n = val(news), day = n?.hours ?? HOURS, night = agree(n?.evening ?? null, val(eve)), on = new Set(night?.pistes.map((x) => `sjezdovka:${x}`)), up = new Set(night?.pistes.map((x) => VOZI[x]));
  // Osvětlená je i Hana, večer se ale jezdí jen tam, kde to areál na tyhle dny píše.
  const pistes = merge(CATALOG.pistes, s?.pistes ?? null).map((x): PisteInfo => (!night ? x : on.has(x.id) ? { ...x, lit: true } : x.lit ? { ...x, hours: { day, evening: null } } : x));
  // Podle Aktualit se dnes nejezdí, tabulka ale něco hlásí: jestli lanovky opravdu jedou, nevíme.
  const off = n?.days && !n.days.includes(new Date(`${date}T12:00:00Z`).getUTCDay());
  const lifts = merge(CATALOG.lifts, s?.lifts ?? null).map((x): LiftInfo => ({ ...x, open: off && x.open ? null : x.open, ...(up.has(x.id) && { lit: true }) }));
  const error = err(page), sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Plešivec', url: STAV, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: night?.hours ?? null, ...(night && { eveningDays: night.days }), message: message(n, val(snow)), summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes, lifts, plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(map) ?? [], now),
  };
}

/** Kamery jsou na jedné stránce areálu a běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string): CameraDef => ({ id, name, place: 'Skiareál Plešivec', pageUrl: `${PLESIVEC}/areal-a-z/webkamery/`, snapshot: null, allowed: false });

export const plesivec: Areal = {
  load,
  orp: '4106',   // Ostrov: Abertamy, Pstruží i Merklín
  // Pernink je 3,7 km západně v nadmořské výšce mezi oběma dolními stanicemi (708 a 940 m); srážky měří až Abertamy, 1,6 km od areálu
  stations: [{ id: 'dole', name: 'Pernink', elevation: 842, wsi: '0-203-0-11302058001', rainWsi: '0-203-0-11302057001' }],
  cameras: [cam('plesivec', 'Plešivec'), cam('lanovka-nahore', 'Lanovka Pstruží, horní stanice'), cam('chalupa', 'Chalupa, dětský park'), cam('namesticko', 'Náměstíčko'), cam('pstruzi', 'Pstruží')],
};
