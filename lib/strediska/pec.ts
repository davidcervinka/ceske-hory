/**
 * SkiResort Černá hora – Pec: Černá hora, Pec, Velká Úpa, Černý Důl a Svoboda nad Úpou. Provozovatel má veřejné datové API (data.skiresort.cz), takže nic nerozebíráme ze stránek.
 * Podmínky API: uvádět „SkiResort ČERNÁ HORA – PEC (MEGA PLUS s.r.o.), data.skiresort.cz“ a „Zdroj dat: www.holidayinfo.cz, (c) Sitour CZ“ a nikdy nezveřejnit adresu snímku z kamery.
 * Malá Úpa má v API taky záznamy, je to ale samostatný areál 10 km odsud a do počtů SkiResortu nepatří.
 */
import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const PEC = 'https://www.skiresort.cz', API = 'https://data.skiresort.cz/api/v2';
const MIN = 60_000, HOUR = 60 * MIN;
/** Stav v API se přepočítává nejmíň jednou za půl hodiny a platnost je přesně těch třicet minut. Odpověď ale leží pár minut v naší mezipaměti, bez rezervy by se dvakrát za hodinu všechno na chvíli přepnulo na „bez dat“. */
const GRACE = 30 * MIN;
/** platnost + rezerva: po hodině bez nového výpočtu už o dnešku nic nevíme */
const STALE = 30 * MIN + GRACE;

