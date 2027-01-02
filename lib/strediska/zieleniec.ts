/**
 * Zieleniec Sport Arena v Polsku, hned za hřebenem Orlických hor: několik samostatných provozovatelů (Winterpol, Nartorama, Gryglówka, Mieszko, Diament, Bartuś…) na jeden skipas.
 * Společný web zieleniec.pl zakazuje v robots.txt čtení robotům AI, proto z něj nebereme nic. Stav celé arény zveřejňuje i Winterpol: stránka STAV si ho stahuje z RAPORT jako JSON
 * se všemi 31 vleky a 47 sjezdovkami, po deseti minutách nový. robots.txt na winterpol.eu tuhle adresu nezakazuje.
 *
 * Obtížnost je v JSON u všech sjezdovek stejná („easy“), proto ji bereme z mapy arény na zimu 2026/27, kterou přetiskuje supernarty.pl, stejně jako délky, čísla a značky osvětlení.
 * Sníh je u každé sjezdovky rozmezí (55–90 cm); bereme spodní hodnotu, ať neslibujeme víc, než na trati může být.
 * Zprávy areálu jsou polsky a strojově je nepřekládáme, proto je vynecháváme.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading, Status } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const STAV = 'https://winterpol.eu/trasy-i-wyciagi-zieleniec', RAPORT = 'https://winterpol.eu/skiraport/raportzieleniec.php';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Soubor se obnovuje po deseti minutách. Když tři hodiny ne, něco se porouchalo a starému stavu nevěříme. */
const STARY = 3 * HOUR;

