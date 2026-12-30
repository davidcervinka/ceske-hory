/**
 * Ski Karlov pod Pradědem (skikarlov.cz). Celý stav je na jedné stránce: karty sjezdovek a lanovek, nad nimi ručně psaná zpráva o provozu.
 * Kdy se stav naposledy změnil, stránka neříká a server to neposílá ani v hlavičce. Hlídáme proto aspoň to, jestli si její části neodporují (doubt níž).
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { parseDays } from './kouty.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KARLOV = 'https://www.skikarlov.cz', PROVOZ = `${KARLOV}/lyzovani/sjezdovky-lanovky-a-vleky/`, SNIH = `${KARLOV}/snih/`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' }, ARENA = 'Ski Aréna Karlov', KLOBOUK = 'Ski Areál Klobouk';

const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, area: ARENA });
const l = (code: string, name: string, perHour: number, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM: null, perHour, seats: null, open: null, lit: false, area: ARENA, ...x });
/**
 * Známý seznam podle karet na webu, včetně rozdělení na dvě části. Délky lanovek areál neuvádí.
 * Na mapě areálu jsou navíc 11b Rodinná, 13 FIS – Závodní, 14 FIS – Pařezák, spojovací pás K a sjezdovky na Klobouku; stav u nich web nevede, proto tu nejsou. Když přibudou, parser je přidá sám.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Family', 'modra', 1100), p('2', 'Rukáv', 'cervena', 700), p('3', 'FIS', 'cervena', 650), p('4', 'FIS – Kazmarka', 'cervena', 650), p('5', 'Zmola', 'cervena', 700), p('6', 'Sportovní', 'cervena', 800, true),
    p('7', 'Slunečná', 'modra', 900, true), p('8', 'Lyžařská škola Express', 'modra', 60, true), p('9', 'Katrák', 'modra', 850, true), p('9b', 'Měřená slalomová trať', 'modra', 300), p('11a', 'Vyhlídková', 'modra', 1450, true), p('12', 'Lyžařská škola II', 'modra', 50, true),
  ],
  lifts: [
    l('A', 'Myšák – poma', 600), l('B', 'Myšák', 2000, { seats: 4 }), l('C', 'Lyžařská škola', 400), l('D', 'Kazmarka', 1150), l('E', 'Karlov Ski Express', 2800, { seats: 4 }), l('F', 'Roháč Express', 2400, { seats: 4, lit: true }),
    l('H', 'Lyžařská škola Express – pás I', 400), l('I', 'Lyžařská škola Express – pás II', 400), l('J', 'Olomoučák', 1800, { seats: 2, area: KLOBOUK }),
  ],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(String.raw`${T} ?(?:-|–|do|až) ?${T}`), CAS = new RegExp(String.raw`\(?(?:od )?${T} ?(?:-|do|az) ?${T}(?: ?h(?:od)?\b\.?)?\)?`, 'g');
const span = (s: string): Hours | null => { const m = s.match(SPAN); return m && { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` }; };

/* ---------- karty ---------- */
const DIFF: Record<string, Difficulty> = { lehka: 'modra', stredni: 'cervena', tezka: 'cerna' }, SEDACKA: [RegExp, number][] = [[/^dvou/, 2], [/^troj|^tri/, 3], [/^ctyr/, 4], [/^sesti/, 6], [/^osmi/, 8]];
const dot = (html: string) => { const c = html.match(/icon-circle--(\w+)/)?.[1]; return c === 'green' ? true : c === 'red' ? false : null; };
/** Puntík a slova musí říkat totéž. „V provozu - denní a večerní lyžování“ říká i to, jestli se na sjezdovce jezdí večer. Co neznáme nebo si odporuje, je null, nikdy „zavřeno“. */
export function parseState(circle: boolean | null, words: string): { open: boolean | null; day: boolean; evening: boolean } {
  const m = fold(words).match(/^(?:(mimo provoz)|v provozu(?: - (?:(denni)(?: (a vecerni))?|(vecerni)) lyzovani)?)$/), open = m ? !m[1] : null;
  return open === null || open !== circle ? { open: null, day: false, evening: false } : { open, day: open && !m![4], evening: !!(m![3] || m![4]) };
}
interface Card { area: string; head: string; bold: string[]; kind: string; rows: Map<string, string> }
function cards(html: string, id: string): Card[] {
  const from = html.indexOf(`id="${id}"`); if (from < 0) throw new Error(`skikarlov.cz: na stránce chybí ${id === 'snippet-slopes-slopes' ? 'sjezdovky' : 'lanovky'}`);
  const next = html.slice(from + 1).search(/id="snippet-lifts-slopes"|<h2\b|<\/main>/), part = html.slice(from, next < 0 ? undefined : from + 1 + next), out: Card[] = []; let area = '';
  for (const b of part.split(/(?=<h4\b)|(?=<div class="accordion__item">)/)) {
    if (b.startsWith('<h4')) { area = text(b.match(/<h4[^>]*>([\s\S]*?)<\/h4>/)?.[1] ?? ''); continue; }
    if (!b.startsWith('<div class="accordion__item">')) continue;
    const [head = '', body = ''] = b.split('<div class="accordion__item-content">'), cells = body.split(/<div class="col-md-6[^"]*">/).slice(1);
    const rows = new Map<string, string>(); for (let i = 0; i + 1 < cells.length; i += 2) rows.set(fold(text(cells[i]!)), cells[i + 1]!);
    out.push({ area, head, bold: [...head.matchAll(/<strong>([\s\S]*?)<\/strong>/g)].map((m) => text(m[1]!)), kind: text(head.match(/<\/strong>\s*\(([^)]*)\)/)?.[1] ?? ''), rows });
  }
  return out;
}
const title = (s: string) => s.replace(/ - /g, ' – ').trim(), metres = (s: string | undefined) => { const m = text(s ?? '').replace(/\s/g, '').match(/^(\d+)m$/); return m ? Number(m[1]) : null; };
export function parsePistes(html: string, hours: Hours = HOURS, night: Hours | null = null): PisteInfo[] {
  const out = cards(html, 'snippet-slopes-slopes').map((c): PisteInfo => {
    const [code = '', name = '', words = ''] = c.bold, id = `sjezdovka:${code.toLowerCase()}`, known = CATALOG.pistes.find((x) => x.id === id), difficulty = DIFF[fold(c.kind)] ?? known?.difficulty;
    if (!/^\d{1,2}[a-z]?$/i.test(code) || !name) throw new Error('skikarlov.cz: karty sjezdovek vypadají jinak');
    if (!difficulty) throw new Error(`skikarlov.cz: neznámá obtížnost „${c.kind}“ (${code} ${name})`);
    const s = parseState(dot(c.head), words), lights = dot(c.rows.get('osvetleni sjezdovky') ?? '') === true || (known?.lit ?? false);
    return {
      id, code, name: title(name), difficulty, lengthM: metres(c.rows.get('delka')) ?? known?.lengthM ?? null, area: c.area || ARENA, open: s.open, lit: s.evening || lights,
      // světla má i sjezdovka, na které se dnes večer nejezdí (dětský svah); a naopak jen večerní provoz nesmí svítit jako otevřený už ráno
      ...(s.open && !s.evening && lights ? { hours: { day: hours, evening: null } } : s.open && !s.day && s.evening && night ? { hours: { day: night, evening: night } } : {}),
    };
  });
  if (out.length < 6) throw new Error(`skikarlov.cz: na stránce je jen ${out.length} sjezdovek`);
  return out;
}
export function parseLifts(html: string): LiftInfo[] {
  const out = cards(html, 'snippet-lifts-slopes').map((c): LiftInfo => {
    const [code = '', name = ''] = c.bold, id = `vlek:${code.toLowerCase()}`, known = CATALOG.lifts.find((x) => x.id === id), type = fold(c.kind), cap = text(c.rows.get('prepravni kapacita') ?? '').replace(/\s/g, '').match(/^(\d+)osob\/hodina$/);
    if (!/^[A-Z]\d?$/i.test(code) || !name) throw new Error('skikarlov.cz: karty lanovek vypadají jinak');
    return {
      id, code, name: title(name), lengthM: null, perHour: cap ? Number(cap[1]) : known?.perHour ?? null, seats: SEDACKA.find(([re]) => re.test(type))?.[1] ?? known?.seats ?? null, area: c.area || ARENA,
      open: parseState(dot(c.head), text(c.head.match(/<div class="col-lg-6"><span>([^<]*)<\/span>/)?.[1] ?? '')).open, lit: dot(c.rows.get('vecerni lyzovani') ?? '') === true,
    };
  });
  if (out.length < 5) throw new Error(`skikarlov.cz: na stránce je jen ${out.length} lanovek`);
  return out;
}

