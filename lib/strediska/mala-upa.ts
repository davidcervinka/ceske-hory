/**
 * Skiareál Malá Úpa (SKiMU, skimu.cz): Pomezky u Pomezních Bud, U Kostela a spojky mezi nimi. Všechno je na jedné stránce: tabulky sjezdovek a vleků, provozní doba, výška sněhu a upozornění.
 * Otevřené API SkiResortu, ze kterého čteme Pec, má Malou Úpu jen v katalogu: „zdroj dat tento areál nehlásí“. Stav proto bereme odsud.
 * Tabulky platí pro celý den, i ve tři čtvrtě na dvanáct v noci svítí „V provozu“. Čas poslední změny na stránce není.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, getText } from '../cache.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { still } from './kamera.ts';
import { message } from './rokytnice.ts';
import { merge } from './spindl.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const SKIMU = 'https://www.skimu.cz', STAV = `${SKIMU}/zima/vleky-a-sjezdovky`;
const MIN = 60_000, HOURS: Hours = { from: '08:30', to: '16:00' };

/* ---------- známý seznam ---------- */
const POM = 'Pomezky', KOS = 'U Kostela', SPO = 'Propojení';
const p = (area: string, code: string, name: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit: false, open: null, snowCm: null, snowType: null, area });
const l = (area: string, code: string, name: string, lengthM: number, perHour: number): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour, seats: null, open: null, area });
/**
 * Názvy, délky, obtížnost a kapacity z tabulek areálu z 30. 12. 2026, čísla a písmena z jeho mapy (C na ní není); stav z tohoto seznamu nikdy neplyne.
 * Zvlášť jsou dvě dlouhé spojky: slouží k přejezdu mezi oběma částmi a areál na jejich sjízdnost sám upozorňuje.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p(POM, '1', 'Pomezky', 'cervena', 1000), p(POM, '2', 'Dětský Skimu Park Pomezky', 'modra', 75), p(POM, '3', 'Trautenberk', 'cervena', 600), p(POM, '4', 'Kolbenka', 'modra', 400), p(POM, '13', 'Hýbnerka', 'modra', 230),
    p(KOS, '6', 'Rennerovka', 'modra', 450), p(KOS, '8', 'U Kostela 1000', 'cervena', 1200), p(KOS, '9', 'U Kostela 400', 'modra', 400), p(KOS, '10', 'Spojka I.', 'modra', 250), p(KOS, '11', 'Spojka II.', 'modra', 200), p(KOS, '12', 'Dětský Skimu Park U Kostela', 'modra', 70),
    p(SPO, '5', 'Moravanská spojka', 'modra', 1200), p(SPO, '7', 'Vlčí spojka', 'modra', 800),
  ],
  lifts: [
    l(POM, 'A', 'Pomezky', 1000, 1200), l(POM, 'B', 'Dětský park Pomezky – zastřešený pás', 75, 850), l(POM, 'D', 'Trautenberk', 600, 900), l(POM, 'E', 'Kolbenka', 400, 789), l(POM, 'J', 'Hýbnerka', 270, 500),
    l(KOS, 'F', 'Rennerovka', 430, 1105), l(KOS, 'G', 'U Kostela 1000', 1200, 1000), l(KOS, 'H', 'U Kostela 400', 400, 700), l(KOS, 'I', 'Dětský park U Kostela – dětský vlek', 70, 150),
  ],
};

/* ---------- tabulky ---------- */
const look = <T>(map: Record<string, T>, key: string): T | null => (Object.hasOwn(map, key) ? map[key]! : null);
const BARVA: Record<string, Difficulty> = { lehka: 'modra', 'stredne tezka': 'cervena', tezka: 'cerna' }, SLOVO: Record<string, boolean> = { 'v provozu': true, 'mimo provoz': false }, KULATA: Record<string, boolean> = { green: true, off: false };
/** název bez diakritiky, teček a pomlček: „Spojka I.“ i „Spojka I“ je tatáž trať. Kódy v tabulkách nejsou, řádky poznáváme podle jména. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Slovo i barva kolečka musí říkat totéž. Cokoli jiného (omezený provoz, příprava) nebo rozpor = nevíme, nikdy ne „zavřeno“. */
export function parseState(cell: string): boolean | null {
  const word = look(SLOVO, fold(text(cell.match(/\stitle=["']([^"']*)["']/)?.[1] ?? ''))), dot = look(KULATA, cell.match(/class="state state--([\w-]+)"/)?.[1] ?? '');
  return word === dot ? word : null;
}
const num = (cell: string, unit: string): number | null => { const m = text(cell).match(/^(\d[\d ]*) ?(\D+)$/); return m && m[2]!.trim() === unit ? Number(m[1]!.replace(/ /g, '')) || null : null; };
/** řádky tabulky s daným nadpisem, buňky podle nadpisu sloupce; součtový řádek nemá kolečko */
function rows(html: string, caption: string, cols: string[], min: number): Record<string, string>[] {
  const t = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)].map((m) => m[1]!).find((x) => text(x.match(/class="global-title"[^>]*>([\s\S]*?)<\/th>/)?.[1] ?? '').toUpperCase() === caption) ?? '';
  const head = [...t.matchAll(/<th>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]!));
  const r = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!)).filter((c) => /class="state\b/.test(c[0] ?? ''));
  if (r.length < min) throw new Error(`skimu.cz: v tabulce „${caption}“ je jen ${r.length} řádků`);
  if (cols.some((c) => !head.includes(c)) || r.some((c) => c.length !== head.length)) throw new Error(`skimu.cz: tabulka „${caption}“ má jiné sloupce`);
  return r.map((c) => Object.fromEntries(head.map((h, i) => [h, c[i]!])));
}
/** co v seznamu není, dostane místo čísla otazník: číslo má jen mapa areálu a hádat ho nebudeme */
const fresh = (name: string) => ({ id: fold(name).replace(/ /g, '-'), code: '?' }), dash = (s: string) => s.replace(/ - /g, ' – ');