/* ---------- známý seznam ---------- */
const WIN = 'Winterpol', NAR = 'Nartorama', GRY = 'Gryglówka', MIE = 'Mieszko', DIA = 'Diament', BAR = 'Bartuś', OST = 'Ostatní';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code.toLowerCase()}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, area });
const l = (area: string, code: string, name: string, lengthM: number, lit = false, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats, open: null, area, lit });
/** Lewa = vlevo, Prawa = vpravo na mapě arény, která se na svah dívá od údolí. Pět krátkých tratí mapa nečísluje, mají proto kód svého vleku. Kolej G5 mapa kreslí jako G10 i G5, platí novější číslo z ceníku. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(NAR, '1', 'Alpina', 'cervena', 950, true), p(NAR, '2', 'Serpentina', 'cervena', 1000, true), p(NAR, '3', 'Z Masarykowej', 'modra', 2050, true), p(NAR, '4', 'Spacerowa', 'modra', 2800), p(NAR, '5', 'Na krechę', 'cerna', 810),
    p(NAR, '6', 'N4 Prawa', 'modra', 170, true), p(NAR, '7', 'N7 Lewa', 'modra', 120), p(NAR, '8', 'N3 Lewa', 'modra', 240, true),
    p(DIA, '9', 'D2 Prawa', 'modra', 310, true), p(DIA, '10', 'D3 Lewa', 'modra', 550), p(DIA, '11', 'D3 Prawa', 'modra', 550, true), p(DIA, '12', 'D1 Lewa', 'modra', 400),
    p(GRY, '13', 'G4 Prawa', 'modra', 300), p(GRY, '14', 'G5 Lewa', 'cervena', 600, true), p(GRY, '15', 'G5 Prawa', 'cervena', 650, true),
    p(GRY, '18', 'G3 Prawa', 'cervena', 460, true), p(GRY, '19', 'G2 Prawa', 'modra', 280, true), p(GRY, '20', 'G1 Lewa', 'cervena', 600, true), p(GRY, '21', 'G1 Prawa', 'cervena', 650, true), p(GRY, '22', 'G1 Prawa 2', 'cervena', 850, true),
    p(BAR, '23', 'BT Prawa', 'modra', 150, true), p(BAR, '24', 'B1 Ośla łączka', 'modra', 200, true), p(BAR, '25', 'B2 Prawa', 'modra', 200), p(GRY, '26', 'G1 Prawa 3', 'modra', 1100),
    p(WIN, '27', 'W3 Lewa', 'modra', 800), p(WIN, '28', 'W3 Prawa', 'modra', 750, true), p(WIN, '29', 'W3 Prawa 2', 'modra', 820, true), p(WIN, '30', 'W4 Lewa', 'modra', 500, true), p(WIN, '31', 'W4 Prawa', 'modra', 410, true),
    p(WIN, '32', 'W5 Prawa', 'cervena', 900, true), p(WIN, '33', 'W5 Lewa', 'cervena', 1200, true), p(WIN, '34', 'W6 Prawa', 'cervena', 570), p(WIN, '35', 'W6 Lewa', 'cervena', 550),
    p(MIE, '36', 'M5 Prawa', 'modra', 140), p(MIE, '37', 'M4 Lewa', 'modra', 220), p(MIE, '38', 'M2 Prawa', 'modra', 450, true), p(MIE, '39', 'M1 Lewa', 'modra', 520, true), p(MIE, '40', 'M1 Prawa', 'modra', 620, true),
    p(MIE, '41', 'M1 Prawa 2', 'modra', 700, true), p(MIE, '42', 'M3 Lewa', 'modra', 400, true),
    p(NAR, 'N1', 'Transit Masarykowa', 'modra', 147, true), p(NAR, 'N5', 'Přejezd Nartorama – Winterpol', 'modra', 480, true), p(WIN, 'WT1', 'Malý pás', 'modra', 50, true), p(WIN, 'WT2', 'Velký pás', 'modra', 120, true),
    p(OST, '16', 'N10B', 'modra', 100), p(OST, '17', 'N10A', 'modra', 140), p(OST, 'NT', 'Taśma Cezbud', 'modra', 80),
  ],
  lifts: [
    l(NAR, 'N2', 'Skyway Express', 780, true, 6), l(WIN, 'W3', 'Pomarańczowa Trójka', 638, true, 6), l(WIN, 'W5', 'Piątka', 727, true, 4), l(GRY, 'G1', 'Gryglówka', 597, true, 4), l(GRY, 'G5', 'Dziesiątka (Grapa)', 570, true, 4), l(MIE, 'M1', 'Mieszko Czerwona', 494, true, 4), l(DIA, 'D3', 'Diament Zielona', 400, true, 4),
    l(NAR, 'N1', 'Transit Masarykowa', 143, true), l(NAR, 'N3', 'Patyczak I', 215, true), l(NAR, 'N4', 'Patyczak II', 147, true), l(NAR, 'N5', 'Transit Nartorama – Winterpol', 490, true), l(NAR, 'N7', 'Puchatek', 80),
    l(DIA, 'D1', 'Diament I', 287), l(DIA, 'D2', 'Diament II', 229, true), l(GRY, 'G2', 'Śnieżka', 219, true), l(GRY, 'G3', 'Kaja', 459, true), l(GRY, 'G4', 'Irenka', 222),
    l(WIN, 'W4', 'Czwórka', 411, true), l(WIN, 'W6', 'Szóstka', 524), l(WIN, 'WT1', 'Malý pás', 50, true), l(WIN, 'WT2', 'Velký pás', 100, true),
    l(MIE, 'M2', 'Mieszko II', 342, true), l(MIE, 'M3', 'Mieszko I', 262, true), l(MIE, 'M4', 'Mieszko S1', 160), l(MIE, 'M5', 'Mieszko S2', 67),
    l(BAR, 'B1', 'Bartuś I', 147, true), l(BAR, 'B2', 'Bartuś II', 148), l(BAR, 'BT', 'Taśma Bartuś', 124, true), l(OST, 'N10A', 'Antek I', 110), l(OST, 'N10B', 'Antek II', 88), l(OST, 'NT', 'Taśma Cezbud', 50),
  ],
};
/** jak se sjezdovky a vleky jmenují v JSON; kde je klíč jiný než název v seznamu, liší se web od mapy (D1 Prawa a D1 Lewa je u vleku s jedinou tratí tatáž) */
const SLOPES: Record<string, string> = {
  ...Object.fromEntries(CATALOG.pistes.map((x) => [x.name, x.code])), 'D2 Lewa': '9', 'D1 Prawa': '12', 'G10 Lewa': '14', 'G10 Prawa': '15', WT1: 'WT1', WT2: 'WT2', N5: 'N5', NT: 'NT',
};
const LIFTS: Record<string, string> = {
  ...Object.fromEntries(CATALOG.lifts.map((x) => [x.name, x.code])), 'Winterpol Pomarańczowa Trójka': 'W3', 'Dziesiątka': 'G5', 'Diament 1': 'D1', 'Diament 2': 'D2', 'Diament 3': 'D3', 'Patyczak 1': 'N3', 'Patyczak 2': 'N4', 'Transit Nart.- Wint.': 'N5',
  'Snieżka': 'G2', 'Taśma mała': 'WT1', 'Taśma duża': 'WT2', 'Bartuś 1': 'B1', 'Bartuś 2': 'B2',
};

