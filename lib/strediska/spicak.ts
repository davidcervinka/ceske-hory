/**
 * Šumavský Špičák (lyzovani.spicak.cz). V samotné stránce je u všech tratí a vleků „zavřeno“, skutečný stav do ní teprve prohlížeč doplní ze tří malých souborů JSON; čteme rovnou ty.
 * Stav je denní, ne okamžitý: i dlouho po zavření zůstává, co ten den jezdilo. Soubory se přepisují každou celou hodinu a jejich Last-Modified je jediný čas, který web dává.
 * Data areálu původně pocházejí z holidayinfo.cz (Sitour CZ); tam se na stav neptáme, bereme jen teploměry z mapy, kterou má areál na stránce Interaktivní mapa.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, get, getText, tidy } from '../cache.ts';
import { prague } from '../cas.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const SPICAK = 'https://lyzovani.spicak.cz', DATA = `${SPICAK}/uws_modules/xml`, NOVINKY = `${SPICAK}/cz/clanky/novinky-zima-1/`;
const VLEKY = `${SPICAK}/cz/lyzovani-spicak/lanovka-vleky/`, VECER = `${SPICAK}/cz/sekce/vecerni-lyzovani-30/`, MAPA = 'https://intmap.holidayinfo.cz/webmap.php?mapname=zrspicak';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, HOURS: Hours = { from: '08:30', to: '16:00' };
/** soubory se stavem vznikají každou hodinu znovu; když jim je víc než půl dne, export stojí a o dnešku nic neříkají */
const STALE = 12 * HOUR;
/** článek o večerech starší než měsíc už neřešíme, platí jen pravidlo ze stránky */
const NEWS_AGE = 30 * DAY;

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null });
const l = (code: string, name: string, lengthM: number, perHour: number, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, ...(lit && { lit }) });
/** Z tabulek areálu z 30. 12. 2026. Horní Šanci (4a) má tabulka jako lehkou, protože je v jednom řádku se spojkou na Slalomovou; na mapě areálu je černá stejně jako zbytek Šance a tak ji vedeme i my. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1a', 'Turistická, 1. úsek', 'cervena', 900), p('1b', 'Turistická, 2. úsek', 'modra', 905), p('2a', 'U Zalomeného, 1. úsek', 'cervena', 737), p('2b', 'U Zalomeného, 2. úsek', 'cervena', 737), p('2c', 'Horní objížďka', 'modra', 438), p('2d', 'Dolní objížďka', 'modra', 230),
    p('3a', 'Slalomová, 1. úsek', 'cervena', 700), p('3b', 'Slalomová, 2. úsek', 'cervena', 705), p('4a', 'Šance, 1. úsek a spojka na Slalomovou', 'cerna', 400), p('4b', 'Šance, 2. úsek', 'cerna', 550),
    p('5', 'Spodní Šance', 'modra', 600, true), p('6', 'Lubák', 'modra', 411), p('7', 'Sirotek I.', 'modra', 160), p('8', 'Sirotek II.', 'modra', 160), p('10', 'K parkovišti', 'modra', 150), p('11', 'Lyžařské hřiště', 'modra', 40),
  ],
  lifts: [
    l('A', 'Lanová dráha Špičák', 1272, 2400, 4), l('B', 'Spodní Šance', 600, 1200, null, true), l('C', 'Zalomený', 630, 900), l('D', 'Lubák', 411, 600),
    l('E', 'Sirotek I.', 160, 200), l('F', 'Sirotek II.', 160, 200), l('H', 'K parkovišti', 150, 250), l('I', 'Lyžařské hřiště – koberec', 30, 1000),
  ],
};

/* ---------- stav ---------- */
/** Číslo je u areálu část jména ikony: u tratí jsou 1 a 2 zelená fajfka z legendy „Sjezdovka otevřená“, 3 červený křížek „Sjezdovka zavřená“. Ikony 4 (modrá šipka) a 5 (šedá pauza) legenda nevysvětluje, zůstanou proto neznámé. */
const TRAT: Record<string, boolean> = { 1: true, 2: true, 3: false };
/** lanovky: 1 „v provozu“, 2 „mimo provoz“ */
const VLEK: Record<string, boolean> = { 1: true, 2: false };
export interface State { open: Record<string, boolean | null>; savedAt: number | null }
function parse(body: string, kind: 'slope' | 'lift', map: Record<string, boolean>, min: number, savedAt: number | null): State {
  const rows = JSON.parse(body.replace(/^\uFEFF/, '')) as unknown, open: State['open'] = {}, what = kind === 'slope' ? 'sjezdovek' : 'vleků'; if (!Array.isArray(rows)) throw new Error(`lyzovani.spicak.cz: seznam ${what} vypadá jinak`);
  for (const r of rows as { id?: unknown; status?: unknown }[]) {
    // „slope_4a,c“ je řádek 4a i se spojkou
    const code = String(r?.id ?? '').match(new RegExp(`^${kind}_(\\w+)`))?.[1]?.toLowerCase(), s = String(r?.status ?? '').trim();
    if (code) open[`${kind === 'slope' ? 'sjezdovka' : 'vlek'}:${code}`] = Object.hasOwn(map, s) ? map[s]! : null;
  }
  if (Object.values(open).filter((x) => x !== null).length < min) throw new Error(`lyzovani.spicak.cz: v seznamu ${what} rozumíme stavu jen u ${Object.values(open).filter((x) => x !== null).length} z ${rows.length}`);
  return { open, savedAt };
}
export const parseSlopes = (body: string, savedAt: number | null = null): State => parse(body, 'slope', TRAT, 8, savedAt);
export const parseLifts = (body: string, savedAt: number | null = null): State => parse(body, 'lift', VLEK, 4, savedAt);
async function state(file: string, read: (body: string, savedAt: number | null) => State): Promise<State> {
  const r = await get(`${DATA}/${file}`); if (!r.ok) throw new Error(`lyzovani.spicak.cz vrátil ${r.status}`);
  const t = Date.parse(r.headers.get('last-modified') ?? ''); return read(tidy(await r.text()), Number.isNaN(t) ? null : t);
}
/** „50/0“ = na sjezdovkách / nový; zbytek souboru (kamery s přihlašovacím klíčem) nečteme */
export function parseSnow(body: string): number | null {
  const m = String((JSON.parse(body.replace(/^\uFEFF/, '')) as { snow?: unknown }).snow ?? '').match(/^(\d{1,3})\s*\//); return m ? Number(m[1]) : null;
}

/* ---------- provozní doba a večery ---------- */
const ACC: Record<string, string> = { acute: '\u0301', caron: '\u030c', ring: '\u030a' };
/** areál píše česká písmena jako &aacute; nebo &Scaron;, ty společné text() nezná */
const plain = (html: string) => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/&([a-z])(acute|caron|ring);/gi, (_, c: string, a: string) => (c + ACC[a.toLowerCase()]).normalize('NFC'));
const two = (x: string | number) => String(x).padStart(2, '0'), T = String.raw`(\d{1,2})[:.,](\d\d)`;
export function parseHours(html: string): Hours {
  const m = text(plain(html)).match(new RegExp(`denně v provozu od ${T} do ${T}`, 'i')); if (!m) throw new Error('lyzovani.spicak.cz: chybí provozní doba');
  return { from: `${two(m[1]!)}:${m[2]}`, to: `${two(m[3]!)}:${m[4]}` };
}

