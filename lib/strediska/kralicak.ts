/**
 * Kraličák (mujkralicak.cz). Stav sjezdovek píše areál ručně na jedinou stránku, /zima-novinky.htm, a čas poslední změny neuvádí ani v ní, ani v hlavičce odpovědi.
 * 31. 12. 2026 tam pod nadpisem „Info k zimní sezóně 2026/2027“ pořád visel seznam z minulé zimy: „OD SOBOTY 24. 1. VŠECHNY SJEZDOVKY V PROVOZU“, jenže sobota byla 24. ledna v roce 2026, v roce 2027 je to neděle.
 *
 * Pravidlo, kdy seznamu věříme (evidence a judge níž). Všechno se hledá jen v bloku od nadpisu AKTUÁLNĚ po poslední řádek „č. N“, jinde na stránce jsou data výletů a otvíraček:
 *  1. Do téhle zimy patří datum s rokem, datum s dnem v týdnu, který na něj v téhle zimě opravdu vychází, a do konce zimy 2027 i holé „3. 1.“: 31. 12. 2026 v bloku žádné nebylo, takže každé je nové.
 *  2. Rozmezí („26. 12. – 15. 3.“) a data v budoucnu nic nedokazují.
 *  3. Nejnovější takové datum smí být nejvýš sedm dní staré.
 * Když to neplatí, jsou všechny sjezdovky i vleky open: null, nikdy zavřené, a resort.unknown lidem řekne proč. Jakmile areál seznam přepíše a připíše k němu datum, začne se ukazovat sám.
 *
 * „Aktuální informace o provozu“ na webu areálu vedou na holidayinfo.cz, odkud nečteme (robots.txt). Kamery má vložené taky odtamtud, proto na jeho stránku s nimi jen odkazujeme.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, Status } from '../../src/shared/types.ts';
import { addDays, dayMonth } from '../../src/logic/format.ts';
import { cached, getText } from '../cache.ts';
import { prague } from '../cas.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const KRALICAK = 'https://www.mujkralicak.cz', STAV = `${KRALICAK}/zima-novinky.htm`, DOBA = `${KRALICAK}/provozni-doba.htm`, KAMERY = `${KRALICAK}/kamera.htm`;
/** odkaz z úvodní stránky areálu; nic odtud nečteme */
export const FACEBOOK = 'https://www.facebook.com/mujkralicak';
const MIN = 60_000, WEB = 'mujkralicak.cz', DNI = 7;

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lengthM: number): PisteInfo => ({ id: `sjezdovka:${code}`, code, name, difficulty, lengthM, lit: false, open: null });
const l = (code: string, name: string, lengthM: number, x: Partial<LiftInfo> = {}): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats: null, open: null, lit: false, ...x });
/**
 * Čísla, písmena, barvy a délky z mapy areálu 2025/26 (obrázek na /sjezdovky.htm i na stránce se stavem). Dvoubarevné sjezdovky mají barvu těžšího úseku, ať si nikdo nenaběhne.
 * Tabulka pod mapou na /sjezdovky.htm uvádí u 5, 6 a 7 jiné délky (1195, 705 a 400 m) než mapa a /mapa-arealu-zima.htm (500, 416 a 130 m); v terénu vychází 536, 411 a 159 m, platí tedy mapa.
 * Kaplická a lanovka Kaple tu nejsou: areál ji podle webu zboural a sjezdovku neprovozuje. Kapacitu píše jen u lanovky (/sjezdovky.htm).
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    p('1', 'Stříbrnická objízdná', 'cervena', 1300), p('2', 'Stříbrnická FIS', 'cerna', 1000), p('3', 'Magistrála', 'cervena', 2300),
    p('4', 'Spojka', 'modra', 400), p('5', 'Hynčická spojka', 'modra', 500), p('6', 'Dětská', 'modra', 416),
    p('7', 'Fun Park Stříbrnice', 'detska', 130), p('8', 'Fun Park Hynčice', 'detska', 42), p('9', 'Fun Park Štvanice', 'detska', 145),
  ],
  lifts: [
    l('A', 'Lanová dráha Stříbrnice D-line', 1000, { seats: 6, perHour: 2500 }), l('B', 'Vlek Sedlo', 410),
    l('C', 'Fun Park Štvanice', 145), l('D', 'Fun Park Stříbrnice', 130), l('E', 'Fun Park Hynčice', 42),
  ],
};

/* ---------- datum ---------- */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'], LEDNA = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'], MESICE = LEDNA.map(fold);
const DEN = '(pondeli|pondelka|utery|uterka|streda|stredy|stredu|ctvrtek|ctvrtka|patek|patku|sobota|soboty|sobotu|nedele|nedeli|po|ut|st|ct|pa|so|ne)', D = String.raw`(\d{1,2})\. ?(?:(\d{1,2})\.|(${MESICE.join('|')}))(?: ?(20\d\d)(?!\d))?`;
const DATUM = new RegExp(String.raw`(?:(?<![a-z])${DEN}[.,]? (?:dne )?)?(?<![\d.,:])${D}`, 'g');
const ROZMEZI = new RegExp(String.raw`(?<![\d.,:])\d{1,2}\. ?(?:\d{1,2}\.|(?:${MESICE.join('|')}))? ?(?:20\d\d)? ?(?:-|–|az|do) ?${D}`, 'g');
export interface Mention { day: number; month: number; year: number | null; /** 0 = neděle; null = den v týdnu u data není */ weekday: number | null }
export function mentions(s: string): Mention[] {
  return [...fold(s).replace(/\s+/g, ' ').replace(ROZMEZI, ' ').matchAll(DATUM)].map((m) => ({ weekday: m[1] ? DNY.indexOf(m[1].slice(0, 2)) : null, day: Number(m[2]), month: m[3] ? Number(m[3]) : MESICE.indexOf(m[4]!) + 1, year: m[5] ? Number(m[5]) : null }));
}
/** RRRR-MM-DD, nebo null u dne, který v kalendáři není */
const iso = (y: number, m: number, d: number): string | null => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** rok, ve kterém začala zima, do které den patří: 24. 1. 2027 → 2026 */
const winter = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0);
/** Do kdy bereme i datum bez roku a dne v týdnu. Další zimu by „3. 1.“ mohlo být zapomenuté z téhle. */
const HOLE = '2027-04-30';
/** Co data v bloku říkají: newest = nejnovější den téhle zimy, nejpozději dnešek; old = některé datum patří do dřívější zimy. */
export function evidence(all: Mention[], today: string): { newest: string | null; old: string | null } {
  const now = winter(today), proven: string[] = [], old: string[] = [];
  for (const x of all) {
    const inWinter = (w: number) => iso(x.month < 7 ? w + 1 : w, x.month, x.day);
    if (x.year !== null) { const d = iso(x.year, x.month, x.day); if (d) (winter(d) < now ? old : proven).push(d); continue; }
    const d = inWinter(now);
    if (x.weekday === null) { if (d && today <= HOLE) proven.push(d); continue; }
    if (d && weekday(d) === x.weekday) { proven.push(d); continue; }
    const last = [1, 2, 3, 4, 5].map((n) => inWinter(now - n)).find((q) => q && weekday(q) === x.weekday); if (last) old.push(last);
  }
  const past = proven.filter((d) => d <= today).sort(); return { newest: past.at(-1) ?? null, old: old.sort().at(-1) ?? null };
}

