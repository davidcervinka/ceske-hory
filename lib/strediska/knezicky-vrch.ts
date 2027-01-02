/**
 * Skiareál Vrchlabí – Kněžický vrch (skivrchlabi-knezice.cz). Celý stav je na jedné stránce: provoz areálu, sníh, hodiny a dvě tabulky.
 * Kdy se stav naposledy změnil, stránka neříká a server to neposílá ani v hlavičce (Last-Modified chybí, Expires je čas dotazu). Zapomenutou stránku tedy uprostřed zimy nepoznáme.
 * Podle archivovaných podob z let 2022–2026 zůstává stav zapnutý i přes noc, takže platí pro celý den, a po sezoně ho areál vypíná.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text as plain } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live, tube } from './kamera.ts';
import { sentences } from './herlikovice.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KNEZICE = 'https://www.skivrchlabi-knezice.cz', STAV = `${KNEZICE}/skiareal/`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' };
/** číslo a jednotku odděluje web entitou, kterou společný převod nezná */
const text = (html: string) => plain(html.replace(/&thinsp;/g, ' '));

/* ---------- známý seznam ---------- */
const p = (code: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name: `${difficulty === 'modra' ? 'Modrá' : 'Červená'} sjezdovka č.\u00a0${code}`, difficulty, lengthM, lit: false, open: null });
const l = (code: string, name: string, lengthM: number, seats: number | null = null): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats, open: null, lit: false });
/** Z tabulek areálu 30. 12. 2026; stav z tohoto seznamu nikdy neplyne. O kapacitách ani o večerním lyžování web areálu nic neříká. */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'modra', 350), p('2', 'modra', 1090), p('3', 'modra', 900), p('4', 'cervena', 900), p('5', 'cervena', 1150), p('6', 'modra', 700), p('7', 'cervena', 400), p('8', 'modra', 300), p('9', 'modra', 70)],
  lifts: [
    l('A', 'Doppelmayr', 895, 3), l('B', 'Tatrapoma F', 286), l('C', 'Kněžický Express', 1050, 4), l('D', 'Doppelmayr – Rokle', 428),
    l('E', 'Pohyblivý pás', 50), l('F', 'Tatrapoma P', 258), l('G', 'Pohyblivý pás Fava', 50),
  ],
};

/* ---------- stránka ---------- */
const bad = (what: string) => new Error(`skivrchlabi-knezice.cz: ${what}`);
/** mezistupeň „lehká - střední“ kreslí areál červeně; platí vždy ta těžší, ať si nikdo nenaběhne */
const BARVA: Record<string, Difficulty> = { lehká: 'modra', 'lehká - střední': 'cervena', střední: 'cervena', 'střední - těžká': 'cerna', těžká: 'cerna' };
const MISTA: Record<string, number | null> = { dvousedačka: 2, trojsedačka: 3, čtyřsedačka: 4, šestisedačka: 6, vlek: null, sunkid: null };
/** Barevná třída a slovo musí říkat totéž. Co neznáme nebo si odporuje, je null, nikdy „zavřeno“. */
export function parseState(cls: string, word: string): boolean | null {
  const on = /^(state--on|green)$/.test(cls) ? true : /^(state--off|red)$/.test(cls) ? false : null, w = word.toLowerCase().trim(), says = /^(v provozu|otevřena)$/.test(w) ? true : /^(mimo provoz|zavřena)$/.test(w) ? false : null;
  return on === says ? on : null;
}
const cell = (html: string) => { const m = html.match(/<span class="state ([\w-]*)" title="([^"]*)"/); return m ? parseState(m[1]!, text(m[2]!)) : null; };
function table(html: string, cls: string, cols: number, min: number): string[][] {
  const i = html.indexOf(`<table class="table-skiareal ${cls}">`); if (i < 0) throw bad(`chybí tabulka ${cls}`);
  const rows = [...html.slice(i, html.indexOf('</table>', i)).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => c.length);
  // prázdné tabulky už areál jednou měl (10. 1. 2026)
  if (rows.length < min) throw bad(`v tabulce ${cls} je jen ${rows.length} řádků`);
  if (rows.some((c) => c.length !== cols)) throw bad(`tabulka ${cls} má jiné sloupce`);
  return rows;
}
const metres = (html: string) => { const m = text(html).replace(/\s/g, '').match(/^(\d+)m$/); return m ? Number(m[1]) : null; };
const title = (html: string) => text(html).replace(/ - /g, ' – ').replace(/č\. ?(?=\d)/, 'č.\u00a0');

