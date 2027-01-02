/**
 * Klínovec: severní strana nad Loučnou, Jáchymov, Neklid a Boží Dar (klinovec.cz). Stav tratí a lanovek je ve dvou tabulkách na jedné stránce,
 * sníh a zprávy v Aktualitách, večerní lyžování má stránku vlastní a teploty taky. Datum u tabulek areál nepíše, stáří stavu proto neznáme.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, get, getText, tidy } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KLINOVEC = 'https://klinovec.cz', STAV = `${KLINOVEC}/sjezdovy-a-lanovky-na-klinovci/`, AKTUALNE = `${KLINOVEC}/aktualne-z-klinovce/`, VECER = `${KLINOVEC}/vecerni-lyzovani/`, TEPLOTA = `${KLINOVEC}/teplota/`;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const HOURS: Hours = { from: '09:00', to: '16:00' };

/* ---------- známý seznam ---------- */
const SEVER = 'Severní strana', JIH = 'Jáchymovská strana', NEKLID = 'Neklid', DAR = 'Boží Dar';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Kódy, názvy, délky a kapacity z tabulek areálu z 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SEVER, '2', 'Dámská', 'modra', 1450, true), p(SEVER, '2a', 'Lyžařská cesta', 'modra', 250), p(SEVER, '3', 'Pařezovka', 'cervena', 1500), p(SEVER, '3a', 'Lyžařská cesta', 'modra', 350), p(SEVER, '3b', 'Lyžařská cesta', 'modra', 500),
    p(SEVER, '4', 'U Zabitého', 'cerna', 850), p(SEVER, '5', 'Pod Zámečkem', 'modra', 450), p(SEVER, '6', 'Funpark', 'modra', 550), p(SEVER, '7', 'SCROSS', 'modra', 300), p(SEVER, '8', 'Přemostěná', 'cervena', 1650), p(SEVER, '9', 'Slalomák', 'cervena', 500),
    p(SEVER, '10', 'Turistická', 'modra', 1700), p(SEVER, '11', 'Cvičná', 'modra', 500), p(SEVER, '24', 'Spojovací cesta – Rondo', 'modra', 5200),
    p(JIH, '1', 'Jáchymovská', 'cervena', 2950), p(JIH, '12', 'Dětský park u Huga', 'modra', 150), p(JIH, '25', 'Jáchymovská Freeride I.', 'cerna', 800), p(JIH, '26', 'Jáchymovská Freeride II.', 'cerna', 1700), p(JIH, '28', 'Lázeňská', 'modra', 3400),
    p(NEKLID, '15', 'Neklid Levá', 'cervena', 700), p(NEKLID, '16', 'Neklid U pomy I.', 'cervena', 550), p(NEKLID, '17', 'Neklid U pomy II.', 'cervena', 550), p(NEKLID, '18', 'Neklid Moser', 'cervena', 1200),
    p(NEKLID, '19', 'Neklid Karásek I.', 'cervena', 900), p(NEKLID, '20', 'Neklid Karásek II.', 'cerna', 300), p(NEKLID, '21', 'Neklid Křižná', 'modra', 600), p(NEKLID, '27', 'SnowPark Neklid', 'modra', 450),
    p(DAR, '13', 'Boží Dar Za Prahou I.', 'modra', 600), p(DAR, '14', 'Boží Dar Za Prahou II.', 'modra', 600), p(DAR, '22', 'Boží Dar – Hranice I.+II.', 'modra', 500), p(DAR, '23', 'Boží Dar – Hranice III.', 'modra', 300),
  ],
  lifts: [
    l(SEVER, 'B', 'CineStar Express', 1250, 2400, 4), l(SEVER, 'C', 'Přemostěná', 1050, 2400, 4), l(SEVER, 'D', 'Dámská', 1240, 2200, 4, true), l(SEVER, 'E', 'Vlek U Zabitého', 700, 900), l(SEVER, 'F', 'Vlek MiniAreál', 400, 550), l(SEVER, 'H', 'Vlek Slalomák', 500, 450),
    l(SEVER, 'T', 'Pás dětský MAX I.', 30, 1200), l(SEVER, 'U', 'Pás dětský MAX II.', 30, 1200),
    l(JIH, 'A', 'Mapy.com Express', 2168, 2400, 4), l(JIH, 'I', 'Pás dětský Hugo I.', 65, 1200), l(JIH, 'J', 'Pás dětský Hugo II.', 45, 1200),
    l(NEKLID, 'K', 'Neklid Štikovka', 1000, 1900, 3), l(NEKLID, 'N', 'Vlek Neklid VL 1000', 1030, 780), l(NEKLID, 'P', 'Vlek Neklid VL 500', 730, 870),
    l(DAR, 'L', 'Za Prahou', 550, 1200), l(DAR, 'R', 'Hranice I.', 500, 1200, null, true), l(DAR, 'S', 'Hranice II.', 300, 1200), l(DAR, 'V', 'Pás dětský Hranice', 30, 1600),
  ],
};

