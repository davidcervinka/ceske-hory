/**
 * Dolní Morava. Všechno je na jedné stránce Provozní doby: tabulka sjezdovek, sněhové zpravodajství s počtem vleků, provozní doba po měsících.
 * Které lanovky a vleky jezdí, píše areál jen větou („Přepravu zajišťují…“) a ta za tabulkou zaostává. Stav vleku proto uvádíme, jen když ho věta
 * jmenuje a tabulka ani počet vleků jí neodporují; jinak je null. Čas aktualizace na stránce není.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const MORAVA = 'https://www.dolnimorava.cz', PAGE = `${MORAVA}/provozni-doby`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' };

const SNE = 'Sněžník a Slamník', SLO = 'U Slona', DET = 'Dětské skiparky';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, area });
const l = (area: string, code: string, name: string, seats: number | null = null, lengthM: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats, open: null, area, ...(lit && { lit }) });
/**
 * Známý seznam: sjezdovky z tabulky, vleky ze stránky Sjezdovky, lanovky a vleky, písmena ze zimní mapy areálu (I a J jsou bobová a horská dráha).
 * Délky vleků kromě dětského ani kapacitu areál nezveřejňuje. Rozdělení na části je podle názvů areálů na webu, spojovací Vyhlídkové začínají u Sněžníku.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SLO, '1', 'Ondráš', 'modra', 600), p(SLO, '1a', 'Velký Slon', 'cervena', 1200), p(SLO, '1b', 'Malý Slon', 'modra', 700),
    p(SNE, '2', 'Sněžník A', 'cerna', 1200), p(SNE, '2a', 'Kamila', 'cervena', 600, true), p(SNE, '3', 'Sněžník B', 'cervena', 1750), p(SNE, '4', 'Slamník', 'cervena', 600),
    p(SNE, '5a', 'Vyhlídková 1', 'modra', 1050), p(SNE, '5b', 'Vyhlídková 2', 'modra', 800), p(SNE, '5c', 'Vyhlídková 3', 'modra', 1350),
    p(DET, '6', 'Mamutíkův skipark', 'modra', 200),
  ],
  lifts: [
    l(SLO, 'A', 'U Slona', 4), l(SNE, 'B', 'Sněžník', 4), l(SLO, 'C', 'Ondráš'), l(SNE, 'D', 'Kamila', null, null, true), l(SNE, 'E', 'Slamník'),
    l(DET, 'F', 'Dětský vlek', null, 120), l(DET, 'G', 'Pojízdný pás'), l(DET, 'H', 'Pás Baby skiparku'),
  ],
};
/** sjezdovky, které vlek obsluhuje: když jsou všechny zavřené, větě o jedoucím vleku nevěříme */
const SERVES: Record<string, string[]> = { 'vlek:a': ['1a', '1b'], 'vlek:b': ['2', '3', '5a'], 'vlek:c': ['1'], 'vlek:d': ['2a'], 'vlek:e': ['4'] };

/* ---------- tabulka sjezdovek ---------- */
/** Smíšenou obtížnost („lehká - střední“) kreslíme barvou té těžší části, ať na ní nikoho nic nepřekvapí. */
const DIF: Record<string, Difficulty> = { 'lehká': 'modra', 'střední': 'cervena', 'těžká': 'cerna', 'lehká - střední': 'cervena', 'střední - těžká': 'cerna', 'lehká - těžká': 'cerna' };
/** Ikona a slovo musí říkat totéž. Styl stránky zná vedle zelené (1, 2) a zavřené (3) i oranžovou (4 až 8); co znamená, web nevysvětluje, proto je to „nevíme“. */
function state(cell: string, what: string): boolean | null {
  const m = cell.match(/class="status status--(\d+)" title="([^"]*)"/); if (!m) throw new Error(`dolnimorava.cz: chybí stav (${what})`);
  const word = decode(m[2]!).trim().toLowerCase();
  return /^[12]$/.test(m[1]!) && /^(otevřena|v provozu)$/.test(word) ? true : m[1] === '3' && /^(zavřena|mimo provoz)$/.test(word) ? false : null;
}
function parsePistes(html: string): { pistes: PisteInfo[]; fun: string[] } {
  const body = html.match(/<div class="status__block--table">([\s\S]*?)<\/table>/)?.[1] ?? '', pistes: PisteInfo[] = [], fun: string[] = [];
  for (const r of body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const c = [...r[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]!); if (!c.length) continue;
    const label = text(c[1] ?? '');
    // Snow fun trail, crossová trať a snowpark nemají délku ani obtížnost a areál je mezi sjezdovky nepočítá: jen je jmenujeme ve zprávě
    if (c.length === 2) { if (state(c[0]!, label)) fun.push(label); continue; }
    if (c.length !== 7) throw new Error('dolnimorava.cz: tabulka sjezdovek má jiné sloupce');
    const [, code, name] = label.match(/^(\d+[a-z]?) ?[-–] ?(.+)$/) ?? []; if (!code || !name) throw new Error(`dolnimorava.cz: nečitelný název sjezdovky „${label}“`);
    const known = CATALOG.pistes.find((x) => x.code === code), word = decode(c[2]!.match(/title="([^"]*)"/)?.[1] ?? ''), difficulty = Object.hasOwn(DIF, word) ? DIF[word]! : known?.difficulty;
    if (!difficulty) throw new Error(`dolnimorava.cz: neznámá obtížnost „${word}“`);
    const m = text(c[3]!), eve = text(c[6]!);
    pistes.push({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM: /^\d+$/.test(m) ? Number(m) : null, lit: eve === 'ano' || (eve !== 'ne' && !!known?.lit), open: state(c[0]!, `sjezdovka ${code}`), ...(known ? { area: known.area } : {}) });
  }
  if (pistes.length < 8) throw new Error(`dolnimorava.cz: v tabulce je jen ${pistes.length} sjezdovek`);
  return { pistes, fun };
}

