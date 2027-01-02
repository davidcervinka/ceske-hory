/**
 * Skiareál Benecko (benecko.info). Stav, délky, sníh, provozní dobu i čas poslední změny má web v jednom souboru JSON, který si volají jeho vlastní stránky; stačí nám jeden dotaz.
 * Samotné stránky nečteme: vedle živých tabulek na nich leží i staré ručně psané, kde je všechno zavřené.
 * Stav platí pro celý den: i v půl dvanácté v noci svítí u vleků „v provozu“, takže kdy se opravdu jezdí, říká až provozní doba.
 * Areál bere údaje z holidayinfo.cz (Sitour CZ); tam se neptáme, čteme jen jeho vlastní web.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { eveningOn, parseEvening, state as word, type Evening } from './herlikovice.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const BENECKO = 'https://www.benecko.info', DATA = `${BENECKO}/wp-admin/admin-ajax.php?action=hi_get_temp&lang=cs`, PROVOZ = `${BENECKO}/zima/skiareal-benecko/provoz-lanovek-a-vleku/`;
const MIN = 60_000, DAY = 1440 * MIN, DEN: Hours = { from: '09:00', to: '17:00' };
/** lastchange je čas poslední ruční úpravy, sám se neobnovuje (teplota se během večera měnila, on ne); starší než tři dny už o dnešku nic neříká */
const STALE = 3 * DAY;
const bad = (what: string) => new Error(`benecko.info: ${what}`);

/* ---------- známý seznam ---------- */
/** Areál tvoří několik svahů. Family aréna a Havrland jsou jeho vlastní názvy, Liška a Kejnos mají společný nástup, zbylé tři vleky stojí po jednom nad obcí. */
const KEJNOS = 'Kejnos a Liška', OBEC = 'HSK, Barka a Sychrov', FAMILY = 'Family aréna', HAVRLAND = 'Havrland';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, lit = false, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Kódy, názvy, barvy, délky a kapacity z tabulek areálu z 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. Večer jezdí podle areálu „vlek HSK a lanovka Kejnos“, u vleků to tabulka neuvádí. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(KEJNOS, '1', 'Kejnos', 'cervena', 850, true), p(KEJNOS, '2', 'Liška', 'cerna', 550), p(OBEC, '4', 'HSK', 'modra', 320, true), p(FAMILY, '5', 'Family aréna – Krakonoš', 'modra', 165), p(HAVRLAND, '6', 'Havrland – Kid park', 'modra', 115),
    p(OBEC, '7', 'Barka', 'modra', 150), p(OBEC, '8', 'Sychrov', 'modra', 144), p(FAMILY, '9a', 'Family aréna – Zvon I.', 'modra', 200), p(FAMILY, '9b', 'Family aréna – Zvon II.', 'modra', 300), p(FAMILY, '10', 'Family aréna – Kid park', 'modra', 100),
    p(FAMILY, '11', 'Family aréna – Cinkáč I.', 'cerna', 400), p(FAMILY, '12', 'Family aréna – Cinkáč II.', 'cervena', 500), p(FAMILY, '13', 'Family aréna – Cinkáč III.', 'modra', 800), p(KEJNOS, '14', 'Kejnos – Kid Park', 'modra', 60),
  ],
  lifts: [
    l(KEJNOS, 'A', 'Liška', 550, 600), l(KEJNOS, 'B', 'Kejnos', 850, 2400, true, 4), l(OBEC, 'C', 'HSK', 320, 800, true), l(FAMILY, 'D', 'Family aréna – Krakonoš', 175, 750), l(HAVRLAND, 'F', 'Havrland – Pepek', 115, 1450), l(FAMILY, 'G', 'Family aréna – Zvon', 200, 800),
    l(OBEC, 'H', 'Sychrov', 144, 550), l(OBEC, 'I', 'Barka', 150, 650), l(FAMILY, 'J', 'Family aréna – lyžařský pás', 60, 750), l(FAMILY, 'K', 'Family aréna – lyžařský pás', 100, 750), l(FAMILY, 'L', 'Family aréna – Cinkáč', 400, 700),
    l(HAVRLAND, 'N', 'Havrland – lyžařský pás Béďa', 40, 750), l(KEJNOS, 'O', 'Kejnos – lyžařský pás', 60, 750),
  ],
};