/** dny jako getUTCDay: 0 = neděle */
const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'], bare = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/**
 * Důležité oznámení, které areál dává nahoru na každou stránku („POZOR: Z důvodu výpadku el. energie je skiareál dočasně mimo provoz. …“); null = žádné. Čteme jen první větu.
 * closed = týká se celého areálu. Soubory se stavem ho neznají: 2. 1. 2027 v nich při výpadku proudu dál jely čtyři vleky z osmi.
 */
export interface Alert { text: string; closed: boolean }
export function parseAlert(html: string): Alert | null {
  const box = html.match(/id="uws-importantMessages"[^>]*>([\s\S]*?)<\/a>/)?.[1]; if (!box) return null;
  const all = text(plain(box)).replace(/^POZOR\s*[:!–-]*\s*/i, '').replace(/\bel\. energie/gi, 'elektrické energie'), one = all.match(/^.*?[.!](?=\s+\p{Lu}|$)/u)?.[0] ?? all; if (!one) return null;
  const s = bare(one), part = /\b(?:vlek|lanov|sjezdov|trat|usek|funlin|skol|pujcov|restaur|parkov|vecer|kober|zalomen|lubak|sirot|sanc)/.test(s);
  return { text: one, closed: !part && /\b(?:ski)? ?areal\b/.test(s) && /mimo provoz|zavren|prerusen|zastaven|nejezdi|neni v provozu/.test(s) };
}
export interface Rule { days: number[]; hours: Hours }
/** „V provozu pravidelně ve STŘEDU, PÁTEK a SOBOTU v době 18:30 - 21:00“; jinému znění nevěříme a večer pak neslibujeme */
export function parseRule(html: string): Rule {
  const m = text(plain(html)).match(new RegExp(`v provozu pravidelně (?:ve? )?([\\p{L}, ]+?) v době (?:od )?${T} ?(?:-|–|do) ?${T}`, 'iu')); if (!m) throw new Error('lyzovani.spicak.cz: stránka o večerním lyžování vypadá jinak');
  const words = m[1]!.split(/\s*,\s*|\s+a\s+/).filter(Boolean), days = /^denně$/i.test(m[1]!) ? [0, 1, 2, 3, 4, 5, 6] : words.map((w) => DNY.indexOf(bare(w).replace(/^ve? /, '').slice(0, 2)));
  if (!days.length || days.includes(-1)) throw new Error(`lyzovani.spicak.cz: neznámé dny večerního lyžování „${m[1]}“`);
  return { days, hours: { from: `${two(m[2]!)}:${m[3]}`, to: `${two(m[4]!)}:${m[5]}` } };
}

