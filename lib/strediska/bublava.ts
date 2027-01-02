/**
 * Ski Centrum Bublava-Stříbrná (bublava.cz). Všechno je na úvodní stránce: rámeček „Aktuální provoz“ s časem poslední úpravy a pod ním seznam lanovky, vleků a sjezdovek.
 * Služby (půjčovna, bar) mají v seznamu stejnou značku, proto bereme jen položky „lift:“ a „slope:“. Stav drží i po zavírací době a přes noc, jestli se jezdí právě teď, rozhoduje provozní doba.
 * Provoz na další týden vypisuje areál dřív v aktualitě „Jak pojedeme 4.1.-10.1.2027“, odkaz na ni je na úvodní stránce taky.
 * Teploty z rámečku nebereme: „Teplota“ je podle popisku z Open-Meteo a u „Výstupní stanice“ není napsáno, kdo ji měří ani kdy.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { tube } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import { parseDays } from './kouty.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const BUBLAVA = 'https://www.bublava.cz', WEB = `${BUBLAVA}/cs`;
const MIN = 60_000, DAY = 1440 * MIN, HOURS: Hours = { from: '09:00', to: '17:00' };
/** Areál stav upravuje ráno před otevřením. Tři dny beze změny jsou podezřelé; dokud ale platí období, na které provoz sám vypsal, počkáme týden. */
const STALE = 3 * DAY, STATED = 7 * DAY;

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null });
const l = (code: string, name: string, lengthM: number, perHour: number, lit = false, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, lit });
/**
 * Kódy, názvy, délky a kapacity z webu areálu z 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. Počet míst na sedačce web neuvádí, je z OpenStreetMap.
 * Večerní lyžování píše areál jen u sjezdovek 2, 4 a 7. Které vleky na ně vozí, je vidět z mapy areálu: na 2 vlek B, na 4 kotva C, na 7 vlek F1 a pás F2.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'Lesní', 'cervena', 1000), p('2', 'Malý Bleiberg', 'modra', 400, true), p('3', 'Fun', 'modra', 400), p('4', 'Střední Bleiberg', 'cervena', 600, true), p('5', 'Velký Bleiberg', 'cerna', 450), p('6', 'Školní', 'modra', 180), p('7', 'Dětský park', 'modra', 180, true)],
  lifts: [
    l('A', 'Stříbrný potok', 800, 1700, false, 4), l('B', 'Malý Bleiberg', 380, 900, true), l('C', 'Střední Bleiberg', 520, 1440, true), l('D', 'Velký Bleiberg', 410, 900), l('E', 'Školní', 180, 600),
    l('F1', 'Dětský park – poma', 140, 600, true), l('F2', 'Dětský park – pohyblivý pás', 35, 1000, true),
  ],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const T = String.raw`(\d{1,2})[:.](\d\d)`, clock = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`;
const span = (s: string): Hours | null => { const m = fold(s).match(new RegExp(`${T} ?(?:-|do|az) ?${T}`)); return m && { from: clock(m[1]!, m[2]!), to: clock(m[3]!, m[4]!) }; };

/* ---------- seznam lanovky, vleků a sjezdovek ---------- */
const SLOVA = { lift: { 'v provozu': true, 'mimo provoz': false }, slope: { otevrena: true, zavrena: false } } as const, TECKY: Record<string, boolean> = { 'emerald-500': true, 'slate-300': false };
const BARVA: Record<string, Difficulty> = { modra: 'modra', cervena: 'cervena', cerna: 'cerna' };
const look = <V>(map: Readonly<Record<string, V>>, key: string): V | null => (Object.hasOwn(map, key) ? map[key]! : null);
/** Stav je na stránce třikrát: tečka a slovo v seznamu a slovo v okně s podrobnostmi. Když se neshodnou nebo slovo neznáme, je to „nevíme“, nikdy „zavřeno“. */
export function parseState(kind: keyof typeof SLOVA, dot: string, word: string, detail: string | null): boolean | null {
  const words: Record<string, boolean> = SLOVA[kind], a = look(TECKY, dot), b = look(words, fold(word)), c = detail === null ? b : look(words, fold(detail)); return a === b && b === c ? a : null;
}
interface Item { code: string; name: string; open: boolean | null; rows: Map<string, string> }
function items(html: string, kind: keyof typeof SLOVA, min: number): Item[] {
  const out = [...html.matchAll(new RegExp(`<li\\b[^>]*data-facility-key="${kind}:([^"]+)"[^>]*>([\\s\\S]*?)</li>`, 'g'))].map(([, code, li]): Item => {
    const f = (k: string) => decode(li!.match(new RegExp(`data-facility-${k}="([^"]*)"`))?.[1] ?? ''), end = li!.slice(li!.indexOf('</button>')), id = f('open');
    const from = id ? html.indexOf(`<template id="${id}"`) : -1, box = from < 0 ? '' : html.slice(from, html.indexOf('</template>', from));
    const rows = new Map([...box.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [fold(text(m[1]!)), text(m[2]!)] as const));
    return { code: code!, name: f('name').replace(/\s+-\s+(\p{L})/gu, (_, c: string) => ` – ${c.toLowerCase()}`).trim(), rows, open: parseState(kind, end.match(/\brounded-full bg-([a-z]+-\d+)/)?.[1] ?? '', text(end), rows.get('stav') ?? null) };
  });
  if (out.length < min || out.some((x) => !x.name || !/^[A-Z]?\d{0,2}[a-z]?$/.test(x.code))) throw new Error(`bublava.cz: seznam ${kind === 'lift' ? 'vleků' : 'sjezdovek'} vypadá jinak`);
  // jedna zvláštní položka je výjimka, většina znamená, že areál stránku předělal
  if (out.filter((x) => x.open === null).length * 2 > out.length) throw new Error(`bublava.cz: stavu ${kind === 'lift' ? 'vleků' : 'sjezdovek'} nerozumíme`);
  return out;
}
const num = (s: string | undefined, unit: RegExp): number | null => { const m = (s ?? '').replace(/(\d)\s+(?=\d)/g, '$1').match(/^(\d+)\s*(.*)$/); return m && unit.test(m[2]!) ? Number(m[1]) : null; };
export function parsePistes(html: string): PisteInfo[] {
  return items(html, 'slope', 5).map(({ code, name, open, rows }): PisteInfo => {
    const id = `sjezdovka:${code}`, known = CATALOG.pistes.find((x) => x.id === id), difficulty = look(BARVA, fold(rows.get('obtiznost') ?? '')) ?? known?.difficulty;
    if (!difficulty) throw new Error(`bublava.cz: neznámá obtížnost sjezdovky ${code}`);
    // řádek „Večerní lyžování“ má web jen u sjezdovek, kde se večer jezdí
    return { id, code, name, difficulty, lengthM: num(rows.get('delka'), /^m$/) ?? known?.lengthM ?? null, lit: rows.size ? fold(rows.get('vecerni lyzovani') ?? '') === 'ano' : known?.lit ?? false, open };
  });
}
export function parseLifts(html: string): LiftInfo[] {
  return items(html, 'lift', 5).map(({ code, name, open, rows }): LiftInfo => {
    const id = `vlek:${code.toLowerCase()}`, known = CATALOG.lifts.find((x) => x.id === id);
    return { id, code, name, lengthM: num(rows.get('delka'), /^m$/) ?? known?.lengthM ?? null, perHour: num(rows.get('kapacita'), /^osob\/h$/) ?? known?.perHour ?? null, seats: known?.seats ?? null, open, lit: known?.lit ?? false };
  });
}