/* ---------- seznam sjezdovek ---------- */
const bad = (what: string) => new Error(`${WEB}: ${what}`);
/** „v provozu“, „v provozu v zúžené šířce“ = jezdí; „v provozu od pátku“ ani cokoli, co neznáme, neříká nic o dnešku */
export function word(s: string): boolean | null {
  const w = fold(s).replace(/\s+/g, ' ').trim();
  return /^(v provozu|otevren[aoy]?)(?![a-z])(?! ?(od|az|jen|pouze|jenom) )/.test(w) ? true : /^(mimo provoz|neni v provozu|uzavren[aoy]?|zavren[aoy]?)(?![a-z])/.test(w) ? false : null;
}
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
export interface Board { open: Map<string, boolean | null>; dates: Mention[] }
export function parseBoard(raw: string): Board {
  const html = raw.replace(/\s+/g, ' '), from = html.search(/<h\d[^>]*>\s*AKTUÁLNĚ\s*<\/h\d>/i); if (from < 0) throw bad('na stránce chybí nadpis AKTUÁLNĚ');
  const rows = [...html.slice(from).matchAll(/<li\b[^>]*>(.*?)<\/li>/g)].map((m) => ({ end: from + m.index + m[0].length, m: text(m[1]!).match(/^č\. ?(\d{1,2}) ?[-–] ?(.+?) ?[-–] ?(\S.*)$/i) })).filter((x) => x.m);
  const open = new Map<string, boolean | null>();
  for (const { m } of rows) {
    const [, code, name, state] = m as unknown as [string, string, string, string], known = CATALOG.pistes.find((x) => x.code === code);
    // přejmenovaná sjezdovka může být jiná sjezdovka a dvakrát uvedené číslo si může odporovat: obojí je neznámo
    const v = known && words(name) === words(known.name) ? word(state) : null; if (known) open.set(code, open.has(code) && open.get(code) !== v ? null : v);
  }
  if (open.size < 6) throw bad(`v seznamu „Stav sjezdovek“ je jen ${open.size} sjezdovek`);
  if ([...open.values()].every((x) => x === null)) throw bad('stavu sjezdovek na stránce nerozumíme');
  return { open, dates: mentions(text(html.slice(from, rows.at(-1)!.end))) };
}

