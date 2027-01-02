/**
 * Skiareál Olešnice v Orlických horách (skiolesnice.cz). Stav píše do červeného pruhu nahoře na každé stránce:
 * „SKIAREÁL V PROVOZU 8:30 - 16:00 | VEČERNÍ LYŽOVÁNÍ MIMO PROVOZ | LYŽAŘSKÁ ŠKOLA V PROVOZU | PŮJČOVNA V PROVOZU“. Jiný stav web nemá (píše to i ve svém llms.txt), robots.txt čtení dovoluje.
 *
 * Je to stav celého areálu. Které sjezdovky a vleky jedou, z něj nepoznáme, proto zůstávají open: null a resort.unknown.running řekne, že se jezdí. „Mimo provoz“ naopak platí pro všechny.
 * Web je statický a hlavička Last-Modified je čas, kdy ho areál naposledy vydal. 1. 1. 2027 to bylo ve 22:15 a denní provoz v pruhu zůstal, platí tedy pro den, ne pro okamžik.
 * Teploty jsou na webu jen jako obrázky grafů z mereni.cesak.com, proto je nebereme. Výšku sněhu areál neuvádí.
 */
import type { Difficulty, Hours, LiftInfo, PisteInfo, SourceInfo, Status } from '../../src/shared/types.ts';
import { dayMonth } from '../../src/logic/format.ts';
import { cached, get, getText, tidy } from '../cache.ts';
import { prague } from '../cas.ts';
import { text } from '../html.ts';
import { at, attempt, err, val } from '../pokus.ts';
import { live } from './kamera.ts';
import { word } from './kralicak.ts';
import { parseDays, parseSpan } from './zdobnice.ts';
import type { Areal, CameraDef, ResortData } from './typy.ts';

export const OLESNICE = 'https://www.skiolesnice.cz', STAV = `${OLESNICE}/`, CENIK = `${OLESNICE}/cenik/`, KAMERY = `${OLESNICE}/kamery/`, FACEBOOK = 'https://www.facebook.com/skiolesnice';
const MIN = 60_000, DAY = 1440 * MIN;
/** Za dva týdny v sezoně pruh aspoň jednou změní kvůli večernímu lyžování. Starší web je nejspíš zapomenutý. */
const STARY = 14 * DAY;
const HOURS: Hours = { from: '08:30', to: '16:00' };

/* ---------- známý seznam ---------- */
const p = (code: string, name: string, difficulty: Difficulty, lit = false): PisteInfo => ({ id: `sjezdovka:${code.toLowerCase()}`, code, name, difficulty, lengthM: null, lit, open: null });
const l = (code: string, name: string, lengthM: number | null, lit = false): LiftInfo => ({ id: `vlek:${code.toLowerCase()}`, code, name, lengthM, perHour: null, seats: null, open: null, lit });
/**
 * Areál uvádí jen „4 upravené sjezdové tratě“ bez názvů, délek a barev. Čísla a názvy jsou naše, barvy z OpenStreetMap.
 * Délky vleků jsou z webu areálu. U pomy je 370 m, na mapách i ortofotu ale měří 267 m, proto délku neuvádíme. Dětská poma (150 m) tu chybí, protože nevíme, kde stojí.
 * Stožáry osvětlení stojí na ortofotu jen podél kotev, večer se tedy svítí na sjezdovku 1. Která z kotev večer jede, areál nepíše.
 */
export const CATALOG: { pistes: PisteInfo[]; lifts: LiftInfo[] } = {
  pistes: [p('1', 'U kotev', 'cervena', true), p('2', 'Za stromořadím', 'modra'), p('3', 'Podél lesa', 'modra'), p('4', 'K pomě', 'modra'), p('S', 'Soptíkovo dětské hřiště', 'detska')],
  lifts: [l('A', 'Kotva západní', 500, true), l('B', 'Kotva východní', 500, true), l('C', 'Poma', null), l('D', 'Dětský provazový vlek', 65), l('E', 'Pojízdný pás', 50)],
};

const bad = (what: string) => new Error(`skiolesnice.cz: ${what}`);

