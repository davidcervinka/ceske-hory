/** Nahoru Resort Rokytnice (rokytnice.nhr.cz): Horní Domky, Lysá hora a Dvoračky. Tabulky sjezdovek a vleků na stránce Svahy a lanovky dodává areálu Sitour CZ (Holidayinfo); čteme je jen z webu areálu. */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, get, tidy } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { decode, text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live as player } from './kamera.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const ROKYTNICE = 'https://rokytnice.nhr.cz', SVAHY = `${ROKYTNICE}/svahy`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' };

const p = (code: string, name: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit: false, open: null, snowCm: null, snowType: null });
const l = (code: string, name: string, lengthM: number, perHour: number | null, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null });
/** Známý seznam z tabulek areálu; stav doplňuje živá tabulka. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Turistická', 'modra', 2900), p('1a', 'Přibližovák', 'modra', 1300), p('1b', 'Kaprun I.', 'modra', 300), p('1c', 'Kaprun II.', 'modra', 300), p('1d', 'Svážná', 'modra', 300),
    p('2', 'Křížek', 'cervena', 400), p('3', 'Slalomák', 'cervena', 850), p('4', 'Dřevařská', 'cerna', 900), p('5', 'Červená', 'cervena', 2600), p('5a', 'Dědek', 'cervena', 330), p('6', 'Dvoračkovská', 'modra', 1700),
  ],
  lifts: [
    l('A1', 'Lanová dráha Horní Domky', 1240, 2000, 4), l('A2', 'Křížek', 404, 650), l('A3', 'Zalomený', 892, 900), l('A4', 'Montaz', 922, 900), l('A5', 'Lanová dráha Lysá hora', 2198, 2020, 4),
    l('A6', 'Kaprun I.', 340, 300), l('A7', 'Kaprun II.', 340, 300), l('A8', 'Dvoračky', 250, null), l('A9', 'Dětský lyžařský pás', 20, null),
  ],
};

/* ---------- tabulky ---------- */
const STAV: Record<string, boolean> = { 'otevřena': true, 'v provozu': true, 'zavřena': false, 'mimo provoz': false };
const IKONA: Record<string, boolean> = { 'toggle_small_green.png': true, 'toggle_small_pink.png': false };
const BARVA: Record<string, Difficulty> = { 'lehká': 'modra', 'střední': 'cervena', 'těžká': 'cerna' };
const look = <T>(map: Record<string, T>, key: string): T | null => (Object.hasOwn(map, key) ? map[key]! : null);
/** popisek obrázku v buňce, malými písmeny */
const title = (cell: string): string => decode(cell.match(/<img[^>]*\stitle="([^"]*)"/)?.[1] ?? '').trim().toLowerCase();
/** Slovo i barva přepínače musí říkat totéž. Jiné slovo (třeba omezený provoz) nebo rozpor = nevíme, nikdy ne „zavřeno“. */
export function parseState(cell: string): boolean | null {
  const word = look(STAV, title(cell)), icon = look(IKONA, cell.match(/<img[^>]*\ssrc="[^"]*?([^"/?]+)(?:\?[^"]*)?"/)?.[1] ?? '');
  return word === icon ? word : null;
}
const num = (cell: string | undefined): number | null => { const m = text(cell ?? '').match(/^(\d[\d ]*?)(?: m)?$/), n = m ? Number(m[1]!.replace(/ /g, '')) : 0; return n > 0 ? n : null; };
/** „Kaprun I. (dětský fun park)“ → „Kaprun I.“ */
const name = (cell: string): string => text(cell).replace(/\s*\([^)]*\)/g, '');
/** v poznámkách šablony jsou buňky navíc (zasněžování, noční provoz) i vypnuté části stránky */
const live = (html: string): string => html.replace(/<!--[\s\S]*?-->/g, '');