/* ---------- provozní doba ---------- */
export interface Season { from: string; to: string; hours: Hours }
/** opsáno z /provozni-doba.htm 31. 12. 2026, když se stránka nenačte */
const SEASON: Season = { from: '2026-12-26', to: '2027-03-15', hours: { from: '08:30', to: '16:00' } };
/** „Hlavní sezóna 26.12.-15.3.2027 | Lanová dráha 8:30 - 16:00“; na stránce jsou i letní tabulky, proto jen první řádek lanovky za zimní sezonou */
export function parseSeason(raw: string): Season {
  const s = fold(text(raw.replace(/\s+/g, ' ').replace(/&oacute;/gi, 'ó')));
  const m = s.match(/hlavni sezona (\d{1,2})\. ?(\d{1,2})\. ?(20\d\d)? ?[-–] ?(\d{1,2})\. ?(\d{1,2})\. ?(20\d\d) (.{0,40}?)lanova draha (\d{1,2})[:.](\d\d) ?[-–] ?(\d{1,2})[:.](\d\d)/); if (!m) throw bad('na stránce s provozní dobou chybí zimní sezona');
  const to = iso(Number(m[6]), Number(m[5]), Number(m[4])), from = iso(m[3] ? Number(m[3]) : Number(m[6]) - (Number(m[2]) > Number(m[5]) ? 1 : 0), Number(m[2]), Number(m[1]));
  if (!from || !to || from >= to) throw bad('termínu zimní sezony nerozumíme');
  return { from, to, hours: { from: `${m[8]!.padStart(2, '0')}:${m[9]}`, to: `${m[10]!.padStart(2, '0')}:${m[11]}` } };
}

/* ---------- dohromady ---------- */
type Unknown = NonNullable<Status['resort']['unknown']>;
const den = (date: string) => dayMonth(date).replace(/ /g, '\u00a0'), FB = { name: 'Facebook areálu', url: FACEBOOK }, JINAM = 'Než vyrazíte, zkuste';
/** Smíme seznam ukázat? null = ano, jinak věty pro lidi a krátký důvod do okna O datech. */
export function judge(b: Board | null, error: string | undefined, today: string, season: Season): { unknown: Unknown; reason: string } | null {
  const no = (why: string, more: string, reason: string) => ({ unknown: { why, more, link: FB }, reason });
  if (!b) { const down = !error?.startsWith(WEB); return no(down ? 'Web areálu teď neodpovídá, stav sjezdovek neznáme.' : 'Stav sjezdovek na webu areálu teď neumíme přečíst.', JINAM, error ?? 'stránka se nenačetla'); }
  const { newest, old } = evidence(b.dates, today);
  if (newest && newest >= addDays(today, -DNI)) return null;
  if (today > season.to && winter(today) === winter(season.to)) return no(`Hlavní sezona skončila ${den(season.to)}, jestli se ještě jezdí, web areálu neříká.`, JINAM, 'po hlavní sezoně areál stav sjezdovek nezveřejnil');
  if (newest) return no(`Poslední zpráva areálu o\u00a0sjezdovkách je z\u00a0${den(newest)}, dnes už nemusí platit.`, JINAM, `poslední datum u seznamu sjezdovek je ${den(newest)}`);
  if (old) return no('Stav sjezdovek z\u00a0téhle zimy areál na webu nemá.', `Seznam, který tam visí, je ještě z\u00a0${LEDNA[Number(old.slice(5, 7)) - 1]} ${old.slice(0, 4)}. ${JINAM}`, `seznam sjezdovek na webu je z\u00a0${den(old)}\u00a0${old.slice(0, 4)}`);
  return no('Z\u00a0kdy je stav sjezdovek na webu areálu, se nedá poznat.', `Seznam nemá datum, proto ho neukazujeme. ${JINAM}`, 'u seznamu sjezdovek není datum');
}
/** Lyžování není: před začátkem sezony, kterou areál vypsal, a od května do listopadu. Po hlavní sezoně do konce dubna to nevíme. */
const summer = (date: string, s: Season) => date < s.from || (date.slice(5, 7) >= '05' && date.slice(5, 7) <= '11');

