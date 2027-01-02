import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import { encode } from 'jpeg-js';
import satori from 'satori';
import { getPosition } from 'suncalc';
import { addDays, capital, dayKey, onDay } from '../src/logic/format.ts';
import { nordicLead, spotsLine, stateLine, wordLead } from '../src/logic/nordic.ts';
import { bestDays } from '../src/logic/nejlepsi.ts';
import { blind, nextSkiDay, runs, type Plan } from '../src/logic/state.ts';
import { rateDay } from '../src/logic/verdict.ts';
import type { Forecast, Nordic, StationReading, Status } from '../src/shared/types.ts';
import type { Slug, Stredisko } from '../src/strediska/typy.ts';
import { prague, toMinutes } from './cas.ts';

export const W = 1200, H = 630, INK = '#17233A';
const SOFT = '#52617A', LINE = '#DCE3EC';
export type Style = Record<string, string | number>;
export interface Node { type: string; props: Record<string, unknown> }
export const el = (style: Style, ...children: (Node | string | null)[]): Node => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: children.filter((c) => c !== null) } });

/** Cesty jsou vypsané doslova, aby je sbalily i nástroje hostingu. */
const FONTS = [
  { name: 'Anybody', weight: 800, url: new URL('./fonts/anybody-latin-800-normal.ttf', import.meta.url) },
  { name: 'Anybody Ext', weight: 800, url: new URL('./fonts/anybody-latin-ext-800-normal.ttf', import.meta.url) },
  { name: 'Instrument', weight: 500, url: new URL('./fonts/instrument-sans-latin-500-normal.ttf', import.meta.url) },
  { name: 'Instrument Ext', weight: 500, url: new URL('./fonts/instrument-sans-latin-ext-500-normal.ttf', import.meta.url) },
  { name: 'Instrument', weight: 600, url: new URL('./fonts/instrument-sans-latin-600-normal.ttf', import.meta.url) },
  { name: 'Instrument Ext', weight: 600, url: new URL('./fonts/instrument-sans-latin-ext-600-normal.ttf', import.meta.url) },
] as const;
const SCENES: Record<Slug, { day: URL; night: URL }> = {
  destne: { day: new URL('../public/og/destne-den.jpg', import.meta.url), night: new URL('../public/og/destne-noc.jpg', import.meta.url) },
  ricky: { day: new URL('../public/og/ricky-den.jpg', import.meta.url), night: new URL('../public/og/ricky-noc.jpg', import.meta.url) },
  spindl: { day: new URL('../public/og/spindl-den.jpg', import.meta.url), night: new URL('../public/og/spindl-noc.jpg', import.meta.url) },
  jested: { day: new URL('../public/og/jested-den.jpg', import.meta.url), night: new URL('../public/og/jested-noc.jpg', import.meta.url) },
  jizerky: { day: new URL('../public/og/jizerky-den.jpg', import.meta.url), night: new URL('../public/og/jizerky-noc.jpg', import.meta.url) },
  rokytnice: { day: new URL('../public/og/rokytnice-den.jpg', import.meta.url), night: new URL('../public/og/rokytnice-noc.jpg', import.meta.url) },
  herlikovice: { day: new URL('../public/og/herlikovice-den.jpg', import.meta.url), night: new URL('../public/og/herlikovice-noc.jpg', import.meta.url) },
  klinovec: { day: new URL('../public/og/klinovec-den.jpg', import.meta.url), night: new URL('../public/og/klinovec-noc.jpg', import.meta.url) },
  'dolni-morava': { day: new URL('../public/og/dolni-morava-den.jpg', import.meta.url), night: new URL('../public/og/dolni-morava-noc.jpg', import.meta.url) },
  pec: { day: new URL('../public/og/pec-den.jpg', import.meta.url), night: new URL('../public/og/pec-noc.jpg', import.meta.url) },
  kouty: { day: new URL('../public/og/kouty-den.jpg', import.meta.url), night: new URL('../public/og/kouty-noc.jpg', import.meta.url) },
  lipno: { day: new URL('../public/og/lipno-den.jpg', import.meta.url), night: new URL('../public/og/lipno-noc.jpg', import.meta.url) },
  praded: { day: new URL('../public/og/praded-den.jpg', import.meta.url), night: new URL('../public/og/praded-noc.jpg', import.meta.url) },
  plesivec: { day: new URL('../public/og/plesivec-den.jpg', import.meta.url), night: new URL('../public/og/plesivec-noc.jpg', import.meta.url) },
  'cervenohorske-sedlo': { day: new URL('../public/og/cervenohorske-sedlo-den.jpg', import.meta.url), night: new URL('../public/og/cervenohorske-sedlo-noc.jpg', import.meta.url) },
  harrachov: { day: new URL('../public/og/harrachov-den.jpg', import.meta.url), night: new URL('../public/og/harrachov-noc.jpg', import.meta.url) },
  zadov: { day: new URL('../public/og/zadov-den.jpg', import.meta.url), night: new URL('../public/og/zadov-noc.jpg', import.meta.url) },
  bila: { day: new URL('../public/og/bila-den.jpg', import.meta.url), night: new URL('../public/og/bila-noc.jpg', import.meta.url) },
  karlov: { day: new URL('../public/og/karlov-den.jpg', import.meta.url), night: new URL('../public/og/karlov-noc.jpg', import.meta.url) },
  spicak: { day: new URL('../public/og/spicak-den.jpg', import.meta.url), night: new URL('../public/og/spicak-noc.jpg', import.meta.url) },
  paseky: { day: new URL('../public/og/paseky-den.jpg', import.meta.url), night: new URL('../public/og/paseky-noc.jpg', import.meta.url) },
  'mala-upa': { day: new URL('../public/og/mala-upa-den.jpg', import.meta.url), night: new URL('../public/og/mala-upa-noc.jpg', import.meta.url) },
  benecko: { day: new URL('../public/og/benecko-den.jpg', import.meta.url), night: new URL('../public/og/benecko-noc.jpg', import.meta.url) },
  'mlade-buky': { day: new URL('../public/og/mlade-buky-den.jpg', import.meta.url), night: new URL('../public/og/mlade-buky-noc.jpg', import.meta.url) },
  kuncice: { day: new URL('../public/og/kuncice-den.jpg', import.meta.url), night: new URL('../public/og/kuncice-noc.jpg', import.meta.url) },
  kamenec: { day: new URL('../public/og/kamenec-den.jpg', import.meta.url), night: new URL('../public/og/kamenec-noc.jpg', import.meta.url) },
  bublava: { day: new URL('../public/og/bublava-den.jpg', import.meta.url), night: new URL('../public/og/bublava-noc.jpg', import.meta.url) },
  'bukova-hora': { day: new URL('../public/og/bukova-hora-den.jpg', import.meta.url), night: new URL('../public/og/bukova-hora-noc.jpg', import.meta.url) },
  'knezicky-vrch': { day: new URL('../public/og/knezicky-vrch-den.jpg', import.meta.url), night: new URL('../public/og/knezicky-vrch-noc.jpg', import.meta.url) },
  zdobnice: { day: new URL('../public/og/zdobnice-den.jpg', import.meta.url), night: new URL('../public/og/zdobnice-noc.jpg', import.meta.url) },
  kralicak: { day: new URL('../public/og/kralicak-den.jpg', import.meta.url), night: new URL('../public/og/kralicak-noc.jpg', import.meta.url) },
  olesnice: { day: new URL('../public/og/olesnice-den.jpg', import.meta.url), night: new URL('../public/og/olesnice-noc.jpg', import.meta.url) },
  zieleniec: { day: new URL('../public/og/zieleniec-den.jpg', import.meta.url), night: new URL('../public/og/zieleniec-noc.jpg', import.meta.url) },
  cinovec: { day: new URL('../public/og/cinovec-den.jpg', import.meta.url), night: new URL('../public/og/cinovec-noc.jpg', import.meta.url) },
  hreben: { day: new URL('../public/og/hreben-den.jpg', import.meta.url), night: new URL('../public/og/hreben-noc.jpg', import.meta.url) },
  moninec: { day: new URL('../public/og/moninec-den.jpg', import.meta.url), night: new URL('../public/og/moninec-noc.jpg', import.meta.url) },
};
export const DISPLAY = 'Anybody, Anybody Ext', TEXT = 'Instrument, Instrument Ext';
let fonts: Promise<{ name: string; weight: 500 | 600 | 800; style: 'normal'; data: Buffer }[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all(FONTS.map(async (f) => ({ name: f.name, weight: f.weight, style: 'normal' as const, data: await readFile(f.url) }))));