export interface Page {
  /** celý areál; null = stránka to neříká */
  runs: boolean | null; hours: Hours | null;
  /** znění provozní doby, když mu nerozumíme */
  hoursNote: string | null;
  snowCm: number | null; newCm: number | null;
  /** věty z oznámení nad hlavičkou a nad tabulkami */
  notes: string[];
  pistes: PisteInfo[]; lifts: LiftInfo[];
}
export function parsePage(html: string): Page {
  const box = html.match(/<strong>Areál<\/strong>\s*<span class="(\w*)">([^<]*)<\/span>/), runs = box ? parseState(box[1]!, text(box[2]!)) : null, item = (name: string) => text(html.match(new RegExp(`<p>\\s*${name}\\s*<strong>([^<]*)</strong>`))?.[1] ?? '');
  const cm = (s: string) => { const m = s.match(/^(\d+) ?cm$/); return m ? Number(m[1]) : null; }, time = item('provoz'), h = time.match(/^(\d{1,2})[:.](\d\d) ?[-–] ?(\d{1,2})[:.](\d\d)$/);
  // „mimo provoz“ u celého areálu platí i pro řádky, které zůstaly v tabulce zapnuté
  const open = (c: string) => (runs === false ? false : cell(c));
  const pistes = table(html, 'table-slopes', 6, 6).map((c): PisteInfo => {
    const code = text(c[1]!).toLowerCase(), id = `sjezdovka:${code}`, known = CATALOG.pistes.find((x) => x.id === id), word = text(c[3]!.match(/title="([^"]*)"/)?.[1] ?? '').toLowerCase(), difficulty = BARVA[word] ?? known?.difficulty;
    if (!/^\d{1,2}[a-z]?$/.test(code)) throw bad(`neznámé číslo sjezdovky „${text(c[1]!)}“`);
    if (!difficulty) throw bad(`neznámá obtížnost „${word}“ (sjezdovka ${code})`);
    return { id, code, name: title(c[2]!) || known?.name || code, difficulty, lengthM: metres(c[5]!) ?? known?.lengthM ?? null, lit: false, open: open(c[0]!) };
  });
  const lifts = table(html, 'table-lifts', 5, 4).map((c): LiftInfo => {
    const code = text(c[1]!).toUpperCase(), id = `vlek:${code.toLowerCase()}`, known = CATALOG.lifts.find((x) => x.id === id), type = text(c[3]!).toLowerCase();
    if (!/^[A-Z]\d?$/.test(code)) throw bad(`neznámé písmeno vleku „${text(c[1]!)}“`);
    return { id, code, name: title(c[2]!) || known?.name || code, lengthM: metres(c[4]!) ?? known?.lengthM ?? null, perHour: null, seats: Object.hasOwn(MISTA, type) ? MISTA[type]! : known?.seats ?? null, lit: false, open: open(c[0]!) };
  });
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw bad('stavu na stránce nerozumíme');
  const notes = [...html.matchAll(/(?:<div class="infopanel-basic">|icons_info_2"><\/span>\s*<div>)([\s\S]*?)<\/div>/g)].flatMap((m) => sentences(m[1]!));
  return { runs, hours: h ? { from: `${h[1]!.padStart(2, '0')}:${h[2]}`, to: `${h[3]!.padStart(2, '0')}:${h[4]}` } : null, hoursNote: h ? null : time || null, snowCm: cm(item('výška sněhu')), newCm: cm(item('nový sníh')), notes, pistes, lifts };
}

/**
 * Proč stránce nevěřit; null = nic podezřelého.
 * Čísla sjezdovek areál mezi sezonami mění (v lednu 2022 jich bylo deset a dnešní 3 byla 4). Jedna změněná délka nic neznamená, ale když nesedí víc řádků, mapa by otevřenou ukázala jinou sjezdovku.
 */
export function doubt(x: Page, date: string): string | null {
  const month = Number(date.slice(5, 7)), far = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a / b - 1) > .1;
  const moved = <Q extends { id: string; lengthM: number | null }>(known: Q[], live: Q[], other: (a: Q, b: Q) => boolean = () => false) => known.filter((k) => { const y = live.find((z) => z.id === k.id); return y && (other(k, y) || far(y.lengthM, k.lengthM)); }).length > 1;
  if (moved(CATALOG.pistes, x.pistes, (a, b) => a.difficulty !== b.difficulty)) return 'areál přečísloval sjezdovky, nevíme jistě, která je která';
  // typ lanovky rozhodnout nesmí: v roce 2022 měl areál u A a C prohozenou trojsedačku se čtyřsedačkou
  if (moved(CATALOG.lifts, x.lifts)) return 'areál přeznačil lanovky a vleky, nevíme jistě, který je který';
  if (month >= 5 && month <= 10 && [...x.pistes, ...x.lifts].some((y) => y.open)) return 'skivrchlabi-knezice.cz hlásí otevřené sjezdovky i mimo zimu, stránka je nejspíš zapomenutá';
  return null;
}

/* ---------- zpráva ---------- */
const DAY = 86_400_000;
/** Oznámení visí i po svém datu („provoz zahájíme 26.12.“ ještě 30. 12.). Věta, která má všechna data za sebou, už nic neříká, jen konec provozu platí dál. Kde chybí rok, bereme nejbližší k jinému datu ve větě, jinak k dnešku. */
export function current(s: string, now: number): boolean {
  const noon = Date.parse(`${prague(now).date}T12:00:00Z`), found = [...s.matchAll(/(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}))?/g)], day = (y: number, m: RegExpMatchArray) => Date.UTC(y, Number(m[2]) - 1, Number(m[1]), 12);
  const full = found.find((m) => m[3]), near = full ? day(Number(full[3]), full) : noon, year = new Date(near).getUTCFullYear();
  const days = found.map((m) => (m[3] ? [Number(m[3])] : [year - 1, year, year + 1]).map((y) => day(y, m)).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0]!);
  if (!days.length || Math.max(...days) >= noon) return true;
  return /uzav|zavř|ukon[čc]|konč|posledn/iu.test(s) && noon - Math.max(...days) < 60 * DAY;
}
/** Výšku sněhu skládáme z čísla, oznámení citujeme doslova; slevy a prodej skipasů vynecháváme. */
export function message(x: Page, now: number): string | null {
  const out: string[] = [], tidy = (s: string) => s.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+([,.!?])/g, '$1').replace(/([!?.])\1+$/, '$1').trim().replace(/[^.!?]$/, '$&.');
  if (x.snowCm) out.push(`Areál hlásí ${x.snowCm}\u00a0cm sněhu${x.newCm ? `, z toho ${x.newCm}\u00a0cm nového` : ''}.`);
  if (x.hoursNote) out.push(`Provozní doba podle webu: ${tidy(x.hoursNote)}`);
  const said = shorten(x.notes.filter((s) => current(s, now) && !/slev|e-?shop/iu.test(s)).map(tidy).join(' '), 200);
  if (said) out.push(`Na webu stojí: „${said}“`);
  return out.join(' ') || null;
}

