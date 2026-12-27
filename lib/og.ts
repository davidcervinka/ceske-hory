import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import { encode } from 'jpeg-js';
import satori from 'satori';
import { getPosition } from 'suncalc';
import type { StationReading, Status } from '../src/shared/types.ts';
import type { Slug, Stredisko } from '../src/strediska/typy.ts';
import { prague, toMinutes } from './cas.ts';

const W = 1200, H = 630, INK = '#17233A', SOFT = '#52617A', LINE = '#DCE3EC';
type Style = Record<string, string | number>;
interface Node { type: string; props: Record<string, unknown> }
const el = (style: Style, ...children: (Node | string | null)[]): Node => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: children.filter((c) => c !== null) } });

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
};
const DISPLAY = 'Anybody, Anybody Ext', TEXT = 'Instrument, Instrument Ext';
let fonts: Promise<{ name: string; weight: 500 | 600 | 800; style: 'normal'; data: Buffer }[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all(FONTS.map(async (f) => ({ name: f.name, weight: f.weight, style: 'normal' as const, data: await readFile(f.url) }))));

export function plural(n: number, one: string, few: string, many: string): string { return n === 1 ? one : n >= 2 && n <= 4 ? few : many; }

/** Titulek podle dnešního provozu a hodin */
export function headline(s: Status, now: number): { title: string; sub: string | null } {
  const { date, minutes } = prague(now), r = s.resort, pistes = r.pistes.filter((p) => p.difficulty !== 'detska');
  const i = r.plan.findIndex((d) => d.date === date), today = r.plan[i], tomorrow = i >= 0 ? r.plan[i + 1] : undefined;
  if (pistes.every((p) => p.open === null)) return { title: 'Jak se dnes lyžuje', sub: 'Stav sjezdovek se teď nepodařilo načíst' };
  const n = pistes.filter((p) => p.open).length, short = (h: string) => h.replace(/^0/, '');
  const count = `${r.pistes.filter((p) => p.open).length} z ${r.pistes.length} sjezdovek v provozu`;
  const next = tomorrow?.day.some((k) => k.startsWith('sjezdovka')) ? `Zítra se jezdí od ${short(r.hoursDay.from)}` : null;
  const evening = r.hoursEvening && today?.evening.length ? r.hoursEvening : null;
  if (!n) return { title: 'Dnes se nejezdí', sub: next };
  if (minutes < toMinutes(r.hoursDay.to)) return { title: 'Dnes se jezdí', sub: `${count}, ${short(r.hoursDay.from)}–${short(r.hoursDay.to)}` };
  if (evening && minutes < toMinutes(evening.to)) {
    const e = pistes.filter((p) => today!.evening.includes(p.id)).length;
    return { title: 'Dnes se jezdí i večer', sub: `${e} ${plural(e, 'osvětlená sjezdovka', 'osvětlené sjezdovky', 'osvětlených sjezdovek')}, ${short(evening.from)}–${short(evening.to)}` };
  }
  return { title: 'Dnes už je zavřeno', sub: next };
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
const jpeg = (u: URL): Promise<string | null> => readFile(u).then((b) => `data:image/jpeg;base64,${b.toString('base64')}`, () => null);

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
function station(s: StationReading): Node {
  return column(`${s.name} ${s.elevation} m`, s.snowCm === null ? 'bez dat' : `${s.snowCm} cm`, s.temp === null ? 'teplota bez dat' : temp(s.temp), s.snowCm === null);
}

/** Stanice neměří ve stejnou chvíli, proto rozpětí: „13:10–13:50“ */
export function measuredAt(stations: StationReading[]): string | null {
  const at = stations.map((x) => x.at).filter((x): x is number => x !== null);
  if (!at.length) return null;
  const f = (t: number) => prague(t).hhmm.replace(/^0/, ''), a = f(Math.min(...at)), b = f(Math.max(...at));
  return a === b ? a : `${a}–${b}`;
}

export async function renderOg(s: Status, r: Stredisko, now = Date.now()): Promise<Buffer> {
  const { bg, dark, sun } = sky(now, r.center), scene = await jpeg(dark ? SCENES[r.slug].night : SCENES[r.slug].day), onPistes = pisteSnow(s), ink = dark ? '#FFFFFF' : INK;
  // čidla areálu bez měření sněhu sem nepatří, „bez dat“ by vypadalo jako porucha
  const { title, sub } = headline(s, now), stations = s.stations.filter((x) => x.snowCm !== null || x.owner !== 'areal'), measured = measuredAt(stations);
  const when = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const img = (src: string, style: Style): Node => ({ type: 'img', props: { src, style: { position: 'absolute', ...style }, width: style.width, height: style.height } });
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
        el({ width: 190, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, lineHeight: 1.05, color: '#2F6FED', paddingTop: 4 }, 'Kolik je sněhu'),
        onPistes ? column('Na sjezdovkách', onPistes, 'podle areálu', onPistes.length > 6) : null,
        ...stations.slice(0, onPistes ? 2 : 3).map(station)),
      el({ justifyContent: 'space-between', fontSize: 22, fontWeight: 500, color: SOFT, marginTop: 16 },
        el({}, measured ? `Měření ${stations.some((x) => x.owner === 'areal') ? 'ČHMÚ a areálu' : 'ČHMÚ'} ${measured}. Provoz podle ${r.web.host}` : `Provoz podle ${r.web.host}`),
        el({}, `${when}, ${prague(now).hhmm.replace(/^0/, '')}`))));
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: W, height: H, fonts: await loadFonts() });
  // JPEG, protože WhatsApp náhled nad 600 KB nezobrazí a PNG s fotkou hory má přes 700
  const out = new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { loadSystemFonts: false } }).render();
  return Buffer.from(encode({ data: out.pixels, width: out.width, height: out.height }, 86).data);
}