const plus = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10), weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const KDY = new RegExp(String.raw`((?:\d{1,2}\.\s*(?:a|až|do|,|-|–)\s*)*)(\d{1,2})\.\s*(?:(\d{1,2})\.|(${MESICE.join('|')}))`, 'giu');
/** „26. do 28. 12.“, „29. a 30. 12.“, „1. ledna“, „30. 12. až 2. 1.“; rok v textu není, bereme nejbližší ke dni, kdy článek vyšel */
export function parseDates(s: string, near: string): string[] {
  const out: string[] = [], found = [...s.matchAll(KDY)], mid = Date.parse(`${near}T12:00:00Z`), year = Number(near.slice(0, 4));
  const iso = (d: number, m: number) => [year - 1, year, year + 1].map((y) => `${y}-${two(m)}-${two(d)}`).filter((x) => !Number.isNaN(Date.parse(`${x}T12:00:00Z`))).sort((a, b) => Math.abs(Date.parse(`${a}T12:00:00Z`) - mid) - Math.abs(Date.parse(`${b}T12:00:00Z`) - mid))[0];
  const span = (a: string, b: string) => { for (let d = plus(a, 1), i = 0; d < b && i < 60; d = plus(d, 1), i++) out.push(d); };
  let last: string | null = null, end = 0;
  for (const m of found) {
    const month = m[3] ? Number(m[3]) : MESICE.indexOf(m[4]!.toLowerCase()) + 1, parts = [...`${m[1]}${m[2]}.`.matchAll(/(\d{1,2})\.\s*(a|až|do|,|-|–)?/g)];
    let join = last && /^\s*(?:až|do|-|–)\s*(?:\p{L}+\s+)?$/u.test(s.slice(end, m.index)) ? 'do' : '';
    for (const [, d, sep = ''] of parts) { const x = month >= 1 && month <= 12 ? iso(Number(d), month) : undefined; if (!x) continue; if (last && /^(?:až|do|-|–)$/.test(join)) span(last, x); out.push(x); last = x; join = sep; }
    end = m.index + m[0].length;
  }
  return [...new Set(out)].sort();
}