/* ---------- sněhové zpravodajství ---------- */
export interface Report { snow: string | null; type: string | null; fresh: string | null; lifts: { on: number; all: number } | null; km: { open: string; all: string } | null }
function parseReport(html: string): Report {
  const item = (name: string) => { for (const m of html.matchAll(/<span class="snow-report__item">([\s\S]*?)<strong>([\s\S]*?)<\/strong>/g)) if (text(m[1]!) === name) return text(m[2]!); return ''; };
  const cm = (s: string) => { const m = s.match(/^(\d+)(?: ?[-–] ?(\d+))? cm$/); return m && (m[2] ? `${m[1]} až ${m[2]} cm` : `${m[1]} cm`); };
  const n = item('Lanovky a vleky').match(/^(\d+) v provozu \/ (\d+)$/), k = item('Otevřené sjezdové tratě').match(/^(\d+(?:,\d+)?) km \/ (\d+(?:,\d+)?) km$/), type = item('Typ sněhu');
  return { snow: cm(item('Sníh')), type: /^\p{L}[\p{L} ,-]{2,40}$/u.test(type) ? type : null, fresh: cm(item('Nový sníh')), lifts: n && { on: Number(n[1]), all: Number(n[2]) }, km: k && { open: k[1]!.replace(/,0$/, ''), all: k[2]!.replace(/,0$/, '') } };
}