export const kralicak: Areal = {
  async load(now): Promise<ResortData> {
    const today = prague(now).date;
    const [b, d] = await Promise.all([attempt(cached('kralicak:stav', 5 * MIN, async () => parseBoard(await getText(STAV)))), attempt(cached('kralicak:doba', 60 * MIN, async () => parseSeason(await getText(DOBA))))]);
    const board = val(b), season = val(d) ?? SEASON, off = summer(today, season), no = off ? null : judge(board, err(b), today, season), newest = board && evidence(board.dates, today).newest;
    const open = (code: string) => (off ? false : no ? null : board?.open.get(code) ?? null), kid = new Map(CATALOG.pistes.filter((x) => x.difficulty === 'detska').map((x) => [x.name, x.code]));
    const source: SourceInfo = { id: 'areal', name: 'Areál Kraličák', url: STAV, ok: !no && !err(b), fetchedAt: at(b), dataAt: null, ...((no?.reason ?? err(b)) && { error: no?.reason ?? err(b) }) };
    return {
      resort: {
        hoursDay: season.hours, hoursEvening: null, plan: [], seasonEnd: season.to >= today ? season.to : null, summed: true,
        message: off || no ? (today <= season.to ? `Hlavní sezonu má areál podle svého webu od ${den(season.from)} do ${den(season.to)}` : null) : `Poslední datum, které areál u\u00a0stavu sjezdovek uvádí, je ${den(newest!)}`,
        pistes: CATALOG.pistes.map((x) => ({ ...x, open: open(x.code) })),
        // Vleky seznam nezná. Pás na dětském hřišti stojí, když je hřiště mimo provoz; opačně to neplatí jistě, a sám jedoucí pás by appka vzala za „jede jen dětské hřiště“.
        lifts: CATALOG.lifts.map((x) => ({ ...x, open: off || (kid.has(x.name) && open(kid.get(x.name)!) === false) ? false : null })),
        ...(no && { unknown: no.unknown }),
      },
      sources: [source],
    };
  },
  // Žádná není v areálu, proto z nich bereme jen sníh pro mapu a teploty zůstávají předpověď: Slaměnka 5 km západně za hřebenem, Paprsek 8 km na severovýchod, Františkov 9 km na jihovýchod. Stanice Kunčice, 3 km daleko, sníh ani teplotu teď neposílá.
  stations: [
    { id: 'snih', name: 'Slaměnka', elevation: 1105, wsi: '0-203-0-41001001001', rainWsi: null },
    { id: 'snih', name: 'Paprsek', elevation: 999, wsi: '0-203-0-41001017002', rainWsi: null },
    { id: 'snih', name: 'Františkov', elevation: 548, wsi: '0-203-0-41001034001', rainWsi: null },
  ],
  orp: '7111',   // Stříbrnice i Hynčice pod Sušinou patří pod Šumperk
  // obraz na stránce areálu vkládá holidayinfo.cz, proto jen odkaz
  cameras: ([['stvanice', 'Štvanice', 'vrchol u\u00a0horní stanice lanovky, 866\u00a0m'], ['stribrnice', 'Stříbrnice', 'dolní stanice lanovky D-line'], ['sedlo', 'Sedlo', 'vlek v\u00a0Hynčicích']] as const)
    .map(([id, name, place]): CameraDef => ({ id, name, place, pageUrl: KAMERY, snapshot: null, allowed: false })),
};
