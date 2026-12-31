/**
 * Nahoru Resort Monínec (moninec.nhr.cz). Tabulku sjezdovek ani vleků areál nemá, co jezdí, píše jednou větou na stránce Provoz lanovky: „V provozu lanová dráha, horní kotva a hotelová poma.“
 * Větu proto čteme slovo po slově a platí: vlek, který v ní stojí jako jedoucí, jede; vlek, u kterého stojí „mimo provoz“, nejede; o kterém věta mlčí, ten je neznámý, ne zavřený.
 * Jediná výjimka je výslovné „v provozu pouze …“, to ostatní vleky vylučuje. Sjezdovky odvozujeme z vleků, viz pistesFrom().
 * Stránka /cs/aktualni-stav je letní, tu nečteme. Teplota na úvodní stránce nemá čas ani místo měření, neukazujeme ji.
 */
import type { Hours, LiftInfo, PisteInfo, SourceInfo } from '../../src/shared/types.ts';
import { cached, get } from '../cache.ts';
import { prague, toMinutes } from '../cas.ts';
import { shorten } from '../destne.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const MONINEC = 'https://moninec.nhr.cz', UVOD = `${MONINEC}/cs`, PROVOZ = `${UVOD}/provoz-lanovky-zima`, INFO = `${UVOD}/dulezite-informace-zima`;
const MIN = 60_000, DAY = 24 * 60 * MIN, DEN: Hours = { from: '09:00', to: '16:00' };   // „Denně: 09.00 – 16.00“, přepravní řád