/* ---------- známý seznam ---------- */
const CH = 'Černá hora', PCP = 'Pec pod Sněžkou', UPA = 'Velká Úpa', DUL = 'Černý Důl', SVO = 'Svoboda nad Úpou';
const AREA: Record<string, string> = { 'area:cerna-hora': CH, 'area:pec': PCP, 'area:velka-upa': UPA, 'area:cerny-dul': DUL, 'area:svoboda': SVO };
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null = null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area, ...(lit && { lit }) });
/** Kódy, názvy, délky a kapacity z API z 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. Dvojí obtížnost (4a, 1c, 9c) píšeme tou těžší. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(CH, '1a1', 'Ford Černohorská', 'cervena', 1600), p(CH, '1a2', 'Ford Černohorská', 'cervena', 1400), p(CH, '2a', 'Protěž', 'cervena', 1800, true), p(CH, '3a', 'Anděl', 'cervena', 1100), p(CH, '4a', 'Pod kabinou', 'cerna', 2600),
    p(CH, '5a', 'Hofmanky', 'cervena', 1400), p(CH, '6a', 'Zalomená', 'cervena', 1100), p(CH, '7a', 'Sport 1', 'modra', 250), p(CH, '8a', 'Sport 2', 'modra', 200), p(CH, '9a', 'Sport 3', 'modra', 250),
    p(CH, '10a', 'Formánek 1+2', 'modra', 300), p(CH, '11a', 'Formánek 3', 'modra', 250), p(CH, '12a', 'Idyla', 'modra', 450), p(CH, '13a', 'Košťálka', 'modra', 600, true), p(CH, '14a', 'Spojka', 'modra', 300),
    p(CH, '15a', 'Přejezdová', 'modra', 500), p(CH, '16a', 'Freeride', 'cervena', 900), p(CH, '17a', 'SkiTour', 'modra', 2500),
    p(PCP, '1b', 'Javor 1', 'cervena', 1300, true), p(PCP, '2b', 'Javor 2', 'cervena', 1200, true), p(PCP, '3b', 'Javor 3', 'cervena', 800), p(PCP, '4b', 'Javor – Funpark', 'cervena', 300, true), p(PCP, '5b', 'Lyžařská', 'modra', 750),
    p(PCP, '6b', 'Smrk', 'modra', 900), p(PCP, '7b', 'Hnědý vrch', 'cervena', 1500), p(PCP, '8b', 'Hnědý vrch', 'cerna', 500), p(PCP, '9b', 'U potoka', 'modra', 650), p(PCP, '10b', 'Zahrádky', 'cervena', 1100),
    p(PCP, '11b', 'Plynovod', 'modra', 700), p(PCP, '12b', 'Klondike 1', 'modra', 400), p(PCP, '13b', 'Klondike 2', 'modra', 400), p(PCP, '14b', 'U lesa', 'modra', 400, true), p(PCP, '15b', 'Mulda', 'cervena', 650),
    p(PCP, '16b', 'Eso', 'cervena', 350), p(PCP, '17b', 'Funline', 'modra', 450), p(PCP, '18b', 'Javořák', 'modra', 600), p(PCP, '20b', 'Slovan', 'modra', 600), p(PCP, '21b', 'Zahrádky – Ski Cross', 'cervena', 600),
    p(UPA, '1d', 'Portášky', 'cervena', 1600), p(UPA, '2d', 'Modřín', 'modra', 550, true), p(UPA, '3d', 'Sagasserovy boudy', 'modra', 250),
    p(DUL, '1c', 'Ford Špičák', 'cervena', 1050), p(DUL, '2c', 'Špičák 2', 'cervena', 1050), p(DUL, '3c', 'U lomu 1', 'cervena', 1200), p(DUL, '4c', 'U lomu 2', 'cervena', 1200), p(DUL, '5c', 'Bönischovy Boudy', 'modra', 600),
    p(DUL, '6c', 'Holandská', 'modra', 1400), p(DUL, '7c', 'Veronika', 'modra', 170), p(DUL, '8c', 'LIVE park', 'modra', 130), p(DUL, '9c', 'Vyhlídková', 'cervena', 850), p(DUL, '10c', 'Spojka', 'modra', 100),
    p(DUL, '11c', 'Propojovací cesta', 'modra', 200), p(DUL, '12c', 'Funline', 'modra', 550),
    p(SVO, '1e', 'Duncan 1', 'modra', 350), p(SVO, '2e', 'Duncan 2', 'modra', 350), p(SVO, '3e', 'U lesa', 'modra', 350),
  ],
  lifts: [
    l(CH, 'A1', 'Černohorský Express', 2300, 1875, 8), l(CH, 'A2', 'Protěž', 1300, 1800, 4, true), l(CH, 'A3', 'Anděl', 1400, 1000), l(CH, 'A4', 'Hofmanky Express', 1200, 2400, 6), l(CH, 'A5', 'Sport 1', 250, 800),
    l(CH, 'A6', 'Sport 2', 200, 500), l(CH, 'A7', 'Formánek 1', 300, 700), l(CH, 'A8', 'Formánek 2 – pojízdný pás', 125, 900), l(CH, 'A9', 'Formánek 3', 250, 500), l(CH, 'A10', 'Idyla', 400, 800),
    l(CH, 'A11', 'Košťálka 1', 550, 800), l(CH, 'A12', 'Košťálka 2', 400, 1000), l(CH, 'A13', 'Panorama – pojízdný pás', 150, 2100),
    l(PCP, 'B1', 'Javor 1', 1000, 1060, null, true), l(PCP, 'B2', 'Javor 2', 1000, 1060, null, true), l(PCP, 'B3', 'Hnědý vrch', 1200, 1460, 4), l(PCP, 'B4', 'Smrk', 800, 1000), l(PCP, 'B5', 'Zahrádky Express', 900, 1960, 4),
    l(PCP, 'B6', 'Zahrádky 2', 500, 1060), l(PCP, 'B7', 'Klondike', 360, 900), l(PCP, 'B8', 'U lesa', 350, 560, null, true), l(PCP, 'B9', 'Mulda', 550, 800), l(PCP, 'B10', 'Eso', 320, 620),
    l(PCP, 'B11', 'Přibližovák – pojízdný pás', 85, 1200), l(PCP, 'B12', 'Javor – pojízdný pás', 90, 1200), l(PCP, 'B13', 'Javořák', 600, 1040), l(PCP, 'B15', 'Slovan', 450, 580),
    l(UPA, 'D1', 'Portášky', 1470, 1300, 3), l(UPA, 'D2', 'Hofer', 905, 1200), l(UPA, 'D3', 'Modřín', 530, 1200, null, true), l(UPA, 'D4', 'Sagasserovy boudy', 200, 400),
    l(DUL, 'C1', 'Family Express', 1000, 2400, 4), l(DUL, 'C2', 'Saxner', 1050, 1800, 3), l(DUL, 'C3', 'Skalka', 500, 1240), l(DUL, 'C4', 'Bönischovy Boudy', 600, 1000), l(DUL, 'C5', 'LIVE park – Veronika', 170, 675),
    l(DUL, 'C6', 'LIVE park – pojízdný pás 1', 100, 1200), l(DUL, 'C7', 'LIVE park – pojízdný pás 2', 30, 500),
    l(SVO, 'E1', 'Duncan', 350, 700), l(SVO, 'E2', 'U lesa 1', 250, 500), l(SVO, 'E3', 'U lesa 2', 350, 800),
  ],
};

/* ---------- odpovědi API ---------- */
interface Session { session: string; status: string; reason: string | null; sourceStatus?: string | null; basis?: string | null; validUntil?: string | null; stale?: boolean; lastConfirmedAt?: string | null; todayHours?: { opens: string; closes: string } | null }
interface Rule { validFrom?: string; validTo?: string; byDay?: string[]; opens?: string; closes?: string; closed?: boolean; exceptions?: { date: string; opens?: string; closes?: string; closed?: boolean }[] }
export interface Item {
  designation: string; name: string; areaId: string; inResortStats: boolean; lengthMeters: number | null; difficulty?: string | null; nightSkiingCapable?: boolean | null; capacityPerHour?: number | null; personsPerCarrier?: number | null; liftType?: string;
  operations: { sessions?: Session[]; operatingHours?: { opens: string; closes: string } | null; operatingSchedules?: { session?: string; parse: string; rules: Rule[] }[] | null } | null;
}
export interface Page { items: Item[]; dataAt: number }
/** min = kolik jich musí být, aby nás prázdná nebo useknutá odpověď nepřesvědčila, že areál zmizel */
export function parsePage(body: string, min: number, what: string): Page {
  const j = JSON.parse(body) as { data?: Item[]; meta?: { dataAsOf?: string } }, dataAt = Date.parse(j.meta?.dataAsOf ?? '');
  if (!Array.isArray(j.data)) throw new Error(`data.skiresort.cz: v odpovědi chybí ${what}`);
  if (Number.isNaN(dataAt)) throw new Error(`data.skiresort.cz: ${what} nemají čas dat`);
  const items = j.data.filter((x) => x.inResortStats && Object.hasOwn(AREA, x.areaId));
  if (items.length < min) throw new Error(`data.skiresort.cz: ${what}: jen ${items.length}`);
  return { items, dataAt };
}

