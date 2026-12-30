/**
 * Skiareál Mladé Buky, lyžařská část Ski Buky (mladebuky.cz). Stránka si provoz a sníh načítá skriptem ze dvou veřejných adres, bez přihlášení a bez klíče; čteme tytéž.
 * `state` u sjezdovek a vleků platí jen pro tu chvíli: ráno před otevřením, mezi denním a večerním provozem i po zavření je všude CLOSED, i když se ten den jezdí.
 * Co platí pro celý den, je v `blocks` (denní a večerní provoz) a v `upcoming` (dalších čtrnáct dní). Význam slov je z kódu té stránky.
 */
import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { merge } from './spindl.ts';
import type { Areal, ResortData } from './typy.ts';

export const BUKY = 'https://mladebuky.cz', SKI = `${BUKY}/lyzarske-centrum-ski-buky/`, PROVOZ = 'https://api-access-control.breadlove.cz/operations?days=14', SNIH = 'https://weather.mladebuky.cz/snow/current';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, HOURS: Hours = { from: '09:00', to: '16:00' };

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null });
const l = (code: string, name: string, lengthM: number, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats: null, open: null, lit: false, ...x });
/** Jména, délky a barvy z dat areálu, čísla a písmena z jeho mapy (F je výtah bobové dráhy). Kapacitu neuvádí, počet míst na sedačce je z OpenStreetMap. Zeleně má jen dva výukové plácky, u nás dětské. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'Centrální', 'modra', 500, true), p('2', 'Slalomová', 'cervena', 600, true), p('3', 'Rozárka', 'modra', 400, true), p('4', 'Kidpark', 'detska', 50), p('5', 'School Buky plácek', 'detska', 40)],
  lifts: [l('A', 'Lanovka Buky', 550, { seats: 4, lit: true }), l('B', 'Vlek Buky', 555, { lit: true }), l('C', 'Vlek Rozárka', 400), l('D', 'Pás Buky', 50), l('E', 'School Buky Lift', 50)],
};
/** Id z dat areálu: sjezdovka zůstane na mapě na svém místě, i kdyby ji přejmenoval. */
const ID: Record<string, string> = {
  '1a5f7e88-3802-4cc8-983d-54181def804d': 'sjezdovka:1', '63c3fa71-11a4-42d0-9c61-0c9d41282d99': 'sjezdovka:2', '2003954a-fcc9-48c8-8d42-19e15c097aa3': 'sjezdovka:3', 'efe9cb66-a85c-4efe-a642-dc0339a81c93': 'sjezdovka:4', 'd8b8cd7e-411f-4adc-ae8f-df70817573c3': 'sjezdovka:5',
  '7a72b4ad-587a-44ad-9cc0-8a4cc2ceae15': 'vlek:a', '9df0a719-afbf-4e81-ae85-119ee148a461': 'vlek:b', 'f8a8f34b-93ce-4bf8-bb89-0cc5588213a8': 'vlek:c', '5c9ab772-95f4-4e49-aab7-2ca27612fb4c': 'vlek:d', 'f6d5af6e-38fe-4c83-9cb3-1d803aa1bb2d': 'vlek:e',
};
const BARVA: Record<string, Difficulty> = { GREEN: 'detska', BLUE: 'modra', RED: 'cervena', BLACK: 'cerna' };
/** LIMITED = jede omezeně, často až od nějaké hodiny. Slovo, které neznáme, je null, nikdy „zavřeno“. */
const STAV: Record<string, boolean> = { OPEN: true, LIMITED: true, CLOSED: false, OUT_OF_SEASON: false };
const state = (s: unknown): boolean | null => (typeof s === 'string' && Object.hasOwn(STAV, s) ? STAV[s]! : null);

/* ---------- provoz ---------- */
type Names = { lang: string; value: string }[] | null | undefined;
interface RawFacility { id: string; state: string; from: string | null; reason: Names }
interface RawBlock { kind: string; from: string; to: string; facilities?: RawFacility[] | null }
interface RawItem { id: string; name: Names; difficulty: string | null; lengthM: number | null; state: string; reason: Names }
interface RawPool { name: Names; state: string; reason: Names; note: Names; blocks: RawBlock[]; nextOpen: { date: string; from: string } | null; lifts: RawItem[]; runs: RawItem[]; upcoming: { date: string; scheduledState: string; blocks: RawBlock[] }[] }
const cs = (n: Names): string | null => (Array.isArray(n) ? text((n.find((x) => x.lang === 'cs' && x.value) ?? n.find((x) => x.value))?.value ?? '') || null : null);