export interface Page { pistes: PisteInfo[]; lifts: LiftInfo[]; running: boolean | null; hours: Hours | null; snowCm: number | null; alerts: string[] }
export function parsePage(raw: string): Page {
  const html = raw.replace(/<!--[\s\S]*?-->/g, '');
  const pistes = rows(html, 'PROVOZ SJEZDOVEK', ['Stav', 'Obtížnost', 'Název', 'Délka'], 8).flatMap((c): PisteInfo[] => {
    const name = dash(text(c['Název']!)), known = CATALOG.pistes.find((x) => fold(x.name) === fold(name)), difficulty = look(BARVA, fold(text(c['Obtížnost']!))) ?? known?.difficulty, n = fresh(name);
    // nová trať bez obtížnosti se nemá čím nakreslit, vynecháme ji
    return name && difficulty ? [{ ...(known ?? { id: `sjezdovka:${n.id}`, code: n.code, lit: false, snowCm: null, snowType: null }), name, difficulty, lengthM: num(c['Délka']!, 'm') ?? known?.lengthM ?? null, open: parseState(c.Stav!) }] : [];
  });
  const lifts = rows(html, 'PROVOZ VLEKŮ', ['Stav', 'Název', 'Délka', 'Přepravní kapacita'], 5).flatMap((c): LiftInfo[] => {
    const name = dash(text(c['Název']!)), known = CATALOG.lifts.find((x) => fold(x.name) === fold(name)), n = fresh(name);
    return name ? [{ ...(known ?? { id: `vlek:${n.id}`, code: n.code, seats: null }), name, lengthM: num(c['Délka']!, 'm') ?? known?.lengthM ?? null, perHour: num(c['Přepravní kapacita']!, 'os./h') ?? known?.perHour ?? null, open: parseState(c.Stav!) }] : [];
  });
  // jedno neznámé slovo je výjimka u jedné trati, samá neznámá znamenají jinou stránku
  if ([...pistes, ...lifts].every((x) => x.open === null)) throw new Error('skimu.cz: stavu sjezdovek a vleků nerozumíme');
  const box = html.match(/<div class="info-open-time[^"]*">\s*<div class="([^"]*)">([\s\S]*?)<\/div>/), says = text(box?.[2] ?? ''), green = /\bgreen-dot-ico\b/.test(box?.[1] ?? ''), h = says.match(/od (\d{1,2})[:.](\d\d) do (\d{1,2})[:.](\d\d)/);
  const cm = text(html.match(/title="výška sněhu">([\s\S]*?)<\/div>/)?.[1] ?? '').match(/^(\d{1,3}) ?cm$/);
  return {
    pistes, lifts,
    running: green && /^otevřeno/i.test(says) ? true : box && !green && !/^otevřeno/i.test(says) ? false : null,
    hours: h && { from: `${h[1]!.padStart(2, '0')}:${h[2]}`, to: `${h[3]!.padStart(2, '0')}:${h[4]}` }, snowCm: cm ? Number(cm[1]) : null,
    // proužky nahoře nesou i kino a výstavy; do zprávy patří jen to, co se týká lyžování
    alerts: [...html.matchAll(/<div class="alert-skimu [^>]*>[\s\S]*?<strong>[\s\S]*?<\/strong>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]!)).filter((x) => /sjezdov|vlek|lyž|provoz|propojen|spojk|sníh|sněh|sněž|v[ií]tr|větr|skibus|parkov/i.test(x)),
  };
}

/* ---------- načtení ---------- */
async function load(): Promise<ResortData> {
  const page = await attempt(cached('mala-upa:stav', 5 * MIN, async () => parsePage(await getText(STAV)))), s = val(page);
  // po sezoně může tabulka zůstat „v provozu“, i když hlavička hlásí zavřeno
  const off = s?.running === false && [...s.pistes, ...s.lifts].some((x) => x.open), known = <T extends { open: boolean | null }>(a: T[]): T[] => (off ? a.map((x) => ({ ...x, open: null })) : a);
  const error = [err(page), off && 'skimu.cz hlásí areál mimo provoz, v tabulkách má ale otevřeno'].filter(Boolean).join('; ');
  // kdy areál stav naposledy změnil, web neříká, proto dataAt: null
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Skiareál Malá Úpa', url: STAV, ok: !error, fetchedAt: at(page), dataAt: null, ...(error ? { error } : {}) }];
  return {
    // večerní lyžování ani plán po dnech areál nemá, konec sezony zatím neoznámil
    resort: { hoursDay: s?.hours ?? HOURS, hoursEvening: null, message: message(s?.alerts ?? [], s?.snowCm ?? null), summed: true, pistes: known(merge(CATALOG.pistes, s?.pistes ?? null)), lifts: known(merge(CATALOG.lifts, s?.lifts ?? null)), plan: [], seasonEnd: null },
    sources,
  };
}

/** Snímky má areál zčásti ze systému Holidayinfo a svolení je ukazovat nemáme, proto jen odkazy. Teploty pod nimi nemají čas měření, takže je nepřebíráme. */
const cam = (id: string, name: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place: 'Skiareál Malá Úpa', pageUrl: `${SKIMU}/webkamery`, snapshot: null, allowed: false, ...x });

export const malaUpa: Areal = {
  load,
  orp: '5214',   // Trutnov
  // Přímo v Malé Úpě má ČHMÚ jen srážkoměr (Niklův vrch) a Sněžka je o 350 m výš než nejvyšší vlek: teploty jsou proto z předpovědi. Sníh pro mapu dávají dvě stanice, které výškou odpovídají dolnímu a hornímu konci areálu.
  stations: [
    // 7 km západně pod Sněžkou
    { id: 'snih', name: 'Obří důl', elevation: 950, wsi: '0-203-0-10102001101', rainWsi: null },
    // 9 km jihozápadně nad Pecí
    { id: 'snih', name: 'Richtrovy boudy', elevation: 1222, wsi: '0-203-0-10102002001', rainWsi: null },
  ],
  cameras: [cam('pomezky-dole', 'Pomezky, dolní stanice', still(`${SKIMU}/cameras/3092.jpg`)), cam('pomezky-nahore', 'Pomezky, horní stanice', still(`${SKIMU}/cameras/pomezkytop.jpg`)), cam('kostel-400', 'U Kostela, sjezdovka 400', still(`${SKIMU}/cameras/3093.jpg`)), cam('kostel-nahore', 'U Kostela, horní stanice')],
};