/* ---------- věty o vlecích ---------- */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐–—]/g, '-').replace(/\s+/g, ' ').trim();
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** Platí věta s datem pro tenhle den? true i pro větu bez data; null = datu nerozumíme. „30. 12.“, „30. - 31. 12.“, „30. a 31. 12.“, „do 2. 1. 2027“, „od 5. 1.“ */
export function applies(clause: string, date: string): boolean | null {
  const s = plain(clause), year = Number(date.slice(0, 4)), noon = Date.parse(`${date}T12:00:00Z`); let hit = false, any = false;
  // rok u data bývá jen někdy, jinak nejbližší
  const day = (d: string, m: string, y?: string) => (y ? [Number(y)] : [year - 1, year, year + 1]).map((x) => iso(x, Number(m), Number(d))).sort((a, b) => Math.abs(Date.parse(a) - noon) - Math.abs(Date.parse(b) - noon))[0]!;
  const rest = s.replace(/(od |do )?(?:(\d{1,2})\. ?(?:(\d{1,2})\. ?)?(-|a) ?)?(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?/g, (_, word: string | undefined, d1: string | undefined, m1: string | undefined, sep: string | undefined, d2: string, m2: string, y: string | undefined) => {
    const b = day(d2, m2, y), a = d1 ? day(d1, m1 ?? m2, y) : b; any = true;
    if (word === 'do ' && !d1) hit ||= date <= b; else if (word === 'od ' && !d1) hit ||= date >= b; else if (sep === 'a') hit ||= date === a || date === b; else hit ||= date >= a && date <= b;
    return ' ';
  });
  if (/\d{1,2}\. |\b(zitra|vcera|vikend\S*|pondel\S*|uter\S*|stred[auy]|ctvrt\S*|pat(ek|ku|ky)|sobot\S*|nedel\S*)\b/.test(`${rest} `)) return null;
  return any ? hit : true;
}
const NO = /mimo provoz|nejezd|nejed|nejsou v|neni v|zavren|uzavren|odstaven|nepremi|v provozu ne/, YES = /prepravu? zajist|prepravuj|v provozu|v chodu|jezdi|\bjed(e|ou)\b/;
/** podmínka, kterou číst neumíme: hodiny, „jen“, „omezeně“… */
const MAYBE = /\b(jen|pouze|krome|omezen\S*|castecne|podle|dle|pripadne|mozna|planuj\S*|priprav\S*|pokud|odpoledne|dopoledne|vecer\S*|sank\S*|pristi\S*)\b|\d[:.]\d\d/;
const NAMES: Record<'lanovka' | 'vlek', [RegExp, string][]> = {
  lanovka: [[/^(u )?slon[au]?$/, 'vlek:a'], [/^sneznik[au]?$/, 'vlek:b']],
  vlek: [[/^ondras(e|i)?$/, 'vlek:c'], [/^kamil(a|y|e|u)$/, 'vlek:d'], [/^slamnik[au]?$/, 'vlek:e']],
};
/** „sedačkové lanovky Sněžník a Slon a vleky Slamník, Kamila a Ondráš“ → id; u sjezdovek stejného jména se nechytí, protože jméno patří k poslednímu druhu před ním */
function liftsIn(clause: string): string[] {
  const out: string[] = []; let kind: 'lanovka' | 'vlek' | null = null;
  const words = plain(clause).replace(/[„“"()!?:;]/g, ' ').replace(/,/g, ' , ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!.replace(/\.$/, '');
    if (/^(lanovk|lanovek|sedack[auy]|sedacek|ctyrsedack)/.test(w) || /^(vlek|vleku|vleky|vlecich|kotv|pom[auy]$)/.test(w)) {
      kind = /^(vlek|vlec|kotv|pom)/.test(w) ? 'vlek' : 'lanovka';
      const all = words.slice(Math.max(0, i - 2), i).some((x) => /^(obe|vsechny|veskere)$/.test(x)) || (kind === 'vlek' && /\bvsechny (sedackove )?lanovky (a|i|,) $/.test(`${words.slice(Math.max(0, i - 4), i).join(' ')} `));
      if (all) out.push(...NAMES[kind].map(([, id]) => id));
    } else if (/^(sjezdov|trat|svah|draha|drahy|stezk|park|skipark)/.test(w)) kind = null;
    else if (kind) { const two = w === 'u' && words[i + 1] ? `u ${words[i + 1]!.replace(/\.$/, '')}` : w, id = NAMES[kind].find(([re]) => re.test(two))?.[1]; if (id) { out.push(id); if (two !== w) i++; } }
  }
  return [...new Set(out)];
}
/** Co o vlecích říkají věty na stránce pro daný den. Věta s datem platí jen ten den a má přednost před obecnou; když si obecné odporují nebo je věta podmíněná, vlek vynecháme. */
export function parseLiftProse(lines: string[], date: string): { said: Map<string, boolean>; notes: string[] } {
  const base = new Map<string, boolean | null>(), exact = new Map<string, boolean | null>(), notes: string[] = [];
  const put = (map: typeof base, id: string, v: boolean | null) => map.set(id, map.has(id) && map.get(id) !== v ? null : v);
  for (const line of lines) {
    const inner = [...line.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]!), main = line.replace(/\([^)]*\)/g, ' ').split(/(?<=\p{L}{2}[.!?])\s+(?=\p{Lu})/u);
    for (const [clause, aside] of [...main.map((x) => [x, false] as const), ...inner.map((x) => [x, true] as const)]) {
      const ids = liftsIn(clause), s = plain(clause); if (!ids.length) continue;
      const no = NO.test(s), yes = YES.test(s.replace(NO, ' ')); if (!no && !yes) continue;   // jen zmínka, třeba kudy k rozhledně
      const now = applies(clause, date); if (now === false) continue;
      const dated = /\d{1,2}\. ?\d{1,2}\./.test(s), v = now === null || no === yes || MAYBE.test(s.replace(/\b0?8[:.]30 ?(-|az|do) ?16[:.]00\b/, ' ')) ? null : yes;   // celodenní provoz není podmínka
      // výjimka v závorce nebo s dnešním datem přebíjí větu, ke které patří
      for (const id of ids) put(dated || aside ? exact : base, id, v);
      if (v === false && (dated || aside)) notes.push(clause.replace(/\s+/g, ' ').trim());
    }
  }
  const said = new Map<string, boolean>(); for (const [id, v] of new Map([...base, ...exact])) if (v !== null) said.set(id, v);
  return { said, notes };
}
/**
 * Stav vleků z vět, tabulky a počtu „7 v provozu / 8“. Počet je z tabulky, takže má před větami přednost:
 * když odporují, nechá sporné vleky bez dat, a když pro nejmenované vleky zbývá jediná možnost, doplní ji.
 */