/* ---------- stav ---------- */
const DVERE: Record<string, string> = { 'state_open.png': 'on', 'state_close.png': 'off' };
/** Slova jsou ze stejného systému jako v Herlíkovicích, čtečka taky. Obrázek a popisek musí souhlasit; čemu nerozumíme, to je „neznámo“, nikdy „zavřeno“. weekday 0 = pondělí */
export function state(cell: string, weekday: number): boolean | null {
  const icon = DVERE[cell.match(/\/([\w-]+\.png)/)?.[1] ?? ''], title = text(cell.match(/title='([^']*)'/)?.[1] ?? ''); if (!icon || !title) return null;
  try { return word(icon, title, weekday, ''); } catch { return null; }
}
/** u mezistupně modro-červená i červeno-černá platí ta těžší, ať si nikdo nenaběhne; Lišku má mapa areálu nahoře černou a dole modrou */
const BARVA: Record<string, Difficulty> = { blue: 'modra', blue_red: 'cervena', red: 'cervena', red_black: 'cerna', black: 'cerna' };
const TRATE = ['Stav', 'Označení', 'Název', 'Obtížnost', 'Převýšení', 'Noční lyžování', 'Zasněženo', 'Délka'], VLEKY = ['Stav', 'Označení', 'Název', 'Typ', 'Kapacita', 'Délka'];
function table(html: unknown, head: string[], min: number, what: string): string[][] {
  if (typeof html !== 'string') throw bad(`chybí tabulka ${what}`);
  const [top, ...rows] = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!));
  if (top?.map(text).join() !== head.join() || rows.some((r) => r.length !== head.length)) throw bad(`tabulka ${what} má jiné sloupce`);
  if (rows.length < min) throw bad(`v tabulce ${what} je jen ${rows.length} řádků`);
  return rows;
}
const int = (cell: string, unit: string): number | null => { const m = text(cell).replace(/\s/g, '').match(new RegExp(`^(\\d+)${unit}$`)); return m ? Number(m[1]) : null; };
const name = (cell: string) => text(cell).replace(/ - /g, ' – ');
function parsePistes(html: unknown, weekday: number): PisteInfo[] {
  return table(html, TRATE, 7, 'sjezdovek').map((c) => {
    const code = text(c[1]!).toLowerCase(), id = `sjezdovka:${code}`, old = CATALOG.pistes.find((x) => x.id === id), difficulty = BARVA[c[3]!.match(/state_(\w+)\.png/)?.[1] ?? ''] ?? old?.difficulty;
    if (!/^\d{1,2}[a-z]?$/.test(code) || !difficulty) throw bad(`neznámé označení nebo barva (sjezdovka „${code}“)`);
    return { ...(old ?? { id, code, snowCm: null, snowType: null }), name: name(c[2]!), difficulty, lengthM: int(c[7]!, 'm') ?? old?.lengthM ?? null, lit: text(c[5]!) === 'ano', open: state(c[0]!, weekday) };
  });
}
function parseLifts(html: unknown, weekday: number): LiftInfo[] {
  return table(html, VLEKY, 7, 'vleků').map((c) => {
    const code = text(c[1]!).toUpperCase(), id = `vlek:${code.toLowerCase()}`, old = CATALOG.lifts.find((x) => x.id === id);
    if (!/^[A-Z]\d?$/.test(code)) throw bad(`neznámé označení (vlek „${code}“)`);
    return { ...(old ?? { id, code, seats: null }), name: name(c[2]!), lengthM: int(c[5]!, 'm') ?? old?.lengthM ?? null, perHour: int(c[4]!, 'os\\./h') ?? old?.perHour ?? null, open: state(c[0]!, weekday) };
  });
}

