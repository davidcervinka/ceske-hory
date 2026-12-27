import type { DayPlan, Difficulty, Hours, LiftInfo, PisteInfo } from '../src/shared/types.ts';
import { decode, text } from './html.ts';

export const DESTNE = 'https://destne.cz';

/** Známý seznam tratí a vleků. Použije se jen tehdy, když nejde načíst mapa; stav z něj nikdy neplyne. */
export const CATALOG: { pistes: Omit<PisteInfo, 'open'>[]; lifts: Omit<LiftInfo, 'open'>[] } = {
  pistes: [
    { id: 'sjezdovka:1', code: '1', name: 'Závodní', difficulty: 'cerna', lengthM: 900, lit: false },
    { id: 'sjezdovka:2', code: '2', name: 'Sportovní', difficulty: 'cervena', lengthM: 850, lit: true },
    { id: 'sjezdovka:3', code: '3', name: 'Spojovací', difficulty: 'modra', lengthM: 320, lit: true },
    { id: 'sjezdovka:4', code: '4', name: 'Marta', difficulty: 'modra', lengthM: 900, lit: true },
    { id: 'sjezdovka:9', code: '4a', name: 'Slunečná louka', difficulty: 'modra', lengthM: 300, lit: true },
    { id: 'sjezdovka:10', code: '4b', name: 'Nad pekárnou', difficulty: 'modra', lengthM: 400, lit: false },
    { id: 'sjezdovka:5', code: '5', name: 'Yourpark', difficulty: 'modra', lengthM: 650, lit: false },
    { id: 'sjezdovka:8', code: '6', name: 'Zákoutí', difficulty: 'cerna', lengthM: 550, lit: false },
    { id: 'sjezdovka:16', code: '6a', name: 'Zákoutí spojovací', difficulty: 'modra', lengthM: 200, lit: false },
    { id: 'sjezdovka:11', code: '7', name: 'KIDDO', difficulty: 'detska', lengthM: 40, lit: false },
  ],
  lifts: [
    { id: 'vlek:11', code: 'A', name: 'Kikirikiii', lengthM: 808, perHour: 2600, seats: 6 },
    { id: 'vlek:9', code: 'B', name: 'Marta', lengthM: 880, perHour: 2400, seats: 4 },
    { id: 'vlek:5', code: 'C', name: 'Yourpark', lengthM: 650, perHour: 1400, seats: 2 },
    { id: 'vlek:8', code: 'D', name: 'Zákoutí', lengthM: 500, perHour: 400, seats: 1 },
    { id: 'vlek:10', code: 'E', name: 'KIDDO', lengthM: 100, perHour: 1500, seats: null },
  ],
};

function splitTitle(title: string): { code: string; name: string } {
  const m = title.match(/^\s*(\w{1,3})\s*[–-]\s*(.+?)\s*$/);
  if (!m) throw new Error(`destne.cz: nečekaný název „${title}“`);
  const name = m[2].replace(/\s+-\s+(Sedačková LD|Kotva|Dětské hřiště|Výukové hřiště)$/i, '')
    .replace(/^Zakoutí\s*-\s*spojovac[ií]$/i, 'Zákoutí spojovací');
  return { code: m[1], name };
}
const num = (s: string | undefined): number | null => (s ? Number(s.replace(/\s/g, '')) : null);
const difficulty = (s: string): Difficulty | null =>
  /černá/.test(s) ? 'cerna' : /červená/.test(s) ? 'cervena' : /modrá/.test(s) ? 'modra' : /dětsk/.test(s) ? 'detska' : null;

export interface MapPage { pistes: PisteInfo[]; lifts: LiftInfo[]; plan: DayPlan[] }
/** /mapa: seznam tratí a vleků, jejich dnešní stav a plán na dva týdny */
export function parseMap(html: string): MapPage {
  const attr = html.match(/data-plan="([^"]*)"/);
  if (!attr) throw new Error('destne.cz/mapa: chybí plán provozu, stránka se asi změnila');
  const raw = JSON.parse(decode(attr[1])) as { d: string; den?: string[]; vecer?: string[] }[];
  if (!Array.isArray(raw) || !raw.length || !/^\d{4}-\d\d-\d\d$/.test(raw[0].d)) throw new Error('destne.cz/mapa: plán provozu má jiný tvar');
  const keep = (a?: string[]) => (a ?? []).filter((k) => /^(sjezdovka|vlek):\d+$/.test(k));
  const plan = raw.map((r) => ({ date: r.d, day: keep(r.den), evening: keep(r.vecer) }));

  const pistes = new Map<string, PisteInfo>(), lifts = new Map<string, LiftInfo>();
  for (const m of html.matchAll(/<g class="(sm-obj[^"]*)"([^>]*data-k="((?:sjezdovka|vlek):\d+)"[^>]*)>/g)) {
    const id = m[3], cls = m[1].split(/\s+/);
    if (pistes.has(id) || lifts.has(id)) continue;
    const at = (n: string) => decode(m[2].match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? '');
    const desc = at('data-popis'), { code, name } = splitTitle(at('data-nazev')), open = cls.includes('on');
    const lengthM = num(desc.match(/délka ([\d ]+) m/)?.[1]);
    if (id.startsWith('vlek')) {
      lifts.set(id, { id, code, name, lengthM, perHour: num(desc.match(/([\d ]+) osob\/h/)?.[1]), seats: CATALOG.lifts.find((l) => l.id === id)?.seats ?? null, open });
    } else {
      const d = difficulty(desc);
      if (!d) throw new Error(`destne.cz/mapa: neznámá obtížnost „${desc}“`);
      pistes.set(id, { id, code, name, difficulty: d, lengthM, lit: at('data-vecerni') === '1', open });
    }
  }
  if (pistes.size < 5 || lifts.size < 3) throw new Error(`destne.cz/mapa: našli jsme jen ${pistes.size} tratí a ${lifts.size} vleků`);
  const byCode = (a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, 'cs', { numeric: true });
  return { pistes: [...pistes.values()].sort(byCode), lifts: [...lifts.values()].sort(byCode), plan };
}