/* ---------- zpráva nad kartami ---------- */
const STOJI = /mimo provoz|\bnejed|\bnejezd|\bstoji\b|zavren|zrusen|\b(?:neni|nejsou|nebude|neprobiha|nekona)\b/, JEDE = /v provozu|\bjezdi|\bjede|\bjedou|otevren|\bdenne\b/;
/** o jiném dni nebo s podmínkou: dnešní stav z takové věty neplyne */
const JINDY = /\b(?:bude|budou|nebude|nebudou|zitra|pozitri|vcera|od|do|planuj\w*|pripravuj\w*|pokud|krome|vyjma)\b|\d/;
const LANOVKY: [string, RegExp][] = [['vlek:a', /\bpoma\b|\bvlek\w* mysak/], ['vlek:b', /\b(?:ld|lanovk\w*|sedack\w*) (?:lanovk\w* )?mysak/], ['vlek:d', /(?<!fis )\bkazmark/], ['vlek:e', /\bkarlov\w* (?:ski )?express|\bld express/], ['vlek:f', /\brohac/], ['vlek:j', /\bolomouc|\bklobouk/]];
const sentences = (lines: string[]) => lines.flatMap((x) => fold(x).replace(CAS, ' ').split(/(?<=[a-z ]{2})[.!;](?: |$)/)).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
/** Co o dnešku tvrdí zpráva: „LD Myšák i vlek Kazmarka denně“, „V provozu sjezdovky Slunečná, Katrák…“. Slouží jen ke kontrole karet; o čem mlčí, to v mapě chybí. */
export function parseSaid(lines: string[]): Map<string, boolean> {
  const said = new Map<string, boolean>(), clash = new Set<string>(), say = (id: string, v: boolean) => { if (said.has(id) && said.get(id) !== v) clash.add(id); said.set(id, v); };
  for (const s of sentences(lines)) {
    const stoji = STOJI.test(s), jede = JEDE.test(s.replace(/mimo provoz|(?:neni|nejsou) v provozu/g, ''));
    if (stoji === jede || JINDY.test(s)) continue;
    const i = s.search(/\bsjezdov/), lifts = i < 0 ? s : s.slice(0, i), pistes = i < 0 ? '' : s.slice(i).replace(/^sjezdov\w*/, '');
    // „večerní lyžování na Roháči není“ o denním provozu nic neříká
    if (stoji && /vecern/.test(s)) continue;
    for (const [id, re] of LANOVKY) if (re.test(lifts)) say(id, jede);
    if (stoji && /\bareal\w*(?! klobouk)|\b(?:vsechny|zadn\w*) lanovk|\blanovky a vleky/.test(lifts)) for (const x of CATALOG.lifts) say(x.id, false);
    const names = pistes.split(/,| a | i |:/).map((x) => x.replace(/ ?- ?/g, ' ').replace(/^(?:[\s.]*(?:je|jsou|v|mimo|provozu|provoz)\b)+|(?:\b(?:je|jsou|v|mimo|provozu|provoz)[\s.]*)+$/g, '').trim());
    for (const x of CATALOG.pistes) if (names.includes(fold(x.name).replace(/ ?- ?/g, ' '))) say(x.id, jede);
  }
  for (const id of clash) said.delete(id);
  return said;
}
/** Kdy se podle zprávy večer jezdí nebo nejezdí. off = ruší ho bez data, tedy i dnes; days null = žádné dny nevypisuje */
export function parseNights(lines: string[], now: number): { off: boolean; days: string[] | null; offDays: string[] } {
  const out = { off: false, days: null as string[] | null, offDays: [] as string[] };
  for (const s of lines.flatMap((x) => fold(x).replace(CAS, ' ').split(/(?<=[a-z ]{2})[.!;](?: |$)/))) {
    if (!/vecern/.test(s)) continue;
    const raw = s.match(/\d{1,2}\.(?: ?(?:-|,|az|do|a) ?|[ \d.])*/)?.[0].trim(), days = raw ? parseDays(raw.replace(/ ?(?:-|,|az|do|a)$/, ''), now) : null, no = STOJI.test(s) || /\bnebud/.test(s);
    if (no) { if (days) out.offDays.push(...days); else out.off = true; } else if (days) out.days = [...(out.days ?? []), ...days];
  }
  return out;
}

