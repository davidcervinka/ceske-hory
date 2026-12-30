/**
 * Praděd – Ovčárna (resortpraded.cz). Stav sjezdovek a vleků, provozní doba, sníh i čas aktualizace jsou na jediné stránce, většinou v datových atributech mapy areálu.
 * Stav tam zůstává i po zavření: web sám po poslední jízdě píše „Dnes po provozu“ a tečky v mapě nechá, jak byly přes den.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { dayMonth, pragueTime } from '../../src/logic/format.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { merge } from './spindl.ts';
import type { Areal, ResortData } from './typy.ts';

export const PRADED = 'https://www.resortpraded.cz', AREAL = `${PRADED}/ski-areal/`;
const MIN = 60_000, DAY = 86_400_000;
/** podle ceníku: „Vleky jezdí od 8:30 do 16:00“ */
const HOURS: Hours = { from: '08:30', to: '16:00' };
/** areál stav přepisuje ručně, i jednou denně; po víc než třech dnech beze změny už o dnešku nic neříká */
const STALE_DAYS = 3;
const bad = (s: string) => new Error(`resortpraded.cz: ${s}`);

const p = (code: string, name: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit: false, open: null, snowCm: null, snowType: null });
const l = (code: string, name: string): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM: null, perHour: null, seats: null, open: null });
/** Známý seznam z webu areálu ze 30. 12. 2026. Délky a kapacity vleků nezveřejňuje, sjezdovka 5 mezi vypsanými není. Stav z tohoto seznamu nikdy neplyne. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Sjezdovka C – turistická', 'modra', 800), p('2', 'Sjezdovka C', 'cervena', 600), p('3', 'Sjezdovka B2', 'modra', 600), p('4', 'Sjezdovka B1', 'cervena', 600),
    p('6', 'Sjezdovka A', 'cerna', 850), p('7', 'Sjezdovka Velký Václavák', 'modra', 500), p('8', 'Sjezdovka Malý Václavák', 'modra', 250),
  ],
  lifts: [l('A', 'Vlek A'), l('B', 'Vlek B'), l('C', 'Vlek C'), l('VV', 'Velký Václavák'), l('MV', 'Malý Václavák')],
};

/* ---------- čas aktualizace ---------- */
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
/** date = den poslední změny (RRRR-MM-DD), at = přesný čas, když ho areál píše */
export interface Updated { date: string; at: number | null }
/**
 * „Aktualizováno dnes 11:09“. Viděli jsme jen „dnes“, web ale zjevně počítá i s jinými dny, proto čteme i včerejšek, datum a „před 5 dny“. Jiné znění = čas neznáme.
 * now je chvíle, kdy jsme stránku stáhli, ne kdy ji někdo čte z mezipaměti.
 */
export function parseUpdated(raw: string, now: number): Updated | null {
  const s = raw.toLowerCase().replace(/\s+/g, ' ').trim().match(/^aktualizováno:? (.+?)\.?$/)?.[1]; if (!s) return null;
  const today = prague(now).date, back = (n: number) => new Date(Date.parse(today) - n * DAY).toISOString().slice(0, 10);
  const m = s.match(/^(.+?)(?:,? (?:v |ve )?(\d{1,2})[:.](\d\d)(?: ?h(?:od)?)?)?$/)!, day = m[1]!, time = m[2] ? Number(m[2]) + Number(m[3]) / 60 : null;
  if (time !== null && (time >= 24 || Number(m[3]) > 59)) return null;
  const make = (date: string): Updated => ({ date, at: time === null ? null : pragueTime(date, time) });
  const word = { dnes: 0, včera: 1, předevčírem: 2 }[day] ?? (day.match(/^před (\d{1,3}) (?:dny|dnem)$/) ? Number(day.match(/\d+/)![0]) : null);
  if (word !== null) {
    const u = make(back(word));
    // krátce po půlnoci může být „dnes 11:09“ ještě z včerejší stránky; čas v budoucnosti to prozradí
    return u.at !== null && u.at > now + 10 * MIN ? make(back(word + 1)) : u;
  }
  const d = day.match(/^(\d{1,2})\. ?(?:(\d{1,2})\.?|(\p{L}+))(?: ?(\d{4}))?$/u); if (!d) return null;
  const month = d[2] ? Number(d[2]) : MESICE.indexOf(d[3]!) + 1, y = Number(today.slice(0, 4)); if (month < 1 || month > 12) return null;
  // bez roku nejbližší minulý; datum v budoucnosti je překlep
  const all = (d[4] ? [Number(d[4])] : [y, y - 1]).map((x) => new Date(Date.UTC(x, month - 1, Number(d[1]))).toISOString().slice(0, 10)).filter((x) => Number(x.slice(8)) === Number(d[1]) && x <= today);
  return all.length ? make(all[0]!) : null;
}

