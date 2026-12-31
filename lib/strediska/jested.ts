/** Skiareál Ještěd. Tabulky sjezdovek a lanovek má ze stejného systému jako Špindlerův Mlýn (tady laravel.skijested.cz), navíc píše plán provozu na pár dní dopředu. */
import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { merge, parseUpdated, type Table } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const JESTED = 'https://www.skijested.cz', API = 'https://laravel.skijested.cz/api/jested';
const MIN = 60_000, DAY = 1440 * MIN;
/** čas pod tabulkami se obnovuje zhruba po půlhodině; starší než tři dny znamená, že export areálu stojí */
const STALE = 3 * DAY;

// F10 je podle areálu jen pro tréninky a závody
const JES = 'Skalka a Černý vrch', PLA = 'Pláně', F10 = 'F10, jen tréninky a závody', BUC = 'Bucharka', FUN = 'FunPark';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area });
/** Známý seznam z tabulek areálu; stav doplňuje živá tabulka. Oblast a počet míst (OpenStreetMap) v tabulkách nejsou. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(JES, '1', 'Nová Skalka', 'cervena', 1580, true), p(JES, '1a', 'Stará Skalka', 'cervena', 1100), p(JES, '2', 'Liberecká', 'cervena', 1450), p(JES, '2a', 'Traverz', 'cervena', 390),
    p(JES, '3', 'Slalomák', 'cerna', 580), p(JES, '4', 'Pod lany', 'cervena', 1310), p(JES, '6', 'Beranova cesta', 'modra', 690),
    p(PLA, '8', 'Nové Pláně', 'modra', 700), p(PLA, '9', 'Nové Pláně', 'modra', 740), p(PLA, '10', 'Višňovka', 'modra', 980), p(PLA, '11', 'Staré Pláně', 'modra', 300),
    p(F10, '5', 'F 10', 'cervena', 360), p(BUC, '7', 'Bucharka', 'modra', 170), p(FUN, '12', 'Kooperativa FunPark', 'modra', 170),
  ],
  lifts: [
    { ...l(JES, 'A', 'Skalka', 1472, 2401, 4), lit: true }, l(JES, 'B', 'Černý vrch', 808, 2007, 4),
    l(PLA, 'E', 'Pláně', 618, 1188, 2), l(PLA, 'F', 'Přibližovák', 451, 1200), l(PLA, 'G', 'Staré Pláně', 294, 1200),
    l(F10, 'C', 'F10 Pod lany', 383, 1156), l(BUC, 'D', 'Bucharka', 169, 655),
    l(FUN, 'H', 'Dětský pás 1', 42, 800), l(FUN, 'I', 'Dětský pás 2', 30, 800), l(FUN, 'J', 'Dětský vlek', 80, 432),
  ],
};
/** večer se jezdí jen na Nové Skalce (stránka Večerní lyžování) */
const EVENING = ['sjezdovka:1', 'vlek:a'];