/* ---------- jezdí, nebo ne ---------- */
/** „scheduled“ = podle rozvrhu dnes v provozu, „partial“ = zčásti; „hold“ = dočasně přerušeno. Slovo, které neznáme, není „zavřeno“. */
const WORD: Record<string, boolean> = { open: true, partial: true, scheduled: true, hold: false, closed: false };
const word = (w: string | null | undefined): boolean | null => (w && Object.hasOwn(WORD, w) ? WORD[w]! : null);
const UNSURE = ['not-confirmed-today', 'schedule-unconfirmed'];
/** Přes půlnoc rezerva neplatí: „jezdí“ platné do 0:00 o novém dni nic neříká. */
const expired = (until: string, now: number): boolean => { const end = Date.parse(until); return !(now < end || (now < end + GRACE && prague(now).date === prague(end - 1).date)); };
/** Co platí pro dnešek jako celek. Před ránem a po zavření API píše „closed, outside-hours“ a dnešní stav nechá v sourceStatus; bez toho by stránka v pět odpoledne tvrdila, že se nejezdilo. */
function today(s: Session | undefined, now: number): boolean | null {
  if (!s || s.stale || (s.validUntil && expired(s.validUntil, now)) || (s.reason && UNSURE.includes(s.reason))) return null;
  return s.status === 'closed' && s.reason === 'outside-hours' ? word(s.sourceStatus) : word(s.status);
}
const session = (x: Item, kind: string) => x.operations?.sessions?.find((s) => s.session === kind);
export const dayOpen = (x: Item, now: number): boolean | null => today(session(x, 'day'), now);