/* ---------- rámeček „Aktuální provoz“ ---------- */
/** sign = nápis psaný rukou („Areál v provozu 28/12-3/1 do 17:00, večerní 2/1 do 20:00“); shut = nápis nebo řádek „Dnes“ říká, že areál stojí; night = dnešní večer, null = „zavřeno“ nebo nevíme */
export interface Page { updatedAt: number; sign: string; shut: boolean; day: Hours | null; night: Hours | null; snowCm: number | null; freshCm: number | null; snowType: string | null; news: News[]; pistes: PisteInfo[]; lifts: LiftInfo[] }
export function parsePage(html: string): Page {
  const from = html.indexOf('<section id="provoz"'), box = from < 0 ? '' : html.slice(from, html.indexOf('</section>', from)), spans = [...box.matchAll(/<span[^>]*>([^<]*)/g)].map((m) => text(m[1]!)).filter(Boolean);
  const find = (re: RegExp) => spans.find((s) => re.test(fold(s))) ?? '', u = find(/^aktualizovano/).match(/(\d{1,2})\. ?(\d{1,2})\. ?(\d{4}) (\d{1,2}):(\d\d)/);
  const updatedAt = u && pragueStamp(`${u[3]}${u[2]!.padStart(2, '0')}${u[1]!.padStart(2, '0')}`, `${u[4]!.padStart(2, '0')}${u[5]}00`);
  // bez času bychom nepoznali zapomenutou stránku
  if (!updatedAt) throw new Error('bublava.cz: u provozu chybí čas aktualizace');
  const values = new Map([...box.matchAll(/<strong[^>]*>([^<]*)<\/strong>\s*<span[^>]*>([^<]*)<\/span>/g)].map((m) => [fold(text(m[2]!)), text(m[1]!)] as const)), today = find(/^dnes\b/);
  // nápis je v rámečku první a píše ho člověk, může tedy začínat čímkoli
  const sign = spans[0] && !/^(?:dnes|vecerni lyzovani|aktualizovano)\b/.test(fold(spans[0])) ? spans[0] : '';
  return {
    updatedAt, sign, shut: CLOSED.test(fold(sign)) || CLOSED.test(fold(today)), day: span(today), night: span(find(/^vecerni lyzovani/)),
    snowCm: num(values.get('snih na sjezdovkach'), /^cm$/), freshCm: num(values.get('novy snih'), /^cm$/), snowType: values.get('typ snehu') || null, news: parseNews(html), pistes: parsePistes(html), lifts: parseLifts(html),
  };
}
/** rok nápis nemá, bereme nejbližší takový den */
function near(d: string, mo: string, now: number): string {
  const y = Number(prague(now).date.slice(0, 4)); return new Date([y - 1, y, y + 1].map((q) => Date.UTC(q, Number(mo) - 1, Number(d), 12)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]!).toISOString().slice(0, 10);
}
const CLOSED = /mimo provoz|zavren|\bnejezdi|\bnejede/;
/** until = poslední den, na který je provoz vypsaný; to = konec denního provozu; nights = dny večerního lyžování od dneška a dokdy se jezdí; clear = rozumíme celému nápisu, takže ho není třeba opisovat; odd = vypsané dny, které se jinak ukázat nedají */
export interface Sign { until: string | null; to: string | null; nights: { days: string[]; to: string } | null; clear: boolean; odd?: string[] }
export function readSign(sign: string, now: number): Sign {
  // „28/12-3/1“ píše areál s lomítkem, jinde s tečkami
  const s = fold(sign).replace(/(\d{1,2})\/(\d{1,2})(?!\d)/g, '$1.$2.'), m = s.match(new RegExp(`^areal (?:je )?v provozu ?(.*?)(?:(?:,| a)? ?vecerni(?: lyzovani)? (.*?) ?do ${T}(?: ?h(?:od)?\\b\\.?)?)?$`));
  if (!m) return { until: null, to: null, nights: null, clear: !s };
  const D = String.raw`(\d{1,2})\. ?(\d{1,2})\.`, r = m[1]!.replace(/[,.] ?$/, (x) => (x[0] === ',' ? '' : x)).trim().match(new RegExp(`^(?:(?:od )?${D} ?(?:-|az|do) ?)?(?:do )?(?:${D})?(?: ?(?:od ${T} )?(?:do )?${T})?$`)), days = m[2] === undefined ? null : parseDays(m[2], now);
  return { until: r?.[3] ? near(r[3], r[4]!, now) : null, to: r?.[7] ? clock(r[7], r[8]!) : null, nights: days?.length ? { days, to: clock(m[3]!, m[4]!) } : null, clear: !!r && (m[2] === undefined || days !== null) };
}

