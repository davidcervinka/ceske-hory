/**
 * Skiareál Kamenec v Jablonci nad Jizerou (skikamenec.cz). Sjezdovky, vleky, výška sněhu i provozní doba na osm dní dopředu jsou v postranních blocích každé stránky, stačí tedy úvodní.
 * Kdy se stav naposledy změnil, areál neuvádí a hlavička serveru říká jen čas dotazu. Zapomenutý stav proto poznáme jen nepřímo: podle data poslední denní zprávy v historii areálu.
 * Nápis „Skiareál uzavřen“ se řídí hodinami, po 16:00 svítí i v den, kdy se jezdilo. O sjezdovkách nic neříká a nečteme ho.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, StationReading } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live, still } from './kamera.ts';
import { pragueStamp } from './jizerky.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KAMENEC = 'https://skikamenec.cz', HISTORIE = `${KAMENEC}/historie-skiarealu`, TEPLOMERY = 'https://meteo.skikamenec.cz/thermometers/';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, HOURS: Hours = { from: '08:00', to: '16:00' };   // denní provoz podle přepravních podmínek areálu

const p = (slug: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${slug}`, code, name, difficulty, lengthM, lit, open: null });
const l = (slug: string, code: string, name: string, lengthM: number, perHour: number, lit = false): LiftInfo => ({ id: `vlek:${slug}`, code, name, lengthM, perHour, seats: null, open: null, lit });
/**
 * Názvy, barvy, délky, kapacity a osvětlení ze stránek /lyzarske-trate a /vleky-a-lanovky. Čísla areál nepoužívá, značky jsou naše zkratky názvů.
 * Dětská je na webu modrá; svou barvu má proto, že 35 m u dolní stanice samo o sobě neznamená, že se na Kamenci jezdí.
 * Který vlek jezdí večer, areál nepíše: k jediné osvětlené Červené I. vede jen LV 1000.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('cervena-1', 'Č1', 'Červená I.', 'cervena', 1040, true), p('cervena-2', 'Č2', 'Červená II.', 'cervena', 1150), p('modra-1', 'M1', 'Modrá I.', 'modra', 1230),
    p('cervena-3', 'Č3', 'Červená III.', 'cervena', 530), p('modra-2', 'M2', 'Modrá II.', 'modra', 600), p('detska', 'D', 'Dětská', 'detska', 35),
  ],
  lifts: [l('lv', 'L', 'LV 1000', 980, 1165, true), l('fp', 'T', 'Tatrapoma FP', 480, 550), l('lpve', 'P', 'LPVE 1,5 - 100', 35, 600)],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- sjezdovky, vleky, běžecká trať ---------- */