/* ---------- celá stránka ---------- */
/** lines = zpráva nad kartami, talk = ona a totéž okno, které vyskakuje při otevření webu; areál je píše zvlášť, ke kontrole se hodí obojí */
export interface Page { heading: string; season: number | null; on: boolean | null; day: Hours | null; evening: Hours | null; snowCm: number | null; lines: string[]; talk: string[]; pistes: PisteInfo[]; lifts: LiftInfo[] }
export function parsePage(html: string): Page {
  const heading = text(html.match(/<h3>([^<]*sezona[^<]*)<\/h3>/i)?.[1] ?? ''), hours = [...html.matchAll(/slopes__hours">([\s\S]*?)<\/div>/g)].map((m) => text(m[1]!)), find = (re: RegExp) => { const s = hours.find((x) => re.test(fold(x))); return s ? span(s) : null; };
  const day = find(/^denni/), evening = find(/^vecerni/), cm = text(html.match(/navbar__snow">([\s\S]*?)<\/a>/)?.[1] ?? '').match(/^(\d+) ?cm$/), sw = html.match(/provoz-(ON|OFF)-notext/)?.[1];
  const split = (x: string | undefined) => (x ?? '').split(/<br\s*\/?>|<\/(?:p|h\d)>/).map(text).filter(Boolean);
  const strip = split(html.match(/id="info-pruh-lanovka">[\s\S]*?hero-banner-homepage__info">([\s\S]*?)<\/div>/)?.[1]), popup = split(html.match(/id="modal-alert"[\s\S]*?<div class="modal-body[^>]*>([\s\S]*?)<\/div>/)?.[1]?.replace(/<a [\s\S]*?<\/a>/g, ''));
  const pistes = parsePistes(html, day ?? HOURS, evening), lifts = parseLifts(html);
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw new Error('skikarlov.cz: stavu na stránce nerozumíme');
  return { heading, season: Number(heading.match(/(\d{4}) ?\/ ?\d{2,4}/)?.[1]) || null, on: sw ? sw === 'ON' : null, day, evening, snowCm: cm ? Number(cm[1]) : null, lines: strip, talk: [...strip, ...popup], pistes, lifts };
}
const seasonOf = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) >= 8 ? 0 : 1);
/**
 * Proč stránce nevěřit; null = nic podezřelého. Datum poslední změny chybí a nadpis „sezona 2025/2026“ areál nechal i v zimě 2026/2027, takže sám o sobě starou stránku neznamená.
 * Zapomenutý stav proto poznáváme podle toho, že se nehodí k ročnímu období nebo že si karty, zpráva, výška sněhu a přepínač v záhlaví odporují. Stránku zapomenutou celou uprostřed zimy takhle nepoznáme.
 */
export function doubt(x: Page, date: string): string | null {
  const all = [...x.pistes, ...x.lifts], open = all.filter((y) => y.open), month = Number(date.slice(5, 7)), said = parseSaid(x.talk), hit = all.filter((y) => y.open !== null && said.has(y.id)), clash = hit.filter((y) => said.get(y.id) !== y.open).length;
  if (/letn/.test(fold(x.heading))) return 'skikarlov.cz ukazuje letní provoz';
  if (open.length && month >= 5 && month <= 10) return 'skikarlov.cz hlásí otevřené sjezdovky i mimo zimu, stránka je nejspíš zapomenutá';
  // v listopadu se teprve začíná: loňský nadpis a otevřené sjezdovky jsou spíš zbytek z jara
  if (open.length && month === 11 && x.season !== null && x.season < seasonOf(date)) return `skikarlov.cz ukazuje ještě sezonu ${x.season}/${x.season + 1}`;
  if (open.length && x.on === false) return 'skikarlov.cz má v záhlaví vypnutý provoz, ale v seznamu otevřené sjezdovky nebo lanovky';
  if (x.pistes.some((y) => y.open) && x.snowCm === 0) return 'skikarlov.cz hlásí otevřené sjezdovky a zároveň 0 cm sněhu';
  // všechno zavřené a vypnutý provoz si potvrzují navzájem, stará věta nad nimi nevadí
  const run = x.lifts.filter((y) => y.open);   // podle karet jede, podle zprávy ale stojí všechno, co by jet mělo
  if ((clash * 2 > hit.length || (run.length && run.every((y) => said.get(y.id) === false))) && x.on !== false) return 'na skikarlov.cz si zpráva o provozu a seznam sjezdovek a lanovek odporují';
  return null;
}

/** „Technický (umělý) sníh“ a množství mimo sjezdovky; stránka se mění pomalu */
export function parseSnow(html: string): { type: string | null; offCm: number | null } {
  const c = new Map([...html.matchAll(/snow-conditions__card">([\s\S]*?)<hr>/g)].map((m) => [...m[1]!.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((x) => text(x[1]!))).map(([k = '', v = '']) => [fold(k), v] as const));
  if (!c.size) throw new Error('skikarlov.cz: stránka se sněhem vypadá jinak');
  const off = c.get('mnozstvi snehu mimo sjezdovky:')?.match(/^(\d+) ?cm$/);
  return { type: c.get('kvalita snehu:') || null, offCm: off ? Number(off[1]) : null };
}
/** Zprávu skládáme: výšku sněhu z čísel, provozní věty doslova. Výčet otevřených sjezdovek vynecháváme, je hned pod ní v seznamu. */
export function message(x: Page, snow: { type: string | null; offCm: number | null } | null): string | null {
  const out: string[] = [], kind = snow?.type ?? null, tech = kind !== null && /^technicky/.test(fold(kind));
  if (x.snowCm) out.push(`Areál hlásí ${x.snowCm} cm ${tech ? 'technického ' : ''}sněhu${kind && !tech ? ` (${kind[0]!.toLowerCase()}${kind.slice(1)})` : ''}${snow?.offCm != null ? `, mimo sjezdovky ${snow.offCm} cm` : ''}.`);
  const tidy = (s: string) => s.replace(/(\d{1,2}[:.]\d\d) ?- ?(?=\d{1,2}[:.]\d\d)/g, '$1–').replace(/\. (\([^)]*\))$/, ' $1.').replace(/[^.!?]$/, '$&.');
  const said = shorten(x.lines.filter((s) => !/^v provozu (?:jsou )?sjezdov/.test(fold(s))).map(tidy).join(' '), 200);
  if (said) out.push(`Na webu stojí: „${said}“`);
  return out.join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [page, snow] = await Promise.all([
    attempt(cached('karlov:provoz', 5 * MIN, async () => parsePage(await getText(PROVOZ)))),
    attempt(cached('karlov:snih', 60 * MIN, async () => parseSnow(await getText(SNIH)))),
  ]);
  const x = val(page), why = x && doubt(x, date), ok = x && !why ? x : null, error = err(page) ?? why ?? undefined, said = parseSaid(ok?.talk ?? []);
  // karta hlásí provoz, ale zpráva u téže lanovky nebo sjezdovky výslovně „mimo provoz“: nevíme, co z toho je novější
  const state = <Q extends PisteInfo | LiftInfo>(a: Q[]): Q[] => a.map((y) => (!ok ? { ...y, open: null } : y.open && said.get(y.id) === false ? { ...y, open: null } : y));
  const pistes = state(merge(CATALOG.pistes, x?.pistes ?? null)), lifts = state(merge(CATALOG.lifts, x?.lifts ?? null)), nights = parseNights(ok?.talk ?? [], now);
  // hodiny večera visí na stránce pořád; platí, jen když večer opravdu jede nějaká lanovka i sjezdovka. Dnešek tím potvrzují karty, další dny jen věta, která je vypisuje
  const evening = ok && !nights.off && lifts.some((y) => y.lit && y.open) && pistes.some((y) => y.lit && y.open && y.hours?.evening !== null) ? ok.evening : null;
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Ski Karlov', url: PROVOZ, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: ok?.day ?? HOURS, hoursEvening: evening, ...(evening && nights.days ? { eveningDays: [...new Set([date, ...nights.days])].sort() } : {}), ...(evening && nights.offDays.length ? { eveningOff: nights.offDays } : {}),
      message: ok ? message(ok, val(snow)) : null, summed: true, pistes, lifts, plan: [], seasonEnd: null,   // plán po dnech ani konec sezony areál nezveřejňuje
    },
    sources,
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string): CameraDef => ({ id, name, place: ARENA, pageUrl: `${KARLOV}/webkamery/`, snapshot: null, allowed: false });

export const karlov: Areal = {
  load,
  orp: '8120',   // Rýmařov
  // Jen sníh v přírodě pro mapu. Teplotu u lanovek ČHMÚ neměří a stanice na Pradědu a pod ním stojí o stovky metrů výš, proto platí předpověď.
  stations: [
    { id: 'snih', name: 'Suchá Rudná', elevation: 956, wsi: '0-203-0-20202006001', rainWsi: null },
    { id: 'snih', name: 'Světlá Hora', elevation: 593, wsi: '0-203-0-11736', rainWsi: null },
  ],
  cameras: [cam('rohac', 'Roháč Express'), cam('express-dole', 'Karlov Ski Express, dolní stanice'), cam('mysak-nahore', 'Myšák, výstupní stanice'), cam('mysak-dole', 'Myšák, dolní stanice')],
};