/* ---------- aktualita „Jak pojedeme…“ ---------- */
export interface News { url: string; title: string }
/** z odkazů na úvodní stránce jen týdenní rozpisy, jiné zprávy nečteme */
export function parseNews(html: string): News[] {
  return [...html.matchAll(/<a\b[^>]*href="(https:\/\/www\.bublava\.cz\/cs\/novinky\/[\w-]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ url: m[1]!, title: text(m[2]!.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '') })).filter((n) => /^jak pojedeme\b/i.test(n.title));
}
const OD_DO = String.raw`(?:(\d{1,2})\. ?(?:(\d{1,2})\.)? ?(?:-|az|do) ?)?(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?`, TYDEN = ['nedele', 'pondeli', 'utery', 'streda', 'ctvrtek', 'patek', 'sobota'];
const real = (iso: string, d: string) => Number(iso.slice(8)) === Number(d);
/** pět skupin z OD_DO → první a poslední den; null = takové datum není nebo k němu nesedí napsaný rok */
function range([d1, m1, d2, m2, y]: (string | undefined)[], now: number): { from: string; to: string } | null {
  const to = near(d2!, m2!, now), from = d1 ? near(d1, m1 ?? m2!, now) : to; return real(to, d2!) && (!d1 || real(from, d1)) && (!y || to.startsWith(y)) && from <= to && Date.parse(to) - Date.parse(from) <= 31 * DAY ? { from, to } : null;
}
/** „Jak pojedeme 4.1.-10.1.2027“ → období, kterého se zpráva týká */
export const weekOf = (title: string, now: number): { from: string; to: string } | null => { const m = fold(title).match(new RegExp(`^jak pojedeme (?:od )?${OD_DO}$`)); return m && m[1] ? range(m.slice(1), now) : null; };
const plus = (d: string, n: number): string => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), days = (from: string, to: string): string[] => Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1 }, (_, i) => plus(from, i));
/** Otevírací doba po dnech. Řádek, kterému nerozumíme celému, ve kterém nesedí den v týdnu nebo který je mimo období z nadpisu, žádné hodiny nedá. */
export function parseWeek(html: string, now: number): Map<string, Hours> {
  const i = html.indexOf('<article'), art = i < 0 ? '' : html.slice(i, html.indexOf('</article>', i)), week = weekOf(text(art.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? ''), now), out = new Map<string, Hours>();
  if (!week) throw new Error('bublava.cz: aktualita o provozu vypadá jinak');
  // pod otevírací dobou je další tučný nadpis „V provozu“
  const box = art.split(/<strong[^>]*>\s*Otevírací doba:?\s*<\/strong>/)[1]?.split('<strong')[0] ?? '';
  for (const li of box.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
    const m = fold(text(li[1]!)).match(new RegExp(`^(?:(${TYDEN.join('|')}) )?${OD_DO} ?[|:]? ?${T} ?- ?${T}(?: ?h(?:od)?\\b\\.?)?$`)), r = m && range(m.slice(2, 7), now); if (!m || !r || r.from < week.from || r.to > week.to) continue;
    if (m[1] && (r.from !== r.to || TYDEN[new Date(`${r.from}T12:00:00Z`).getUTCDay()] !== m[1])) continue;
    const h = { from: clock(m[7]!, m[8]!), to: clock(m[9]!, m[10]!) }; if (h.from < h.to && h.to <= '24:00') for (const d of days(r.from, r.to)) out.set(d, h);
  }
  return out;
}