export function plural(n: number, one: string, few: string, many: string): string { return n === 1 ? one : n >= 2 && n <= 4 ? few : many; }

/** Po zavření koho zajímá dnešek: který den vyjet a jak bude ten nejbližší. Bez předpovědi null. other = nejbližší den, když ho z plánu neznáme. */
export function ahead(s: Status, now: number, f: Forecast | null, other: string | null = null): { title: string; sub: string } | null {
  const next = nextSkiDay(s, now) ?? other, today = dayKey(now), best = bestDays(Array.from({ length: 7 }, (_, i) => addDays(today, i)), now, s, f);
  if (!next || !best) return null;
  const v = rateDay(next, now, s, f), top = [...best.days].sort((a, b) => b.rank! - a.rank!)[0]!, h = s.resort.hoursDay, short = (x: string) => x.replace(/^0/, '');
  if (!v.brief) return null;
  // náročný den nevydáváme za tip
  return { title: top.level === 'spisne' ? v.title : `Nejlíp ${onDay(top.date, now)}`, sub: `${capital(onDay(next, now))} ${short(h.from)}–${short(h.to)}: ${v.brief}` };
}

/** Titulek podle dnešního provozu a hodin */
export function headline(s: Status, now: number, f: Forecast | null = null): { title: string; sub: string | null } {
  const { date, minutes } = prague(now), r = s.resort, pistes = r.pistes.filter((p) => p.difficulty !== 'detska');
  const i = r.plan.findIndex((d) => d.date === date), today = r.plan[i], tomorrow = i >= 0 ? r.plan[i + 1] : undefined;
  // areál hlásí provoz jako celek: počty nemáme, že se jezdí, ale víme
  if (runs(s, date)) {
    const span = (h: { from: string; to: string }) => `${h.from.replace(/^0/, '')}–${h.to}`, eve = r.hoursEvening && r.eveningDays?.includes(date) ? r.hoursEvening : null;
    if (minutes < toMinutes(r.hoursDay.to)) return { title: 'Dnes se jezdí', sub: `Areál hlásí provoz ${span(r.hoursDay)}` };
    if (eve && minutes < toMinutes(eve.to)) return { title: 'Dnes se jezdí i večer', sub: `Areál hlásí večerní lyžování ${span(eve)}` };
    const a = ahead(s, now, f, addDays(date, 1)); if (a) return a;
  }
  // co jede, areál nenapsal: zbývá počasí, na dnešek, po zavírací době na zítřek
  if (r.unknown && blind(s, date)) { const d = minutes < toMinutes(r.hoursDay.to) || !blind(s, addDays(date, 1)) ? date : addDays(date, 1); return { title: rateDay(d, now, s, f).title, sub: r.unknown.why.replace(/\.$/, '') }; }
  if (pistes.every((p) => p.open === null)) return { title: 'Jak se dnes lyžuje', sub: 'Stav sjezdovek se teď nepodařilo načíst' };
  const n = pistes.filter((p) => p.open).length, short = (h: string) => h.replace(/^0/, '');
  const count = `${r.pistes.filter((p) => p.open).length} z ${r.pistes.length} sjezdovek v provozu`;
  const next = tomorrow && !(tomorrow as Plan).guess && tomorrow.day.some((k) => k.startsWith('sjezdovka')) ? `Zítra se jezdí od ${short(r.hoursDay.from)}` : null;
  const evening = r.hoursEvening && today?.evening.length ? r.hoursEvening : null;
  if (!n) return (minutes >= toMinutes(r.hoursDay.to) && ahead(s, now, f)) || { title: 'Dnes se nejezdí', sub: next };
  if (minutes < toMinutes(r.hoursDay.to)) return { title: 'Dnes se jezdí', sub: `${count}, ${short(r.hoursDay.from)}–${short(r.hoursDay.to)}` };
  if (evening && minutes < toMinutes(evening.to)) {
    const e = pistes.filter((p) => today!.evening.includes(p.id)).length;
    return { title: 'Dnes se jezdí i večer', sub: `${e} ${plural(e, 'osvětlená sjezdovka', 'osvětlené sjezdovky', 'osvětlených sjezdovek')}, ${short(evening.from)}–${short(evening.to)}` };
  }
  return ahead(s, now, f) ?? { title: 'Dnes už je zavřeno', sub: next };
}