export function liftStates(said: Map<string, boolean>, pistes: PisteInfo[], count: Report['lifts']): LiftInfo[] {
  const out = new Map(said), ids = CATALOG.lifts.map((x) => x.id), sure = count?.all === ids.length ? count : null;   // jiný celkový počet = nevíme, co do něj areál počítá
  for (const [id, codes] of Object.entries(SERVES)) if (out.get(id) && codes.every((c) => pistes.find((x) => x.code === c)?.open === false)) out.delete(id);
  const doubt = new Set(ids.filter((id) => said.has(id) && !out.has(id)));
  if (sure) {
    const having = (v: boolean) => ids.filter((id) => out.get(id) === v);
    for (const [v, max] of [[true, sure.on], [false, sure.all - sure.on]] as const) if (having(v).length > max) for (const id of having(v)) { out.delete(id); doubt.add(id); }
    const left = ids.filter((id) => !out.has(id)), need = sure.on - having(true).length;
    // „0 v provozu“ a „8 v provozu“ říká areál o všech najednou; jinak se u sporných vleků nedopočítáváme
    if (sure.on === 0) for (const id of ids) out.set(id, false);
    else if (left.length && (need === 0 || need === left.length)) for (const id of left) if (!doubt.has(id)) out.set(id, need > 0);
  }
  return CATALOG.lifts.map((x) => ({ ...x, open: out.get(x.id) ?? null }));
}

/* ---------- provozní doba ---------- */
const T = String.raw`(\d{1,2}):(\d\d)`, MESICE = ['leden', 'unor', 'brezen', 'duben', 'kveten', 'cerven', 'cervenec', 'srpen', 'zari', 'rijen', 'listopad', 'prosinec'], DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];
export interface Slot { from: [number, number] | null; to: [number, number] | null; days: number[] | null; hours: Hours | null }
/** „1. - 2. 1. 18:00 - 21:00 ----- ST, PÁ, SO 18:00 - 21:00“; null = buňce nerozumíme celé, a pak jí nevěříme vůbec */
export function parseCell(cell: string): Slot[] | null {
  const s = plain(cell).replace(/-{3,}/g, ' ').replace(/\s+/g, ' '), out: Slot[] = []; let end = 0;
  for (const m of s.matchAll(new RegExp(String.raw`(.*?)(?:${T} ?- ?${T}|mimo provoz)`, 'g'))) {
    end = m.index + m[0].length;
    const hours = m[2] ? { from: `${m[2].padStart(2, '0')}:${m[3]}`, to: `${m[4]!.padStart(2, '0')}:${m[5]}` } : null, when = m[1]!.replace(/\bdenne\b/, ' ').trim();
    const r = when.match(/^(?:(\d{1,2})\. ?(?:(\d{1,2})\. ?)?- ?)?(\d{1,2})\. ?(\d{1,2})\.$/), d = /^(?:(?:ne|po|ut|st|ct|pa|so)(?: ?, ?| ?- ?|$))+$/.test(when);
    if (when && !r && !d) return null;
    const to: Slot['to'] = r && [Number(r[4]), Number(r[3])], from: Slot['from'] = r && (r[1] ? [Number(r[2] ?? r[4]), Number(r[1])] : to);
    const days = d ? when.split(/ ?, ?/).flatMap((x) => { const [a, b] = x.split(/ ?- ?/).map((y) => DNY.indexOf(y)); return b === undefined ? [a!] : DNY.map((_, i) => i).filter((i) => (a! <= b ? i >= a! && i <= b : i >= a! || i <= b)); }) : null;
    out.push({ from, to, days, hours });
  }
  return out.length && !s.slice(end).trim() ? out : null;
}
export interface Timetable { season: number; months: number[][]; day: (Slot[] | null)[]; evening: (Slot[] | null)[] }
function parseTimetable(html: string): Timetable | null {
  const m = html.match(/ZIMNÍ PROVOZNÍ DOBY (\d{4}) ?\/ ?\d{4}[\s\S]*?<table[^>]*>([\s\S]*?)<\/table>/); if (!m) return null;
  const rows = [...m[2]!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1]!)));
  const months = (rows[0] ?? []).slice(1).map((h) => { const k = MESICE.flatMap((x, i) => (new RegExp(`\\b${x}\\b`).test(plain(h)) ? [i + 1] : [])); return k.length === 2 && k[0]! < k[1]! ? MESICE.map((_, i) => i + 1).filter((i) => i >= k[0]! && i <= k[1]!) : k; });
  const row = (name: string) => { const r = rows.find((x) => x[0] === name); return months.map((_, i) => (r?.[i + 1] === undefined ? null : parseCell(r[i + 1]!))); };
  return { season: Number(m[1]), months, day: row('Lanovky a vleky'), evening: row('Večerní lyžování') };
}
const seasonOf = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) >= 8 ? 0 : 1);
/** hodiny pro daný den; konkrétní datum má přednost před dny v týdnu. Mimo sezonu z nadpisu tabulky a mimo uvedené měsíce null */
export function hoursOn(t: Timetable | null, what: 'day' | 'evening', date: string): Hours | null {
  const [, m, d] = date.split('-').map(Number) as [number, number, number]; if (!t || seasonOf(date) !== t.season) return null;
  const slots = t[what][t.months.findIndex((x) => x.includes(m))]; if (!slots) return null;
  const n = (x: [number, number]) => x[0] * 100 + x[1], today = m * 100 + d, wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  const hit = slots.find((s) => s.from && s.to && today >= n(s.from) && today <= n(s.to)) ?? slots.find((s) => s.days?.includes(wd)) ?? slots.find((s) => !s.from && !s.days);
  return hit?.hours ?? null;
}