/* ---------- soubor ---------- */
export interface Page {
  changedAt: number; hours: Hours | null;
  /** znění provozní doby, když mu nerozumíme */
  hoursNote: string | null;
  /** večerní hodiny, jen když má areál večerní lyžování „v provozu“ */
  night: Hours | null;
  snow: { min: number; max: number; type: string | null; fresh: number | null } | null;
  /** věty z poznámky, kterou areál píše ručně */
  notes: string[];
  pistes: PisteInfo[]; lifts: LiftInfo[];
}
/** „09:00“ i „19“ */
const clock = (s: string): string | null => { const m = s.match(/^(\d{1,2})(?:[:.](\d\d))?$/); return m && Number(m[1]) < 25 ? `${m[1]!.padStart(2, '0')}:${m[2] ?? '00'}` : null; };
const span = (from: string, to: string): Hours | null => { const a = clock(from), b = clock(to); return a && b && a < b ? { from: a, to: b } : null; };
/** Poznámka se láme kdekoli, i uprostřed věty; tečka větu končí po slově, závorce nebo po hodinách („9-17.“), ne po datu. */
const sentences = (s: string): string[] => s.replace(/\s+/g, ' ').trim().split(/(?<=(?:\p{L}{2}|\)|\d ?[-–] ?\d{1,2}|:\d\d)[.!?]+) (?=\p{Lu})/u).filter((x) => /\p{L}/u.test(x));

export function parsePage(raw: string, weekday: number): Page {
  const t = ((JSON.parse(raw) as { tags?: Record<string, unknown> } | null)?.tags ?? {}), f = (k: string) => (typeof t[k] === 'string' ? (t[k] as string).trim() : ''), n = (k: string) => (/^\d{1,3}$/.test(f(k)) ? Number(f(k)) : null);
  const d = f('lastchange'), changedAt = pragueStamp(d.slice(0, 8), d.slice(8)); if (changedAt === null) throw bad('údaje nemají čas poslední změny');
  const pistes = parsePistes(t.slopes_view_table, weekday), lifts = parseLifts(t.lifts_view_table, weekday), hours = span(f('opertime_start'), f('opertime_end')), max = n('snowheight_slopes_max') ?? n('snowheight_slopes'), type = f('snowtype_text');
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw bad('stavu sjezdovek a vleků nerozumíme');
  // „mimo provoz“ u celého areálu platí i pro vleky, které zůstaly v tabulce zapnuté
  const off = f('operation_text') === 'mimo provoz', all = <X extends { open: boolean | null }>(a: X[]): X[] => (off ? a.map((x) => ({ ...x, open: false })) : a);
  return {
    changedAt, hours, hoursNote: hours ? null : text(f('opertime')) || null, night: f('slope_nightski_yn') === 'v provozu' ? span(f('nightskiingtime_start'), f('nightskiingtime_end')) : null,
    snow: max ? { min: Math.min(n('snowheight_slopes_min') ?? max, max), max, type: /^\p{Ll}+ý$/u.test(type) ? type : null, fresh: n('snowheight_new') || null } : null,
    notes: sentences(text(f('text_comment'))), pistes: all(pistes), lifts: all(lifts),
  };
}