/* ---------- stránka ---------- */
const attrs = (tag: string): Record<string, string> => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, decode(m[2]!).trim()]));
const LEVEL: Record<string, Difficulty> = { easy: 'modra', medium: 'cervena', hard: 'cerna' };
/** Stav je v data-open, v třídě is-closed a slovy v popisku. Když si odporují nebo přijde něco jiného, je stav neznámý, ne „zavřeno“. */
export function parseState(a: Record<string, string>): boolean | null {
  const open = { 0: false, 1: true }[a['data-open'] ?? ''] ?? null, closed = /(?:^|\s)is-closed(?:\s|$)/.test(a.class ?? '');
  const word = (a['aria-label'] ?? '').toLowerCase().match(/– (v provozu|otevřeno|mimo provoz|zavřeno)$/)?.[1], says = word === undefined ? null : word === 'v provozu' || word === 'otevřeno';
  return open !== null && open === says && open === !closed ? open : null;
}
export interface Page {
  updated: Updated | null; hours: Hours | null;
  /** „50–70 cm“: jeden údaj za celý areál, ne po tratích */
  snow: string | null;
  pistes: PisteInfo[]; lifts: LiftInfo[];
}
export function parsePage(html: string, now: number): Page {
  const board = html.match(/<div class="live-board"[^>]*>/)?.[0]; if (!board) throw bad('chybí stav areálu');
  const b = attrs(board), h = b['data-hours']?.match(/^(\d{1,2})[:.](\d\d)\s*[–-]\s*(\d{1,2})[:.](\d\d)$/), runs = { 0: false, 1: true }[b['data-open'] ?? ''];
  if (runs === undefined) throw bad(`neznámý stav areálu „${b['data-open'] ?? ''}“`);
  // Zavřený areál platí i pro tečky, které v mapě zůstaly zapnuté. Že je po provozní době, se tu neprojeví: v noci po lyžování zůstává areál „otevřen“.
  const state = (a: Record<string, string>) => (runs ? parseState(a) : false);
  const pins = [...html.matchAll(/<button\b[^>]*class="pin pin-(lift|slope)\b[^>]*>\s*<span>([^<]*)<\/span>/g)].map((m) => ({ kind: m[1]!, code: text(m[2]!), a: attrs(m[0].slice(0, m[0].indexOf('>') + 1)) }));
  const pistes = pins.filter((x) => x.kind === 'slope').map(({ code, a }): PisteInfo => {
    const id = `sjezdovka:${code.toLowerCase()}`, known = CATALOG.pistes.find((x) => x.id === id), difficulty = Object.hasOwn(LEVEL, a['data-level'] ?? '') ? LEVEL[a['data-level']!]! : known?.difficulty;
    if (!/^\d{1,2}[a-z]?$/i.test(code) || !difficulty) throw bad(`neznámá sjezdovka „${code}“ (${a['data-level'] ?? 'bez obtížnosti'})`);
    return { id, code: code.toLowerCase(), name: a['data-name'] || known?.name || `Sjezdovka ${code}`, difficulty, lengthM: Number(a['data-len']) || null, lit: false, open: state(a), snowCm: null, snowType: null };
  });
  const lifts = pins.filter((x) => x.kind === 'lift').map(({ code, a }): LiftInfo => {
    if (!/^[A-Z]{1,2}\d?$/.test(code)) throw bad(`neznámý vlek „${code}“`);
    return { id: `vlek:${code.toLowerCase()}`, code, name: a['data-name'] || `Vlek ${code}`, lengthM: null, perHour: null, seats: null, open: state(a) };
  });
  if (pistes.length < 5 || lifts.length < 3) throw bad(`v mapě je jen ${pistes.length} sjezdovek a ${lifts.length} vleků`);
  // jedna nejasná tečka je výjimka, samé nejasné znamenají jinou stránku
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw bad('stavu sjezdovek a vleků nerozumíme');
  const snow = text(html.match(/<small>Sníh<\/small>\s*<b[^>]*>([\s\S]*?)<\/b>/)?.[1] ?? '').match(/^(\d{1,3})(?:\s*[–-]\s*(\d{1,3}))?\s*cm$/);
  return {
    updated: parseUpdated(text(html.match(/<div class="live-updated">([\s\S]*?)<\/div>/)?.[1] ?? ''), now),
    hours: h ? { from: `${h[1]!.padStart(2, '0')}:${h[2]}`, to: `${h[3]!.padStart(2, '0')}:${h[4]}` } : null,
    snow: snow && Number(snow[2] ?? snow[1]) > 0 ? `${snow[2] ? `${snow[1]}–${snow[2]}` : snow[1]}\u00a0cm` : null, pistes, lifts,
  };
}

/* ---------- načtení ---------- */
const clock = (t: number) => prague(t).hhmm.replace(/^0/, '');
/** Sníh za celý areál a u stavu, který není z dneška, i kdy ho areál naposledy změnil. */
export function message(x: Page, now: number): string | null {
  const today = prague(now).date, u = x.updated;
  return [x.snow && `Areál hlásí ${x.snow} sněhu.`, u && u.date !== today && `Stav sjezdovek areál naposledy upravil ${dayMonth(u.date)}${u.at === null ? '' : ` v\u00a0${clock(u.at)}.`}`].filter(Boolean).join(' ') || null;
}
async function load(now: number): Promise<ResortData> {
  const page = await attempt(cached('praded:stav', 5 * MIN, async () => parsePage(await getText(AREAL), now))), x = val(page), u = x?.updated ?? null;
  const stale = !!u && Date.parse(prague(now).date) - Date.parse(u.date) > STALE_DAYS * DAY, known = <T extends { open: boolean | null }>(a: T[]): T[] => (stale ? a.map((y) => ({ ...y, open: null })) : a);
  const error = [err(page), stale && `resortpraded.cz neaktualizoval stav sjezdovek od ${u.date}`].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Resort Praděd', url: AREAL, ok: !error, fetchedAt: at(page), dataAt: u?.at ?? null, ...(error ? { error } : {}) }];
  return {
    resort: {
      // večer se tu nelyžuje; plán po dnech ani datum konce sezony areál nezveřejňuje
      hoursDay: x?.hours ?? HOURS, hoursEvening: null, message: x && !stale ? message(x, now) : null, summed: true,
      pistes: known(merge(CATALOG.pistes, x?.pistes ?? null)), lifts: known(merge(CATALOG.lifts, x?.lifts ?? null)), plan: [], seasonEnd: null,
    },
    sources,
  };
}

export const praded: Areal = {
  load,
  orp: '8120',   // Rýmařov (Malá Morávka); jen horní stanice Velkého Václaváku leží už pod Šumperkem
  stations: [
    { id: 'vrchol', name: 'Praděd', elevation: 1490, wsi: '0-203-0-11735', rainWsi: '0-203-0-11735' },
    // V areálu ani na Pradědu sníh ČHMÚ neměří. Malý Děd je na stejném hřebeni 2 km severně od Pradědu, výškou mezi dolními a horními stanicemi vleků.
    { id: 'stred', name: 'Malý Děd', elevation: 1367, wsi: '0-203-0-20201004002', rainWsi: null },
    // jižní konec hřebene, 4 km od Ovčárny; jen sníh pro mapu
    { id: 'snih', name: 'Jelení studánka', elevation: 1238, wsi: '0-203-0-20202012001', rainWsi: null },
  ],
  // jedna kamera na holidayinfo.cz; odkazuje na ni sám areál, kde stojí, ale nepíše, proto není na mapě
  cameras: [{ id: 'praded', name: 'Praděd', place: 'Ski areál Praděd', pageUrl: 'https://holidayinfo.cz/cs/camera/praded', snapshot: null, allowed: false }],
};