const span = (x: { opens?: string; closes?: string } | null | undefined): Hours | null => (x && /^\d\d:\d\d$/.test(x.opens ?? '') && /^\d\d:\d\d$/.test(x.closes ?? '') ? { from: x.opens!, to: x.closes! } : null);
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
/** Zveřejněný rozvrh večerního lyžování na daný den. Pravidla jdou od obecných ke konkrétním, platí poslední, které na den sedí. */
export function eveningPlan(x: Item, date: string): Hours | null {
  const dow = DOW[new Date(`${date}T12:00:00Z`).getUTCDay()]!; let out: Hours | null = null;
  for (const s of x.operations?.operatingSchedules ?? []) if (s.session === 'night' && s.parse === 'structured') for (const r of s.rules) {
    const hit = r.exceptions?.find((e) => e.date === date) ?? ((!r.validFrom || date >= r.validFrom) && (!r.validTo || date <= r.validTo) && (!r.byDay || r.byDay.includes(dow)) ? r : null);
    if (hit) out = hit.closed ? null : (span(hit) ?? out);
  }
  return out;
}
/** Dnešní večer: hlášení má přednost před rozvrhem. „ne“, které API samo označí za nepotvrzené proti rozvrhu (basis official-schedule), je pozůstatek z minulé sezony. */
export function eveningToday(x: Item, date: string, now: number): Hours | null {
  const s = session(x, 'evening'), plan = eveningPlan(x, date), live = today(s, now);
  return live === null ? plan : live ? (span(s!.todayHours) ?? plan) : s!.basis === 'official-schedule' && s!.reason === 'outside-hours' ? plan : null;
}