/* ---------- tabulky ---------- */
/** Stav, barva i druh jsou v tabulce obrázky. Neznámý obrázek musí spadnout, nesmí tiše znamenat „zavřeno“. */
const STAV_TRATI: Record<string, boolean> = { 'prev1.png': true, 'prev2.png': false }, STAV_LANOVKY: Record<string, boolean> = { 'prev1.png': true, 'prev3.png': false };
const BARVA: Record<string, Difficulty> = { 'xobtiaz1.png': 'modra', 'xobtiaz2.png': 'cervena', 'xobtiaz3.png': 'cerna' };
const DRUH: Record<string, string> = { 'vl1.png': 'vlek', 'vl2.png': 'lanovka', 'vl6.png': 'pás' };
function icon<T>(cell: string, map: Record<string, T>, what: string): T {
  const f = cell.match(/<img[^>]*src="[^"]*?([^"/?]+)(?:\?[^"]*)?"/)?.[1] ?? '';
  if (!Object.hasOwn(map, f)) throw new Error(`skijested.cz: neznámá ikona „${f || 'žádná'}“ (${what})`);
  return map[f];
}
/** ikona stavu a její popisek si nesmí odporovat */
function state(cell: string, map: Record<string, boolean>, what: string): boolean {
  const open = icon(cell, map, what), title = cell.match(/title="([^"]*)"/)?.[1];
  if (title !== (open ? 'V provozu' : 'Mimo provoz')) throw new Error(`skijested.cz: ikona stavu a popisek „${title ?? ''}“ nesouhlasí (${what})`);
  return open;
}
const num = (cell: string): number | null => { const t = text(cell); return /^\d+$/.test(t) ? Number(t) : null; };
function rows(html: string, cols: number, min: number, what: string): string[][] {
  const r = [...html.matchAll(/<tr id="item_\d+">([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]));
  if (r.length < min) throw new Error(`skijested.cz: v tabulce je jen ${r.length} ${what}`);
  if (r.some((c) => c.length !== cols)) throw new Error(`skijested.cz: tabulka ${what} má jiné sloupce`);
  return r;
}
function updated(html: string, what: string): number {
  const t = parseUpdated(html); if (t === null) throw new Error(`skijested.cz: tabulka ${what} nemá čas aktualizace`);
  return t;
}
/** Sníh na trati je v cm. Druh sněhu tabulka neuvádí, jen podmínky (velmi dobré až nevhodné), proto je snowType null. */
export function parsePistes(html: string): Table<PisteInfo> {
  const items = rows(html, 11, 8, 'sjezdovek').map((c): PisteInfo => {
    const code = text(c[2]).toLowerCase(), known = CATALOG.pistes.find((x) => x.code === code), what = `sjezdovka ${code}`;
    // měsíček ve sloupci za názvem = večerní lyžování
    return { id: `sjezdovka:${code}`, code, name: text(c[3]), difficulty: icon(c[1], BARVA, what), lengthM: num(c[7]), lit: /noc1\.png/.test(c[4]) || (known?.lit ?? false), open: state(c[0], STAV_TRATI, what), snowCm: num(c[6]), snowType: null, ...(known ? { area: known.area } : {}) };
  });
  return { items, updatedAt: updated(html, 'sjezdovek') };
}
export function parseLifts(html: string): Table<LiftInfo> {
  const items = rows(html, 9, 6, 'lanovek').map((c): LiftInfo => {
    const code = text(c[2]).toUpperCase(), known = CATALOG.lifts.find((x) => x.code === code), what = `lanovka ${code}`;
    icon(c[1], DRUH, what);
    return { id: `vlek:${code.toLowerCase()}`, code, name: text(c[3]), lengthM: num(c[4]), perHour: num(c[8]), seats: known?.seats ?? null, open: state(c[0], STAV_LANOVKY, what), ...(known ? { area: known.area, ...(known.lit && { lit: true }) } : {}) };
  });
  return { items, updatedAt: updated(html, 'lanovek') };
}

/* ---------- plán provozu ---------- */
const hhmm = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`, T = String.raw`(\d{1,2})[:.](\d\d)`;
const span = (s: string): Hours | null => { const m = s.match(new RegExp(String.raw`${T}\s*(?:[–-]|do)\s*${T}`)); return m && { from: hhmm(m[1], m[2]), to: hhmm(m[3], m[4]) }; };
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** „F 10“ i „F10“ */
const tight = (s: string) => plain(s).replace(/ /g, '');
const DNY = ['nedele', 'pondeli', 'utery', 'streda', 'ctvrtek', 'patek', 'sobota'];
/** den plánu; from je null, když areál píše jen „denní provoz do 16:00“ */
export interface PlanDay extends DayPlan { from: string | null; to: string; night: Hours | null }

/** „neděle 27. 12.“ → datum; rok v nadpisu není, bereme nejbližší. Když nesedí den v týdnu, je to překlep a dni nevěříme. */
function dateOf(head: string, now: number): string | null {
  const m = plain(head).match(/^([a-z]+) (\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?:?$/); if (!m) return null;
  const y = Number(prague(now).date.slice(0, 4)), all = (m[4] ? [Number(m[4])] : [y - 1, y, y + 1]).map((x) => Date.UTC(x, Number(m[3]) - 1, Number(m[2]), 12));
  const t = all.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
  return DNY[new Date(t).getUTCDay()] === m[1] ? new Date(t).toISOString().slice(0, 10) : null;
}
/** „lanovka Skalka a sjezdovka Nová Skalka“, „č. 12 Kooperativa FunPark (8:30–16:00)“, „dětský pás 1“ → id; null = nerozumíme */
function idsOf(item: string): string[] | null {
  const out: string[] = []; let kind = '';
  for (const part of plain(item).replace(/\([^)]*\)/g, '').replace(/[.,;:]+$/, '').split(/,| a | \+ /).map((x) => x.trim()).filter(Boolean)) {
    const no = part.match(/^(?:sjezdovk\S* |trat\S* )?c\. ?(\d{1,2}[a-z]?)\b/), word = part.match(/\b(lanovk\S*|ld|lv|vlek\S*|sjezdovk\S*|trat\S*)\b/)?.[1];
    if (no) kind = 'sjezdovk'; else if (word) kind = word;
    const name = part.replace(no?.[0] ?? '', '').replace(/\b(lanovk\S*|ld|lv|sjezdovk\S*|trat\S*)\b/, '').trim(), piste = /^(sjezdovk|trat)/.test(kind);
    if (no) {
      const x = CATALOG.pistes.find((k) => k.code === no[1]); if (!x || (name && !tight(x.name).includes(tight(name)))) return null;
      out.push(x.id); continue;
    }
    const same = (k: { name: string }) => tight(k.name) === tight(name) || (!piste && tight(k.name) === tight(name.replace(/^vlek\S* /, '')));
    const hit = piste ? CATALOG.pistes.filter(same) : /^detsk/.test(name) || kind ? CATALOG.lifts.filter(same) : [];
    if (hit.length !== 1) return null;
    out.push(hit[0].id);
  }
  return out;
}
const NAMES = [...CATALOG.pistes, ...CATALOG.lifts].map((x) => tight(x.name));
/** mluví odrážka o lanovce nebo trati? */
const rides = (item: string) => /lanovk|vlek|sjezdovk|\btrat|\bl[dv]\b|\bpas\b|\bc\. ?\d/.test(item) || NAMES.some((x) => tight(item).includes(x));
const VYHRADA = /mimo provoz|zavren|uzavren|nejed|nebude|nejsou|zrus|pouze|\bjen\b|krome|omezen/;
function dayOf(date: string, items: string[]): PlanDay | null {
  let to: string | null = null, from: string | null = null, night: Hours | null = null, dark = false; const day: string[] = [];
  for (const raw of items) {
    const item = plain(raw);
    if (VYHRADA.test(item) && (rides(item) || /provoz|lyzovan/.test(item))) return null;   // výjimky slovy číst neumíme
    if (/denni provoz/.test(item)) {
      const s = span(item), end = item.match(new RegExp(String.raw`do ${T}`)); if (!s && !end) return null;
      from = s?.from ?? null; to = s?.to ?? hhmm(end![1], end![2]);
    } else if (/vecerni lyzovani/.test(item)) { dark = true; night = span(item); }
    else if (rides(item)) {
      // „Freshtrack od 7:30 – lanovka Skalka…“ je ranní lyžování na rezervaci, stejná lanovka pak jede celý den
      const ids = idsOf(raw.replace(/^\s*fresh\s*track[^–-]*[–-]\s*/i, '')); if (!ids) return null;
      day.push(...ids);
    }
  }
  return to && day.some((x) => x.startsWith('vlek:')) ? { date, day: [...new Set(day)], evening: dark ? EVENING : [], from, to, night } : null;
}
/**
 * Plán z aktualit: nadpis dne a pod ním odrážky. Den, kterému celému nerozumíme, vynecháme: radši žádný plán než špatný.
 * Zpráva je jen volný text před prvním dnem (vítr, uzavírka…), pod plánem bývají pozvánky a reklama.
 */
export function parseNews(html: string, now: number): { hours: Hours | null; plan: PlanDay[]; message: string | null } {
  const box = html.match(/<h\d[^>]*>\s*Plán provozu\s*<\/h\d>[\s\S]*?<div class="ce-bodytext">([\s\S]*?)<\/div>/i)?.[1];
  const g = text(html).match(new RegExp(String.raw`v provozu od\s+${T}\s+do\s+${T}`, 'i')), hours = g && { from: hhmm(g[1], g[2]), to: hhmm(g[3], g[4]) };
  if (box === undefined && !hours) throw new Error('skijested.cz: v aktualitách chybí plán i provozní doba');
  const plan: PlanDay[] = [], free: string[] = []; let head: string | null = null, seen = false;
  for (const m of (box ?? '').matchAll(/<(p|h\d|ul)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    if (m[1] === 'ul') {
      const date = head && dateOf(head, now), day = date && dayOf(date, [...m[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((x) => text(x[1])));
      if (day && !plan.some((x) => x.date === day.date)) plan.push(day);
      head = null; continue;
    }
    const t = text(m[2]).replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim(); if (!t) continue;
    head = t; if (DNY.some((d) => plain(t).startsWith(`${d} `))) seen = true; else if (!seen) free.push(/[.!?]$/.test(t) ? t : `${t}.`);
  }
  return { hours, plan, message: seen ? shorten(free.join(' ')) : null };
}
/** Rámeček „Aktuality“ nad plánem. Bývá na jeden den a ten má na prvním řádku; bez data platí, dokud na webu visí. */
export interface Alert { date: string | null; lines: string[] }
export function parseAlert(html: string): Alert {
  const box = html.match(/<div class="alert alert_\w+">[\s\S]*?<span class="alert_header">[\s\S]*?<\/span>([\s\S]*?)<\/div>/)?.[1] ?? '', all = [...box.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => text(m[2]!)).filter(Boolean);
  const d = all[0]?.match(/^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})$/); return { date: d ? `${d[3]}-${d[2]!.padStart(2, '0')}-${d[1]!.padStart(2, '0')}` : null, lines: d ? all.slice(1) : all };
}
/** Co rámeček říká o dnešním večeru: „prodloužené do 22:00“ mění konec, zrušený večer je null, undefined = nic, čemu bychom rozuměli. */
export function alertEvening(lines: string[], usual: Hours | null): Hours | null | undefined {
  const s = lines.map(plain).find((x) => /vecerni lyzovani/.test(x)); if (!s) return undefined;
  if (/zrus|nebude|nekona|neprobeh|mimo provoz|nejed/.test(s)) return null;
  const h = span(s), end = s.match(new RegExp(String.raw`(?:prodlouzen\S*|zkracen\S*|az) (?:\S+ )?do ${T}`)); if (h) return h;
  return end && usual ? { from: usual.from, to: hhmm(end[1], end[2]) } : undefined;
}
/** Večerní lyžování mimo plán: hodiny, období, kdy je denně, a dny v týdnu mimo něj */
export function parseEvening(html: string): { hours: Hours; from: string; to: string; days: number[] } {
  const t = plain(text(html)), h = t.match(new RegExp(String.raw`vecerni lyzovani probiha v case ${T} ?[–-] ?${T}`)), D = String.raw`(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})`;
  const r = t.match(new RegExp(String.raw`od ${D} do ${D} je planovane vecerni lyzovani denne`)), w = t.match(/vedlejsi sezona: ((?:[a-z]+(?:, | a ))*[a-z]+)/);
  if (!h || !r || !w) throw new Error('skijested.cz: stránka o večerním lyžování vypadá jinak');
  const iso = (d: string, m: string, y: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return { hours: { from: hhmm(h[1], h[2]), to: hhmm(h[3], h[4]) }, from: iso(r[1], r[2], r[3]), to: iso(r[4], r[5], r[6]), days: DNY.flatMap((d, i) => (new RegExp(`\\b${d}\\b`).test(w[1]) ? [i] : [])) };
}
export const eveningOn = (e: ReturnType<typeof parseEvening>, date: string): Hours | null => ((date >= e.from && date <= e.to) || e.days.includes(new Date(`${date}T12:00:00Z`).getUTCDay()) ? e.hours : null);

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const [pistes, lifts, news, evening] = await Promise.all([
    attempt(cached('jested:sjezdovky', 5 * MIN, async () => parsePistes(await getText(`${API}/snehove-zjazdovky?lang=cs`)))),
    attempt(cached('jested:lanovky', 5 * MIN, async () => parseLifts(await getText(`${API}/lanovky?lang=cs`)))),
    attempt(cached('jested:aktuality', 30 * MIN, async () => { const html = await getText(`${JESTED}/resort/aktuality`), alert = parseAlert(html); try { return { ...parseNews(html, now), alert }; } catch (e) { if (!alert.lines.length) throw e; return { hours: null, plan: [], message: null, alert }; } })),
    attempt(cached('jested:vecer', 60 * MIN, async () => parseEvening(await getText(`${JESTED}/zazij-jested-jinak/vecerni-lyzovani`)))),
  ]);
  const today = prague(now).date, times = [val(pistes)?.updatedAt, val(lifts)?.updatedAt].filter((x): x is number => x != null);
  const dataAt = times.length ? Math.min(...times) : null, stale = dataAt !== null && now - dataAt > STALE;
  const known = <T extends { open: boolean | null }>(a: T[]): T[] => (stale ? a.map((x) => ({ ...x, open: null })) : a);
  const error = [err(pistes), err(lifts), stale && `skijested.cz neaktualizoval stav sjezdovek od ${prague(dataAt!).date}`].filter(Boolean).join('; ');
  const fetched = [at(pistes), at(lifts)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Ještěd', url: `${JESTED}/resort/aktuality`, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt, ...(error ? { error } : {}) }];
  const n = val(news), e = val(evening), usual = n?.hours ?? { from: '08:30', to: '16:00' }, plan = (n?.plan ?? []).filter((x) => x.date >= today), t = plan.find((x) => x.date === today);
  // rámeček s jiným datem už (nebo ještě) neplatí
  const alert = n && (n.alert.date === null || n.alert.date === today) ? n.alert.lines : [], first = plan.find((x) => x.night)?.night;
  // hodiny večera: dnešní z plánu, jinak z nejbližšího dne plánu, bez plánu ze stránky o večerním lyžování
  // bez plánu dáme webu i dny, na které stránka večery vypisuje, ať je pak nehádá podle dneška
  const nights = e && !plan.length ? Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10)).filter((d) => eveningOn(e, d)) : null;
  const night = t?.night ?? first ?? ((e && (plan.some((x) => x.evening.length) || nights?.length ? e.hours : null)) || null), said = n?.alert.date === today ? alertEvening(alert, night) : undefined;
  const tonight = said ?? night, other = plan.find((x) => x.date > today && x.night)?.night ?? e?.hours ?? night, differs = tonight && other && (tonight.from !== other.from || tonight.to !== other.to);
  return {
    resort: {
      hoursDay: t ? { from: t.from ?? usual.from, to: t.to } : usual,
      hoursEvening: tonight, ...(differs && { eveningUsual: other }), ...(nights && { eveningDays: nights }), ...(said === null && { eveningOff: [today] }), message: shorten([...alert, n?.message ?? ''].filter(Boolean).map((x) => (/[.!?…]$/.test(x) ? x : `${x}.`)).join(' ')) || null,
      pistes: known(merge(CATALOG.pistes, val(pistes)?.items ?? null)), lifts: known(merge(CATALOG.lifts, val(lifts)?.items ?? null)),
      plan: plan.map(({ date, day, evening: ev }) => ({ date, day, evening: said === null && date === today ? [] : ev })), seasonEnd: null,
    },
    sources,
  };
}

/** Areál má jen krátká videa přes holidayinfo.cz, volný snímek JPEG ne; svolení zatím nemáme, takže jen odkaz. */
const cam = (id: string, name: string): CameraDef => ({ id, name, place: 'Skiareál Ještěd', pageUrl: `${JESTED}/skiareal/areal/webkamery/${id}`, snapshot: null, allowed: false });

export const jested: Areal = {
  load,
  // Na Ještědu ani jinde na hřebeni stanice ČHMÚ s otevřenými daty není, výš proto platí předpověď. Liberec sníh neměří.
  orp: '5105',   // Liberec
  stations: [{ id: 'dole', name: 'Liberec', elevation: 398, wsi: '0-20000-0-11603', rainWsi: '0-20000-0-11603' }],
  cameras: [cam('skalka-horni-stanice', 'Skalka, horní stanice'), cam('skalka-dolni-stanice', 'Skalka, dolní stanice'), cam('jested-f10-dolni-stanice', 'F10, dolní stanice'), cam('plane', 'Pláně')],
};