/** řádky tabulky s daným titulkem, buňky podle nadpisu sloupce */
function rows(html: string, caption: RegExp, cols: string[], min: number, what: string): Record<string, string>[] {
  const t = [...html.matchAll(/<table class="sitour-table[^>]*>([\s\S]*?)<\/table>/g)].map((m) => m[1]!).find((x) => caption.test(text(x.match(/<caption>([\s\S]*?)<\/caption>/)?.[1] ?? '')));
  const head = [...(t ?? '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]!));
  const r = [...(t ?? '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => c.length);
  if (r.length < min) throw new Error(`rokytnice.nhr.cz: v tabulce je jen ${r.length} ${what}`);
  if (cols.some((c) => !head.includes(c)) || r.some((c) => c.length !== head.length)) throw new Error(`rokytnice.nhr.cz: tabulka ${what} má jiné sloupce`);
  return r.map((c) => Object.fromEntries(head.map((h, i) => [h, c[i]!])));
}
export interface Svahy { pistes: PisteInfo[]; lifts: LiftInfo[]; snowCm: number | null }
/** Stránka Svahy a lanovky. Sníh je jeden údaj za celý areál, ne po tratích. */
export function parseSvahy(raw: string): Svahy {
  const html = live(raw), cols = ['Provoz', 'Označení', 'Název', 'Typ', 'Délka'];
  const pistes = rows(html, /^Sjezdovky$/i, cols, 8, 'sjezdovek').map((c): PisteInfo => {
    const code = text(c['Označení']!).toLowerCase(), known = CATALOG.pistes.find((x) => x.code === code), difficulty = look(BARVA, title(c.Typ!)) ?? known?.difficulty;
    if (!code || !difficulty) throw new Error(`rokytnice.nhr.cz: neznámá obtížnost „${title(c.Typ!)}“ (sjezdovka ${code})`);
    return { id: `sjezdovka:${code}`, code, name: name(c['Název']!), difficulty, lengthM: num(c['Délka']), lit: false, open: parseState(c.Provoz!), snowCm: null, snowType: null };
  });
  const lifts = rows(html, /^Vleky a lanovky$/i, [...cols, 'Kapacita os./hod'], 6, 'vleků').map((c): LiftInfo => {
    const code = text(c['Označení']!).toUpperCase(), type = text(c.Typ!).toLowerCase();
    if (!code) throw new Error('rokytnice.nhr.cz: vlek bez označení');
    // kapacita 0 u Dvoraček a dětského pásu znamená, že ji areál neuvádí
    return { id: `vlek:${code.toLowerCase()}`, code, name: name(c['Název']!), lengthM: num(c['Délka']), perHour: num(c['Kapacita os./hod']), seats: /^čtyřsedač/.test(type) ? 4 : (CATALOG.lifts.find((x) => x.code === code)?.seats ?? null), open: parseState(c.Provoz!) };
  });
  // jedno neznámé slovo je výjimka u jedné trati, samá neznámá znamenají jinou stránku
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw new Error('rokytnice.nhr.cz: stavu sjezdovek a vleků nerozumíme');
  const cm = html.match(/weather-widget-tiny-value">\s*(\d{1,3})(?:\s|&nbsp;)*cm\s*</)?.[1];
  return { pistes, lifts, snowCm: cm === undefined ? null : Number(cm) };
}

/* ---------- úvodní stránka ---------- */
export interface Home { running: boolean | null; hours: Hours | null; news: string[] }
/** Zimní rámeček „v provozu, 08:30 – 16:00“ a běžící zpráva, kterou areál nadřazuje ostatním údajům na webu. */
export function parseHome(raw: string): Home {
  const html = live(raw), box = html.match(/<div class="notification-box page-uvod winter">[\s\S]*?<div class="status">([\s\S]*?)<\/div>/)?.[1], t = text(box ?? '').toLowerCase();
  const news = [...new Set([...html.matchAll(/<span class="[^"]*semplice-marquee-text[^"]*">([\s\S]*?)<\/span>/g)].map((m) => text(m[1]!)))].flatMap((x) => x.split('|')).map((x) => x.trim()).filter(Boolean);
  if (box === undefined && !news.length) throw new Error('rokytnice.nhr.cz: na úvodní stránce chybí provozní doba i zpráva');
  const h = t.match(/(\d{1,2}):(\d\d)\s*[–-]\s*(\d{1,2}):(\d\d)/);
  return { running: /^v provozu/.test(t) ? true : /^(mimo provoz|zavřen|uzavřen)/.test(t) ? false : null, hours: h && { from: `${h[1]!.padStart(2, '0')}:${h[2]}`, to: `${h[3]!.padStart(2, '0')}:${h[4]}` }, news };
}
/** zpráva areálu v uvozovkách a za ní výška sněhu, kterou stránka jinde ukázat neumí (není po tratích) */
export function message(news: string[], snowCm: number | null): string | null {
  const said = shorten(news.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' '))?.replace(/["„“”]/g, '');
  return [said && `„${said}“`, snowCm ? `Areál hlásí ${snowCm} cm sněhu.` : ''].filter(Boolean).join(' ') || null;
}

/* ---------- načtení ---------- */
/**
 * Web si hotové stránky ukládá až na den: prostá adresa /svahy večer ukazovala stav z rána. S parametrem v adrese ji složí znovu, proto ho posíláme a ptáme se jen jednou za deset minut.
 * Když přesto přijde uložená, hlavička Last-Modified říká, z kdy je. Vlastní čas aktualizace tabulky nemají.
 */
export async function page<T>(url: string, parse: (html: string) => T): Promise<{ data: T; savedAt: number | null }> {
  const r = await get(`${url}?zdroj=ceske-hory`);
  if (!r.ok) throw new Error(`rokytnice.nhr.cz vrátil ${r.status}`);
  const saved = Date.parse(r.headers.get('last-modified') ?? '');
  return { data: parse(tidy(await r.text())), savedAt: Number.isFinite(saved) ? saved : null };
}

async function load(now: number): Promise<ResortData> {
  const [svahy, home] = await Promise.all([
    attempt(cached('rokytnice:svahy', 10 * MIN, () => page(SVAHY, parseSvahy))),
    attempt(cached('rokytnice:uvod', 30 * MIN, () => page(`${ROKYTNICE}/`, parseHome))),
  ]);
  const s = val(svahy)?.data ?? null, h = val(home)?.data ?? null, fetchedAt = at(svahy), dataAt = val(svahy)?.savedAt ?? fetchedAt;
  // stav uložený jiný den o dnešku nic neříká; po sezoně zas může tabulka zůstat „otevřená“, i když je areál mimo provoz
  const old = dataAt !== null && prague(dataAt).date !== prague(now).date && now - dataAt > 30 * MIN, off = h?.running === false && !!s && [...s.pistes, ...s.lifts].some((x) => x.open);
  const known = <T extends { open: boolean | null }>(a: T[]): T[] => (old || off ? a.map((x) => ({ ...x, open: null })) : a);
  const error = [err(svahy), old && `rokytnice.nhr.cz ukazuje stav z ${prague(dataAt!).date}`, off && 'rokytnice.nhr.cz hlásí areál mimo provoz, v tabulkách má ale otevřeno'].filter(Boolean).join('; ');
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Nahoru Resort Rokytnice', url: SVAHY, ok: !error, fetchedAt, dataAt, ...(error ? { error } : {}) }];
  return {
    resort: {
      // osvětlené sjezdovky, plán po dnech ani konec sezony areál neuvádí
      hoursDay: h?.hours ?? HOURS, hoursEvening: null, message: message(h?.news ?? [], old ? null : (s?.snowCm ?? null)), summed: true,
      pistes: known(merge(CATALOG.pistes, s?.pistes ?? null)), lifts: known(merge(CATALOG.lifts, s?.lifts ?? null)), plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Kamery běží přes netair.net a holidayinfo.cz; svolení ukazovat snímky nemáme, proto jen odkazy na stránku areálu. */
const net = (id: string) => player(`https://cams-1.netair.net/nhr-rokytnice-nad-jizerou-${id}/embed.html`);
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Nahoru Resort Rokytnice', pageUrl: `${SVAHY}#webkamery`, snapshot: null, allowed: false, ...x });

export const rokytnice: Areal = {
  load,
  orp: '5104',   // Jilemnice
  stations: [
    // 3 km severovýchodně od horní stanice lanovky na Lysou horu a stejně vysoko
    { id: 'vrchol', name: 'Labská bouda', elevation: 1320, wsi: '0-203-0-11640', rainWsi: '0-203-0-11640' },
    // přímo na úbočí Lysé hory, 200 m pod horní stanicí, u trati 6
    { id: 'stred', name: 'Dvoračky', elevation: 1115, wsi: '0-203-0-10501021001', rainWsi: '0-203-0-10501021001' },
    // v Rokytnici stanice s otevřenými daty není; Harrachov je 6 km severozápadně, výškou odpovídá dolní stanici Horních Domků
    { id: 'dole', name: 'Harrachov', elevation: 675, wsi: '0-203-0-11606', rainWsi: '0-203-0-11606' },
  ],
  cameras: [cam('lysa-hora', 'Lysá hora', net('lysa-hora')), cam('zalomeny', 'Zalomený', net('zalomeny')), cam('kaprun', 'Kaprun', net('kaprun')), cam('rokytnice-sjezdovka', 'Rokytnice, sjezdovka'), cam('rokytnice', 'Rokytnice')],
};