/** Výjimky z pravidla podle článku v novinkách. since = od kdy se teprve jezdí pravidelně, vague = areál píše, že se večer nejezdí, a neříká kdy. */
export interface Notice { at: string; on: string[]; off: string[]; since: string | null; vague: boolean }
const NE = /(?<!\p{L})ne(?:koná|konají|probíhá|probíhají|jezdí|jezdíme|jede|bude|lyžuje|lyžujeme|spouštíme)|mimo provoz|zruš|přeruš|zavřen/iu;
export function parseNotice(html: string, published: string): Notice {
  const body = html.match(/<article class="post[^"]*">([\s\S]*?)<\/article>/)?.[1]; if (!body) throw new Error('lyzovani.spicak.cz: článek o večerním lyžování vypadá jinak');
  const n: Notice = { at: published, on: [], off: [], since: null, vague: false };
  // „večerní lyžování se nekoná, čekají vás akce:“ a dny až na dalších řádcích; když žádný nepřijde, nevíme, které večery to jsou
  let open = false, listed = 0; const close = () => { if (open && !listed) n.vague = true; open = false; listed = 0; };
  for (const s of plain(body).split(/<br[^>]*>|<\/(?:p|li|div|h\d|ul)>/i).map(text).flatMap((x) => x.split(/(?<=[.!?])\s+(?=\p{Lu})/u)).filter(Boolean)) {
    const about = /večern/i.test(s) || /(?<!\d)(?:1[7-9]|2[0-3])[:.]\d\d/.test(s), dates = [...parseDates(s, published), ...(/(?<!\p{L})dnes(?!\p{L})/iu.test(s) ? [published] : []), ...(/(?<!\p{L})zítra(?!\p{L})/iu.test(s) ? [plus(published, 1)] : [])];
    if (open && /^\d/.test(s) && dates.length) { n.off.push(...dates); listed += dates.length; continue; }
    close();
    if (about && NE.test(s)) { n.off.push(...dates); open = !dates.length; continue; }
    if (about && /pravideln/i.test(s) && /(?<!\p{L})od /iu.test(s) && dates.length === 1) n.since = dates[0]!; else if (about) n.on.push(...dates);
  }
  close(); return n;
}
/** novinky od nejnovější; zajímá nás jen ta, která v titulku nebo anotaci mluví o večerním lyžování */
export function parseNews(html: string): { path: string; date: string; evening: boolean }[] {
  const list = html.split(/<div class="post-item[ "]/).slice(1).flatMap((x) => {
    const d = x.match(/post-meta-date">(?:<i[^>]*><\/i>)?\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/), a = x.match(/<h4>\s*<a href="(\/cz\/clanek\/\?[\w-]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h4>\s*(?:<p>([\s\S]*?)<\/p>)?/);
    return d && a ? [{ path: a[1]!, date: `${d[3]}-${two(d[2]!)}-${two(d[1]!)}`, evening: /večern/i.test(text(plain(`${a[2]} ${a[3] ?? ''}`))) }] : [];
  });
  if (!list.length) throw new Error('lyzovani.spicak.cz: seznam novinek vypadá jinak');
  return list.sort((a, b) => b.date.localeCompare(a.date));
}
async function loadNotice(): Promise<Notice | 'nic'> {
  const hit = parseNews(await getText(NOVINKY)).find((x) => x.evening); return hit ? parseNotice(await getText(SPICAK + hit.path), hit.date) : 'nic';
}
const fresh = (n: Notice | 'nic' | null, today: string): Notice | null => (n && n !== 'nic' && Date.parse(`${today}T12:00:00Z`) - Date.parse(`${n.at}T12:00:00Z`) <= NEWS_AGE ? n : null);
/** Večery na dva týdny dopředu: dny z pravidla, k nim dny z článku a bez těch, které článek ruší. Bez novinek nevíme o výjimkách, proto radši neslíbíme nic. */
export function evenings(rule: Rule | null, news: Notice | 'nic' | null, today: string): string[] {
  const n = fresh(news, today); if (!rule || !news || n?.vague) return [];
  return Array.from({ length: 14 }, (_, i) => plus(today, i)).filter((d) => !n?.off.includes(d) && (n?.on.includes(d) || (rule.days.includes(weekday(d)) && (!n?.since || d >= n.since))));
}

/* ---------- teploměry ---------- */
const HORE = { id: 'stred', name: 'Špičák, vrchol', elevation: 1202, cam: '2134' } as const, UDOLI = { id: 'dole', name: 'Špičák, údolí', elevation: 885, cam: '2152' } as const;
export interface Sensor { id: 'stred' | 'dole'; name: string; elevation: number; at: number; temp: number }
export function parseSensors(html: string): Sensor[] {
  const i = html.indexOf('mapdata:'); if (i < 0) throw new Error('intmap.holidayinfo.cz: v mapě chybí data');
  return [HORE, UDOLI].flatMap(({ cam, ...s }) => {
    const c = html.slice(i).match(new RegExp(`"${cam}":\\{[^{}]*\\}`))?.[0], f = (k: string) => c?.match(new RegExp(`"${k}":"([^"]*)"`))?.[1] ?? '', t = pragueStamp(f('datum'), f('cas')), temp = /^-?\d+(\.\d+)?$/.test(f('teplota')) ? Number(f('teplota')) : null;
    return t !== null && temp !== null && temp > -45 && temp < 45 ? [{ ...s, at: t, temp }] : [];
  });
}
/** Měření starší než tři hodiny neukazujeme (teploměr u kamery v údolí přes noc mlčí). Dole měří hlavně ČHMÚ, čidlo areálu ho zastoupí jen při výpadku. */
export const toStations = (s: Sensor[], now: number): StationReading[] => s.filter((x) => now - x.at < 3 * HOUR && x.at - now < 10 * MIN).map((x) => ({ ...x, owner: 'areal', snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }));

