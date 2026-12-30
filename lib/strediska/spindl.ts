/** Skiareál Špindlerův Mlýn. Veřejná stránka si obě tabulky (sjezdovky a lanovky) načítá z laravel.skiareal.cz, čteme tedy přesně to, co ukazuje web areálu. */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const SPINDL = 'https://www.skiareal.cz', API = 'https://laravel.skiareal.cz/api/spindleruv-mlyn';
const MIN = 60_000, DAY = 1440 * MIN;
/** areál tabulku sjezdovek v sezoně mění několikrát denně; starší než tři dny už o dnešku nic neříká */
const STALE = 3 * DAY;

const PETR = 'Svatý Petr', HROM = 'Hromovka', MEDV = 'Medvědín', MIS = 'Horní Mísečky', LAB = 'Labská', DAV = 'Davidovy boudy';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number, lit = false): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats, open: null, area });
/** Známý seznam z tabulek areálu; stav doplňuje živá tabulka. Oblast, osvětlení (oficiální mapa: jen Hromovka I) a počet míst v tabulkách nejsou. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(PETR, '4', 'Turistická', 'modra', 2700), p(PETR, '5', 'Červená FIS', 'cervena', 1950), p(PETR, '5a', 'Červená – Trychtýř', 'cervena', 250), p(PETR, '6', 'FIS World Cup', 'cerna', 1375),
    p(PETR, '6a', 'Hřiště', 'cervena', 690), p(PETR, '6b', 'Velký hank', 'cerna', 415), p(PETR, '6c', 'Malý hank', 'cervena', 370), p(PETR, '7', 'Stoh', 'cerna', 1350), p(PETR, '9', 'Slovan', 'modra', 250), p(PETR, '10', 'Krakonoš', 'cervena', 750),
    p(HROM, '1', 'Přehradní', 'cervena', 1650), p(HROM, '2', 'Hromovka I', 'cervena', 1540, true), p(HROM, '3', 'Hromovka II', 'cervena', 1500),
    p(MEDV, '11', 'Harmony', 'modra', 300), p(MEDV, '12', 'Černá', 'cerna', 1000), p(MEDV, '13', 'Tréninková', 'modra', 1100), p(MEDV, '14', 'Červená', 'cervena', 2300), p(MEDV, '15', 'Lesní', 'cervena', 1800), p(MEDV, '19', 'Vodovodní cesta', 'modra', 2800),
    p(MIS, '16', 'Horní Mísečky – Turistická', 'cervena', 1350), p(MIS, '17', 'Cvičná louka', 'modra', 300), p(MIS, '18', 'Vodovodní cesta Vrcholová', 'modra', 2100),
    p(LAB, '20', 'Labská', 'cervena', 1770), p(DAV, '21', 'Davidovky', 'cervena', 1350),
  ],
  lifts: [
    l(PETR, 'C', 'innogy line Svatý Petr', 1579, 2400, 6), l(PETR, 'E', 'Svatý Petr – Černá', 940, 1340, 2), l(PETR, 'F', 'Svatý Petr – Hřiště', 745, 1405), l(PETR, 'I', 'Stoh', 1122, 1100),
    l(HROM, 'A', 'Audi Line Přehradní', 1415, 2000, 6), { ...l(HROM, 'B', 'Hromovka', 1409, 2278, 4), lit: true },
    l(MEDV, 'D', 'Špindlerův Mlýn – Medvědín', 1912, 2400, 4), l(MEDV, 'P', 'LV Medvědín', 936, 1350), l(MEDV, 'J', 'Harmony', 250, 800),
    l(MIS, 'L', 'Horní Mísečky – Medvědín', 937, 1350, 4), l(MIS, 'M1', 'Horní Mísečky – Louka', 227, 650), l(MIS, 'M2', 'Horní Mísečky – Hořec', 225, 650),
    l(LAB, 'N', 'Labská', 1319, 1300, 3), l(DAV, 'K', 'Davidovy boudy', 1179, 725),
  ],
};

/* ---------- tabulky ---------- */
/** Stav, barva i druh jsou v tabulce obrázky. Neznámý obrázek musí spadnout, nesmí tiše znamenat „zavřeno“. */
const STAV_TRATI: Record<string, boolean> = { 'prev1.png': true, 'prev2.png': false }, STAV_LANOVKY: Record<string, boolean> = { 'prev1.png': true, 'prev3.png': false };
const BARVA: Record<string, Difficulty> = { 'xobtiaz1.png': 'modra', 'xobtiaz2.png': 'cervena', 'xobtiaz3.png': 'cerna' };
const DRUH: Record<string, 'vlek' | 'lanovka'> = { 'vl1.png': 'vlek', 'vl2.png': 'lanovka' };
function icon<T>(cell: string, map: Record<string, T>, what: string): T {
  const f = cell.match(/<img[^>]*src="[^"]*?([^"/?]+)(?:\?[^"]*)?"/)?.[1] ?? '';
  if (!Object.hasOwn(map, f)) throw new Error(`skiareal.cz: neznámá ikona „${f || 'žádná'}“ (${what})`);
  return map[f];
}
/** ikona stavu a její popisek si nesmí odporovat */
function state(cell: string, map: Record<string, boolean>, what: string): boolean {
  const open = icon(cell, map, what), title = cell.match(/title="([^"]*)"/)?.[1];
  if (title !== (open ? 'V provozu' : 'Mimo provoz')) throw new Error(`skiareal.cz: ikona stavu a popisek „${title ?? ''}“ nesouhlasí (${what})`);
  return open;
}
const num = (cell: string): number | null => { const t = text(cell); return /^\d+$/.test(t) ? Number(t) : null; };
const title = (cell: string): string => text(cell).replace(/\s+-\s+/g, ' – ');
function rows(html: string, cols: number, min: number, what: string): string[][] {
  const r = [...html.matchAll(/<tr id="item_\d+">([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]));
  if (r.length < min) throw new Error(`skiareal.cz: v tabulce je jen ${r.length} ${what}`);
  if (r.some((c) => c.length !== cols)) throw new Error(`skiareal.cz: tabulka ${what} má jiné sloupce`);
  return r;
}
/** „aktualizace: 27.12.2026 15:45“ v pražském čase */
export function parseUpdated(html: string): number | null {
  const m = text(html).match(/(?:aktualizace|updated)\s*:\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\s+(\d{1,2}):(\d\d)/i);
  if (!m) return null;
  const [d, mo, y, h, mi] = m.slice(1).map(Number), utc = Date.UTC(y, mo - 1, d, h, mi), z = prague(utc);
  return utc - (Date.parse(`${z.date}T${z.hhmm}:00Z`) - utc);
}
export interface Table<T> { items: T[]; updatedAt: number | null }
/** Sníh na trati je v cm. Tabulka místo druhu sněhu uvádí jen podmínky (velmi dobré až nevhodné), proto je snowType null. */
export function parsePistes(html: string): Table<PisteInfo> {
  const items = rows(html, 11, 10, 'sjezdovek').map((c): PisteInfo => {
    const code = text(c[2]).toLowerCase(), known = CATALOG.pistes.find((x) => x.code === code), what = `sjezdovka ${code}`;
    return { id: `sjezdovka:${code}`, code, name: title(c[3]), difficulty: icon(c[1], BARVA, what), lengthM: num(c[7]), lit: known?.lit ?? false, open: state(c[0], STAV_TRATI, what), snowCm: num(c[6]), snowType: null, ...(known ? { area: known.area } : {}) };
  });
  const updatedAt = parseUpdated(html);
  if (updatedAt === null) throw new Error('skiareal.cz: tabulka sjezdovek nemá čas aktualizace');
  return { items, updatedAt };
}
/** Datum pod tabulkou lanovek se nemění (27. 12. tam stálo 1. 12.), stavy přitom živé jsou. Za čas dat ho proto nepovažujeme. */
export function parseLifts(html: string): Table<LiftInfo> {
  const items = rows(html, 9, 6, 'lanovek').map((c): LiftInfo => {
    const code = text(c[2]).toUpperCase(), known = CATALOG.lifts.find((x) => x.code === code), what = `lanovka ${code}`;
    icon(c[1], DRUH, what);
    return { id: `vlek:${code.toLowerCase()}`, code, name: title(c[3]), lengthM: num(c[4]), perHour: num(c[8]), seats: known?.seats ?? null, open: state(c[0], STAV_LANOVKY, what), ...(known ? { area: known.area, ...(known.lit && { lit: true }) } : {}) };
  });
  return { items, updatedAt: parseUpdated(html) };
}
/** pořadí a úplnost podle známého seznamu; co v tabulce chybí, má open: null, co je nové, přidáme na konec */
export function merge<T extends { id: string; open: boolean | null }>(known: T[], live: T[] | null): T[] {
  return [...known.map((k) => live?.find((x) => x.id === k.id) ?? k), ...(live ?? []).filter((x) => !known.some((k) => k.id === x.id))];
}

/* ---------- texty ---------- */
const hhmm = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`;
/** rámeček s oznámením: odstavce bez prázdných */
function notice(html: string, head: RegExp): string[] | null {
  for (const m of html.matchAll(/<span class="alert_header">([\s\S]*?)<\/span>([\s\S]*?)<\/div>/g)) if (head.test(text(m[1]))) return [...m[2].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((x) => text(x[1])).filter(Boolean);
  return null;
}
/**
 * Aktuality: provozní doba a mimořádné sdělení. Rámeček nemá datum a areál ho nepřepisuje každý den, jeho počty tratí se tak rozcházejí s tabulkou.
 * Za zprávu proto bereme jen volný text před odrážkami (vítr, uzavírka…), ne provozní dobu a počty.
 */
export function parseNews(html: string): { hours: Hours; message: string | null } {
  const box = notice(html, /provozní informace/iu) ?? [], T = String.raw`(\d{1,2})[:.](\d\d)`;
  const m = box.join('\n').match(new RegExp(String.raw`Provoz:\s*${T}\s*[–-]\s*${T}`, 'i')) ?? text(html).match(new RegExp(String.raw`v provozu od\s+${T}\s+do\s+${T}`, 'i'));
  if (!m) throw new Error('skiareal.cz: v aktualitách chybí provozní doba');
  const end = box.findIndex((x) => /^•|:$/.test(x)), free = (end < 0 ? box : box.slice(0, end)).map((x) => x.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim()).filter((x) => x && !/^Provoz:|^\d+\s+(lanov|vlek|sjezdov)/i.test(x));
  return { hours: { from: hhmm(m[1], m[2]), to: hhmm(m[3], m[4]) }, message: shorten(free.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ')) };
}
/** Večerní lyžování na Hromovce. Stránka uvádí 18–21 h i ve chvíli, kdy se ještě nezačalo („termín spuštění bude upřesněn“); to je null. */
export function parseEvening(html: string): Hours | null {
  const t = notice(html, /večerního lyžování/iu)?.join(' ');
  if (t === undefined) throw new Error('skiareal.cz: chybí oznámení o večerním lyžování');
  const m = t.match(/(\d{1,2})[:.](\d\d)\s*[–-]\s*(\d{1,2})[:.](\d\d)/);
  return m && /v provozu/iu.test(t) && !/upřesn|mimo provoz|ukončen|zrušen|nekoná/iu.test(t) ? { from: hhmm(m[1], m[2]), to: hhmm(m[3], m[4]) } : null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const [pistes, lifts, news, evening] = await Promise.all([
    attempt(cached('spindl:sjezdovky', 5 * MIN, async () => parsePistes(await getText(`${API}/snehove-zjazdovky?lang=cs`)))),
    attempt(cached('spindl:lanovky', 5 * MIN, async () => parseLifts(await getText(`${API}/lanovky?lang=cs`)))),
    attempt(cached('spindl:aktuality', 30 * MIN, async () => parseNews(await getText(`${SPINDL}/resort/zima/aktuality`)))),
    attempt(cached('spindl:vecer', 60 * MIN, async () => ({ hours: parseEvening(await getText(`${SPINDL}/zazitky/sportovni-vyziti/vecerni-lyzovani`)) }))),
  ]);
  const dataAt = val(pistes)?.updatedAt ?? null, stale = dataAt !== null && now - dataAt > STALE;
  const known = <T extends { open: boolean | null }>(a: T[]): T[] => (stale ? a.map((x) => ({ ...x, open: null })) : a);
  const error = [err(pistes), err(lifts), stale && `skiareal.cz neaktualizoval stav sjezdovek od ${prague(dataAt!).date}`].filter(Boolean).join('; ');
  const fetched = [at(pistes), at(lifts)].filter((x): x is number => x !== null);
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Špindlerův Mlýn', url: `${SPINDL}/resort/zima/sjezdovky-lanovky`, ok: !error, fetchedAt: fetched.length ? Math.min(...fetched) : null, dataAt, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: val(news)?.hours ?? { from: '08:30', to: '16:00' }, hoursEvening: val(evening)?.hours ?? null, message: val(news)?.message ?? null,
      pistes: known(merge(CATALOG.pistes, val(pistes)?.items ?? null)), lifts: known(merge(CATALOG.lifts, val(lifts)?.items ?? null)),
      // plán po dnech ani konec sezony areál nezveřejňuje
      plan: [], seasonEnd: null,
    },
    sources,
  };
}

/** Areál má jen krátká videa přes holidayinfo.cz, volný snímek JPEG ne; svolení zatím nemáme, takže jen odkaz. */
const cam = (id: string, name: string, slug = id): CameraDef => ({ id, name, place: 'Skiareál Špindlerův Mlýn', pageUrl: `${SPINDL}/resort/zive-ze-spindlu/webkamery/${slug}`, snapshot: null, allowed: false });

export const spindl: Areal = {
  load,
  avalanche: 'https://www.horskasluzba.cz/cz/pocasi-na-horach/lavinova-predpoved/krkonose',
  orp: '5215',   // Vrchlabí
  stations: [
    { id: 'vrchol', name: 'Labská bouda', elevation: 1320, wsi: '0-203-0-11640', rainWsi: '0-203-0-11640' },
    // 6 km západně, výškou odpovídá horním stanicím lanovek
    { id: 'stred', name: 'Dvoračky', elevation: 1115, wsi: '0-203-0-10501021001', rainWsi: '0-203-0-10501021001' },
    // ve Špindlerově Mlýně stanice se sněhem není; tahle je 8 km jihovýchodně na stejné, jižní straně hor
    { id: 'dole', name: 'Hanapetrova paseka', elevation: 875, wsi: '0-203-0-10101019002', rainWsi: null },
  ],
  cameras: [cam('svaty-petr', 'Svatý Petr'), cam('na-plani', 'Na Pláni'), cam('hromovka', 'Hromovka'), cam('medvedin', 'Medvědín'), cam('medvedin-vlek', 'Medvědín, vlek'), cam('horni-misecky', 'Horní Mísečky')],
};