/* ---------- tabulky ---------- */
const BARVA: Record<string, Difficulty> = { lehká: 'modra', střední: 'cervena', těžká: 'cerna' };
const SEDADLA: Record<string, number | null> = { dvousedačka: 2, trojsedačka: 3, čtyřsedačka: 4, šestisedačka: 6, vlek: null, sunkid: null };
/** stejná třída znamená v každé tabulce něco jiného: status2 je u lanovek „mimo provoz“, u sjezdovek „Otevřena“ */
const STATE = { lift: { words: { 'v provozu': true, 'mimo provoz': false }, css: { 1: true, 2: false } }, piste: { words: { otevřena: true, zavřena: false }, css: { 2: true, 3: false } } } as const;
function lookup<T>(map: Record<string, T>, word: string, what: string): T {
  const w = word.toLowerCase(); if (!Object.hasOwn(map, w)) throw new Error(`klinovec.cz: neznámý údaj „${word}“ (${what})`); return map[w]!;
}
interface Cell { attr: string; html: string }
function table(html: string, id: string, cols: number, min: number): Cell[][] {
  const i = html.indexOf(`id="${id}"`); if (i < 0) throw new Error(`klinovec.cz: chybí tabulka ${id}`);
  const rows = [...html.slice(i, html.indexOf('</table>', i)).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map((c) => ({ attr: c[1]!, html: c[2]! }))).filter((c) => c.length);
  if (rows.length < min) throw new Error(`klinovec.cz: v tabulce ${id} je jen ${rows.length} řádků`);
  if (rows.some((r) => r.length !== cols)) throw new Error(`klinovec.cz: tabulka ${id} má jiné sloupce`);
  return rows;
}
/** neznámé slovo, nebo slovo a barva proti sobě = nevíme; „zavřeno“ z toho nikdy nebude */
function state(c: Cell, kind: keyof typeof STATE): boolean | null {
  const words: Record<string, boolean> = STATE[kind].words, css: Record<string, boolean> = STATE[kind].css, w = text(c.html).toLowerCase(), n = c.attr.match(/\bstatus(\d+)\b/)?.[1] ?? '';
  const open = Object.hasOwn(words, w) ? words[w]! : null;
  return open !== null && Object.hasOwn(css, n) && css[n] !== open ? null : open;
}
/** jeden zvláštní řádek snese, víc než tři znamenají, že areál stránku předělal */
function readable<T extends { open: boolean | null }>(rows: T[], id: string): T[] {
  const odd = rows.filter((x) => x.open === null).length; if (odd > 3) throw new Error(`klinovec.cz: v tabulce ${id} nerozumíme stavu na ${odd} řádcích`); return rows;
}
const metres = (c: Cell): number | null => { const s = text(c.html).replace(/\s/g, ''); return /^\d+$/.test(s) ? Number(s) : null; };
const yes = (c: Cell, what: string) => lookup({ ano: true, ne: false }, text(c.html), what);
/** areál píše názvy pokaždé trochu jinak („neklid Karásek I.“, „U Pomy“); LD = lanová dráha */
const title = (c: Cell) => { const s = text(c.html).replace(/^LD /, '').replace(/\s+-\s+/g, ' – ').replace('U Pomy', 'U pomy').replace('Dar za Prahou', 'Dar Za Prahou'); return s.charAt(0).toUpperCase() + s.slice(1); };