/** from = u omezeného provozu hodina, od které jede */
interface Part { kind: 'den' | 'vecer'; from: number; to: number; ids: Map<string, { open: boolean; from: string | null }> }
/** parts null = provozu na ten den nerozumíme, takže ho do plánu nedáme */
interface Den { date: string; parts: Part[] | null }
export interface Page {
  generatedAt: number; date: string; notice: string | null;
  /** stav celého areálu v tu chvíli */
  open: boolean | null; season: boolean;
  /** důvod, proč areál stojí, a kdy má podle něj zase jet */
  outage: string | null; back: { date: string; from: string } | null;
  today: Den; days: Den[];
  /** open je stav v tu chvíli, ne za celý den */
  pistes: PisteInfo[]; lifts: LiftInfo[]; reasons: Map<string, string>; uuid: Map<string, string>;
}
const TIME = /^([01]\d|2[0-4]):[0-5]\d$/;
function parts(blocks: RawBlock[] | null | undefined, ids: Map<string, string>): Part[] | null {
  if (!Array.isArray(blocks)) return null; const out: Part[] = [];
  for (const b of blocks) {
    if (b.kind === 'CLOSED') continue;   // stránka areálu tyhle bloky vynechává taky
    const kind = { DAY: 'den', NIGHT: 'vecer' }[b.kind] as Part['kind'] | undefined; if (!kind || !TIME.test(b.from) || !TIME.test(b.to) || !Array.isArray(b.facilities)) return null;
    const on: Part['ids'] = new Map();
    for (const f of b.facilities) { const s = state(f.state), id = ids.get(f.id); if (s === null) return null; if (id) on.set(id, { open: s, from: f.from && TIME.test(f.from) ? f.from : null }); }
    out.push({ kind, from: toMinutes(b.from), to: toMinutes(b.to), ids: on });
  }
  return out.sort((a, b) => a.from - b.from);
}
export function parseProvoz(json: string): Page {
  const d = JSON.parse(json) as { date?: string; generatedAt?: string; notice?: { reason: Names; note: Names } | null; pools?: RawPool[] }, x = d.pools?.find((q) => cs(q.name) === 'Ski Buky'), generatedAt = Date.parse(d.generatedAt ?? '');
  if (!x || !Array.isArray(x.runs) || !Array.isArray(x.lifts) || !x.runs.length || !x.lifts.length) throw new Error('mladebuky.cz: v provozu chybí Ski Buky');
  if (!Number.isFinite(generatedAt) || !/^\d{4}-\d\d-\d\d$/.test(d.date ?? '')) throw new Error('mladebuky.cz: provoz nemá datum');
  const uuid = new Map<string, string>(), reasons = new Map<string, string>();
  const read = <T extends PisteInfo | LiftInfo>(kind: string, raw: RawItem[], known: T[], fresh: (r: RawItem, name: string, old: T | undefined) => Partial<T>): T[] => raw.map((r) => {
    const name = cs(r.name); if (!r.id || !name) throw new Error('mladebuky.cz: seznam sjezdovek a vleků vypadá jinak');
    const old = known.find((k) => k.id === ID[r.id]) ?? known.find((k) => k.name === name), id = old?.id ?? `${kind}:${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z\d]+/g, '-')}`, why = cs(r.reason); uuid.set(r.id, id); if (why) reasons.set(id, why);
    return { ...(old ?? { id, code: name[0]! }), name, lengthM: r.lengthM ?? old?.lengthM ?? null, ...fresh(r, name, old), open: state(r.state) } as T;
  });
  const pistes = read<PisteInfo>('sjezdovka', x.runs, CATALOG.pistes, (r, name, old) => {
    const difficulty = BARVA[r.difficulty ?? ''] ?? old?.difficulty; if (!difficulty) throw new Error(`mladebuky.cz: neznámá obtížnost „${r.difficulty}“ (${name})`);
    return { difficulty, snowCm: null, snowType: null };
  }), lifts = read<LiftInfo>('vlek', x.lifts, CATALOG.lifts, (_r, _name, old) => (old ? {} : { perHour: null, seats: null }));
  const today: Den = { date: d.date!, parts: x.state === 'OUT_OF_SEASON' ? [] : parts(x.blocks, uuid) };
  const days = (x.upcoming ?? []).filter((u) => /^\d{4}-\d\d-\d\d$/.test(u.date)).map((u): Den => ({ date: u.date, parts: u.scheduledState === 'OPEN' ? parts(u.blocks, uuid) : state(u.scheduledState) === false ? [] : null }));
  // osvětlení areál nikde nevypisuje, večer se ale jezdí jen pod světly
  const night = new Set([today, ...days].flatMap((q) => q.parts ?? []).filter((q) => q.kind === 'vecer').flatMap((q) => [...q.ids].filter(([, f]) => f.open).map(([id]) => id)));
  for (const i of [...pistes, ...lifts]) i.lit = !!i.lit || night.has(i.id);
  const say = (a: Names, b: Names) => [cs(a), cs(b)].filter(Boolean).join('. ').replace(/([.!?])\. /g, '$1 ') || null;
  return { generatedAt, date: d.date!, notice: d.notice ? say(d.notice.reason, d.notice.note) : null, open: state(x.state), season: x.state !== 'OUT_OF_SEASON', outage: cs(x.reason) && say(x.reason, x.note), back: x.nextOpen && TIME.test(x.nextOpen.from) ? { date: x.nextOpen.date, from: x.nextOpen.from } : null, today, days, pistes, lifts, reasons, uuid };
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, clock = (m: number) => hhmm(m).replace(/^0/, ''), short = (date: string) => `${Number(date.slice(8))}. ${Number(date.slice(5, 7))}.`;
const span = (a: Part[] | null | undefined, kind: Part['kind']): Hours | null => { const b = (a ?? []).filter((q) => q.kind === kind); return b.length ? { from: hhmm(Math.min(...b.map((q) => q.from))), to: hhmm(Math.max(...b.map((q) => q.to))) } : null; };
const ids = (a: Part[], kind: Part['kind']) => [...new Set(a.filter((q) => q.kind === kind).flatMap((q) => [...q.ids].filter(([, f]) => f.open).map(([id]) => id)))];
/** S důvodem výluky stojí celý areál; kdyby u něj zároveň hlásil OPEN, věříme tomu, že jede. */
const stopped = (x: Page) => !!x.outage && x.open !== true;
/** Areál stojí a píše, kdy zase pojede: co má začít dřív, nepojede, i když to v rozpisu zůstalo. since = minuta dne, ke které hlášení je; co začalo před ním, se jet mohlo. */
const cut = (x: Page, date: string, a: Part[] | null, since = -1) => a && a.filter((q) => !(stopped(x) && q.from > since && (x.back ? date < x.back.date || (date === x.back.date && q.from < toMinutes(x.back.from)) : since >= 0)));
/**
 * Dnešek. V provozní době platí stav, který areál hlásí právě teď; jindy je všechno CLOSED, a co se dnes jezdí nebo jezdilo, říká plán.
 * Rozhoduje čas, ke kterému data jsou, ne kolik je hodin: stav stažený v 8:58 nesmí v 9:01 tvrdit, že se nejezdí.
 */
export function dnes(x: Page, date: string): { plan: DayPlan | null; open: Map<string, boolean | null>; later: Map<string, string>; parts: Part[] | null } {
  const all = [...x.pistes, ...x.lifts], now = x.date === date, den = now ? x.today : x.days.find((d) => d.date === date), t = prague(x.generatedAt).minutes, later = new Map<string, string>();
  const a = cut(x, date, den?.parts ?? null, now ? t : -1), last = (a ?? []).filter((q) => q.kind === 'den').at(-1);
  // výluka hlášená až po konci denního provozu neříká, jestli začala ráno, nebo teď; když už dnes nic nepojede, o dnešku raději nic netvrdíme
  if (now && stopped(x) && last && t >= last.to && !a!.some((q) => q.from > t)) return { parts: a, later, plan: null, open: new Map(all.map((i) => [i.id, null])) };
  // pár minut po otevření nemusí být stav ještě přepnutý; stránka areálu v tu chvíli taky píše „Otevíráme v 9:00“
  const running = (kind: Part['kind']) => now && !!a?.some((q) => q.kind === kind && t >= q.from && t < q.to && (x.open || stopped(x) || t >= q.from + 10));
  const day = new Set(a && ids(a, 'den')), live = running('den'), open = new Map<string, boolean | null>();
  for (const q of a ?? []) if (q.kind === 'den') for (const [id, f] of q.ids) if (f.open && f.from && toMinutes(f.from) > q.from) later.set(id, f.from);
  // rozpisu na dnešek nerozumíme (a = null): dokud areál běží, platí aspoň stav z té chvíle
  for (const i of all) open.set(i.id, now && !x.season ? false : live ? (later.has(i.id) && t < toMinutes(later.get(i.id)!) && !stopped(x) ? true : i.open) : a ? day.has(i.id) : now && x.open ? i.open : null);
  const evening = !a ? [] : running('vecer') ? all.filter((i) => i.open ?? ids(a, 'vecer').includes(i.id)).map((i) => i.id) : ids(a, 'vecer');
  return { parts: a, open, later, plan: a && { date, day: all.filter((i) => open.get(i.id) ?? day.has(i.id)).map((i) => i.id), evening } };
}

/* ---------- sníh ---------- */
export interface Snow { id: string; cm: number; at: number }
/** Měří se jednou za pár dní; median je střed naměřených výšek na celé sjezdovce. Kde číslo chybí (oba výukové plácky), nic nevypisujeme. */
export function parseSnih(json: string): Snow[] {
  const d = JSON.parse(json) as { slopes?: { id: string; depthCm: { median?: unknown } | null; measuredAt: string | null }[] }; if (!Array.isArray(d.slopes)) throw new Error('mladebuky.cz: sníh má jiný tvar');
  return d.slopes.flatMap((s) => { const cm = s.depthCm?.median, t = Date.parse(s.measuredAt ?? ''); return typeof cm === 'number' && cm >= 0 && cm < 1000 && Number.isFinite(t) ? [{ id: s.id, cm: Math.round(cm), at: t }] : []; });
}
const WEEK = 7 * DAY, and = (a: string[]) => a.join(', ').replace(/, ([^,]*)$/, ' a $1');
/** starší než týden neukazuje ani web areálu */
export const fresh = (s: Snow, now: number) => now - s.at <= WEEK && s.at - now < HOUR;
export function snowNote(snow: Snow[], x: Page, now: number): string | null {
  const name = (s: Snow) => x.pistes.find((i) => i.id === x.uuid.get(s.id))?.name, mine = snow.filter(name), ok = mine.filter((s) => fresh(s, now)), old = mine.filter((s) => !fresh(s, now) && s.at < now), days = (a: Snow[]) => and([...new Set(a.map((s) => prague(s.at).date))].sort().map(short));
  return [ok.length && `Výšku sněhu na sjezdovkách areál měřil ${days(ok)}, u každé je střední hodnota.`, old.length && `${old.length === 1 ? `U sjezdovky ${name(old[0]!)}` : `U sjezdovek ${and(old.map((s) => name(s)!))}`} je poslední měření z ${days(old)}, starší než týden neukazujeme.`].filter(Boolean).join(' ') || null;
}

/** Zprávu dne areál většinou nepíše, skládáme ji z toho, co se na mapu nevejde: proč se nejede, jiná provozní doba v dalších dnech, stáří sněhu. */
export function message(x: Page, snow: Snow[], hours: Hours, now: number): string | null {
  const { date } = prague(now), out: string[] = [], quote = (s: string, max: number) => (shorten(s, max) ?? '').replace(/["„“”]/g, ''), today = x.date === date;
  if (today && x.outage) out.push(`Areál hlásí: „${quote(x.outage, 160)}“${x.back && stopped(x) ? `, znovu má jet ${x.back.date === date ? 'dnes' : short(x.back.date)} od ${clock(toMinutes(x.back.from))}` : ''}.`);
  if (today && x.notice) { const q = quote(x.notice, 200); out.push(`Na webu stojí: „${q}“${/[.!?]$/.test(q) ? '' : '.'}`); }
  if (today && !x.outage) for (const i of [...x.pistes, ...x.lifts].filter((q) => q.open !== true && x.reasons.has(q.id)).slice(0, 3)) out.push(`${i.name}: ${quote(x.reasons.get(i.id)!, 80).replace(/\.$/, '')}.`);
  const other = x.days.filter((d) => d.date > date && Date.parse(d.date) - Date.parse(date) <= WEEK).flatMap((d) => { const h = span(d.parts, 'den'); return h && (h.from !== hours.from || h.to !== hours.to) ? [`${short(d.date)} se jezdí ${clock(toMinutes(h.from))}–${clock(toMinutes(h.to))}.`] : []; });
  out.push(...other.slice(0, 2)); const s = snowNote(snow, x, now); if (s) out.push(s);
  return out.join(' ') || null;
}

/* ---------- načtení ---------- */
/** Po třech hodinách bez nových dat stav neukazujeme, plán ještě den ano: ten areál vypsal dopředu. */
const STATE_AGE = 3 * HOUR, PLAN_AGE = DAY;
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [ops, sn] = await Promise.all([attempt(cached('mlade-buky:provoz', 5 * MIN, async () => parseProvoz(await getText(PROVOZ)))), attempt(cached('mlade-buky:snih', 30 * MIN, async () => parseSnih(await getText(SNIH))))]);
  const raw = val(ops), age = raw ? now - raw.generatedAt : 0, x = raw && age <= PLAN_AGE ? raw : null, old = !!raw && age > STATE_AGE, d = x && dnes(x, date), snow = val(sn) ?? [];
  const error = err(ops) ?? (old ? `poslední data o provozu jsou z ${short(prague(raw.generatedAt).date)} ${prague(raw.generatedAt).hhmm}` : undefined);
  const hoursDay = span(d?.parts, 'den') ?? x?.days.map((q) => span(q.parts, 'den')).find(Boolean) ?? HOURS, hoursEvening = span(d?.parts, 'vecer') ?? x?.days.map((q) => span(q.parts, 'vecer')).find(Boolean) ?? null;
  const live = <T extends PisteInfo | LiftInfo>(a: T[]): T[] => a.map((i) => { const from = d?.later.get(i.id); return { ...i, open: old || !d ? null : d.open.get(i.id) ?? null, ...(from ? { hours: { day: { from, to: hoursDay.to }, evening: d!.plan?.evening.includes(i.id) ? hoursEvening : null } } : {}) }; });
  const depth = new Map(snow.filter((s) => fresh(s, now)).map((s) => [x?.uuid.get(s.id), s.cm] as const));
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Mladé Buky', url: SKI, ok: !error, fetchedAt: at(ops), dataAt: raw?.generatedAt ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay, hoursEvening, message: x && !old ? message(x, snow, hoursDay, now) : null, summed: true,
      pistes: merge(CATALOG.pistes, x && live(x.pistes)).map((i) => ({ ...i, snowCm: depth.get(i.id) ?? null })), lifts: merge(CATALOG.lifts, x && live(x.lifts)),
      // co jede který den a večer, vypisuje areál na čtrnáct dní; den, kterému nerozumíme, v plánu chybí. Konec sezony neuvádí
      plan: [...(d?.plan ? [d.plan] : []), ...(x?.days ?? []).flatMap((q) => { const a = q.date > date ? cut(x!, q.date, q.parts) : null; return a ? [{ date: q.date, day: ids(a, 'den'), evening: ids(a, 'vecer') }] : []; })], seasonEnd: null,
    },
    sources,
  };
}

export const mladeBuky: Areal = {
  load,
  orp: '5214',   // Trutnov
  stations: [
    // necelých 6 km jihovýchodně ve stejném údolí Úpy a o 41 m níž než dolní stanice; sníh neměří. Vlastní teploměry areálu ukazují skoro totéž, jen u nich nepíše, kde stojí
    { id: 'dole', name: 'Trutnov', elevation: 437, wsi: '0-203-0-11645', rainWsi: '0-203-0-11645' },
    // sníh v přírodě pro mapu, 8 km severovýchodně a výš než celý areál
    { id: 'snih', name: 'Žacléř', elevation: 644, wsi: '0-203-0-10102027001', rainWsi: null },
  ],
  // jediná kamera, u které web areálu píše, co ukazuje; svolení ukazovat snímky nemáme, proto jen odkaz
  cameras: [{ id: 'nahore', name: 'Sjezdovka od horní stanice', place: 'Ski Buky', pageUrl: `${BUKY}/webkamery/`, snapshot: null, allowed: false }],
};