/** Stránka jen pro běžky: kdy jela rolba. Bez dat to přizná. */
export function trailHeadline(n: Nordic | null, r: Stredisko, now: number): { title: string; sub: string | null } {
  const by = r.nordic?.report, word = n?.report;
  if (by && word) { const l = wordLead(word, now, by); return { title: l.title, sub: stateLine(word) ?? l.reasons[0] ?? null }; }
  if (by && !by.live) return { title: 'Běžecké trasy na mapě', sub: by.say ?? null };
  return n ? { title: nordicLead(n, null, now).title, sub: spotsLine(n.sections, r.nordic?.spots ?? [], now)?.replace(' jela rolba naposledy', '') ?? null } : { title: 'Kdy tudy jela rolba', sub: 'Stav stop se teď nepodařilo načíst' };
}

export const temp = (t: number | null): string => (t === null ? 'bez dat' : `${(Math.round(t * 10) / 10).toLocaleString('cs-CZ', { minimumFractionDigits: 1 }).replace('-', '−')} °C`);

function sky(now: number, at: { lat: number; lon: number }): { bg: string; dark: boolean; sun: { x: number; y: number } | null } {
  const alt = getPosition(new Date(now), at.lat, at.lon).altitude;   // suncalc 2.x vrací stupně
  if (alt < -5) return { bg: 'linear-gradient(180deg, #0D1A33 0%, #1D3357 60%, #3B567F 100%)', dark: true, sun: null };
  if (alt < 6) return { bg: 'linear-gradient(180deg, #3F6397 0%, #A98FA0 55%, #F6BE8C 100%)', dark: true, sun: { x: 985, y: 330 } };
  return { bg: 'linear-gradient(180deg, #7DB3DE 0%, #B5D5EA 60%, #EAF3F6 100%)', dark: false, sun: { x: 985, y: 330 - Math.min(alt, 30) * 7 } };
}
/** Jednoduchá silueta hřebene, dokud není k dispozici vyrenderovaná scéna */
const ridge = (dark: boolean): string => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="300" viewBox="0 0 ${W} 300"><path d="M0 190L150 150 300 165 480 95 640 60 760 40 900 72 1040 110 1200 90V300H0z" fill="${dark ? '#54709A' : '#8FB2CD'}"/><path d="M0 240L180 215 330 180 520 130 700 118 860 160 1010 205 1200 185V300H0z" fill="${dark ? '#2A4168' : '#4E7597'}"/><path d="M560 300C600 235 640 180 690 119L740 128C725 190 735 245 760 300zM800 300C805 250 810 205 838 154L868 163C865 215 880 255 905 300z" fill="${dark ? '#B9CBE0' : '#FFFFFF'}"/></svg>`).toString('base64')}`;
export const jpeg = (u: URL): Promise<string | null> => readFile(u).then((b) => `data:image/jpeg;base64,${b.toString('base64')}`, () => null);