/* ---------- JSON ---------- */
const bad = (what: string) => new Error(`winterpol.eu: ${what}`);
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : {}), list = (x: unknown): Obj[] => (Array.isArray(x) ? x.map(obj) : []), str = (x: unknown) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '');
/** jinému slovu nerozumíme a stav je pak „nevíme“, nikdy „zavřeno“ */
const state = (x: unknown): boolean | null => (x === 'open' ? true : x === 'closed' ? false : null);
const depth = (x: unknown): number | null => (typeof x === 'number' && x > 0 && x < 500 ? Math.round(x) : null);
export interface Report { savedAt: number; open: Record<string, boolean | null>; snow: Record<string, number>; snowMin: number | null; snowMax: number | null; temp: number | null }
export function parseReport(raw: string): Report {
  let d: Obj; try { d = obj(JSON.parse(raw)); } catch { throw bad('stav arény není ve formátu JSON'); }
  const savedAt = Date.parse(str(d.updated_at)); if (!Number.isFinite(savedAt)) throw bad('u stavu arény chybí čas');
  const r: Report = { savedAt, open: {}, snow: {}, snowMin: null, snowMax: null, temp: null };
  for (const part of Object.values(obj(d.resorts)).map(obj)) for (const lift of list(part.lifts)) {
    const c = LIFTS[str(lift.name)]; if (c) r.open[`vlek:${c.toLowerCase()}`] = state(lift.status);
    for (const s of list(lift.slopes)) {
      const k = SLOPES[str(s.name)], id = `sjezdovka:${k?.toLowerCase()}`, cm = depth(s.snow_depth_from); if (!k) continue;
      r.open[id] = state(s.status); if (cm !== null) r.snow[id] = cm;
    }
  }
  const known = Object.values(r.open).filter((x) => x !== null).length, all = CATALOG.pistes.length + CATALOG.lifts.length;
  if (known * 3 < all * 2) throw bad(`stavu arény nerozumíme, poznáváme jen ${known} z ${all} sjezdovek a vleků`);
  const g = obj(d.global), t = g.temperature_c; r.snowMin = depth(g.snow_depth_min); r.snowMax = depth(g.snow_depth_max); r.temp = typeof t === 'number' && t > -45 && t < 45 ? Math.round(t * 10) / 10 : null;
  return r;
}

/* ---------- provozní doba ---------- */
/** Ceník 2026/27: od 19. 12. do 28. 2. denně 9–20, jindy od pondělí do čtvrtka jen do 16. Po 16. hodině počítáme jen s osvětlenými sjezdovkami, na jiných se podle ceníku za tmy jezdit nesmí. */
const HOURS: Hours = { from: '09:00', to: '16:00' }, EVENING: Hours = { from: '16:00', to: '20:00' };
const plus = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const isEvening = (date: string): boolean => { const md = date.slice(5); return md >= '12-19' || md < '03-01' || [0, 5, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay()); };
export const evenings = (today: string): string[] => Array.from({ length: 14 }, (_, i) => plus(today, i)).filter(isEvening);