/* ---------- převod ---------- */
const BARVA: Record<string, Difficulty> = { easy: 'modra', 'easy-intermediate': 'cervena', intermediate: 'cervena', 'intermediate-difficult': 'cerna', difficult: 'cerna' };
const title = (s: string): string => s.replace(/\s+-\s*/g, ' – ').trim();
/** Známá sjezdovka s neznámou obtížností si nechá tu ze seznamu; nová bez obtížnosti se nemá čím nakreslit, vynecháme ji. */
export function toPistes(items: Item[], now: number): PisteInfo[] {
  return items.flatMap((x): PisteInfo[] => {
    const code = x.designation.toLowerCase(), known = CATALOG.pistes.find((k) => k.code === code), d = x.difficulty ?? '', difficulty = Object.hasOwn(BARVA, d) ? BARVA[d]! : known?.difficulty;
    return difficulty ? [{ id: `sjezdovka:${code}`, code, name: title(x.name), difficulty, lengthM: x.lengthMeters, lit: x.nightSkiingCapable === true, open: dayOpen(x, now), snowCm: null, snowType: null, area: AREA[x.areaId]! }] : [];
  });
}
const nightly = (x: Item): boolean => !!x.operations?.operatingSchedules?.some((s) => s.session === 'night');
export function toLifts(items: Item[], now: number): LiftInfo[] {
  // počet míst dává smysl jen u kabinky a sedaček, u kotev API místa uvádí jen někde
  return items.map((x) => ({ id: `vlek:${x.designation.toLowerCase()}`, code: x.designation, name: title(x.name), lengthM: x.lengthMeters, perHour: x.capacityPerHour ?? null, seats: /^(gondola|cable-car|chairlift)/.test(x.liftType ?? '') ? (x.personsPerCarrier ?? null) : null, open: dayOpen(x, now), area: AREA[x.areaId]!, ...(nightly(x) && { lit: true }) }));
}
const addDays = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);
/** guess = den dopředu: areál hlásí jen dnešek, denní provoz proto předpokládáme stejný; večery jsou ze zveřejněného rozvrhu */
type Plan = DayPlan & { guess?: true };
/** hodiny, které platí pro nejvíc zařízení dohromady: od prvního otevření do posledního zavření */
const wide = (a: Hours[]): Hours | null => (a.length ? { from: a.map((h) => h.from).sort()[0]!, to: a.map((h) => h.to).sort().at(-1)! } : null);
export function toPlan(slopes: Item[], lifts: Item[], date: string, now: number): { plan: Plan[]; hoursEvening: Hours | null } {
  const all = [...slopes.map((x) => ({ x, id: `sjezdovka:${x.designation.toLowerCase()}` })), ...lifts.map((x) => ({ x, id: `vlek:${x.designation.toLowerCase()}` }))].map((e) => ({ ...e, open: dayOpen(e.x, now) }));
  const night = (d: string) => all.flatMap((e) => { const h = d === date ? eveningToday(e.x, d, now) : e.open === false ? null : eveningPlan(e.x, d); return h ? [{ id: e.id, h }] : []; });
  const isLift = (id: string) => id.startsWith('vlek:'), day = all.filter((e) => e.open).map((e) => e.id), runs = day.some(isLift);
  const days = Array.from({ length: runs ? 9 : 1 }, (_, i) => { const d = addDays(date, i), ev = night(d); return { date: d, ev: ev.some((e) => isLift(e.id)) ? ev : [] }; });
  return {
    // nejede-li dnes nic, o dalších dnech nevíme vůbec nic; dnešní řádek pak má smysl jen kvůli večeru
    plan: runs || days[0]!.ev.length ? days.map((x, i): Plan => ({ date: x.date, day, evening: x.ev.map((e) => e.id), ...(i > 0 && { guess: true as const }) })) : [],
    hoursEvening: wide((days.find((x) => x.ev.length)?.ev ?? []).map((e) => e.h)),
  };
}

/* ---------- sníh a čidla ---------- */
interface Reading { about: string; areaId: string | null; property: string; value: number | null; elevationMeters: number | null; observedAt: string | null; validUntil: string | null; stale: boolean }
export function parseWeather(body: string): Reading[] {
  const j = JSON.parse(body) as { data?: Reading[] };
  if (!Array.isArray(j.data)) throw new Error('data.skiresort.cz: v odpovědi chybí počasí');
  return j.data;
}
const valid = (r: Reading | undefined, now: number): r is Reading & { value: number } => !!r && !r.stale && typeof r.value === 'number' && !!r.validUntil && Date.parse(r.validUntil) > now;
/** Výšku sněhu areál zveřejňuje jen rozpětím za celé části, k jednotlivým sjezdovkám ji proto nepřipisujeme. Zpráva skládaná z čísel, ne citát. */
export function message(w: Reading[], lifts: Item[], now: number): string | null {
  const snow = Object.entries(AREA).flatMap(([id, name]) => {
    const [a, b] = ['snow-depth-min', 'snow-depth-max'].map((k) => w.find((r) => r.areaId === id && r.property === k));
    return valid(a, now) && valid(b, now) ? [`${name} ${a.value === b.value ? '' : `${a.value} až `}${b.value}\u00a0cm`] : [];
  });
  const wind = lifts.filter((x) => { const s = session(x, 'day'); return s?.reason === 'weather-wind' && today(s, now) === false; }).map((x) => `${x.designation} ${title(x.name)}`);
  return [wind.length && `Kvůli větru stojí ${wind.join(', ')}.`, snow.length && `Sníh na sjezdovkách: ${snow.join(', ')}.`].filter(Boolean).join(' ') || null;
}
/**
 * Kdy areál stav naposledy sám ohlásil, po částech. API to přepočítává každých pár minut a jeho dataAsOf je pořád „teď“,
 * samotné hlášení ale bývá i dva týdny staré; platí dál, jen to musí být vidět.
 */