/* ---------- co z toho plyne ---------- */
const den = (d: string) => `${Number(d.slice(8))}.\u00a0${Number(d.slice(5, 7))}.`, cas = (t: string) => t.replace(/^0/, '').replace(':', '.');
/**
 * Nápis platí na dny, které sám vypsal; za nimi pokračuje aktualita, dokud v ní den nechybí. Den s pozdějším koncem než ostatní („Sobota 9. 1. | 9:00–20:00“) je večerní lyžování.
 * Nesrozumitelný nápis může provoz zrovna rušit, k němu proto nic nepřidáváme.
 */
export function extend(s: Sign, plan: Map<string, Hours>, now: number): Sign {
  const { date } = prague(now), next = [...plan].filter(([d]) => d >= date && (!s.until || d > s.until)).sort(([a], [b]) => (a < b ? -1 : 1)); if (!s.clear || !next.length) return s;
  const key = (h: Hours) => `${h.from}-${h.to}`, count = (h: Hours) => [...plan.values()].filter((y) => key(y) === key(h)).length, usual = [...plan.values()].sort((a, b) => count(b) - count(a) || (a.to < b.to ? -1 : 1))[0]!;
  const late = next.filter(([, h]) => h.from === usual.from && h.to > usual.to), nights = [...(s.nights?.days.filter((d) => d >= date).map((d) => [d, s.nights!.to] as const) ?? []), ...late.map(([d, h]) => [d, h.to] as const)], to = nights[0]?.[1];
  const eve = plus(date, -1), start = s.until && s.until > eve ? s.until : eve; let until = start; while (plan.has(plus(until, 1))) until = plus(until, 1);
  // stránka má pro všechny dny jedny denní a jedny večerní hodiny, výjimky řekne zpráva
  const odd = [...(s.to && s.to !== usual.to ? [`Od ${den(next[0]![0])} se jezdí ${cas(usual.from)}–${cas(usual.to)}.`] : []), ...next.filter(([, h]) => key(h) !== key(usual) && !late.some(([, y]) => y === h)).map(([d, h]) => `${den(d)} se jezdí ${cas(h.from)}–${cas(h.to)}.`), ...nights.filter(([, t]) => t !== to).map(([d, t]) => `${den(d)} se jezdí i večer do ${cas(t)}.`)];
  return { until: until > start ? until : s.until, to: s.to ?? usual.to, nights: to ? { days: nights.filter(([, t]) => t === to).map(([d]) => d), to } : null, clear: s.clear, ...(odd.length ? { odd } : {}) };
}
/** Proč stavu nevěřit; null = nic podezřelého. */
export function doubt(x: Page, s: Sign, now: number): string | null {
  const { date } = prague(now), saved = prague(x.updatedAt).date;
  // provoz vypsaný do 3. 1. a naposledy upravený 3. 1. o čtvrtém lednu nic neříká
  if (s.until && date > s.until && saved <= s.until) return `bublava.cz má provoz vypsaný jen do ${den(s.until)}`;
  if (now - x.updatedAt > (s.until && date <= s.until ? STATED : STALE)) return `bublava.cz neaktualizovala stav sjezdovek od ${den(saved)}`;
  if (x.shut && [...x.pistes, ...x.lifts].some((y) => y.open)) return 'na bublava.cz si nápis o provozu a seznam sjezdovek a vleků odporují';
  return null;
}
/** „Vlhký“ → „vlhkého sněhu“ */
const kind = (t: string | null) => { const s = t?.toLowerCase() ?? ''; return /^\p{L}+[ýí]$/u.test(s) ? `${s.replace(/ý$/, 'é').replace(/í$/, 'í')}ho sněhu` : `sněhu${s ? ` (${s})` : ''}`; };
/** Skládáme ji z čísel v rámečku. Nápis opisujeme, jen když je v něm něco, čemu nerozumíme (vítr, výluka…). */
export function message(x: Page, s: Sign, now: number): string | null {
  const out: string[] = [], { date } = prague(now);
  if (!s.clear) out.push(`Na webu areálu stojí: „${shorten(x.sign, 140)?.replace(/[.\s]+$/, '')}“.`);
  if (x.snowCm) out.push(`Areál uvádí na sjezdovkách ${x.snowCm}\u00a0cm ${kind(x.snowType)}${x.freshCm ? ` a ${x.freshCm}\u00a0cm nového` : ''}.`);
  const next = s.nights?.days.filter((d) => d >= date) ?? [], until = s.until && s.until >= date ? den(s.until) : null;
  const night = s.nights && next.length ? `na ${next.map(den).join(', ').replace(/, ([^,]*)$/, ' a $1')} do ${cas(s.nights.to)}.` : null;
  if (until) out.push(`Provoz je vypsaný do ${until}${night ? `, večerní lyžování ${night}` : ''}`); else if (night) out.push(`Večerní lyžování je vypsané ${night}`);
  out.push(...(s.odd ?? [])); return out.join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const page = await attempt(cached('bublava:web', 5 * MIN, async () => parsePage(await getText(WEB)))), x = val(page), { date } = prague(now);
  const sign = x && readSign(x.sign, now), weeks = (sign?.clear ? x!.news : []).filter((n) => { const w = weekOf(n.title, now); return w && w.to >= date && (!sign!.until || w.to > sign!.until); }).slice(0, 2);
  // výpadek aktuality nevadí, platí pak jen nápis
  const plans = await Promise.all(weeks.map((n) => attempt(cached(`bublava:${n.url}`, 60 * MIN, async () => parseWeek(await getText(n.url), now))))), s = sign && extend(sign, new Map(plans.flatMap((y) => [...(val(y) ?? [])])), now), why = x && s && doubt(x, s, now), ok = x && !why ? x : null, error = err(page) ?? why ?? undefined;
  const live = <Q extends { open: boolean | null }>(a: Q[]): Q[] => (ok ? a : a.map((y) => ({ ...y, open: null })));
  // když řádek „Dnes“ v den večerního lyžování vypíše hodiny v kuse (9–20), denní konec řekne nápis; večer totiž nejezdí všechno
  const row = ok?.day ?? HOURS, day = ok && s?.nights && s.to && s.to < s.nights.to && row.to >= s.nights.to ? { from: row.from, to: s.to } : row;
  // Večer navazuje na denní provoz. Dny bere z nápisu, dnešek i z řádku „Večerní lyžování“, když v něm místo „zavřeno“ stojí hodiny.
  const after = ok && s?.nights && s.nights.to > day.to ? { from: day.to, to: s.nights.to } : null, days = [...new Set([...(ok?.night ? [date] : []), ...(after ? s!.nights!.days : [])])].sort();
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Ski Centrum Bublava-Stříbrná', url: `${WEB}#provoz`, ok: !error, fetchedAt: at(page), dataAt: x?.updatedAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: ok?.night ?? after, ...(days.length ? { eveningDays: days } : {}), message: ok && s ? message(ok, s, now) : null, summed: true,
      // co přesně pojede v dalších dnech ani konec sezony areál nezveřejňuje
      pistes: live(merge(CATALOG.pistes, x?.pistes ?? null)), lifts: live(merge(CATALOG.lifts, x?.lifts ?? null)), plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery jsou na úvodní stránce areálu, část běží přes holidayinfo.cz a část přes YouTube; svolení ukazovat snímky nemáme, proto jen odkazy. */
const yt = (name: string) => tube(WEB, new RegExp(`data-webcam-url="[^"]*/embed/([\\w-]{11})[^"]*"\\s+data-webcam-name="${name}"`));
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Ski Centrum Bublava', pageUrl: `${WEB}#webcamery`, snapshot: null, allowed: false, ...x });

export const bublava: Areal = {
  load,
  orp: '4104',   // Kraslice
  // Jen sníh v přírodě pro mapu. Nejbližší teploměr na horách je v Přebuzi, sedm kilometrů odtud a o sto metrů výš než horní stanice, proto pro teploty platí předpověď.
  stations: [
    { id: 'snih', name: 'Přebuz', elevation: 904, wsi: '0-203-0-11301106001', rainWsi: null },
    { id: 'snih', name: 'Jelení', elevation: 860, wsi: '0-203-0-11301156001', rainWsi: null },
  ],
  cameras: [cam('ski-bublava', 'SKI-Bublava', yt('SKI-Bublava')), cam('bublava-sitour', 'Bublava-Sitour', yt('Bublava-Sitour')), cam('nastupni', 'Nástupní stanice'), cam('vystupni', 'Výstupní stanice', yt('Výstupní stanice'))],
};