/* ---------- načtení ---------- */
type Unknown = NonNullable<Status['resort']['unknown']>;
const LINK = { name: 'winterpol.eu', url: STAV };
/** Mimo provozní dobu může aréna hlásit všechno zavřené. To je noc, ne konec lyžování, a o zítřku to nic neříká. */
export const asleep = (r: Report, now: number): boolean => {
  const { date, minutes } = prague(now), to = isEvening(date) ? EVENING.to : HOURS.to, md = date.slice(5);
  return (minutes < toMinutes(HOURS.from) || minutes >= toMinutes(to)) && (md >= '12-01' || md < '04-01') && !Object.values(r.open).includes(true);
};
const NIGHT: Unknown = { why: 'Mimo provozní dobu hlásí aréna všechno zavřené, co pojede příště, z\u00a0toho nepoznáme.', more: 'Ráno to ukáže', link: LINK };
export function message(r: Report): string | null {
  return r.snowMin && r.snowMax ? (r.snowMin < r.snowMax ? `Na sjezdovkách aréna hlásí ${r.snowMin}–${r.snowMax} cm sněhu, u každé píšeme nejnižší hodnotu.` : `Na sjezdovkách aréna hlásí ${r.snowMin} cm sněhu.`) : null;
}
/** Čidlo na stanici areálu. Kde přesně stojí, web nepíše; výšku jsme spočítali z rozdílu tlaku na stanici a na hladině moře, přesná je asi na 20 metrů. */
const sensor = (r: Report, now: number): StationReading[] => (r.temp !== null && now - r.savedAt < STARY ? [{ id: 'dole', name: 'Zieleniec', elevation: 910, owner: 'areal', at: r.savedAt, temp: r.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [] }] : []);
async function load(now: number): Promise<ResortData> {
  const got = await attempt(cached('zieleniec:stav', 5 * MIN, async () => parseReport(await getText(RAPORT)))), raw = val(got), old = raw !== null && now - raw.savedAt > STARY, r = old ? null : raw;
  const { date } = prague(now), night = r && asleep(r, now), when = old ? prague(raw.savedAt) : null, error = err(got) ?? (when ? `winterpol.eu neobnovil stav od ${when.date} ${when.hhmm}` : undefined), days = evenings(date);
  const open = (id: string) => (night ? null : (r?.open[id] ?? null));
  const source: SourceInfo = { id: 'areal', name: 'Zieleniec Sport Arena přes winterpol.eu', url: STAV, ok: !error, fetchedAt: at(got), dataAt: raw?.savedAt ?? null, ...(error && { error }) };
  return {
    resort: {
      hoursDay: HOURS, hoursEvening: days.length ? EVENING : null, eveningDays: days, plan: [], seasonEnd: null, summed: true, message: r && message(r),
      pistes: CATALOG.pistes.map((x) => ({ ...x, open: open(x.id), snowCm: r?.snow[x.id] ?? null })), lifts: CATALOG.lifts.map((x) => ({ ...x, open: open(x.id) })), ...(night && { unknown: NIGHT }),
    },
    sources: [source], stations: r ? sensor(r, now) : [],
  };
}

const webcamera = (c: string) => live(`https://player.webcamera.pl/${c}`);
const cam = (id: string, name: string, place: string, pageUrl: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl, snapshot: null, allowed: false, ...x });
export const zieleniec: Areal = {
  load,
  orp: null,   // výstrahy ČHMÚ v Polsku neplatí
  // Nejbližší měření ČHMÚ je na české straně téhož hřebene: Velká Deštná a Deštné 4 km, Luisino údolí 5,5 km daleko. Polská IMGW má nejbližší stanici až v Kladsku, o půl kilometru níž.
  stations: [
    { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, wsi: '0-203-0-10201053001', rainWsi: null },
    { id: 'snih', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: null },
    { id: 'snih', name: 'Deštné', elevation: 656, wsi: '0-203-0-11674', rainWsi: null },
  ],
  // svolení ukazovat obraz nemáme
  cameras: [
    ...([['w3-dole', 'W3, dolní stanice', 'zieleniec_cam_b059be'], ['w3-dole-2', 'W3, dolní stanice, druhý záběr', 'zieleniec_cam_79fa00'], ['w3-nahore', 'W3, horní stanice', 'skywind_cam_809945?new'], ['pasy', 'Lyžařská škola T&T, pásy', 'zieleniec_cam_8471bc'], ['w5', 'W5, od horní stanice', 'zieleniec_cam_e77d95'], ['w3-w4', 'Svah W3 a W4', 'zieleniec_cam_5a376f']] as const).map(([id, name, c]) => cam(id, name, 'Winterpol', 'https://winterpol.eu/kamery-internetowe-zieleniec', webcamera(c))),
    ...([['g1-nahore', 'G1, pohled shora', 'd7a597'], ['g1-dole', 'G1, dolní stanice', 'b3fb22'], ['g1-dole-2', 'G1, dolní stanice, druhý záběr', 'a7853c'], ['g5-nahore', 'G5, horní stanice', 'b6a37f?new'], ['g5-dole', 'G5 Grapa a G4, dolní stanice', 'ea967d?new']] as const).map(([id, name, c]) => cam(id, name, 'Gryglówka', 'https://gryglowka.pl/kamery-on-line/', webcamera(`gryglowka_cam_${c}`))),
    cam('arena', 'Kamery celé arény', 'Zieleniec Sport Arena', 'https://zieleniec.pl/kamery-online'),
  ],
};