/* ---------- večerní lyžování ---------- */
const DNY = [/^pondělí$/, /^úter(ý|ek|ka)$/, /^střed[ay]$/, /^čtvrt(ek|ka)$/, /^pát(ek|ku)$/, /^sobot[ay]$/, /^neděl[eí]$/], weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
/** „Silvestra (31.12.)“, „24.12. a 31.12.“, „pondělí“ → dny bez večera; null = nerozumíme všemu */
function except(s: string): ((date: string) => boolean) | null {
  const dates = new Set<string>(), days = new Set<number>(), add = (m: string, d: string) => { dates.add(`${m.padStart(2, '0')}-${d.padStart(2, '0')}`); return ' '; };
  const rest = s.toLowerCase().replace(/(\d{1,2})\. ?(\d{1,2})\.?(?: ?\d{4})?/g, (_, d: string, m: string) => add(m, d)).replace(/silvestr\p{L}*/u, () => add('12', '31')).replace(/štědr\p{L}+ (?:dne|den)/u, () => add('12', '24')).replace(/[(),.;!]/g, ' ');
  for (const w of rest.split(/\s+/)) { const i = DNY.findIndex((r) => r.test(w)); if (i >= 0) days.add(i); else if (w && !/^(a|i|na|dne|dnů|ve?)$/.test(w)) return null; }
  return dates.size || days.size ? (date) => dates.has(date.slice(5)) || days.has(weekdayOf(date)) : null;
}
/** Kdy se jezdí večer. on = den po dni; only = jen sjezdovka nebo vlek, které věta jmenuje. */
export interface Nights { hours: Hours; on: (date: string) => boolean; only: string | null }
/**
 * Hodiny dává soubor strojově, dny jen věta v poznámce („Večerní lyžování denně 19-21 mimo Silvestra.“). Větu, které nerozumíme celé, nevykládáme:
 * večer pak radši neslibujeme a její znění ukáže zpráva. Když o večeru nepíše nic, víme jen o dnešku.
 * V den bez večera areál v souboru večer vypne i s hodinami. Ostatní dny pak platí podle věty, ale jen když hodiny říká sama a dnešek opravdu vylučuje; jinak si obojí odporuje.
 */