/** Výška sněhu na otevřených sjezdovkách, když ji areál zveřejňuje: „35–75 cm“ */
export function pisteSnow(s: Status): string | null {
  const open = s.resort.pistes.filter((p) => p.open && p.snowCm != null).map((p) => p.snowCm!);
  if (!open.length) return null;
  const a = Math.min(...open), b = Math.max(...open); return a === b ? `${a} cm` : `${a}–${b} cm`;
}
const column = (name: string, value: string, sub: string, small = false): Node => el({ flexDirection: 'column', flex: 1, paddingLeft: 28, borderLeft: `2px solid ${LINE}` },
  el({ fontSize: 24, fontWeight: 600, color: INK }, name),
  el({ fontFamily: DISPLAY, fontWeight: 800, fontSize: small ? 38 : 62, lineHeight: 1.12, color: INK }, value),
  el({ fontSize: 24, fontWeight: 500, color: SOFT }, sub));
function station(s: StationReading, warmth: boolean): Node {
  if (warmth) return column(s.name, temp(s.temp), `${s.elevation} m`, true);
  return column(`${s.name} ${s.elevation}\u00a0m`, s.snowCm === null ? 'bez dat' : `${s.snowCm} cm`, s.temp === null ? 'teplota bez dat' : temp(s.temp), s.snowCm === null);
}