export function confirmed(items: Item[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const x of items) { const t = Date.parse(session(x, 'day')?.lastConfirmedAt ?? ''); if (Number.isFinite(t)) out.set(x.areaId, Math.max(t, out.get(x.areaId) ?? 0)); }
  return out;
}
export function confirmedText(items: Item[], now: number): string | null {
  const c = confirmed(items), dm = (t: number) => { const d = prague(t).date; return `${Number(d.slice(8))}.\u00a0${Number(d.slice(5, 7))}.`; };
  if (![...c.values()].some((t) => prague(t).date !== prague(now).date)) return null;
  return `Provoz areál naposledy hlásil: ${Object.entries(AREA).flatMap(([id, name]) => (c.has(id) ? [`${name} ${dm(c.get(id)!)}`] : [])).join(', ').replace(/\.$/, '')}.`;
}
/** Teploměry u kamer. Přednost mají stanice ČHMÚ (lib/stav.ts), tyhle dvě zaskočí, když některá mlčí. */
const SENSORS: { id: StationReading['id']; name: string; about: string }[] = [{ id: 'stred', name: 'Černá hora, horní stanice', about: 'webcam:cerna-hora:2116' }, { id: 'dole', name: 'Pec pod Sněžkou, čidlo areálu', about: 'webcam:pec:2168' }];
export function toStations(w: Reading[], now: number): StationReading[] {
  return SENSORS.flatMap((s) => {
    const r = w.find((x) => x.about === s.about && x.property === 'air-temperature'), t = Date.parse(r?.observedAt ?? '');
    return valid(r, now) && r.elevationMeters !== null && now - t < 3 * HOUR ? [{ id: s.id, name: s.name, elevation: r.elevationMeters, owner: 'areal' as const, at: t, temp: r.value, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }] : [];
  });
}

/* ---------- načtení ---------- */
const DAY: Hours = { from: '08:30', to: '16:00' };
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), page = (kind: string, min: number, what: string) => attempt(cached(`pec:${kind}:${date}`, 5 * MIN, async () => parsePage(await getText(`${API}/${kind}?limit=100`), min, what)));   // den v klíči: po půlnoci nesmí platit včerejšek
  const [slopes, chairs, weather] = await Promise.all([page('slopes', 40, 'sjezdovky'), page('lifts', 30, 'lanovky'), attempt(cached('pec:pocasi', 15 * MIN, async () => parseWeather(await getText(`${API}/weather`))))]);
  const got = [val(slopes), val(chairs)], dates = got.flatMap((x) => (x ? [x.dataAt] : [])), dataAt = dates.length ? Math.min(...dates) : null, stale = dataAt !== null && now - dataAt > STALE;
  const [s, c] = got.map((x) => (stale ? null : (x?.items ?? null))), w = val(weather) ?? [];
  // plán skládáme jen z obou seznamů: samotné lanovky by tvrdily, že není otevřená žádná sjezdovka
  const { plan, hoursEvening } = s && c ? toPlan(s, c, date, now) : { plan: [], hoursEvening: null };
  const hours = (x: Item) => span(session(x, 'day')?.todayHours) ?? span(x.operations?.operatingHours), hoursDay = wide((c ?? []).filter((x) => dayOpen(x, now)).flatMap((x) => hours(x) ?? [])) ?? DAY;
  // malé vleky otevírají až v devět
  const lifts = c && toLifts(c, now).map((x, i) => { const h = hours(c[i]!); return h && (h.from !== hoursDay.from || h.to !== hoursDay.to) ? { ...x, hours: { day: h, evening: x.lit ? hoursEvening : null } } : x; });
  const error = [err(slopes), err(chairs), stale && `data.skiresort.cz nemá nový stav od ${prague(dataAt!).date} ${prague(dataAt!).hhmm}`].filter(Boolean).join('; ');
  const reported = [...confirmed([...(s ?? []), ...(c ?? [])]).values()];
  const fetched = [at(slopes), at(chairs)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'SkiResort ČERNÁ HORA – PEC (MEGA PLUS s.r.o.), data.skiresort.cz', url: 'https://data.skiresort.cz/', ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt: reported.length ? Math.max(...reported) : dataAt, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay, hoursEvening, message: [message(w, c ?? [], now), confirmedText([...(s ?? []), ...(c ?? [])], now)].filter(Boolean).join(' ') || null, summed: true,
      pistes: merge(CATALOG.pistes, s ? toPistes(s, now) : null), lifts: merge(CATALOG.lifts, lifts ?? null),
      plan, seasonEnd: null,   // konec sezony areál zatím neoznámil
    },
    sources, stations: toStations(w, now),
  };
}

