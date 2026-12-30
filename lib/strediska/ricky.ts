/** Ski centrum Říčky (skiricky.cz). Stav tratí a vleků je na úvodní stránce, teploty z čidel u kamer na stránce Online kamery. */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const RICKY = 'https://skiricky.cz';
const MIN = 60_000, HOURS: Hours = { from: '08:00', to: '16:00' };

/** Známé tratě a vleky: čísla, písmena a délky tratí jsou z mapy na skiricky.cz/mapa-arealu, údaje o vlecích z úvodní stránky. Stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: Omit<PisteInfo, 'open'>[]; lifts: Omit<LiftInfo, 'open'>[] } = {
  pistes: [
    { id: 'sjezdovka:slalomka', code: '1', name: 'Slalomka', difficulty: 'cerna', lengthM: 1000, lit: false },
    { id: 'sjezdovka:sjezdovka', code: '2', name: 'Sjezdovka', difficulty: 'cervena', lengthM: 1200, lit: false },
    { id: 'sjezdovka:loucky', code: '3', name: 'Loučky', difficulty: 'modra', lengthM: 1500, lit: false },
    { id: 'sjezdovka:skola', code: '5', name: 'Lyžařská škola', difficulty: 'detska', lengthM: 180, lit: false },
  ],
  lifts: [
    { id: 'vlek:leitner', code: 'A', name: 'Šestisedačka Leitner', lengthM: 1200, perHour: 2800, seats: 6 },
    { id: 'vlek:tatrapoma', code: 'B', name: 'Tatrapoma', lengthM: 1000, perHour: 850, seats: null },
    { id: 'vlek:pas', code: 'D', name: 'Pás lyžařské školy', lengthM: 100, perHour: null, seats: null },
  ],
};
const LIFT_NAME: [RegExp, string][] = [[/šestiseda/i, 'vlek:leitner'], [/tatrapoma/i, 'vlek:tatrapoma'], [/pohyblivý pás/i, 'vlek:pas']];
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (s: string | undefined): number | null => { const n = s ? Number(s.replace(/\s/g, '').replace(',', '.')) : NaN; return Number.isFinite(n) ? n : null; };

const DAYS = ['po', 'ut', 'st', 'ct', 'pa', 'so', 'ne'];
/** Slovo o stavu na kartě. „provoz pá-ne“ platí jen v uvedené dny, pomlčka znamená, že web stav neuvádí; neznámé slovo je chyba, ne „zavřeno“. weekday 0 = pondělí */
export function parseState(word: string, weekday: number): boolean | null {
  const w = fold(word).replace(/\s+/g, ' ');
  if (/^(otevren[ay]?o?|v provozu)$/.test(w)) return true;
  if (/^(zavren[ay]?o?|mimo provoz)$/.test(w)) return false;
  if (/^[-–]?$/.test(w)) return null;
  const m = w.match(/^provoz (po|ut|st|ct|pa|so|ne) ?[-–] ?(po|ut|st|ct|pa|so|ne)$/);
  if (!m) throw new Error(`skiricky.cz: neznámý stav „${word.trim()}“`);
  const a = DAYS.indexOf(m[1]!), b = DAYS.indexOf(m[2]!);
  return a <= b ? weekday >= a && weekday <= b : weekday >= a || weekday <= b;
}

const COLOR: Record<string, Difficulty> = { blue: 'modra', red: 'cervena', black: 'cerna', white: 'detska' };
export interface Report { date: string; title: string | null; text: string }
export interface RickyHome { pistes: PisteInfo[]; lifts: LiftInfo[]; hours: Hours | null; report: Report | null }