/** Stanice neměří ve stejnou chvíli, proto rozpětí: „13:10–13:50“ */
export function measuredAt(stations: StationReading[]): string | null {
  const at = stations.map((x) => x.at).filter((x): x is number => x !== null);
  if (!at.length) return null;
  const f = (t: number) => prague(t).hhmm.replace(/^0/, ''), a = f(Math.min(...at)), b = f(Math.max(...at));
  return a === b ? a : `${a}–${b}`;
}

/** Které stanice na obrázku ukázat a jestli s teplotou místo sněhu */
export function shown(s: Status, r: Stredisko, onPistes: boolean): { warmth: boolean; stations: StationReading[] } {
  // stanice hluboko pod areálem (Vyšší Brod u Lipna) je jen pro mapu: její „0 cm“ by tu vypadalo jako sníh v areálu
  const near = s.stations.filter((x) => x.id !== 'snih' || x.elevation > r.levels.dole.elevation - 150), deep = near.filter((x) => x.snowCm !== null);
  // kde sníh neměří nikdo (Klínovec), jen stanice v údolí (Pernink pod Plešivcem), nebo v přírodě žádný neleží (Bílá, kde se jezdí na technickém), ukážeme místo něj teploty, i z čidel areálu
  // stanice „snih“ bývají daleko, jejich teplota o areálu nic neříká; když jiná není, zbude na obrázek předpověď (Karlov)
  const warm = near.filter((x) => x.temp !== null && x.id !== 'snih'), bare = near.every((x) => !x.snowCm) || (warm.some((x) => x.id !== 'dole') && near.every((x) => !x.snowCm || x.id === 'dole'));
  if (!onPistes && near.length && bare) return { warmth: true, stations: warm };
  // čidla areálu bez měření sněhu sem nepatří; k jediné stanici se sněhem přidáme teplotu odjinud, „bez dat“ by vypadalo jako porucha
  return { warmth: false, stations: deep.length > 1 ? deep : [...deep, ...near.filter((x) => x.snowCm === null && x.owner !== 'areal' && x.temp !== null)] };
}