/* ---------- stránka ---------- */
export interface Page { pistes: PisteInfo[]; fun: string[]; report: Report; lines: string[]; table: Timetable | null }
/** Jen přečte stránku; co z ní platí dnes, se rozhoduje až při načtení, aby včerejší mezipaměť po půlnoci nelhala. */
export function parsePage(html: string): Page {
  const intro = html.slice(Math.max(0, html.indexOf('<main'))).split(/Sněhové zpravodajství/)[0]!, lines = intro.split(/<\/(?:p|li|h\d)>|<br\s*\/?>/).map(text).filter(Boolean);
  return { ...parsePistes(html), report: parseReport(html), lines, table: parseTimetable(html) };
}
/** Areál píše úvod reklamně a se zpožděním, zprávu proto skládáme z čísel; jeho slova citujeme jen u dnešní výjimky. */
export function message(x: Page, notes: string[]): string | null {
  const { snow, type, fresh, km } = x.report, out: string[] = [];
  if (snow) out.push(`Areál hlásí ${snow} sněhu${type ? ` (${type})` : ''}${fresh ? `, z toho ${fresh} nového` : ''}${km ? ` a otevřených ${km.open} z ${km.all} km tratí` : ''}.`);
  if (x.fun.length) out.push(`V provozu ${x.fun.length > 1 ? 'jsou' : 'je'} i ${x.fun.join(', ').replace(/, ([^,]*)$/, ' a $1')}.`);
  // datum z výjimky vynecháme: zpráva je vždycky jen dnešní
  for (const n of notes) out.push(`Na webu stojí: „${n.replace(/^(?:\d{1,2}\. ?\d{1,2}\. ?(?:\d{4} ?)?[-–:]? ?)/, '')}“.`);
  return shorten(out.join(' '), 260);
}
/** večer jen podle rozpisu a jen když ho úvodní text na ten den neruší; „dnes“ v textu neruší dny po dnešku */
export function eveningOn(x: Page, date: string, today = date): Hours | null {
  const off = x.lines.some((s) => /večerní lyžování/i.test(s) && /mimo provoz|zruse|nebude|nekona|nejezdi|neprobiha/.test(plain(s)) && applies(s, date) !== false && !(date > today && /\bdnes(?:ni|ka)?\b/.test(plain(s))));
  return off ? null : hoursOn(x.table, 'evening', date);
}
/**
 * Večery na dva týdny dopředu: po 2. lednu se jezdí jen ve středu, v pátek a v sobotu. Dnešní večer může mít jiné hodiny než ostatní (usual), víc různých ale stránka ukázat neumí,
 * dny navíc proto vynecháme. null = v rozpisu žádný večer není nebo mu nerozumíme.
 */