/** Barva štítku (třída) a slovo musí říkat totéž. Co neznáme, co si odporuje a co je jen „částečně“, je null, nikdy „zavřeno“. */
export function parseState(kind: string | undefined, word: string): boolean | null {
  const w = fold(word), says = /^(?:otevren[aoy]?|v provozu)$/.test(w) ? true : /^(?:(?:za|u)vren[aoy]?|mimo provoz)$/.test(w) ? false : null;
  return says !== null && kind === (says ? 'open' : 'closed') ? says : null;
}
interface Row { name: string; level: string; kind: string | undefined; word: string }
function rows(html: string, label: string): Row[] {
  const t = html.match(new RegExp(`<table class="ski-table ski-table--list" aria-label="${label}">([\\s\\S]*?)</table>`))?.[1]; if (t === undefined) throw new Error(`skikamenec.cz: na stránce chybí ${label.toLowerCase()}`);
  return [...t.matchAll(/<tr><th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g)].map((m) => {
    const s = m[2]!.match(/<span class="ski-status(?: ski-status--([\w-]+))?">([\s\S]*?)<\/span>/); if (!s) throw new Error(`skikamenec.cz: u „${text(m[1]!)}“ chybí stav`);
    return { name: text(m[1]!), level: decode(m[2]!.match(/class="ski-difficulty[^>]*aria-label="([^"]*)"/)?.[1] ?? ''), kind: s[1], word: text(s[2]!) };
  });
}
const DIFF: Record<string, Difficulty> = { lehka: 'modra', stredni: 'cervena', tezka: 'cerna' };
/** odd = stavy, kterým nerozumíme, doslova; nordic = běžecká trať, kterou do mapy nemáme z čeho nakreslit */
export interface Page { pistes: PisteInfo[]; lifts: LiftInfo[]; odd: string[]; nordic: string[]; snow: { cm: number; type: string | null } | null; days: Day[] }
export function parsePage(html: string): Page {
  const odd: string[] = [], state = (r: Row, what: string) => { const open = parseState(r.kind, r.word); if (open === null && r.word) odd.push(`U ${what} ${r.name} areál uvádí „${r.word}“.`); return open; };
  const pistes = rows(html, 'Sjezdovky').map((r): PisteInfo => {
    const known = CATALOG.pistes.find((x) => x.name === r.name), difficulty = known?.difficulty ?? DIFF[fold(r.level)];
    if (!difficulty) throw new Error(`skikamenec.cz: neznámá obtížnost „${r.level}“ (${r.name})`);
    return { ...(known ?? { id: `sjezdovka:${slug(r.name)}`, code: r.name.slice(0, 1).toUpperCase(), name: r.name, difficulty, lengthM: null, lit: false }), open: state(r, 'sjezdovky') };
  });
  const lifts = rows(html, 'Vleky').map((r): LiftInfo => ({ ...(CATALOG.lifts.find((x) => x.name === r.name) ?? { id: `vlek:${slug(r.name)}`, code: r.name.slice(0, 1).toUpperCase(), name: r.name, lengthM: null, perHour: null, seats: null, lit: false }), open: state(r, 'vleku') }));
  if (pistes.length < 3 || !lifts.length) throw new Error(`skikamenec.cz: na stránce je jen ${pistes.length} sjezdovek a ${lifts.length} vleků`);
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw new Error('skikamenec.cz: stavu na stránce nerozumíme');
  // zavřená běžecká trať za řeč nestojí, zbytek ano; tabulka v bloku nemusí být vůbec
  const nordic = /aria-label="Běžecké tratě"/.test(html) ? rows(html, 'Běžecké tratě').filter((r) => r.kind === 'open' || r.kind === 'partial').map((r) => `U běžecké tratě ${r.name} areál uvádí „${r.word}“.`) : [];
  const box = html.match(/ski-summary__number">\s*(\d+) ?cm\s*<\/strong>\s*<span class="ski-summary__label">Sníh na sjezdovkách<\/span>(?:\s*<span>([^<]*)<\/span>)?/);
  return { pistes, lifts, odd, nordic, snow: box ? { cm: Number(box[1]), type: text(box[2] ?? '') || null } : null, days: parseDays(html) };
}

/* ---------- provozní doba ---------- */
/** jeden den rozpisu; den i večer null = areál ten den nejezdí; reason = mimořádné sdělení */
export interface Day { date: string; day: Hours | null; evening: Hours | null; reason: string }
function span(s: unknown): Hours | null {
  const w = text(String(s ?? '')); if (!w || /^[-–—]$/.test(w)) return null;
  const m = w.match(/^(\d{1,2})[:.](\d\d) ?[-–] ?(\d{1,2})[:.](\d\d)$/); if (!m) throw new Error(`skikamenec.cz: provozní době „${w}“ nerozumíme`);
  return { from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` };
}
/** Rozpis na osm dní, z kterého stránka sama počítá nápis „uzavřen“. Večery (středa, pátek, sobota a svátky podle areálu) jsou v něm s datem. */
export function parseDays(html: string): Day[] {
  const raw = html.match(/data-scs-hours="([^"]*)"/)?.[1]; if (raw === undefined) return [];
  const { days } = JSON.parse(decode(raw)) as { days?: { from: number; to: number; hours: unknown[]; reason?: string }[] };
  return (days ?? []).map((d) => ({ date: prague(((d.from + d.to) / 2) * 1000).date, day: span(d.hours[0]), evening: span(d.hours[1]), reason: text(d.reason ?? '') }));
}

/* ---------- historie: datum poslední zprávy a rozsah výšky sněhu ---------- */
export interface Report { date: string; min: number | null; max: number | null; off: number | null }
/** Areál sem zapisuje jednou za den nebo dva. Bere se nejnovější řádek, ať je tabulka seřazená jakkoli. */
export function parseReport(html: string): Report {
  const all = [...html.matchAll(/<th scope="row">\s*(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((m): Report => {
    const t = text(m[4]!), cm = (k: string) => { const x = t.match(new RegExp(`${k}: (\\d+) ?cm`)); return x ? Number(x[1]) : null; };
    return { date: `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`, min: cm('Sníh na tratích – minimum'), max: cm('Sníh na tratích – maximum'), off: cm('Sníh mimo tratě') };
  });
  if (!all.length) throw new Error('skikamenec.cz: v historii nejsou žádné zprávy');
  return all.reduce((a, b) => (b.date > a.date ? b : a));
}
const age = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY;
/** V prosinci 2026 bývaly mezi zprávami nejvýš dva dny, před sezonou pět. Po deseti dnech ticha otevřeným sjezdovkám nevěříme; zavřený areál zprávy psát nemusí. */
export function doubt(x: Page, r: Report | null, date: string): string | null {
  return r && [...x.pistes, ...x.lifts].some((y) => y.open) && age(r.date, date) > 10 ? `skikamenec.cz: poslední zpráva areálu je z ${Number(r.date.slice(8))}. ${Number(r.date.slice(5, 7))}. ${r.date.slice(0, 4)}, stav je nejspíš zapomenutý` : null;
}

/* ---------- teploměry ---------- */
/** Stránka teploměrů, na kterou areál odkazuje, má sloupec pro každý z nich a u každé hodnoty čas. Kde stojí třetí („maly-vlek“), areál nepíše. Výšky jsou z terénu ČÚZK u stanic vleku LV 1000. */
const SENSORS: { key: string; id: 'stred' | 'dole'; name: string; elevation: number }[] = [
  { key: 'horni-stanice', id: 'stred', name: 'Kamenec, horní stanice', elevation: 679 }, { key: 'dolni-stanice', id: 'dole', name: 'Kamenec, dolní stanice', elevation: 454 },
];
export function parseTemps(html: string): StationReading[] {
  const head = html.match(/Teplotn[ií] [uú]daje v \d\d:\d\d:\d\d (\d\d)\.(\d\d)\.(\d{4})/); if (!head) throw new Error('meteo.skikamenec.cz: chybí datum měření');
  const out = SENSORS.flatMap((s): StationReading[] => {
    const part = html.split(`<b>${s.key}</b>`)[1]?.split('</table>')[0], seen = new Set<number>();
    const pts = [...(part ?? '').matchAll(/<td[^>]*>(\d\d)\.(\d\d)\. (\d\d):(\d\d):(\d\d)<\/td><td[^>]*>(?:<[^>]+>)*(-?\d+(?:\.\d+)?)</g)].flatMap((m) => {
      // rok řádky nemají; začátkem ledna jsou mezi nimi ještě prosincové
      const year = Number(head[3]) - (Number(m[2]) > Number(head[2]) ? 1 : 0), t = pragueStamp(`${year}${m[2]}${m[1]}`, `${m[3]}${m[4]}${m[5]}`), temp = Number(m[6]);
      return t !== null && temp > -45 && temp < 45 ? [{ t, temp, snowCm: null }] : [];
    }).sort((a, b) => b.t - a.t);
    const now = pts[0]; if (!now) return [];
    // čidlo píše po čtvrt hodině, do průběhu stačí poslední hodnota z každé hodiny
    const history = pts.filter((x) => { const h = Math.floor(x.t / HOUR); return !seen.has(h) && seen.add(h); }).reverse();
    return [{ id: s.id, name: s.name, elevation: s.elevation, owner: 'areal', at: now.t, temp: now.temp, snowCm: null, humidity: null, windKmh: null, gustKmh: null, windDir: null, snowChange24h: null, precip1h: null, history }];
  });
  if (!out.length) throw new Error('meteo.skikamenec.cz: teploty na stránce nejsou');
  return out;
}

/* ---------- zpráva ---------- */
const DNY = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'];
const named = (date: string) => `${DNY[new Date(`${date}T12:00:00Z`).getUTCDay()]} ${Number(date.slice(8))}. ${Number(date.slice(5, 7))}.`;
const dot = (s: string) => s.replace(/[^.!?]$/, '$&.');
/** Vlastními slovy z čísel na webu; rozsah sněhu jen z čerstvé zprávy (dnešní, nebo nejvýš předvčerejší) */
export function message(x: Page, r: Report | null, date: string): string | null {
  const out: string[] = [], today = x.days.find((d) => d.date === date), fresh = r && age(r.date, date) <= 2 ? r : null, tech = /^technick/.test(fold(x.snow?.type ?? ''));
  const cm = fresh?.min && fresh.max ? (fresh.min === fresh.max ? `${fresh.min}` : `${fresh.min} až ${fresh.max}`) : x.snow?.cm ? `${x.snow.cm}` : null;
  if (today?.reason) out.push(`K dnešnímu provozu areál píše: „${dot(today.reason)}“`);
  if (cm) out.push(`Areál hlásí na sjezdovkách ${cm} cm ${tech ? 'technického ' : ''}sněhu${x.snow?.type && !tech ? ` (${x.snow.type})` : ''}${fresh?.off != null ? `, mimo ně ${fresh.off} cm` : ''}.`);
  const off = x.days.filter((d) => d.date > date && !d.day);   // o těch dnech by jinak web soudil podle dneška
  if (off.length && off.length < x.days.length - 1) out.push(`Přes den se podle rozpisu nejezdí ${off.map((d) => named(d.date)).join(', ')}`);
  return shorten([...out, ...x.odd, ...x.nordic].join(' '), 320);
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [page, report, temps] = await Promise.all([
    // den je v klíči: včerejší stránka v mezipaměti nesmí po půlnoci rozhodovat o dnešku
    attempt(cached(`kamenec:stav:${date}`, 5 * MIN, async () => parsePage(await getText(`${KAMENEC}/`)))),
    attempt(cached('kamenec:historie', 60 * MIN, async () => parseReport(await getText(HISTORIE)))),
    attempt(cached('kamenec:teploty', 10 * MIN, async () => parseTemps(await getText(TEPLOMERY)))),
  ]);
  const x = val(page), r = val(report), why = x && doubt(x, r, date), ok = x && !why ? x : null, error = err(page) ?? why ?? undefined;
  const today = ok?.days.find((d) => d.date === date), next = ok?.days.find((d) => d.date >= date && d.evening), evening = today?.evening ?? next?.evening ?? null;
  // rozpis na dnešek nemá žádné hodiny, ale seznam ukazuje otevřené sjezdovky: co z toho platí, nevíme
  const clash = !!today && !today.day && !today.evening && !!ok && [...ok.pistes, ...ok.lifts].some((y) => y.open);
  const onlyEvening = today && !today.day ? today.evening : null;
  const state = <Q extends PisteInfo | LiftInfo>(a: Q[]): Q[] => a.map((y) => (!ok || clash ? { ...y, open: null } : onlyEvening && y.open ? { ...y, hours: { day: onlyEvening, evening: onlyEvening } } : y));
  const said = ok && message(ok, r, date), sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Kamenec', url: `${KAMENEC}/`, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: today?.day ?? HOURS, hoursEvening: evening, ...(evening ? { eveningDays: ok!.days.filter((d) => d.date >= date && d.evening).map((d) => d.date) } : {}),
      message: clash ? shorten(`Podle provozní doby má areál dnes zavřeno, v seznamu ale nechal otevřené sjezdovky, proto stav neukazujeme. ${said ?? ''}`, 320) : said, summed: true,
      pistes: state(merge(CATALOG.pistes, x?.pistes ?? null)), lifts: state(merge(CATALOG.lifts, x?.lifts ?? null)), plan: [], seasonEnd: null,   // rozpis má jen hodiny; co který den pojede, ani konec sezony areál nezveřejňuje
    },
    sources, stations: (val(temps) ?? []).filter((s) => now - s.at! < 3 * HOUR),
  };
}

/** Všechny tři kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Skiareál Kamenec', pageUrl: `${KAMENEC}/kamery`, snapshot: null, allowed: false, ...x });

export const kamenec: Areal = {
  load,
  orp: '5104',   // Jilemnice, ověřeno bodovým dotazem do ČÚZK u obou stanic vleku
  // Teplotu měří areál sám nahoře i dole. ČHMÚ má poblíž jen srážkoměrnou stanici, z ní bereme přírodní sníh; leží necelé dva kilometry od areálu a skoro stejně vysoko jako vršek.
  stations: [{ id: 'snih', name: 'Vysoké nad Jizerou', elevation: 695, wsi: '0-203-0-10501078001', rainWsi: null }],
  cameras: [cam('panorama', 'Panorama od horní stanice', live('https://cams-1.netair.net/jablonec-nad-jizerou-kamenec-1/embed.html')), cam('vrch', 'Webkamera na vrchu Kamenec', still('https://www.hydronet.cz/kokrhac/now.jpg')), cam('pohled', 'Pohled z Kamence', still('https://www.hydronet.cz/jablonecek/now.jpg'))],
};