/* ---------- načtení ---------- */
/** Zprávu dne areál nemá, skládáme ji: sníh na sjezdovkách a večery, které článek zrušil. */
export function message(snowCm: number | null, news: Notice | 'nic' | null, today: string): string | null {
  const n = fresh(news, today), off = n?.off ?? [];
  return [snowCm && `Areál hlásí ${snowCm} cm sněhu.`, n?.vague ? 'Večer se teď podle areálu nelyžuje.' : off.includes(today) ? 'Dnes večer se nelyžuje.' : off.includes(plus(today, 1)) && 'Zítra se večer nelyžuje.'].filter(Boolean).join(' ') || null;
}
async function load(now: number): Promise<ResortData> {
  const [slopes, lifts, snow, page, rule, news, map] = await Promise.all([
    attempt(cached('spicak:sjezdovky', 5 * MIN, () => state('slopes.json', parseSlopes))), attempt(cached('spicak:vleky', 5 * MIN, () => state('lifts.json', parseLifts))),
    attempt(cached('spicak:snih', 30 * MIN, async () => ({ cm: parseSnow(await getText(`${DATA}/data.json`)) }))),
    attempt(cached('spicak:stranka', 10 * MIN, async () => { const h = await getText(VLEKY); let hours: Hours | null = null; try { hours = parseHours(h); } catch { /* zůstanou obvyklé */ } return { hours, alert: parseAlert(h) }; })), attempt(cached('spicak:vecer', 60 * MIN, async () => parseRule(await getText(VECER)))),
    attempt(cached('spicak:novinky', 30 * MIN, loadNotice)), attempt(cached('spicak:mapa', 30 * MIN, async () => parseSensors(await getText(MAPA)))),
  ]);
  const today = prague(now).date, times = [val(slopes)?.savedAt, val(lifts)?.savedAt].filter((x): x is number => x != null), dataAt = times.length ? Math.min(...times) : null, stale = dataAt !== null && now - dataAt > STALE;
  // oznámení, že celý areál stojí, má přednost před soubory; starší než dvě hodiny už neplatí
  const alert = now - (at(page) ?? 0) < 2 * HOUR ? (val(page)?.alert ?? null) : null, off = !!alert?.closed;
  const live = <X extends { id: string; open: boolean | null }>(known: X[], s: State | null): X[] => known.map((x) => ({ ...x, open: off ? false : stale ? null : (s?.open[x.id] ?? null) }));
  const error = [err(slopes), err(lifts), stale && `lyzovani.spicak.cz neaktualizoval stav od ${prague(dataAt!).date} ${prague(dataAt!).hhmm}`].filter(Boolean).join('; '), fetched = [at(slopes), at(lifts)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Šumavský Špičák', url: VLEKY, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt, ...(error ? { error } : {}) }];
  const r = val(rule), nights = evenings(r, val(news), today).filter((d) => !off || d !== today);
  return {
    resort: {
      hoursDay: val(page)?.hours ?? HOURS, hoursEvening: nights.length ? r!.hours : null, ...(nights.length && { eveningDays: nights }), ...(off ? { message: alert!.text } : { message: message(stale ? null : (val(snow)?.cm ?? null), val(news), today), summed: true as const }),
      pistes: live(CATALOG.pistes, val(slopes)), lifts: live(CATALOG.lifts, val(lifts)),
      // plán po dnech ani konec sezony areál nezveřejňuje
      plan: [], seasonEnd: null,
    },
    sources, stations: toStations(val(map) ?? [], now),
  };
}

/** Kamery běží přes holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Šumavský Špičák', pageUrl: `${SPICAK}/cz/sekce/on-line-kamery-15/`, snapshot: null, allowed: false, ...x });

export const spicak: Areal = {
  load,
  orp: '3205',   // Klatovy
  stations: [
    // Stojí přímo v areálu nad koncem Spodní Šance, o sto metrů výš než dolní stanice lanovky. Hojsovu Stráž (866 m) schválně nemáme: leží na druhé straně hřebene a 30. 12. 2026 tam bylo přes čtyři stupně a holo, když se tady lyžovalo kolem nuly.
    { id: 'dole', name: 'Špičák', elevation: 973, wsi: '0-203-0-40201003001', rainWsi: '0-203-0-40201003001' },
    { id: 'snih', name: 'Zlatý stoleček', elevation: 1197, wsi: '0-203-0-10801024001', rainWsi: null }, { id: 'snih', name: 'Kepelské Zhůří', elevation: 928, wsi: '0-203-0-10801019001', rainWsi: null },
  ],
  cameras: [cam('ski-bike', 'Ski&bike'), cam('vrchol', 'Špičák, vrchol'), cam('zalomeny', 'U Zalomeného'), cam('spodni-sance', 'Spodní Šance'), cam('spicak-2', 'Špičák 2', still('https://webcam.u-n.cz/kamera-spicak-blazenka-static'))],
};