/** „každý den 8.00 – 16.00 hod.“; po sezoně tu čas není */
export function parseHours(html: string): Hours | null {
  const m = text(html).match(/AREÁL:.{0,160}?(\d{1,2})[.:](\d\d)\s*[–-]\s*(\d{1,2})[.:](\d\d)\s*hod/);
  return m ? { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` } : null;
}
/** zpráva dne: tučný titulek a text, který začíná datem „27.12.2026 - …“ */
export function parseReport(html: string): Report | null {
  const i = html.search(/class=['"]aktualita-post['"]/); if (i < 0) return null;
  const body = html.slice(i).split(/<br\s*\/?>\s*<br\s*\/?>|<\/table>|<\/p>/)[0]!, m = text(`<p ${body}`).match(/^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})\s*[-–]\s*(.+)$/s);
  if (!m) return null;
  const title = html.slice(Math.max(0, i - 400), i).match(/<b>([^<]+)<\/b>\s*<\/div>\s*<div\s*$/)?.[1];
  return { date: `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`, title: title ? decode(title).trim() : null, text: m[4]! };
}

/** Úvodní stránka: karty sjezdovek („Výška sněhu, Typ sněhu, Otevřena“) a vleků („délka, max. kapacita, V PROVOZU“) */
export function parseHome(html: string, weekday: number): RickyHome {
  const pistes: PisteInfo[] = [], lifts: LiftInfo[] = [];
  let summer = false;
  for (const card of html.split(/<div class="card (?:mb-0 )?card-att">/).slice(1)) {
    const name = decode(card.match(/header-attraction-text"><b>([^<]+)<\/b>/)?.[1] ?? '').replace(/[\s–-]+$/, '').trim();
    const color = card.match(/skislope-(\w+)"/)?.[1], state = card.match(/<span[^>]*class="attraction-(?:summer-)?status-\w+[^"]*"[^>]*>([^<]*)<\/span>/)?.[1];
    summer ||= /attraction-summer-status/.test(card);
    if (!name || (!color && !/cableway-header/.test(card))) continue;
    if (color) {
      const known = CATALOG.pistes.find((p) => p.name === name), difficulty = known?.difficulty ?? COLOR[color];
      if (!difficulty) throw new Error(`skiricky.cz: neznámá barva sjezdovky „${color}“`);
      if (state === undefined) throw new Error(`skiricky.cz: u sjezdovky ${name} chybí stav`);
      const info = (label: string) => decode(card.match(new RegExp(`${label}</p>[\\s\\S]*?<b>([^<]*)</b>`))?.[1] ?? '').trim();
      const type = info('Typ sněhu').toLowerCase(), cm = num(info('Výška sněhu').match(/^(\d+)\s*cm$/)?.[1]);
      const base = known ?? { id: `sjezdovka:${slug(name)}`, code: name[0]!.toUpperCase(), name, difficulty, lengthM: null, lit: false };
      pistes.push({ ...base, open: parseState(decode(state), weekday), snowCm: cm, snowType: /^[-–]?$/.test(type) ? null : /sníh|firn|led/.test(type) ? type : `${type} sníh` });
    } else {
      const id = LIFT_NAME.find(([re]) => re.test(name))?.[1], known = CATALOG.lifts.find((l) => l.id === id), body = text(card);
      // mezi vleky jsou i karty služeb a letních atrakcí, ty tu nechceme
      if (!known && (summer || !/vlek|lanov|sedač|pás/i.test(name))) continue;
      if (state === undefined) throw new Error(`skiricky.cz: u vleku ${name} chybí stav`);
      const base = known ?? { id: `vlek:${slug(name)}`, code: name.replace(/^vlek\s+/i, '')[0]!.toUpperCase(), name, seats: null, lengthM: null, perHour: null };
      lifts.push({ ...base, lengthM: num(body.match(/délka\s+([\d ]+) m\b/)?.[1]) ?? base.lengthM, perHour: num(body.match(/kapacita\s+([\d ]+) osob/)?.[1]) ?? base.perHour, open: parseState(decode(state), weekday) });
    }
  }
  if (!lifts.length || (!summer && pistes.length < 3)) throw new Error(`skiricky.cz: našli jsme jen ${pistes.length} sjezdovek a ${lifts.length} vleků`);
  // v létě web sjezdovky neukazuje: známe je, ale stav ne
  if (!pistes.length) pistes.push(...CATALOG.pistes.map((p) => ({ ...p, open: null })));
  const byCode = (a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, 'cs', { numeric: true });
  return { pistes: pistes.sort(byCode), lifts: lifts.sort(byCode), hours: parseHours(html), report: parseReport(html) };
}

/** Online kamery: teplota pod každou kamerou, klíčem je název kamery */
export function parseTemps(html: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of html.split(/class="webcam-info"/).slice(1)) {
    const name = part.match(/<h2[^>]*>([^<]+)<\/h2>/)?.[1], t = num(part.match(/Teplota\s*(-?\d+(?:[.,]\d+)?)\s*°C/)?.[1]);
    if (name && t !== null && t > -45 && t < 45) out[decode(name).trim()] = t;
  }
  if (!Object.keys(out).length) throw new Error('skiricky.cz: na stránce kamer chybí teploty');
  return out;
}
/** Čidla u obou stanic lanovky; výšky jsou z terénu ČÚZK v místě kamer. */
const SENSORS: { camera: string; id: 'stred' | 'dole'; name: string; elevation: number }[] = [
  { camera: 'Zakletý', id: 'stred', name: 'Zakletý, horní stanice', elevation: 984 },
  { camera: 'Nástupní stanice', id: 'dole', name: 'Říčky, nástupní stanice', elevation: 754 },
];
/** Stránka čas měření neuvádí. Je to ale tatáž živá hodnota, jakou kamera ve stejné minutě píše do snímku, proto platí čas stažení. */
export const toStations = (temps: Record<string, number>, fetchedAt: number): StationReading[] => SENSORS.filter((s) => s.camera in temps).map((s) => ({
  id: s.id, name: s.name, elevation: s.elevation, owner: 'areal', at: fetchedAt, temp: temps[s.camera]!,
  snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history: [],
}));

async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  // den je v klíči: včerejší stránka v mezipaměti nesmí po půlnoci rozhodovat o dnešku
  const [home, temps] = await Promise.all([
    attempt(cached(`ricky:home:${date}`, 5 * MIN, async () => parseHome(await getText(`${RICKY}/`), weekday))),
    attempt(cached('ricky:teploty', 5 * MIN, async () => parseTemps(await getText(`${RICKY}/online-kamery/`)))),
  ]);
  const h = val(home), error = err(home), fetchedAt = at(home), report = h?.report?.date === date ? h.report : null;
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Ski centrum Říčky', url: RICKY, ok: !error, fetchedAt, dataAt: fetchedAt, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: h?.hours ?? HOURS, hoursEvening: null,
      message: report && shorten(`${report.title ? `${report.title.replace(/[.!]?$/, '.')} ` : ''}${report.text}`),
      pistes: h?.pistes ?? CATALOG.pistes.map((p) => ({ ...p, open: null })), lifts: h?.lifts ?? CATALOG.lifts.map((l) => ({ ...l, open: null })), plan: [],
    },
    sources, stations: temps.ok ? toStations(temps.r.value, temps.r.fetchedAt) : [],
  };
}

/** Kamery provozuje ttnet.cz, panorama holidayinfo.cz. Svolení ukazovat snímky zatím nemáme, proto jen odkazy. */
const ttnet = (id: string, name: string): CameraDef => ({ id, name, place: 'Ski centrum Říčky', pageUrl: `https://kamery.ttnet.cz/index.php?kamera=${id}`, snapshot: () => `https://kamery.ttnet.cz/img3/${id}.jpg`, allowed: false });

export const ricky: Areal = {
  load,
  // vrchol: nejbližší měření sněhu na témže hřebeni, 9 km severně; obě stanice lanovky mají vlastní čidlo areálu
  orp: '5213',   // Rychnov nad Kněžnou
  stations: [
    { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, wsi: '0-203-0-10201053001', rainWsi: null },
    // jen sníh pro mapu: údolí ho mívá mnohem míň než hřeben
    { id: 'snih', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: null },
    { id: 'snih', name: 'Rokytnice v Orlických horách', elevation: 577, wsi: '0-203-0-11676', rainWsi: null },
  ],
  cameras: [
    { id: 'panorama', name: 'Panorama', place: 'Ski centrum Říčky', pageUrl: `${RICKY}/online-kamery/`, snapshot: null, allowed: false },
    ttnet('skirz', 'Zakletý'), ttnet('skir4', 'Nástupní stanice'), ttnet('skir1', 'Slalomka'), ttnet('skir2', 'Červená'), ttnet('skir3', 'Loučky'), ttnet('skir5', 'Školka'),
  ],
};