export function nights(x: Page, now: number): Nights | null {
  const said = x.notes.filter((s) => /večer/iu.test(s)), today = prague(now).date; if (!said.length) return x.night && { hours: x.night, on: (d) => d === today, only: null };
  if (said.length > 1) return null;
  const [main = '', ...rest] = said[0]!.split(/\s(?:mimo|kromě|vyjma|s výjimkou)\s/iu), off = rest.length ? except(rest.join(' ')) : () => false; if (!off || /mimo provoz/iu.test(said[0]!)) return null;
  const full = main.replace(/(?<![\d.:])(\d{1,2}) ?[-–] ?(\d{1,2})(?!\d|[.:] ?\d)/g, (_, a: string, b: string) => `${a}:00 - ${b}:00`), own = /\d[:.]\d\d ?[-–] ?\d/.test(full); if (!own && !x.night) return null;
  const when = own ? full : `${full.replace(/[.!]$/, '')} ${x.night!.from} - ${x.night!.to}`;
  // v jedné větě může být i denní doba; ta pak stojí před slovem „večerní“
  const e: Evening | null = parseEvening(when.slice(when.search(/večer/iu)), now) ?? parseEvening(when, now); if (!e) return null;
  const on = (d: string) => !!eveningOn(e, d) && !off(d); if (!x.night && on(today)) return null;
  const hsk = /\bHSK\b/i.test(main), kejnos = /kejnos/iu.test(main);
  return { hours: e.hours, on, only: hsk === kejnos ? null : hsk ? 'HSK' : 'Kejnos' };
}
const ahead = (date: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${date}T12:00:00Z`) + i * DAY).toISOString().slice(0, 10));

/* ---------- zpráva ---------- */
const dot = (h: string) => h.replace(/^0/, '').replace(':', '.'), ROUTINE = /^(?:lyžařský |ski ?)?areál\p{L}*(?: benecko)?(?: je)? v provozu(?: denně)? \(?\d{1,2}(?:[:.]\d\d)? ?[-–] ?\d{1,2}(?:[:.]\d\d)?\)?(?: hod)?[.!]?$/iu;
/** Poznámka areálu bez věty o denní době, kterou stránka ukazuje sama, a výška sněhu. „Dnes“ v poznámce ze včerejška už neplatí. */
export function message(x: Page | null, now: number): string | null {
  if (!x) return null;
  const old = prague(x.changedAt).date !== prague(now).date, notes = x.notes.filter((s) => !ROUTINE.test(s) && !(old && /(?<!\p{L})(dnes|zítra)/iu.test(s))).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`).replace(/(\d) ?- ?(?=\d)/g, '$1–')), eve = (s: string) => /večer/iu.test(s), out = notes.filter((s) => !eve(s));
  if (x.hoursNote) out.push(`Provozní doba podle webu: ${x.hoursNote}.`);
  if (x.snow) out.push(`Areál hlásí na sjezdovkách ${x.snow.min < x.snow.max ? `${x.snow.min}–` : ''}${x.snow.max}\u00a0cm sněhu${x.snow.fresh ? `, z toho ${x.snow.fresh}\u00a0cm nového` : ''}${x.snow.type ? `, sníh je ${x.snow.type}` : ''}.`);
  out.push(...notes.filter(eve));
  // stránka areálu o provozní době: „Některé vleky nemají osvětlení a mohou ukončit denní provoz dříve než v 17:00.“
  if (x.hours && x.hours.to >= '16:30' && x.lifts.some((y) => y.open && !y.lit)) out.push(`Vleky bez osvětlení můžou skončit dřív než v\u00a0${dot(x.hours.to)}.`);
  return shorten(out.join(' '));
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const date = prague(now).date;
  // den v klíči: „provoz pá-ne“ po půlnoci znamená něco jiného
  const page = await attempt(cached(`benecko:stav:${date}`, 5 * MIN, async () => parsePage(await getText(DATA), weekdayOf(date))));
  const x = val(page), stale = !!x && now - x.changedAt > STALE, fresh = stale ? null : x, day = x?.hours ?? DEN, eve = fresh && nights(fresh, now);
  const error = [err(page), stale && `benecko.info neaktualizoval stav sjezdovek od ${prague(x.changedAt).date}`].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Benecko', url: PROVOZ, ok: !error, fetchedAt: at(page), dataAt: x?.changedAt ?? null, ...(error ? { error } : {}) }];
  // když areál jmenuje jen jeden ze dvou osvětlených svahů, ten druhý večer nejede
  const list = <X extends PisteInfo | LiftInfo>(known: X[], live: X[] | null): X[] => merge(known, live).map((y) => (stale ? { ...y, open: null } : eve?.only && y.lit && y.name !== eve.only ? { ...y, hours: { day, evening: null } } : y));
  const next = ahead(date, 14), off = next.filter((d) => !eve?.on(d));
  return {
    resort: {
      // web počítá s tím, že zítra bude jako dnes: večery proto dostane po dnech, buď ty, kdy se jezdí, nebo ty vyloučené
      hoursDay: day, hoursEvening: eve?.hours ?? null, ...(eve && off.length && (off.length > 7 ? { eveningDays: next.filter(eve.on) } : { eveningOff: off })), message: message(fresh, now), summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes: list(CATALOG.pistes, x?.pistes ?? null), lifts: list(CATALOG.lifts, x?.lifts ?? null), plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkaz na stránku areálu, kde jsou všechny. */
const kam = (n: number) => still(`${BENECKO}/wp-content/uploads/webcams-mirror/kam_${n}.jpg`);
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${BENECKO}/zima/webkamery/`, snapshot: null, allowed: false, ...x });

export const benecko: Areal = {
  load,
  orp: '5104',   // Jilemnice
  // Teplotu areál uvádí bez času měření a místa, proto ji neukazujeme. Stanice ČHMÚ přímo na Benecku posílá data jen zpětně; obě tyhle stojí 7 až 8 km daleko za hřebenem Žalého, bereme z nich jen sníh v krajině.
  stations: [
    { id: 'snih', name: 'Hanapetrova paseka', elevation: 875, wsi: '0-203-0-10101019002', rainWsi: null },
    { id: 'snih', name: 'Vrchlabí', elevation: 482, wsi: '0-203-0-11637', rainWsi: null },
  ],
  cameras: [cam('kejnos', 'Lanovka Kejnos', 'Skiareál Benecko'), cam('kejnos-2', 'Lanovka Kejnos, druhý záběr', 'Skiareál Benecko', kam(69)), cam('family-arena', 'Family aréna', 'Skiareál Benecko', kam(68)), cam('havrland', 'Havrland, vleky Béďa a Pepek', 'Skiareál Benecko', kam(66)), cam('hsk', 'Vlek HSK', 'Skiareál Benecko', kam(67))],
};