const T = String.raw`(\d{1,2})[:.](\d\d)\s*(?:hod\.?\s*)?(?:[–-]|do)\s*(\d{1,2})[:.](\d\d)`;
const span = (s: string): Hours | null => { const m = s.match(new RegExp(T)); return m ? { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` } : null; };

/** hours = běžný den z běžícího řádku v hlavičce webu; bar = jeho znění, když v něm hodiny nejsou */
export interface Page { hours: Hours | null; bar: string | null; pistes: PisteInfo[]; lifts: LiftInfo[] }
export function parsePage(html: string): Page {
  const lifts = table(html, 'liftsdata2', 7, 12).map((c): LiftInfo => {
    const code = text(c[0]!.html).toUpperCase(), id = `vlek:${code.toLowerCase()}`, what = `lanovka ${code}`, type = c[2]!.html.match(/\balt="([^"]*)"/)?.[1]?.trim() ?? '';
    const { lit: _, ...base } = CATALOG.lifts.find((x) => x.id === id) ?? { id, code, lit: false };
    return { ...base, name: title(c[1]!), lengthM: metres(c[4]!), perHour: metres(c[5]!), seats: lookup(SEDADLA, type, what), open: state(c[3]!, 'lift'), ...(yes(c[6]!, what) && { lit: true }) };
  });
  const pistes = table(html, 'slopesdata2', 8, 20).map((c): PisteInfo => {
    const code = text(c[0]!.html).toLowerCase(), id = `sjezdovka:${code}`, what = `sjezdovka ${code}`;
    return { ...(CATALOG.pistes.find((x) => x.id === id) ?? { id, code, snowCm: null, snowType: null }), name: title(c[1]!), lengthM: metres(c[2]!), open: state(c[3]!, 'piste'), difficulty: lookup(BARVA, text(c[5]!.html), what), lit: yes(c[6]!, what) };
  });
  // „Každý den v provozu, 9:00-16:00, večerní lyžování 18:00-21:00.“
  const bar = text(html.match(/<marquee[^>]*>([\s\S]*?)<\/marquee>/)?.[1] ?? ''), hours = span(bar.split(/večern/i)[0]!);
  return { hours, bar: hours ? null : bar || null, pistes: readable(pistes, 'slopesdata2'), lifts: readable(lifts, 'liftsdata2') };
}

/* ---------- Aktuality ---------- */
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysSince = (date: string, now: number) => (Date.parse(prague(now).date) - Date.parse(date)) / DAY;
/** updated = den poslední úpravy; until = poslední den večerního lyžování, když ho areál napíše; lifts = kódy lanovek, které večer jezdí */
export interface News { updated: string | null; snowCm: number | null; snowType: string | null; evening: { open: boolean | null; hours: Hours | null; until: string | null; lifts: string[] }; notes: string[] }
export function parseNews(html: string): News {
  const i = html.indexOf('class="pageInfoUnder"'); if (i < 0) throw new Error('klinovec.cz: Aktuality vypadají jinak');
  const info = text(html.slice(i + 22, html.indexOf('</div>', i))), start = html.indexOf('class="page-title"'), body = html.slice(Math.max(start, 0), i), rest = html.slice(i);
  const u = text(body).match(/Aktualizováno:\s*(\d{1,2})\.\s*(\p{L}+)\s+(\d{4})/u), mo = u ? MESICE.indexOf(u[2]!.toLowerCase()) + 1 : 0, updated = u && mo ? iso(Number(u[3]), mo, Number(u[1])) : null;
  const cm = info.match(/Sníh:\s*(\d+)\s*cm/)?.[1], type = info.match(/Typ sněhu:\s*(\p{L}+)/u)?.[1]?.toLowerCase() ?? null;
  const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1]!).replace(/^[^\p{L}\d]+/u, '')).filter((x) => x && !/^Aktualizováno/.test(x));
  const word = info.match(/Večerní lyžování:\s*(\p{L}+)/u)?.[1]?.toLowerCase() ?? '', box = text(rest).match(/Večerní lyžování\s+Stav:\s*(\p{L}+)[^|]*?Režim:\s*(.{0,90})/u);
  // slovo je na stránce dvakrát; když si odporují, večer neznáme
  const said = [word, box?.[1]?.toLowerCase()].filter(Boolean).map((w) => (w === 'otevřeno' ? true : w === 'zavřeno' ? false : null)), open = said.length && said.every((x) => x === said[0]) ? said[0]! : null;
  const till = paras.join(' ').match(/Večerní lyžování do (\d{1,2})\.\s*(\d{1,2})\./i);
  // rok u „do 2.1.“ chybí: první takový den po poslední úpravě
  const y = updated ? Number(updated.slice(0, 4)) : 0, near = till && updated ? iso(y, Number(till[2]), Number(till[1])) : null, until = near && updated ? (near >= updated ? near : iso(y + 1, Number(till![2]), Number(till![1]))) : null;
  return {
    updated, snowCm: cm ? Number(cm) : null, snowType: type,
    evening: { open, hours: span(box?.[2] ?? ''), until, lifts: [...(box?.[2]?.match(/drá(?:ze|hách)\s+((?:[A-Z]\b(?:\s*[,a]\s*)?)+)/)?.[1] ?? '').matchAll(/[A-Z]/g)].map((x) => x[0]) },
    // výčet otevřených tratí a lanovek i večer ukazuje stránka sama
    notes: paras.filter((x) => !/^(každý den v provozu|sjezdovky v provozu|lanové dráhy|večerní lyžování)/i.test(x)),
  };
}

/* ---------- večerní lyžování ---------- */
/** „DNES MIMO PROVOZ. Opět otevřeno ve čtvrtek…“ = false. Znění pro otevřený večer jsme zatím neviděli, proto cokoli jiného než jasné otevřeno = null. */
export function parseEvening(html: string): boolean | null {
  const m = html.match(/<strong>\s*Stav:\s*<\/strong>([\s\S]*?)<\/p>/); if (!m) throw new Error('klinovec.cz: stránka o večerním lyžování vypadá jinak');
  const s = text(m[1]!);
  return /^(dnes\s+)?(je\s+)?(mimo provoz|zavřeno)/i.test(s) ? false : /^(dnes\s+)?(je\s+)?(otevřeno|v provozu)/i.test(s) && !/colorRed/.test(m[1]!) ? true : null;
}
/** Večer ukazujeme, jen když ho Aktuality i stránka o večerním lyžování hlásí na dnešek obě: Aktuality platí na delší dobu a zrušený večer v nich být nemusí. */
export function eveningOn(n: News | null, page: boolean | null, date: string): Hours | null {
  return n?.evening.open && n.evening.hours && page && (!n.evening.until || date <= n.evening.until) ? n.evening.hours : null;
}

/* ---------- zpráva ---------- */
const DRUH: Record<string, string> = { technický: 'technického sněhu', přírodní: 'přírodního sněhu' };
const day = (d: string) => `${Number(d.slice(8))}. ${MESICE[Number(d.slice(5, 7)) - 1]}`;
/** Věty z Aktualit bereme jen v den, kdy je areál psal: visí tam i týden a „dnes“ v nich pak neplatí. Sníh starší než deset dní neopakujeme vůbec. */
export function message(n: News | null, bar: string | null, now: number): string | null {
  const out: string[] = bar ? [/[.!?]$/.test(bar) ? bar : `${bar}.`] : [], age = n?.updated ? daysSince(n.updated, now) : Infinity;
  if (n?.updated && age >= 0 && age <= 10) {
    const old = age > 0 ? `, aktuality naposledy upravil ${day(n.updated)}` : '';
    if (n.snowCm !== null) out.push(`Areál uvádí ${n.snowCm} cm ${DRUH[n.snowType ?? ''] ?? 'sněhu'}${old}.`);
    if (age === 0) out.push(...n.notes.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)));
  }
  return out.length ? shorten(out.join(' ')) : null;
}

/* ---------- vlastní čidla ---------- */
export interface Sensor { name: string; at: number; temp: number }
/** „2026-12-30 21:30:46“ v pražském čase */
function stamp(s: string): number | null {
  const m = s.match(/(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)/); if (!m) return null;
  const utc = Date.parse(`${m[1]}T${m[2]}Z`), z = prague(utc); return utc - (Date.parse(`${z.date}T${z.hhmm}:00Z`) - Math.floor(utc / MIN) * MIN);
}
/** Čidlo, které zrovna neměří, má na stránce čas, ale místo teploty jen „°C“. Vlhkost nebereme: dolní stanice hlásila v mlze 27 %, když ostatní měly přes 90. */
export function parseSensors(html: string): Sensor[] {
  const parts = html.split('<div class="tempBlock">').slice(1); if (parts.length < 3) throw new Error('klinovec.cz: stránka s teplotami vypadá jinak');
  return parts.flatMap((b) => {
    const f = (k: string) => text(b.match(new RegExp(`class="${k}">([\\s\\S]*?)</div>`))?.[1] ?? ''), t = f('tempTemp').match(/^(-?\d+(?:\.\d+)?)\s*°C$/)?.[1], when = stamp(f('tempDate'));
    return t !== undefined && when !== null && Math.abs(Number(t)) < 45 ? [{ name: f('tempName'), at: when, temp: Number(t) }] : [];
  });
}
/** Název na webu areálu, náš název a výška z terénu ČÚZK; první, která měří, vyhrává. Dolní stanice CineStar Expressu mívá výpadky, Neklid je o 73 metrů níž. */
const MISTA: { id: 'stred' | 'dole'; from: [title: string, name: string, elevation: number][] }[] = [
  { id: 'stred', from: [['Horní stanice CineStar Express', 'CineStar Express', 1237]] },
  { id: 'dole', from: [['Dolní stanice CineStar Express', 'CineStar Express', 955], ['Neklid spodní stanice', 'Neklid', 882]] },
];
export function toStations(all: Sensor[], now: number): StationReading[] {
  return MISTA.flatMap(({ id, from }) => {
    for (const [title, name, elevation] of from) {
      const s = all.find((x) => x.name === title && now - x.at < 3 * HOUR && x.at - now < 10 * MIN);
      if (s) return [{ id, name, elevation, owner: 'areal' as const, at: s.at, temp: s.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }];
    }
    return [];
  });
}

/* ---------- načtení ---------- */
/** Web drží hotové stránky v mezipaměti a její kopie může být i den stará; kdy vznikla, říká hlavička. Provoz se během dne mění, starší kopii než dvanáct hodin proto nevěříme. */
const STALE = 12 * HOUR;
async function getState(): Promise<{ page: ReturnType<typeof parsePage>; savedAt: number | null }> {
  const r = await get(STAV); if (!r.ok) throw new Error(`klinovec.cz vrátil ${r.status}`);
  const saved = Date.parse(r.headers.get('last-modified') ?? ''); return { page: parsePage(tidy(await r.text())), savedAt: Number.isFinite(saved) ? saved : null };
}
async function load(now: number): Promise<ResortData> {
  const [page, news, evening, sensors] = await Promise.all([
    attempt(cached('klinovec:stav', 5 * MIN, getState)),
    attempt(cached('klinovec:aktualne', 30 * MIN, async () => parseNews(await getText(AKTUALNE)))),
    attempt(cached('klinovec:vecer', 30 * MIN, async () => ({ on: parseEvening(await getText(VECER)), date: prague(Date.now()).date }))),
    attempt(cached('klinovec:teplota', 10 * MIN, async () => parseSensors(await getText(TEPLOTA)))),
  ]);
  const got = val(page), old = got?.savedAt != null && now - got.savedAt > STALE, s = old ? undefined : got?.page, n = val(news), date = prague(now).date, e = val(evening);
  const error = [err(page), old && `klinovec.cz posílá starou kopii stránky, z ${prague(got!.savedAt!).date} ${prague(got!.savedAt!).hhmm}`].filter(Boolean).join('; ');
  // „dnes“ na stránce o večeru platí jen pro den, kdy jsme ji stáhli
  const night = eveningOn(n, e && e.date === date ? e.on : null, date), only = n?.evening.lifts ?? [], until = n?.evening.until;
  // Aktuality říkají, do kdy se večer jezdí; bez toho by web sliboval i další večery
  const days = night && until ? Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${date}T12:00:00Z`) + i * 24 * HOUR).toISOString().slice(0, 10)).filter((d) => d <= until) : null;
  // v tabulce má „večerní“ i vlek Hranice I.; když Aktuality vyjmenují, co večer jezdí, platí ony
  const lifts = merge(CATALOG.lifts, s?.lifts ?? null).map(({ lit, ...x }): LiftInfo => (lit && (!only.length || only.includes(x.code)) ? { ...x, lit } : x));
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Klínovec', url: STAV, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: s?.hours ?? HOURS, hoursEvening: night, ...(days && { eveningDays: days }), message: message(n, s?.bar ?? null, now), summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes: merge(CATALOG.pistes, s?.pistes ?? null), lifts, plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(sensors) ?? [], now),
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const CRONY = 'https://stream.mycrony.cz/webcam/';
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${KLINOVEC}/zive-vysilani-webkamer/`, snapshot: null, allowed: false, ...x });

export const klinovec: Areal = {
  load,
  // Ostrov: vrchol, Jáchymov, Neklid i Boží Dar. Dolní stanice severní strany stojí v Loučné, která už patří pod Kadaň (4204).
  orp: '4106',
  // sníh Klínovec neměří a nejbližší stanice, která ho měří, je přes dvanáct kilometrů daleko a o 400 metrů níž
  stations: [{ id: 'vrchol', name: 'Klínovec', elevation: 1236, wsi: '0-203-0-11420', rainWsi: '0-203-0-11420' }],
  cameras: [
    cam('vrchol', 'Vrchol', SEVER), cam('damska', 'Dámská', SEVER), cam('premostena', 'Přemostěná', SEVER, live(`${CRONY}premostena.m3u8`)), cam('miniareal', 'Miniareál', SEVER, live(`${CRONY}miniareal.m3u8`)),
    cam('jachymovska', 'Jáchymovská, střed sjezdovky', JIH, live(`${CRONY}klinovec_ptz4_jach.m3u8`)), cam('hugo', 'Dětský park u Huga', JIH, live(`${CRONY}hugopark.m3u8`)),
  ],
};