/* ---------- načtení ---------- */
async function load(now: number): Promise<ResortData> {
  const page = await attempt(cached('knezicky-vrch:stav', 5 * MIN, async () => parsePage(await getText(STAV)))), x = val(page), why = x && doubt(x, prague(now).date), ok = x && !why ? x : null, error = err(page) ?? why ?? undefined;
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Kněžický vrch', url: STAV, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: ok?.hours ?? HOURS, hoursEvening: null, message: ok ? message(ok, now) : null, summed: true, pistes: merge(CATALOG.pistes, ok?.pistes ?? null), lifts: merge(CATALOG.lifts, ok?.lifts ?? null),
      plan: [], seasonEnd: null,   // plán po dnech ani konec sezony areál předem nezveřejňuje
    },
    sources,
  };
}

/** Obě kamery jsou přímo na stránce se stavem; svolení ukazovat obraz nemáme, proto jen odkaz. Kde stojí, říká mapa areálu jen u první. */
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Kněžický vrch', pageUrl: STAV, snapshot: null, allowed: false, ...x });

export const knezickyVrch: Areal = {
  load,
  orp: '5215',   // Vrchlabí
  stations: [
    // 3,9 km od dolní stanice lanovky a o 66 m níž; srážky měří sama
    { id: 'dole', name: 'Vrchlabí', elevation: 482, wsi: '0-203-0-11637', rainWsi: null },
    // jen přírodní sníh pro mapu: stojí 6 km daleko a výš než celý areál
    { id: 'snih', name: 'Hanapetrova paseka', elevation: 875, wsi: '0-203-0-10101019002', rainWsi: null },
  ],
  cameras: [cam('expres', 'Lanovka Kněžický Expres', tube(STAV, /youtube\.com\/embed\/([\w-]{11})/)), cam('sjezdovka', 'Sjezdovka Kněžický vrch', live('https://str.comanet.cz/Vrchlabi-sjezdovka2/'))],
};