export function evenings(x: Page, date: string): { hours: Hours; usual: Hours | null; days: string[] } | null {
  const noon = Date.parse(`${date}T12:00:00Z`), all = Array.from({ length: 14 }, (_, i) => new Date(noon + i * 1440 * MIN).toISOString().slice(0, 10)).flatMap((d) => { const h = eveningOn(x, d, date); return h ? [{ d, h, key: `${h.from}-${h.to}` }] : []; });
  const first = all[0], other = all.find((e) => e.d !== date); if (!first) return null;
  return { hours: first.h, usual: other && other.key !== first.key ? other.h : null, days: all.filter((e) => e === first || e.key === other?.key).map((e) => e.d) };
}

async function load(now: number): Promise<ResortData> {
  const date = prague(now).date, page = await attempt(cached('dolni-morava:provoz', 5 * MIN, async () => parsePage(await getText(PAGE))));
  // jediná stopa po stáří stránky je sezona v nadpisu provozních dob: loňské stavy na podzim neplatí
  const x = val(page), old = !!x?.table && x.table.season < seasonOf(date), known = <T extends { open: boolean | null }>(a: T[]): T[] => (old ? a.map((y) => ({ ...y, open: null })) : a);
  const error = err(page) ?? (old ? `dolnimorava.cz ukazuje ještě sezonu ${x.table!.season}/${x.table!.season + 1}` : undefined), prose = x && parseLiftProse(x.lines, date), eve = x && evenings(x, date), pistes = merge(CATALOG.pistes, x?.pistes ?? null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Horský resort Dolní Morava', url: PAGE, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: (x && hoursOn(x.table, 'day', date)) ?? HOURS, hoursEvening: eve?.hours ?? null, ...(eve && { eveningDays: eve.days, ...(eve.usual && { eveningUsual: eve.usual }) }), message: x && !old ? message(x, prose!.notes) : null, summed: true,
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes: known(pistes), lifts: known(x ? liftStates(prose!.said, pistes, x.report.lifts) : CATALOG.lifts), plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Všechny kamery jsou na jedné stránce areálu; svolení ukazovat snímky zatím nemáme, proto jen odkazy. */
const SNIMKY = 'https://kamery.services.dolnimorava.cz/kamery/';
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${MORAVA}/web-kamery`, snapshot: null, allowed: false, ...x });
const SLAMENKA = 'Areál u Slaměnky', VISTA = 'Areál u hotelu Vista';

export const dolniMorava: Areal = {
  load,
  orp: '5305',   // Králíky
  stations: [
    // stojí u horní stanice lanovky Sněžník. V údolí ČHMÚ neměří: nejbližší Králíky jsou 10 km daleko a o 130 m níž než U Slona, dole proto platí předpověď
    { id: 'stred', name: 'Slaměnka', elevation: 1105, wsi: '0-203-0-41001001001', rainWsi: '0-203-0-41001001001' },
  ],
  cameras: [
    cam('sky-bridge', 'Sky Bridge 721', SLAMENKA), cam('sjezdovka-slamnik', 'Sjezdovka Slamník', SLAMENKA), cam('stezka-v-oblacich', 'Stezka v oblacích', SLAMENKA, still(`${SNIMKY}vez.jpg`)), cam('chata-slamenka', 'Chata Slaměnka a vrchol Slamník', SLAMENKA, still(`${SNIMKY}slamnik.jpg`)), cam('sneznik-a', 'Sjezdovka Sněžník A a Vyhlídková', SLAMENKA, still(`${SNIMKY}Skalka1.jpg`)),
    cam('sjezdovka-b-dojezd', 'Sjezdovka B, dojezd', VISTA), cam('sjezdovka-b', 'Sjezdovka B', VISTA, still(`${SNIMKY}Sjezdb.jpg`)), cam('sjezdovka-b-stred', 'Sjezdovka B, střed', VISTA, still(`${SNIMKY}Sjezdbsit.jpg`)), cam('mamutikuv-skipark', 'Mamutíkův skipark', VISTA, still(`${SNIMKY}detskypark.jpg`)),
    cam('slon', 'Sjezdovky Velký a Malý Slon', 'Areál U Slona'),
  ],
};