/**
 * Čísla, písmena a barvy z mapy areálu v zimní brožuře 2025/2026, délky a kapacita ze stránky Provoz lanovky. Délku lanovky a hotelové pomy areál neuvádí.
 * Dvojka vlastní jméno nemá, brožura píše jen „horních 600 m obsluhuje vlek kotva“. Večer podle harmonogramu v brožuře jede lanovka i horní kotva, hotelová sjezdovka světla nemá.
 * Skipark lyžařské školy (pásy a dětský vlek) je jen pro její žáky a jeho provoz areál nezveřejňuje, proto v seznamu není.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [
    { id: 'sjezdovka:velka', code: '1', name: 'Velká sjezdovka', difficulty: 'cervena', lengthM: 1200, lit: true, open: null },
    { id: 'sjezdovka:u-kotvy', code: '2', name: 'U horní kotvy', difficulty: 'cervena', lengthM: 600, lit: true, open: null },
    { id: 'sjezdovka:hotelova', code: '3', name: 'Hotelová sjezdovka', difficulty: 'modra', lengthM: 170, lit: false, open: null },
  ],
  lifts: [
    { id: 'vlek:lanovka', code: 'A', name: 'Lanová dráha', lengthM: null, perHour: 2400, seats: 4, open: null, lit: true },
    { id: 'vlek:kotva', code: 'B', name: 'Horní kotva', lengthM: 600, perHour: null, seats: null, open: null, lit: true },
    { id: 'vlek:poma', code: 'C', name: 'Hotelová poma', lengthM: null, perHour: null, seats: null, open: null, lit: false },
  ],
};

/* ---------- stránky ---------- */
const MARK: Record<string, string> = { acute: '\u0301', caron: '\u030c', ring: '\u030a', uml: '\u0308' }, QUOTE: Record<string, string> = { bdquo: '„', ldquo: '“', rdquo: '”', deg: '°' };
/** Uložená kopie stránky má písmena jako &aacute; a &scaron;, čerstvá ne. Zalomení řádku může být i uvnitř značky, proto všechny mezery sjednotíme. */
const tidy = (html: string) => html.replace(/\s+/g, ' ').replace(/&([a-z])(acute|caron|ring|uml);/gi, (_, c: string, k: string) => (c + MARK[k.toLowerCase()]!).normalize('NFC')).replace(/&(bdquo|ldquo|rdquo|deg);/g, (_, k: string) => QUOTE[k]!);
/** odstavce, nadpisy a řádky bloku, prázdné ven; mezera před tečkou zbývá po tučném písmu a dělení na věty by zmátla */
const lines = (block: string): string[] => block.split(/<\/(?:p|h\d|li|div) ?>|<br ?\/? ?>/i).map((s) => text(s).replace(/ (?=[.,;!?])/g, '')).filter(Boolean);
const field = (html: string, name: string): string | null => { const m = html.match(new RegExp(`data-dynamic="${name}"[^>]*>(.*?)</(?:span|div) ?>`)); return m && text(m[1]!); };
const snow = (html: string): number | null => { const m = field(html, 'snow_height')?.match(/^(\d{1,3})$/); return m && Number(m[1]) > 0 ? Number(m[1]) : null; };
const contents = (html: string): string[] => [...html.matchAll(/<div [^>]*class="html-content[^>]*>(.*?)<\/div ?>/g)].map((m) => m[1]!);

export interface Provoz { lines: string[]; snowCm: number | null }
/** Rámeček s provozem je nad kamerami. Pod nimi je popis sjezdovek, který o lanovce říká „je v provozu v zimě i v létě“; ten o dnešku nemluví a nesmíme ho číst. */
export function parseProvoz(raw: string): Provoz {
  const html = tidy(raw), end = html.search(/ id="webkamery"/), box = end < 0 ? undefined : contents(html.slice(0, end)).map(lines).find((l) => l.some((s) => /provoz/i.test(s)));
  if (!box) throw new Error('moninec.nhr.cz: na stránce chybí rámeček s provozem');
  return { lines: box, snowCm: snow(html) };
}
/** runs = nápis u ikony hodin; jestli se řídí hodinami, nebo ho areál píše ručně, nevíme */
export interface Uvod { runs: boolean | null; snowCm: number | null; lines: string[] }
export function parseUvod(raw: string): Uvod {
  const html = tidy(raw), box = field(html, 'opening_hours_winter'), marquee = [...html.matchAll(/<div [^>]*animate-marquee\b[^>]*>(.*?)<\/div ?>/g)].flatMap((m) => [...m[1]!.matchAll(/<span[^>]*>(.*?)<\/span ?>/g)].map((s) => text(s[1]!)));
  if (box === null && !marquee.length) throw new Error('moninec.nhr.cz: na úvodní stránce chybí provozní doba i běžící zpráva');
  const w = fold(box ?? ''); return { runs: /^v provozu/.test(w) ? true : /^(?:mimo provoz|(?:u?za|u)vren)/.test(w) ? false : null, snowCm: snow(html), lines: [...new Set(marquee)].filter(Boolean) };
}
export const parseInfo = (raw: string): string[] => { const l = contents(tidy(raw)).flatMap(lines); if (!l.length) throw new Error('moninec.nhr.cz: důležité informace jsou prázdné'); return l; };

/* ---------- slova a data ---------- */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`), iso = (t: number) => new Date(t).toISOString().slice(0, 10), plus = (date: string, n: number) => iso(noon(date) + n * DAY);
/** „25. 12. 2026“ i „31. 12.“ → 2026-12-25; bez roku bereme nejbližší takový den. Neskutečné datum necháme být (může to být čas 16.00.). */
const dated = (s: string, today: string) => s.replace(/\b(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4})\b)?/g, (all, d: string, m: string, y?: string) => {
  const now = Number(today.slice(0, 4)), t = (y ? [Number(y)] : [now - 1, now, now + 1]).map((x) => Date.UTC(x, Number(m) - 1, Number(d), 12)).sort((a, b) => Math.abs(a - noon(today)) - Math.abs(b - noon(today)))[0]!;
  return new Date(t).getUTCDate() === Number(d) && new Date(t).getUTCMonth() === Number(m) - 1 ? iso(t) : all;
});
/** věty; tečka za číslem („31. 12.“) větu nekončí, za rokem a časem ano */
const sentences = (l: string[]) => l.flatMap((s) => s.split(/(?<=(?:\p{L}{2}|\d{4}|:\d\d|\))[.!?]+)\s+(?=\p{Lu})/u)).map((s) => s.trim()).filter(Boolean);
const D = String.raw`(\d{4}-\d\d-\d\d)`, RANGE = new RegExp(`${D} ?(?:-|az|do) ?${D}`), DATES = new RegExp(D, 'g'), DAYS = /\b(?:pondel\w*|uter\w*|stred[auy]|ctvrt\w*|pat(?:ek|ku|ky)|sobot\w*|nedel\w*|vikend\w*)/;
const FUTURE = /\b(?:bude|budou|zitra|pozitri|pojede|pojedou|planuj\w*|pripravuj\w*|pristi\w*|brzy|vybranych dnech|mimo sezonu)\b/;
/** Mluví věta (nebo její část) o dnešku? Data musí sedět; na slova „bude“ a „zítra“ a na dny v týdnu bez data se spolehnout nedá. */
function applies(s: string, today: string): boolean {
  if (FUTURE.test(s)) return false;
  const r = s.match(RANGE), from = s.match(new RegExp(`\\bod ${D}`))?.[1], to = s.match(new RegExp(`\\bdo ${D}`))?.[1], days = s.match(DATES);
  if (days && !r && !from && !to) return days.includes(today); if (DAYS.test(s)) return false;
  return r ? r[1]! <= today && today <= r[2]! : (!from || from <= today) && (!to || today <= to);
}

/* ---------- věta o provozu ---------- */
export type Key = 'lanovka' | 'kotva' | 'poma';
const KEYS: Key[] = ['lanovka', 'kotva', 'poma'];
/** první pád (nebo čtvrtý) = o vleku věta mluví; druhý jen po slovech „provoz“, „kromě“, „bez“, jinak jde o „restauraci u lanové dráhy“ a „pokladnu lanovky“ */
const KDO: Record<Key, string> = { lanovka: String.raw`(?:ctyrsedackov\w+ )?(?:lanov[au] drah[au]|lanovk[au])|(?:ctyr)?sedack[au]`, kotva: String.raw`(?:horni )?kotv[au]`, poma: String.raw`(?:hotelov[aou]+ )?pom[au]|hotelovy vlek` };
const KOHO: Record<Key, string> = { lanovka: String.raw`(?:ctyrsedackov\w+ )?(?:lanove (?:drahy|draze)|lanov(?:ky|ce))|(?:ctyr)?sedac(?:ky|ce)`, kotva: String.raw`(?:horni )?kotv[ye]`, poma: String.raw`(?:hotelove )?pom[ye]|hotelove(?:ho|m) vleku` };
const any = (o: Record<Key, string>) => KEYS.map((k) => o[k]).join('|'), PRED = String.raw`(?<=\b(?:provoz|krome|vyjimkou|bez|a|i|na) )`, MISTO = String.raw`(?:u|od|pod|nad|k|ke|vedle|za|kolem) `;
const NE = String.raw`ne(?:ni|jsou|bude|budou)`, NEG = String.raw`mimo provozu?|${NE} v provozu|v provozu ${NE}|nejede\w*|nejedou|nejezdi\w*|nelyz\w*|neprovozuj\w*|nefunguj\w*|(?:u?za|u)vren\w*|odstaven\w*|prerusen\w*|zastaven\w*|stoji`, POS = String.raw`v (?:plnem )?provozu|jezdi|jede|jedou|otevren\w*|funguj\w*`;
/** Slova, kterým rozumíme. Všechno ostatní je odd a vlek, u kterého takové slovo stojí („podle počasí“, „v omezeném provozu“, „horní část“), bereme jako neznámý. */
const TOKENS = new RegExp([
  String.raw`(?<fill>\d{1,2}(?:[:.]\d\d)?(?= |$)|${D}|${MISTO}(?:${any(KOHO)}|${any(KDO)}))`, `(?<neg>${NEG})`, `(?<pos>${POS})`, String.raw`(?<krome>krome|s vyjimkou|bez(?= (?:${any(KOHO)})))`, String.raw`(?<only>pouze|jen|jenom)(?= (?:je |vlek )*(?:${any(KDO)}))`,
  ...KEYS.map((k) => `(?<${k}>${KDO[k]}|${PRED}(?:${KOHO[k]}))`), `(?<gen>${any(KOHO)})`, String.raw`(?<all>vsechn[ay] (?:lanovky|zarizeni)(?: a vleky)?|(?:cely )?(?:lyzarsky |ski ?)?areal|vse|vsechno)`, String.raw`(?<vleky>(?:vsechny|oba|ostatni|zadne) vleky|zadny vlek|vleky)`,
  String.raw`(?<item>lyzovani|skipark|bobova draha|detsky vlek|pasy?)`,
  String.raw`(?<fill2>dnes(?:ka)?|dne|dnesni|cely den|kazdy den|denne|den|je|jsou|jsme|se|i|a|ale|take|taky|tez|rovnez|navic|pro|vas|nas[ei]?|opet|znovu|jiz|uz|nyni|aktualne|momentalne|prave|docasne|bohuzel|od|do|az|na|v|ve|(?:do )?odvolani|pondeli|utery|stredu|ctvrtek|patek|sobotu|nedeli|hod(?:in(?:y|ach)?)?|h|denni|vecerni|vecer|bez omezeni|pouze|jen|jenom|vlek|provoz)`, String.raw`(?<odd>\S+)`,
].map((x) => `(?:${x})(?= |$)`).join('|'), 'g');
type Kind = 'neg' | 'pos' | 'krome' | 'only' | 'gen' | 'vleky' | 'all' | 'item' | 'fill' | 'odd' | Key;
interface Token { kind: Kind; ok: boolean; sure: boolean }
/** „není z důvodu silného větru v provozu“ → „mimo provoz“; důvod sám o stavu nic neříká */
const plain = (c: string) => c.replace(new RegExp(String.raw`\b(?:z duvodu|kvuli|vzhledem k|diky|duvodem)\b.*?(?=\b(?:je|jsou|${NE}|${NEG}|${POS}|pouze|${any(KDO)})\b|$)`, 'g'), '')
  .replace(new RegExp(String.raw`\b${NE}\b((?: (?!v )\S+){0,8}?) (?:v (?:\w+ )?provozu|otevren\w*)`, 'g'), '$1 mimo provoz').replace(/(?<!\d):|:(?!\d)|(?<!\d) ?- | -(?!\d)|[.!?„“"](?= |$)|„/g, ' ').replace(/ [&+/] /g, ' a ').replace(/\s+/g, ' ').trim();
const scan = (c: string): Kind[] => [...plain(c).matchAll(TOKENS)].map((m) => { const k = Object.entries(m.groups!).find(([, v]) => v !== undefined)![0]; return (k === 'fill2' ? 'fill' : k) as Kind; });
const isVerdict = (k: Kind) => k === 'neg' || k === 'pos', isLift = (k: Kind) => k === 'all' || k === 'vleky' || KEYS.includes(k as Key);
/** o čem jiném areál píše „otevřeno“ a „v provozu“ */
const OTHER = /restaurac|bobov|parkov|padel|pokladn|pujcovn|wellness|bazen|sauna|ubytov|recepc|rezerv|\bskol|basecamp|tubing|ticket/;
type State = Partial<Record<Key, boolean | null>>;

/**
 * Jeden úsek věty. Když začíná slovem o provozu („V provozu lanová dráha a horní kotva“), platí pro vleky za ním; jinak („Horní kotva mimo provoz“) platí to, které následuje.
 * „V provozu lanová dráha a horní kotva mimo provoz“ se dá číst dvojím způsobem, tam stav neznáme.
 */
function resolve(t: Token[]): State {
  const wide: State = {}, own: State = {}, v = t.flatMap((x, i) => (isVerdict(x.kind) ? [i] : [])), before = isVerdict(t.find((x) => isVerdict(x.kind) || isLift(x.kind))!.kind), torn = before && v.length > 1 && !t.slice(v.at(-1)!).some((x) => isLift(x.kind)) ? v.at(-2)! : Infinity;
  const named = t.some((x) => x.kind === 'kotva' || x.kind === 'poma'); let flip = false, only = false;
  t.forEach((x, i) => {
    if (x.kind === 'krome') flip = true; else if (x.kind === 'only') only = true; else if (isVerdict(x.kind) || x.kind === 'all') flip = false;
    if (!isLift(x.kind)) return;
    const prev = v.filter((j) => j < i).at(-1), next = v.find((j) => j > i), j = (before ? prev : (next ?? prev))!, w = t[j]!; if (!x.ok || !w.ok) return;
    const open = !x.sure || !w.sure || i > torn ? null : (w.kind === 'pos') !== flip;
    if (x.kind === 'all') for (const y of KEYS) wide[y] = open; else if (x.kind !== 'vleky') own[x.kind as Key] = open; else if (!named || t.some((q) => q.kind === 'krome')) for (const y of ['kotva', 'poma'] as const) wide[y] = open;
    if (only && open) for (const y of KEYS) wide[y] ??= false;
  });
  return { ...wide, ...own };
}
const merge = (a: State, b: State): State => { const o = { ...a }; for (const k of KEYS) if (k in b) o[k] = k in o && o[k] !== b[k] ? null : b[k]!; return o; };
/** Co věty říkají o vlecích dnes. Když se dvě věty rozcházejí, je stav neznámý; vlek, o kterém nemluví žádná, ve výsledku chybí. */
export function readState(l: string[], today: string): State {
  let out: State = {};
  for (const raw of sentences(l)) {
    // části oddělené čárkou drží pohromadě, dokud nepřijde další slovo o provozu: „V provozu lanová dráha, horní kotva a hotelová poma“
    const parts: Token[][] = []; let wait: Token[] = [], lead = true, last: Token[] = [];
    for (const c of dated(fold(raw), today).split(/[,;()]| (?:avsak|zatimco) /)) {
      const k = scan(c), core = k.some((x) => isLift(x) || isVerdict(x)), ok = applies(c, today) && !(/\bvecer/.test(c) && !/\bdenni\b/.test(c)); if (!k.length) continue;
      if (!core) {
        // „…, a to do 30. 12.“ a „…, jen horní polovina“ patří k tomu, co je před čárkou; věta s vlastním slovesem („těšíme se na vás“) ne
        if (!last.length) lead &&= applies(c, today); else if (!/\b\w{3,}(?:me|te)\b/.test(plain(c))) for (const x of last) { x.ok &&= applies(c, today); x.sure &&= !k.includes('odd'); }
        continue;
      }
      last = k.map((kind) => ({ kind, ok: ok && lead, sure: !k.includes('odd') }));
      const p = parts.at(-1), head = p?.find((x) => isVerdict(x.kind) || isLift(x.kind));
      if (last.some((x) => isVerdict(x.kind))) { parts.push([...wait, ...last]); wait = []; } else if (p && isVerdict(head!.kind)) p.push(...last); else wait.push(...last);
    }
    // „kromě hotelové pomy“ za čárkou patří k tomu, co stálo před ní
    if (wait.length && parts.length) parts.at(-1)!.push(...wait);
    const all = parts.flat(), has = (k: Kind) => all.some((x) => x.kind === k); let said: State = {};
    for (const p of parts) if (p.some((x) => isLift(x.kind))) said = merge(said, resolve(p));
    // „Dnes mimo provoz.“, „Provoz přerušen z důvodu větru.“: bez podmětu a bez jediného cizího slova to platí pro celý areál
    if (has('neg') && !has('pos') && !has('odd') && !has('item') && !has('gen') && !all.some((x) => isLift(x.kind)) && all.every((x) => x.ok)) said = { lanovka: false, kotva: false, poma: false };
    out = merge(out, said);
  }
  return out;
}
/** Píše areál něco, co zpochybňuje celou sjezdovku („lyžuje se jen na horní polovině“, „hlavní sjezdovka uzavřena“)? Vlek k ní pak může jezdit, a stejně o ní nevíme. */
export function doubt(l: string[], today: string): { main: boolean; hotel: boolean } {
  const s = sentences(l).map((x) => dated(fold(x), today)).filter((x) => /sjezdov|\bsvah|\btrat[ei]?\b|polovin|\bcast\b|\bcasti\b|\busek/.test(x) && !OTHER.test(x) && applies(x, today) && new RegExp(String.raw`\b(?:${NEG}|${NE}|pouze|jen|polovin\w*|casti?|zavod\w*)\b`).test(x));
  return { main: s.some((x) => !/hotelov/.test(x) || /hlavni|velk/.test(x)), hotel: s.some((x) => /hotelov/.test(x)) };
}
/**
 * Sjezdovky areál nevypisuje. Pěší v zimě nevozí a píše, že „na hlavní 1 200 metrů dlouhou sjezdovku vás dopraví čtyřsedačka“: když v hlavní sezoně jede, jezdí se na Velké.
 * Před hlavní sezonou vozí lanovka lyžaře i ve dnech, kdy je zasněžená jen horní polovina, tam o celé Velké nevíme. Ke dvojce patří horní kotva, k Hotelové jen hotelová poma.
 * Zavřená je sjezdovka teprve tehdy, když podle areálu nejede nic, co k ní vede.
 */
export function pistesFrom(s: State, main: boolean, d = { main: false, hotel: false }): Record<string, boolean | null> {
  const none = s.lanovka === false && s.kotva === false ? false : null;
  return { 'sjezdovka:velka': s.lanovka && main && !d.main ? true : none, 'sjezdovka:u-kotvy': s.kotva && !d.main ? true : none, 'sjezdovka:hotelova': s.poma && d.hotel ? null : (s.poma ?? null) };
}

/* ---------- rozpis: „Hlavní sezona | od 25. 12. 2026 - 14. 3. 2027 / Každý den: / Denní lyžování 9:00–16:00 / Večerní lyžování 18:00–21:00“ ---------- */
const T = String.raw`(\d{1,2})[:.](\d\d)`, SPAN = new RegExp(`${T} ?(?:-|do|az) ?${T}`, 'g');
const spans = (s: string): Hours[] => [...fold(s).matchAll(SPAN)].map((m) => ({ from: `${m[1]!.padStart(2, '0')}:${m[2]}`, to: `${m[3]!.padStart(2, '0')}:${m[4]}` }));
/** 0 = neděle */
const PO = ['nedel', 'pondel', 'uter', 'stred', 'ctvrt', 'pat', 'sobot'], TYDEN = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'], dow = (date: string) => new Date(noon(date)).getUTCDay();
/** „úterý–sobota“, „pátek, sobota a neděle“ → čísla dnů; „každý den“ → všechny; null = řádek o dnech nemluví */
function week(s: string): Set<number> | null {
  const w = fold(s); if (/kazdy den|denne/.test(w)) return new Set([0, 1, 2, 3, 4, 5, 6]);
  const out = new Set<number>(); let prev: number | null = null;
  for (const m of w.matchAll(new RegExp(`(-|\\baz\\b|\\bdo\\b)? ?(${DAYS.source})`, 'g'))) {
    if (/^vikend/.test(m[2]!)) { out.add(6).add(0); prev = null; continue; }
    const d = PO.findIndex((p) => m[2]!.startsWith(p)); if (m[1] && prev !== null) for (let i: number = prev; i !== d; i = (i + 1) % 7) out.add(i); out.add(d); prev = d;
  }
  return out.size ? out : null;
}
interface Slot { hours: Hours; days: Set<number> | null }
/** main = dnes je hlavní sezona; to = poslední den, na který areál provoz vypsal; over = všechny vypsané sezony už skončily */
export interface Rozpis { main: boolean; to: string | null; over: boolean; day: Slot | null; evening: Slot | null }
export function parseRozpis(l: string[], today: string): Rozpis {
  const blocks: { title: string; from: string | null; to: string | null; lines: string[] }[] = [{ title: '', from: null, to: null, lines: [] }];
  for (const s of l) { const f = dated(fold(s), today), r = /sezon/.test(f) ? f.match(RANGE) : null; if (r) blocks.push({ title: f, from: r[1]!, to: r[2]!, lines: [] }); else blocks.at(-1)!.lines.push(s); }
  const dates = blocks.slice(1), b = dates.find((x) => x.from! <= today && today <= x.to!) ?? dates.find((x) => x.from! > today) ?? dates.at(-1) ?? blocks[0]!;
  let days: Set<number> | null = null; const slot = (s: string): Slot | null => { const hours = spans(s)[0]; return hours ? { hours, days: week(s) ?? days } : null; }, out: Rozpis = { main: /hlavni/.test(b.title) && b.from! <= today && today <= b.to!, to: b.to, over: dates.length > 0 && dates.every((x) => x.to! < today), day: null, evening: null };
  for (const s of b.lines) { if (/^denni lyzovani/.test(fold(s))) out.day ??= slot(s); else if (/^vecerni lyzovani/.test(fold(s))) out.evening ??= slot(s); else if (!spans(s).length) days = week(s) ?? days; }
  return out;
}

/* ---------- výjimky a zpráva ---------- */
const NENI = /\bne(?:ni|bude|konaj|kona|jezdi|jede|lyz|probeh)\w*|mimo provoz|zrusen|(?:u?za|u)vren|odpad|\bbez vecer/;
/** Dny, na které areál večerní lyžování zrušil (závody, akce); píše to na úvodní stránce a v důležitých informacích. undated = večer není, ale nestojí u toho, kdy. */
export function eveningOff(l: string[], today: string): { days: string[]; undated: boolean } {
  const days = new Set<string>(); let undated = false;
  for (const raw of sentences(l)) {
    const s = dated(fold(raw), today); if (!/vecerni\w* (?:lyzovani|provoz)|vecer\b.*(?:nelyz|nejezdi|nejede|mimo provoz)|(?:nelyz|nejezdi|nejede).*\bvecer\b/.test(s) || !NENI.test(s) || /hotelov/.test(s) || (OTHER.test(s) && !/lyz/.test(s))) continue;
    const r = s.match(RANGE), from = r?.[1] ?? s.match(new RegExp(`\\bod ${D}`))?.[1], to = r?.[2] ?? s.match(new RegExp(`\\bdo ${D}`))?.[1] ?? (from && plus(from, 30));
    const all = to ? Array.from({ length: Math.max(0, Math.min(60, (noon(to) - noon(from ?? today)) / DAY + 1)) }, (_, i) => plus(from ?? today, i)) : (s.match(DATES) ?? (/\bdnes\b/.test(s) ? [today] : null));
    if (all) all.forEach((d) => days.add(d)); else undated = true;
  }
  return { days: [...days].filter((d) => d >= today).sort(), undated };
}
const LYZE = /lyz|sjezdovk|\bvlek|lanov|sedack|kotv|\bpom[aeuy]\b|\bvecer|mimo provoz|\bprovoz\w* prerusen/, ODKAZ = /naleznete|sledujte|aktualni provoz|eshop|e-shop|skipas|permic|jizdn|kazdy den:?$/;
/** Věty, které říkají víc než seznam jedoucích vleků a běžné hodiny. Ty, jejichž datum prošlo, vynecháme. */
export function notes(l: string[], today: string, usual: Hours[]): string[] {
  const same = (a: Hours[]) => JSON.stringify(a) === JSON.stringify(usual);
  return [...new Set(sentences(l))].filter((raw) => {
    const s = dated(fold(raw), today), k = s.split(/[,;()]/).flatMap(scan), dates = s.match(DATES); if (!LYZE.test(s) || (OTHER.test(s) && !/\blyz|sjezdovk|\bvlek/.test(s)) || ODKAZ.test(s) || /\bsezon/.test(s)) return false;
    if (dates && !/\bod \d{4}/.test(s) && dates.every((d) => d < today)) return false;
    if (/^(?:denni|vecerni) lyzovani/.test(s) && spans(raw).length && !NENI.test(s) && !dates) return false;
    if (/^lyzujeme (?:kazdy den|denne)/.test(s) && same(spans(raw))) return false;
    return !(k.some(isLift) && k.every((x) => x === 'pos' || x === 'fill' || isLift(x)) && !/\b(?:pouze|jen|jenom)\b|\d/.test(s) && applies(s, today));
  });
}
const quote = (s: string) => `„${s.replace(/["„“”]/g, '').replace(/[^.!?]$/, '$&.')}“`;
const inDays = (d: Set<number>) => [1, 2, 3, 4, 5, 6, 0].filter((i) => d.has(i)).map((i) => TYDEN[i]).join(', ');

/* ---------- načtení ---------- */
/**
 * Web si hotové stránky ukládá: prostá adresa 31. 12. v 11 hodin vrátila kopii z předešlého rána (hlavička laravel-responsecache). Jestli ji areál po úpravě textu vždycky smaže, nevíme.
 * S hodinou v adrese stránku aspoň jednou za hodinu složí znovu; hlavička pak říká, z kdy kopie je. Úvodní stránku si neukládá.
 */
async function page<X>(url: string, parse: (html: string) => X): Promise<{ data: X; savedAt: number | null }> {
  const r = await get(url); if (!r.ok) throw new Error(`moninec.nhr.cz vrátil ${r.status}`);
  const saved = Date.parse(r.headers.get('laravel-responsecache') ?? ''); return { data: parse(await r.text()), savedAt: Number.isFinite(saved) ? saved : null };
}
const within = (h: Hours, min: number) => min >= toMinutes(h.from) && min < toMinutes(h.to);

async function load(now: number): Promise<ResortData> {
  const { date, hhmm } = prague(now), fresh = (u: string) => `${u}?zdroj=ceske-hory-${date}-${hhmm.slice(0, 2)}`;
  const [provoz, uvod, info] = await Promise.all([
    // den je v klíči: včerejší věta v mezipaměti nesmí po půlnoci rozhodovat o dnešku
    attempt(cached(`moninec:provoz:${date}`, 10 * MIN, () => page(fresh(PROVOZ), parseProvoz))), attempt(cached(`moninec:uvod:${date}`, 10 * MIN, () => page(UVOD, parseUvod))), attempt(cached(`moninec:info:${date}`, 30 * MIN, () => page(fresh(INFO), parseInfo))),
  ]);
  const x = val(provoz)?.data ?? null, u = val(uvod)?.data ?? null, extra = [...(u?.lines ?? []), ...(val(info)?.data ?? [])], fetchedAt = at(provoz), savedAt = val(provoz)?.savedAt ?? fetchedAt;
  const r = x && parseRozpis(x.lines, date), said = x && readState(x.lines, date), against = extra.map((s) => readState([s], date)), open = !!said && KEYS.some((k) => said[k]), day = r?.day?.hours ?? DEN;
  // mimořádná odstávka bývá dřív v běžící zprávě na úvodní stránce než ve větě o provozu; dokud si odporují, nevíme
  if (said) for (const k of KEYS) if (said[k] && against.some((s) => s[k] === false)) said[k] = null;
  const old = savedAt !== null && prague(savedAt).date !== date, asked = at(uvod);
  // nápis „mimo provoz“ v noci nic neznamená, během provozní doby ale větě odporuje
  const clash = u?.runs === false && asked !== null && prague(asked).date === date && within(day, prague(asked).minutes) && open;
  const why = !x || !r || !said ? null : old ? `moninec.nhr.cz vrátil stránku uloženou ${prague(savedAt!).date}` : r.over && open ? `rozpis na moninec.nhr.cz končí ${r.to}, stav je nejspíš z minulé sezony` : !KEYS.some((k) => k in said) ? 'moninec.nhr.cz: větě o provozu nerozumíme' : clash ? 'moninec.nhr.cz hlásí areál mimo provoz, ve větě o provozu má ale jedoucí vleky' : null;
  const ok = x && r && said && !why ? { r, said } : null, error = err(provoz) ?? why ?? undefined;

  const runs = (s: Slot | null | undefined, d: string) => !!s && (!s.days || s.days.has(dow(d))) && (!r?.to || d <= r.to), night = ok?.r.evening ?? null, off = eveningOff([...(x?.lines ?? []), ...extra], date);
  const next = Array.from({ length: 8 }, (_, i) => plus(date, i)), nights = off.undated ? [] : next.filter((d) => runs(night, d)), evening = night && nights.length ? night.hours : null, tonight = evening && nights[0] === date && !off.days.includes(date) ? evening : null;
  const idle = !!ok?.r.day?.days && !ok.r.day.days.has(dow(date));   // podle rozpisu se dnes přes den nejezdí
  const settle = <Q extends PisteInfo | LiftInfo>(q: Q, open: boolean | null): Q => (!ok ? q : idle && open ? (tonight && q.lit ? { ...q, open, hours: { day: tonight, evening: tonight } } : { ...q, open: false }) : { ...q, open });
  const slopes = ok ? pistesFrom(ok.said, ok.r.main, doubt([...x!.lines, ...extra], date)) : {}, cm = u?.snowCm ?? x?.snowCm ?? null, usual = [day, ...(night ? [night.hours] : [])];
  const message = [ok?.r.day?.days && ok.r.day.days.size < 7 ? `Přes den se podle rozpisu jezdí jen v tyto dny: ${inDays(ok.r.day.days)}.` : '', ...notes([...(x && !old && !r?.over ? x.lines : []), ...extra], date, usual).map(quote), ok && cm ? `Areál hlásí ${cm}\u00a0cm sněhu.` : ''].filter(Boolean).join(' ');
  // kdy areál větu o provozu naposledy změnil, web neříká, proto dataAt: null
  const sources: SourceInfo[] = [{ id: 'areal', name: 'Nahoru Resort Monínec', url: PROVOZ, ok: !error, fetchedAt, dataAt: null, ...(error ? { error } : {}) }];
  return {
    resort: {
      hoursDay: day, hoursEvening: evening, ...(evening && nights.length < next.length ? { eveningDays: nights } : {}), ...(evening && off.days.length ? { eveningOff: off.days } : {}), message: shorten(message, 320), summed: true,
      // plán po dnech areál nemá; za koncem vypsané sezony neví nikdo, dnešek tam proto neprotahujeme
      pistes: CATALOG.pistes.map((p) => settle(p, slopes[p.id] ?? null)), lifts: CATALOG.lifts.map((q) => settle(q, ok?.said[q.id.slice(5) as Key] ?? null)), plan: [], seasonEnd: ok?.r.to ?? null,
    },
    sources,
  };
}

/** Všechny čtyři kamery jsou na jedné stránce areálu; svolení ukazovat snímky nemáme, proto jen odkazy. */
const cam = (id: string, name: string): CameraDef => ({ id, name, place: 'Nahoru Resort Monínec', pageUrl: `${PROVOZ}#webkamery`, snapshot: null, allowed: false });

export const moninec: Areal = {
  load,
  orp: '2123',   // Sedlčany, číselník ČSÚ. Patří sem dolní stanice i hotel; horní stanice leží už za hranicí kraje na území Tábora
  // 4,4 km jihozápadně na stejném hřebeni, o 78 m níž než horní stanice. Sníh ani v údolí poblíž nikdo neměří, dole proto platí předpověď.
  stations: [{ id: 'stred', name: 'Nadějkov-Větrov', elevation: 616, wsi: '0-203-0-11528', rainWsi: '0-203-0-11528' }],
  cameras: [cam('lanovka', 'Lanovka'), cam('horni-kotva', 'Horní kotva'), cam('hotel', 'Hotel Monínec'), cam('vystup', 'Výstup z lanovky')],
};