export const img = (src: string, style: Style): Node => ({ type: 'img', props: { src, style: { position: 'absolute', ...style }, width: style.width, height: style.height } });
/** strom z el() → JPEG 1200 × 630 */
export async function draw(tree: Node): Promise<Buffer> {
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: W, height: H, fonts: await loadFonts() });
  // JPEG, protože WhatsApp náhled nad 600 KB nezobrazí a PNG s fotkou hory má přes 700
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { loadSystemFonts: false } }).render();
  return Buffer.from(encode({ data: out.pixels, width: out.width, height: out.height }, 86).data);
}
export async function renderOg(s: Status, r: Stredisko, now = Date.now(), f: Forecast | null = null, n: Nordic | null = null): Promise<Buffer> {
  const { bg, dark, sun } = sky(now, r.center), scene = await jpeg(dark ? SCENES[r.slug].night : SCENES[r.slug].day), onPistes = pisteSnow(s), ink = dark ? '#FFFFFF' : INK;
  const { title, sub } = r.trailsOnly ? trailHeadline(n, r, now) : headline(s, now, f), by = `${r.trailsOnly ? 'Stopy' : 'Provoz'} podle ${r.web.host}`, { warmth, stations } = shown(s, r, !!onPistes), measured = measuredAt(stations);
  // bez jediné stanice zbývá předpověď teploty pro tuhle hodinu
  const guess = onPistes || stations.length || !f ? [] : (['nahore', 'dole'] as const).flatMap((l) => { const x = f.levels[l].hours.find((q) => q.t <= now && now < q.t + 3600_000); return x ? [column(l === 'nahore' ? 'Nahoře' : 'Dole', temp(x.temp), `${r.levels[l].elevation} m, předpověď`, true)] : []; });
  const when = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const tree = el({ width: W, height: H, position: 'relative', flexDirection: 'column', justifyContent: 'space-between', backgroundImage: bg, fontFamily: TEXT },
    !scene && sun ? el({ position: 'absolute', left: sun.x - 62, top: sun.y - 62, width: 124, height: 124, borderRadius: 62, background: '#FFC83D' }) : null,
    scene ? img(scene, { left: 0, top: 0, width: W, height: H, objectFit: 'cover' }) : img(ridge(dark), { left: 0, top: 185, width: W, height: 300 }),
    scene ? el({ position: 'absolute', left: 0, top: 0, width: W, height: 440, backgroundImage: dark ? 'linear-gradient(90deg, rgba(13,26,51,.88) 0%, rgba(13,26,51,.7) 45%, rgba(13,26,51,0) 78%)' : 'linear-gradient(90deg, rgba(226,239,247,.96) 0%, rgba(226,239,247,.84) 42%, rgba(226,239,247,0) 74%)' }) : null,
    el({ position: 'relative', flexDirection: 'column', padding: '44px 56px 0' },
      el({ fontSize: 30, fontWeight: 600, color: ink }, `${r.name} ${r.region}`),
      el({ fontFamily: DISPLAY, fontWeight: 800, fontSize: 88, lineHeight: 1.05, color: ink, marginTop: 4 }, title),
      sub ? el({ fontSize: 34, fontWeight: 600, color: ink, marginTop: 10 }, sub) : null),
    el({ position: 'relative', flexDirection: 'column', background: '#FFFFFF', padding: '26px 56px 22px' },
      el({ alignItems: 'flex-start' },
        el({ width: 190, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, lineHeight: 1.05, color: '#2F6FED', paddingTop: 4 }, warmth || guess.length ? 'Kolik je stupňů' : 'Kolik je sněhu'),
        onPistes ? column('Na sjezdovkách', onPistes, 'podle areálu', onPistes.length > 6) : null,
        ...stations.slice(0, onPistes ? 2 : 3).map((x) => station(x, warmth || x.snowCm === null)), ...guess),
      el({ justifyContent: 'space-between', fontSize: 22, fontWeight: 500, color: SOFT, marginTop: 16 },
        el({}, measured ? `Měření ${stations.some((x) => x.owner === 'areal') ? 'ČHMÚ a areálu' : 'ČHMÚ'} ${measured}. ${by}` : by),
        el({}, `${when}, ${prague(now).hhmm.replace(/^0/, '')}`))));
  return draw(tree);
}
