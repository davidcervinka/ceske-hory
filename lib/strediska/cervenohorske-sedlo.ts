/**
 * Červenohorské sedlo (cervenohorskesedlo.eu; doména .cz má neplatný certifikát). Stav vleků a sjezdovek je ve dvou tabulkách na jedné stránce,
 * provozní doba a oznámení včetně večerního lyžování jsou na úvodní.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { parseDays } from './kouty.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const SEDLO = 'https://cervenohorskesedlo.eu', STAV = `${SEDLO}/vleky-a-lanovky/`;
const MIN = 60_000, DAY = 86_400_000;
export const HOURS: Hours = { from: '08:30', to: '16:00' };
/** Beze změny může tabulka vydržet týdny, když jede všechno. Po měsíci už jí ale nevěříme: tak by po sezoně zůstala „v provozu“ až do léta. */
const STALE = 30 * DAY;

/* ---------- známý seznam ---------- */
const SEVER = 'Severní svahy', JIH = 'Jižní svahy';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats: null, open: null, area, ...x });
/**
 * Kódy, názvy, délky a kapacity z tabulek areálu z 30. 12. 2026, rozdělení na sever a jih z malované mapy a ceníku. Stav z tohoto seznamu nikdy neplyne.
 * Osvětlená je podle reflektorů na malované mapě jen Žlutá, vede k ní vlek C; na které sjezdovce se večer jezdí, v oznámení nestojí.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(SEVER, '1', 'Červená', 'cervena', 750), p(SEVER, '1a', 'Padáky', 'cervena', 1250), p(SEVER, '2', 'Modrá', 'modra', 900), p(SEVER, '2a', 'Modrá prodloužená', 'modra', 1350),
    p(SEVER, '3', 'Žlutá', 'modra', 910, true), p(SEVER, '3a', 'Žlutá spojka', 'modra', 190), p(JIH, '4', 'Jižní svah', 'modra', 450), p(JIH, '5', 'Jižní svah', 'modra', 440),
  ],
  lifts: [
    l(SEVER, 'A', 'Lanovka Velký Klínovec', 1050, 2400, { seats: 4 }), l(SEVER, 'B', 'Tatrapoma H130 II.', 750, 900), l(SEVER, 'C', 'Doppelmayr I.', 450, 900, { lit: true }), l(SEVER, 'D', 'Tatrapoma F', 200, 500),
    l(JIH, 'E', 'Lanový vlek, dětský park', 60, 100), l(JIH, 'F', 'Doppelmayr III.', 500, 800), l(JIH, 'G', 'SKI BAG', 180, 350), l(JIH, 'H', 'Doppelmayr II.', 400, 450),
  ],
};
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

/* ---------- tabulky ---------- */
export type Stav = 'jede' | 'vikend' | 'stoji';
/** Popisek ikony a její tvar (fajfka, křížek) musí říkat totéž. Neznámé slovo je null, nikdy „mimo provoz“. */
export function parseState(cell: string): Stav | null {
  const word = ({ 'v provozu': 'jede', 'vikendovy provoz': 'vikend', 'mimo provoz': 'stoji' } as const)[fold(text(cell.match(/title="([^"]*)"/)?.[1] ?? ''))] ?? null, shape = cell.match(/fa-circle-(check|xmark)/)?.[1];
  return word && (!shape || (shape === 'check') === (word !== 'stoji')) ? word : null;
}
/** Žlutou má areál v tabulce zvlášť, na malované mapě jsou ale 3 i 3a modré. */
const BARVA: Record<string, Difficulty> = { blue: 'modra', yellow: 'modra', red: 'cervena', black: 'cerna' };
type Cells = Record<string, string>;
function tables(html: string): Cells[][] {
  const t = [...html.matchAll(/<table class="vleky-table"[^>]*>([\s\S]*?)<\/table>/g)].map((m) => [...m[1]!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)]
    .map((r) => Object.fromEntries([...r[1]!.matchAll(/<td[^>]*data-label="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g)].map((c) => [fold(text(c[1]!)), c[2]!]))).filter((c) => Object.keys(c).length));
  if (t.length !== 2) throw new Error(`cervenohorskesedlo.eu: na stránce jsou ${t.length} tabulky místo dvou`);
  return t;
}
const metres = (s: string | undefined) => { const n = text(s ?? '').match(/^(\d[\d ]*) ?(?:m|os\.)/)?.[1]; return n ? Number(n.replace(/ /g, '')) : null; };
/** „Sjezdovka 2a modrá prodloužená“ → „Modrá prodloužená“, číslo má mapa zvlášť */
const title = (s: string) => { const t = text(s).replace(/^Sjezdovka \d+\w? /, '').replace('Lanová dráha', 'Lanovka'); return t.charAt(0).toUpperCase() + t.slice(1); };
type Row<T> = Omit<T, 'open'> & { stav: Stav | null };
export interface Page { pistes: Row<PisteInfo>[]; lifts: Row<LiftInfo>[]; savedAt: number | null }
export function parsePage(html: string): Page {
  const [up, down] = tables(html), code = (c: Cells) => { const k = text(c.oznaceni ?? ''); if (!/^\d+[a-z]?$|^[A-Z]$/.test(k) || c.stav === undefined) throw new Error('cervenohorskesedlo.eu: tabulka má jiné sloupce'); return k; };
  if (up!.length < 5 || down!.length < 5) throw new Error(`cervenohorskesedlo.eu: v tabulkách je jen ${up!.length} vleků a ${down!.length} sjezdovek`);
  const lifts = up!.map((c): Row<LiftInfo> => {
    const k = code(c), { open: _, ...known } = CATALOG.lifts.find((x) => x.code === k) ?? l('', k, '', 0, 0); if (!known.area) delete known.area;
    return { ...known, name: title(c.typ ?? '') || known.name, lengthM: metres(c.delka), perHour: metres(c.kapacita), stav: parseState(c.stav!) };
  });
  const pistes = down!.map((c): Row<PisteInfo> => {
    const k = code(c), { open: _, ...known } = CATALOG.pistes.find((x) => x.code === k) ?? { ...p('', k, '', 'modra', 0), difficulty: undefined, area: undefined }, difficulty = BARVA[c.narocnost?.match(/narocnost-(?!color)(\w+)/)?.[1] ?? ''] ?? known.difficulty;
    if (!difficulty) throw new Error(`cervenohorskesedlo.eu: neznámá obtížnost sjezdovky ${k}`);
    return { ...known, name: title(c.sjezdovka ?? '') || known.name, difficulty, lengthM: metres(c.delka), stav: parseState(c.stav!) };
  });
  if ([...pistes, ...lifts].filter((x) => x.stav === null).length > 5) throw new Error('cervenohorskesedlo.eu: stavu v tabulkách nerozumíme');
  // Tabulky jsou součást stránky: polská a anglická mají vlastní, naposledy uložené v lednu 2026, a taky stav z té doby. Čas uložení české je proto čas, kdy areál naposledy sáhl na stav.
  const saved = Date.parse(html.match(/property="article:modified_time" content="([^"]+)"/)?.[1] ?? '');
  return { pistes, lifts, savedAt: Number.isFinite(saved) ? saved : null };
}

/* ---------- víkendový provoz ---------- */
/** státní svátky v sezoně mimo vánoční prázdniny; Velký pátek a Velikonoční pondělí na příští tři zimy */
const SVATKY = ['2027-03-26', '2027-03-29', '2028-04-14', '2028-04-17', '2029-03-30', '2029-04-02'];
/**
 * „Víkendový provoz“ areál v oznámení vysvětlil jako provoz o víkendech od 8:30 do 16:00. Sobota a neděle je tedy ano a obyčejný všední den ne;
 * jestli tak jezdí i o svátcích a vánočních prázdninách, nikde nepíše, a proto je to null.
 */
export function weekend(date: string): boolean | null {
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay(), md = date.slice(5);
  return wd === 0 || wd === 6 ? true : md >= '12-23' || md <= '01-02' || md === '11-17' || SVATKY.includes(date) ? null : false;
}
export const openOn = (s: Stav | null, date: string): boolean | null => (s === 'vikend' ? weekend(date) : s && s === 'jede');

/* ---------- úvodní stránka ---------- */
const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(String.raw`(?:\bod )?${T} ?(?:-|do|az) ?${T}(?: ?h(?:od(?:in)?)?\b\.?)?`), DNY = ['nedel', 'pondel', 'uter', 'stred', 'ctvrt', 'pat', 'sobot'];
const hhmm = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`, iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const span = (s: string): Hours | null => { const m = s.match(SPAN); return m && { from: hhmm(m[1]!, m[2]!), to: hhmm(m[3]!, m[4]!) }; };
/**
 * „Od pondělí 28.12. do středy 30.12.2026 od 17:30 do 20:30“ → dny od dneška a hodiny; null = nerozumíme.
 * Den v týdnu musí k datu sedět, jinak je v textu překlep. S rokem platí dny jen v tom roce, aby zapomenuté oznámení za rok neožilo.
 */
export function parseEvening(raw: string, now: number): { days: string[]; hours: Hours } | null {
  const s = fold(raw), hours = span(s); if (!hours || /nebud|zrus|nekon|mimo provoz|krome/.test(s)) return null;
  const today = prague(now).date, dates = [...s.matchAll(/(?:\b([a-z]+) )?(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?/g)], last = dates.at(-1), year = last?.[4] ? Number(last[4]) : null;
  for (const [, name = '', d, m] of dates) {
    const wd = DNY.findIndex((x) => name.startsWith(x)); if (wd < 0) continue;
    const y = year ? year - (Number(m) > Number(last![3]) ? 1 : 0) : Number(today.slice(0, 4)), fits = (q: number) => new Date(Date.UTC(q, Number(m) - 1, Number(d), 12)).getUTCDay() === wd;
    if (year ? !fits(y) : ![y - 1, y, y + 1].some(fits)) return null;
  }
  const days = parseDays(s.replace(SPAN, ' ').replace(new RegExp(String.raw`\b(?:${DNY.join('|')})[a-z]{0,3} (?=\d)`, 'g'), '').replace(/(\d{1,2}\.) ?\d{4}/g, '$1').replace(/^\s*(?:v|ve) (?=\d)/, '').replace(/[\s,:-]+$/, '').replace(/\s+/g, ' '), now);
  const end = year ? iso(year, Number(last![3]), Number(last![2])) : null;
  return days && { days: end ? days.filter((x) => x <= end) : days, hours };
}
export interface Home { hours: Hours | null; when: 'denne' | 'vikend' | 'zavreno' | null; evening: { days: string[]; hours: Hours } | null; quotes: string[] }
const PROVOZ = /provoz|lyzov|sjezdov|lanov|vlek|zavren|zrusen|oteviraci/;
/** Věta „V provozu sjezdovky 2, 2a, 3, 3a“ opakuje tabulku a zaostává za ní, neopisujeme ji ani podle ní stav neměníme. */
const VYCET = /^v provozu (?:jsou )?(?:sjezdovk\w*|trat\w*)[ :]*[\d\sa,]+\.?$/;
export function parseHome(html: string, now: number): Home {
  const box = [...html.matchAll(/info-box-title">([\s\S]*?)<\/p>\s*(?:<p class="kt-blocks-info-box-text">([\s\S]*?)<\/p>)?/g)].map((m) => [text(m[1]!), text(m[2] ?? '')] as const).find(([t, x]) => /provoz|zavren/.test(fold(`${t} ${x}`)));
  const hero = text(html.match(/<\/h1>\s*<p class="kt-adv-heading[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '');
  if (!box && !hero) throw new Error('cervenohorskesedlo.eu: úvodní stránka vypadá jinak');
  const quotes: string[] = [], [name, body] = box ?? ['', ''], about = fold(body).replace(SPAN, '').replace(/[ ,:]+$/, ''), closed = (s: string) => /mimo provoz|\bzavren|ukoncen/.test(fold(s));
  let when: Home['when'] = !box ? null : closed(`${name} ${body}`) ? 'zavreno' : /^(?:denne|)$/.test(about) ? 'denne' : /^(?:jen |pouze )?(?:o |ve? )?vikend\w*$|^so(?:bota)? ?(?:-|,|a) ?ne(?:dele)?$/.test(about) ? 'vikend' : null;
  if (box && when !== 'denne') quotes.push(`${name} ${body}`);
  if (hero && !VYCET.test(fold(hero))) { quotes.push(hero); if (/^(?:ski)?(?:areal )?(?:je )?(?:dnes )?(?:mimo provoz|zavren)/.test(fold(hero))) when = 'zavreno'; }
  let evening: Home['evening'] = null;
  for (const m of html.matchAll(/<h5 class="entry-title">([\s\S]*?)<\/h5>[\s\S]*?<div class="entry-content">([\s\S]*?)<\/div>/g)) {
    const head = text(m[1]!), body = text(m[2]!), e = /vecern/.test(fold(head)) ? parseEvening(body, now) : null;
    if (e) evening ??= e; else if (PROVOZ.test(fold(`${head} ${body}`))) quotes.push(`${head}: ${body}`);   // čemu nerozumíme, to nepočítáme, jen ocitujeme
  }
  return { hours: span(fold(body)), when, evening, quotes };
}

/* ---------- načtení ---------- */
const MESICE = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const day = (d: string) => `${Number(d.slice(8))}. ${MESICE[Number(d.slice(5, 7)) - 1]}`;
async function load(now: number): Promise<ResortData> {
  // den je v klíči: večery se počítají od dneška, včerejší výsledek by po půlnoci neplatil
  const { date } = prague(now), [page, home] = await Promise.all([
    attempt(cached('cervenohorske-sedlo:stav', 5 * MIN, async () => parsePage(await getText(STAV)))),
    attempt(cached(`cervenohorske-sedlo:uvod:${date}`, 30 * MIN, async () => parseHome(await getText(`${SEDLO}/`), now))),
  ]);
  const s = val(page), h = val(home), savedAt = s?.savedAt ?? null, saved = savedAt === null ? null : prague(savedAt), stale = savedAt !== null && now - savedAt > STALE;
  // Co říká úvodní stránka o celém areálu: o víkendovém provozu platí totéž co u jednotlivých vleků, a když píše „mimo provoz“ a tabulka ne, nevíme, co z toho je starší.
  const all = h?.when === 'zavreno' ? null : h?.when === 'vikend' ? weekend(date) : true;
  const live = <T>({ stav, ...x }: Row<T>) => { const open = stale ? null : openOn(stav, date); return { ...x, open: open && all !== true ? all : open } as unknown as T; };
  const pistes = merge(CATALOG.pistes, s?.pistes.map((x) => live<PisteInfo>(x)) ?? null), lifts = merge(CATALOG.lifts, s?.lifts.map((x) => live<LiftInfo>(x)) ?? null);
  const error = [err(page), stale && `cervenohorskesedlo.eu: tabulky nikdo neupravil od ${day(saved!.date)}`].filter(Boolean).join('; ');
  // „data z 7:06“ dává smysl jen dnes; starší úpravu napíšeme i s datem do zprávy
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Červenohorské sedlo', url: STAV, ok: !error, fetchedAt: at(page), dataAt: saved?.date === date ? savedAt : null, ...(error ? { error } : {}) }];
  const only = [...(s?.lifts ?? []), ...(s?.pistes ?? [])].filter((x) => x.stav === 'vikend').map((x) => x.code), own = [
    only.length > 0 && `Jen víkendový provoz: ${only.join(', ')}.`,
    saved && saved.date !== date && `Stav sjezdovek a vleků areál naposledy upravil ${day(saved.date)}.`,
  ].filter(Boolean).join(' '), quote = h?.quotes.length ? shorten(h.quotes.map((x) => x.replace(/[^.!?]$/, '$&.')).join(' ')) : null;
  const evening = h?.evening?.days.length ? h.evening : null;
  return {
    resort: {
      hoursDay: h?.hours ?? HOURS, hoursEvening: evening?.hours ?? null, ...(evening && { eveningDays: evening.days }),
      ...(own ? { message: quote ? `${own} Areál píše: „${quote.replace(/["„“”]/g, '')}“` : own, summed: true as const } : { message: quote }),
      // plán po dnech ani konec sezony areál nezveřejňuje
      pistes, lifts, plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
/** snímek i přehrávač, jak je areál vkládá na svůj web */
const wcl = (n: number) => ({ ...still(`https://www.webcamlive.cz/camera_image.php?idCamera=${n}&width=800`), player: `https://media.webcamlive.cz/webcamlive/play.html?autoplay=false&mute=true&id=cam${n}` });
const cam = (id: string, name: string, place: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl: `${SEDLO}/webkamery/`, snapshot: null, allowed: false, ...x });

export const cervenohorskeSedlo: Areal = {
  load,
  orp: '7102',   // Jeseník: lanovka a vleky B a D. Hranice s ORP Šumperk (7111) vede přes sedlo, vleky C, F a G už stojí za ní
  stations: [
    // Červená hora stanici nemá. Malý Děd je 5 km jihovýchodně a o 34 m výš; u čísel je vždy jeho jméno.
    { id: 'vrchol', name: 'Malý Děd', elevation: 1367, wsi: '0-203-0-20201004002', rainWsi: null },
    // přímo na sedle, ale jen sníh a déšť; teplotu tu ČHMÚ neměří, platí předpověď. Číslo na webu areálu nemá čas ani původ, proto ho nebereme.
    { id: 'snih', name: 'Červenohorské sedlo', elevation: 1010, wsi: '0-203-0-20404066002', rainWsi: null },
  ],
  cameras: [cam('severni-svahy', 'Severní svahy', SEVER, wcl(559)), cam('zluta', 'Žlutá sjezdovka', SEVER, wcl(815)), cam('sedacka', 'Sedačka, nástup', SEVER)],
};