/** Podmínky API zveřejnění snímků výslovně zakazují; odkazujeme na stránky webkamer jednotlivých částí. */
/** zmenšenina hlavní kamery, kterou areál drží na svém webu a průběžně ji přepisuje */
const shot = (hash: string) => still(`${PEC}/media/thumbs/cache/${hash}_webkamera_main.jpg`);
const cam = (id: string, name: string, page: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'SkiResort Černá hora – Pec', pageUrl: `${PEC}/${page}`, snapshot: null, allowed: false, ...x });

export const pec: Areal = {
  load,
  orp: '5214',   // Trutnov
  stations: [
    // na vrcholu Černé hory: měří jen sníh, a to jednou denně ráno
    { id: 'vrchol', name: 'Černá hora', elevation: 1297, wsi: '0-203-0-10102004001', rainWsi: null },
    // 3,5 km severozápadně nad Pecí, výškou odpovídá horním stanicím; srážky neměří
    { id: 'stred', name: 'Richtrovy boudy', elevation: 1222, wsi: '0-203-0-10102002001', rainWsi: '0-20000-0-11643' },
    { id: 'dole', name: 'Pec pod Sněžkou', elevation: 816, wsi: '0-20000-0-11643', rainWsi: '0-20000-0-11643' },
    // Pec sníh neměří; výšku sněhu v nižších polohách bereme pro mapu z okolních stanic
    { id: 'snih', name: 'Hanapetrova paseka', elevation: 875, wsi: '0-203-0-10101019002', rainWsi: null },
    { id: 'snih', name: 'Vrchlabí', elevation: 482, wsi: '0-203-0-11637', rainWsi: null },
  ],
  cameras: [cam('cerna-hora', 'Černá hora, Hofmanky a Protěž', 'skiarealy/cerna-hora/ch-webkamery', shot('d4fd0c067932bbbabd1962e87afebbbf')), cam('pec', 'Javor, Hnědý vrch a Zahrádky', 'skiarealy/pec-pod-snezkou/pec-webkamery', shot('db496767197799e351b10b0c3cb812ea')), cam('velka-upa', 'Velká Úpa', 'skiarealy/velka-upa/upa-webkamery', shot('eb568ed2060610eb022a0c35d28eabe5')), cam('cerny-dul', 'Černý Důl', 'skiarealy/cerny-dul/dul-webkamery', shot('f606254279d13e2c8eaf87eb2f525bd2')), cam('svoboda', 'Svoboda nad Úpou, Duncan', 'skiarealy/svoboda-nad-upou/svoboda-webkamery', shot('8556f472ccddd5c69aba812b535c014b'))],
};