/* ---------- pruh se stavem ---------- */
/** open: null = slovu nerozumíme, nikdy „zavřeno“; night null = o večeru pruh mlčí nebo mu nerozumíme */
export interface Bar { open: boolean; hours: Hours | null; night: boolean | null; school: boolean | null; rental: boolean | null }
const SPAN = /(?:od )?\d{1,2}[:.]\d\d ?(?:[-–]|do) ?\d{1,2}[:.]\d\d/i;
export function parseBar(raw: string): Bar {
  // pruh poznáme podle obsahu, ne podle barvy: text mezi dvěma značkami, který začíná slovem skiareál a hned za ním má stav
  const bar = [...raw.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').matchAll(/>([^<>]+)</g)].map((m) => text(m[1]!)).find((s) => /^(ski)?areál (v provozu|mimo provoz|(ne)?ní|je |u?zavřen|otevřen)/i.test(s));
  if (!bar) throw bad('na stránce chybí pruh se stavem areálu');
  const parts = bar.split('|').map((s) => s.trim()), state = (re: RegExp) => { const s = parts.find((x) => re.test(x)); return s === undefined ? null : word(s.replace(re, '').replace(SPAN, '').replace(/^\s*je /i, '')); };
  const open = state(/^(ski)?areál/i); if (open === null) throw bad('stavu v pruhu nerozumíme');
  return { open, hours: parseSpan(parts[0]!), night: state(/^večerní lyžování/i), school: state(/^(lyžařská )?škola/i), rental: state(/^půjčovna/i) };
}

/* ---------- večery podle ceníku ---------- */
/** days: 0 = pondělí */
export interface Nights { days: number[]; hours: Hours }
/** opsáno z ceníku 1. 1. 2027, když se nenačte */
const NIGHTS: Nights = { days: [2, 4, 5], hours: { from: '17:00', to: '20:00' } };
/** „Večerní lyžování (ST, PÁ, SO) … 17:00 – 20:00“ */
export function parseNights(raw: string): Nights {
  const s = text(raw.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ')), m = s.match(/Večerní lyžování \(([^)]+)\)(.{0,200})/i), days = m && parseDays(m[1]!), hours = m && parseSpan(m[2]!.match(SPAN)?.[0] ?? '');
  if (!days || !hours) throw bad('v ceníku chybí dny a hodiny večerního lyžování'); return { days, hours };
}

/* ---------- zpráva ---------- */
const KDY = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'], weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
const listed = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} a ${a.at(-1)}` : a[0] ?? ''), hm = (h: Hours) => `${h.from.replace(/^0/, '')}–${h.to}`;
export function message(b: Bar, n: Nights, date: string): string | null {
  const out: string[] = [], usual = `${listed(n.days.map((d) => KDY[d]!))} ${hm(n.hours)}`;
  // jede-li se dnes večer, ukazuje to časová osa sama
  if (b.night === false && b.open) out.push(`Večerní lyžování je teď podle webu mimo provoz, v ceníku ho areál má ${usual}.`);
  if (b.night && (!b.open || !n.days.includes(weekday(date)))) out.push(`Večerní lyžování areál hlásí v provozu, v ceníku ho má ${usual}.`);
  const on = [b.rental && 'půjčovna', b.school && 'lyžařská škola'].filter((x): x is string => !!x); if (on.length) out.push(`V provozu ${on.length > 1 ? 'jsou' : 'je'} i ${listed(on)}.`);
  return out.join(' ') || null;
}

/* ---------- načtení ---------- */
type Unknown = NonNullable<Status['resort']['unknown']>;
const FB = { name: 'Facebook areálu', url: FACEBOOK };
const RUNS: Unknown = { running: true, why: 'Které sjezdovky a\u00a0vleky jedou, areál na webu nepíše.', more: 'Než vyrazíte, zkuste', link: FB };
async function front(): Promise<{ bar: Bar; savedAt: number | null }> {
  const r = await get(STAV); if (!r.ok) throw new Error(`${new URL(STAV).host} vrátil ${r.status}`);
  const t = Date.parse(r.headers.get('last-modified') ?? ''); return { bar: parseBar(tidy(await r.text())), savedAt: Number.isFinite(t) ? t : null };
}
async function load(now: number): Promise<ResortData> {
  const { date } = prague(now), [f, c] = await Promise.all([attempt(cached('olesnice:stav', 5 * MIN, front)), attempt(cached('olesnice:cenik', 720 * MIN, async () => parseNights(await getText(CENIK))))]);
  const page = val(f), nights = val(c) ?? NIGHTS, old = page?.savedAt != null && now - page.savedAt > STARY ? dayMonth(prague(page.savedAt).date).replace(/ /g, '\u00a0') : null, bar = old ? null : page?.bar ?? null;
  const error = err(f) ?? (old ? `web areálu se naposledy změnil ${old}` : undefined), tonight = bar?.open && bar.night && nights.days.includes(weekday(date)), open = bar && !bar.open ? false : null;
  const source: SourceInfo = { id: 'areal', name: 'Skiareál Olešnice', url: STAV, ok: !error, fetchedAt: at(f), dataAt: page?.savedAt ?? null, ...(error && { error }) };
  return {
    resort: {
      hoursDay: bar?.hours ?? HOURS, hoursEvening: tonight ? nights.hours : null, ...(tonight && { eveningDays: [date] }), plan: [], seasonEnd: null, summed: true, message: bar && message(bar, nights, date),
      pistes: CATALOG.pistes.map((x) => ({ ...x, open })), lifts: CATALOG.lifts.map((x) => ({ ...x, open })),
      // když se web nenačetl vůbec, řekne to lib/stav.ts
      ...(bar?.open ? { unknown: RUNS } : old ? { unknown: { why: `Web areálu se naposledy změnil ${old}, jestli se jezdí, z\u00a0něj nepoznáme.`, more: 'Než vyrazíte, zkuste', link: FB } } : {}),
    },
    sources: [source],
  };
}

export const olesnice: Areal = {
  load,
  orp: '5202',   // Dobruška, ověřeno bodovým dotazem do RÚIAN u spodní stanice kotev
  // V Olešnici stanici se sněhem a teplotou ČHMÚ nemá. Teploty jsou proto z předpovědi a ze dvou stanic jižněji v Orlických horách bereme jen přírodní sníh pro mapu.
  stations: [
    { id: 'snih', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: null },
    { id: 'snih', name: 'Deštné', elevation: 656, wsi: '0-203-0-11674', rainWsi: null },
  ],
  // areál je nijak nepopisuje a svolení ukazovat obraz nemáme
  cameras: (['SkiOlesnice2', 'SkiOlesnice'] as const).map((dir, i): CameraDef => ({ id: `kamera-${i + 1}`, name: `Webkamera ${i + 1}`, place: 'Skiareál Olešnice', pageUrl: KAMERY, snapshot: null, ...live(`https://rtmp-live.cz:8443/cameras/${dir}/cam01.html`), allowed: true })),
};