/** Fajfka nebo křížek u položky. Poznáváme podle kresby ikony; neznámá ikona je chyba, ne „zavřeno“. */
function tick(svg: string): boolean {
  if (/M12\.7517 5\.68311|11\.2488L4\.65625/.test(svg)) return true;
  if (/M11\.7397 5\.68317|11\.7548M5\.66809/.test(svg)) return false;
  throw new Error('destne.cz: neznámá ikona stavu');
}

export interface HomePage { open: Record<string, boolean>; message: string | null }
/** Úvodní stránka: fajfky u tratí („1“, „4a“) a lanovek („A“) a dnešní zpráva */
export function parseHome(html: string): HomePage {
  const open: Record<string, boolean> = {};
  for (const m of html.matchAll(/<div class="flex flex-row gap-1 items-center">(<svg[\s\S]*?<\/svg>)\s*([^<]+)<\/div>/g)) {
    const c = decode(m[2]).match(/^\s*(\d[a-z]?|[A-Z])\s*-/);
    if (c) open[c[1]] = tick(m[1]);
  }
  if (Object.keys(open).length < 8) throw new Error('destne.cz: na úvodní stránce chybí seznam tratí');
  const msg = html.match(/více aktualit[\s\S]*?<\/a>\s*<\/div>\s*<div>([\s\S]*?)<\/div>/);
  return { open, message: msg ? shorten(text(msg[1])) : null };
}

/** Celé věty do daného počtu znaků; tečka v „25.12.“ ani v „p. Novák“ větu nekončí. */
export function shorten(s: string, max = 220): string | null {
  const clean = s.replace(/\.{2,}|…/g, '.').trim();
  if (!clean) return null;
  const parts = clean.split(/(?<=(?:\p{L}{2}|\))[.!?]+)\s+(?=\p{Lu})/u);
  let out = '';
  for (const p of parts) { if (`${out} ${p}`.trim().length > max) break; out = `${out} ${p}`.trim(); }
  if (out) return out;
  const cut = clean.slice(0, max); return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))} …`;
}

/** „každý den, 8:30 – 16:00“ */
export function parseHours(html: string): Hours {
  const m = text(html).match(/(?:den|neděle|sobota|pátek|pondělí|úterý|středa|čtvrtek)\s*,\s*(\d{1,2})[:.](\d\d)\s*[–-]\s*(\d{1,2})[:.](\d\d)/i);
  if (!m) throw new Error('destne.cz: nenašli jsme provozní dobu');
  const p = (s: string) => s.padStart(2, '0');
  return { from: `${p(m[1])}:${m[2]}`, to: `${p(m[3])}:${m[4]}` };
}
/** Počet míst na sedačce podle kódu vleku z tabulky na /skiing/day */
export function parseSeats(html: string): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const m of html.matchAll(/<\/svg><\/span>([A-Z])\s*–[^<]*<\/span><\/td><td[^>]*>(\d+) os\.<\/td>/g)) out[m[1]] = Number(m[2]) || null;
  return out;
}

export const parseYoutube = (html: string): string | null => html.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/)?.[1] ?? null;

/** Spojí mapu a úvodní stránku. Pro dnešek má přednost úvodní stránka, ale jen do konce denního provozu; pak platí denní plán. */
export function mergeResort(map: MapPage | null, home: HomePage | null, today: string, dayOver: boolean): MapPage {
  const plan = map?.plan.map((d) => ({ ...d })) ?? [];
  const todays = plan.find((d) => d.date === today);
  const resolve = (x: { id: string; code: string }): boolean | null => {
    const h = home?.open[x.code];
    if (h !== undefined && !dayOver) return h;
    if (todays) return todays.day.includes(x.id);
    return h ?? null;
  };
  const pistes = (map?.pistes ?? CATALOG.pistes).map((p) => ({ ...p, open: resolve(p) }));
  const lifts = (map?.lifts ?? CATALOG.lifts).map((l) => ({ ...l, open: resolve(l) }));
  if (todays && home && !dayOver) todays.day = [...pistes, ...lifts].filter((x) => x.open).map((x) => x.id);
  return { pistes, lifts, plan };
}
