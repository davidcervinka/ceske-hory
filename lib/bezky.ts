/** Běžecké stopy: úseky s časem posledního průjezdu rolby, poloha roleb a aktuality z bezkyorlickehory.cz. */
import type { Groomer, NordicNews, NordicSection } from '../src/shared/types.ts';
import { cached } from './cache.ts';
import { deska, type Deska } from './geo.ts';
import { STREDISKA, type Slug } from '../src/strediska/index.ts';
import { readStream } from './tls.ts';

const BASE = 'https://bezkyorlickehory.cz';
const STREAM = 'https://skicentrumdestne.cz:8046';
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; ceske-hory/1.0)' };

const AREAS: Record<string, string> = {
  DST: 'Deštné', OZ: 'Orlické Záhoří', ZIEL: 'Zieleniec', RCK: 'Říčky', Ricky1: 'Říčky', Ricky2: 'Říčky',
  OLE: 'Olešnice', ROK: 'Rokytnice', SKU: 'Skuhrov',
};
export const areaOf = (name: string) => AREAS[name] ?? AREAS[name.split(/[-_]/)[0]!] ?? 'Orlické hory';

interface RawPoint { lat: number; lon: number; posledni_prujezd?: string }
interface RawSection {
  id: number; nazev: string; disabled?: boolean; uzavreno?: unknown;
  edges?: { clenove?: { poradi: number; edges?: { bod?: RawPoint } }[] };
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; };

export function parseSections(raw: unknown, now: number, d: Deska) {
  if (!Array.isArray(raw) || !raw.length) throw new Error('trasy.json nemá očekávaný tvar');
  const sections: NordicSection[] = [];
  let totalKm = 0, km24h = 0, km72h = 0, last: number | null = null;
  for (const u of raw as RawSection[]) {
    if (u.disabled) continue;
    const pts = (u.edges?.clenove ?? []).slice().sort((a, b) => a.poradi - b.poradi).map(c => c.edges?.bod).filter((b): b is RawPoint => !!b);
    if (pts.length < 2) continue;
    const xy = pts.map(p => d.toLocal(p.lat, p.lon));
    const times = pts.map(p => { const t = p.posledni_prujezd ? Date.parse(p.posledni_prujezd) : NaN; return t > 0 && t <= now + 6e5 ? t : 0; });
    let km = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(xy[i]![0] - xy[i - 1]![0], xy[i]![1] - xy[i - 1]![1]) / 1000;
      km += len;
      // úsek mezi dvěma body platí za upravený, až když rolba projela oba
      const t = Math.min(times[i]!, times[i - 1]!);
      if (t && now - t < 24 * 36e5) km24h += len;
      if (t && now - t < 72 * 36e5) km72h += len;
    }
    totalKm += km;
    const groomed = times.filter(Boolean);
    const groomedAt = groomed.length > pts.length / 2 ? median(groomed) : null;
    for (const t of groomed) if (last === null || t > last) last = t;
    // uvnitř desky může být i několik oddělených kusů
    let run: [number, number, number][] = [];
    const flush = () => { if (run.length > 1) sections.push({ id: u.id, area: areaOf(u.nazev), closed: !!u.uzavreno, groomedAt, lengthKm: +km.toFixed(2), line: run }); run = []; };
    xy.forEach((p, i) => { if (d.inSlab(p, -4)) run.push([+p[0].toFixed(1), +p[1].toFixed(1), Math.round(times[i]! / 60000)]); else flush(); });
    flush();
  }
  if (!totalKm) throw new Error('trasy.json neobsahuje žádné úseky s body');
  const r = (n: number) => +n.toFixed(1);
  return { sections, summary: { totalKm: r(totalKm), km24h: r(km24h), km72h: r(km72h), lastGroomedAt: last } };
}

export function parseNews(raw: unknown, now: number): NordicNews[] {
  if (!Array.isArray(raw)) throw new Error('aktuality.json nemá očekávaný tvar');
  return (raw as { id: number; text: string; vytvoreno: string; plati_do?: string }[])
    .filter(a => a.text && !(a.plati_do && Date.parse(a.plati_do) < now))
    .map(a => ({ id: `b${a.id}`, text: a.text.trim(), at: Date.parse(a.vytvoreno), source: 'bezkyorlickehory.cz' as const, url: BASE }));
}

export interface TrackerDef { imei: string; owner: string; name: string }
export function parseTrackers(html: string): TrackerDef[] {
  const m = html.match(/const trackers = (\[[^\]]*\])/);
  if (!m) throw new Error('na stránce chybí seznam roleb');
  return JSON.parse(m[1]!) as TrackerDef[];
}

/** Polohy strojů ve stupních; do desky střediska je převede až place(). */
export interface Seen extends Omit<Groomer, 'at' | 'active'> { lat: number; lon: number }
export function parseStream(text: string, defs: TrackerDef[], now: number): Seen[] {
  const latest = new Map<string, { Lat: number; Lon: number; Hed: number; Utc: string; Valid: boolean }>();
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue;
    try { const v = JSON.parse(line.slice(5)); if (v.Tracker && v.Lat) latest.set(v.Tracker, v); } catch { /* useknutý poslední řádek */ }
  }
  return [...latest].map(([id, v]) => {
    const d = defs.find(t => t.imei === id), seenAt = Date.parse(v.Utc);
    return { id, name: d ? `${d.name.replace(/\s*\d+$/, '')} ${d.owner.replace('záhoří', 'Záhoří')}` : 'Rolba', kind: /skútr|skutr/i.test(d?.name ?? '') ? 'skutr' as const : /čtyřkolka/i.test(d?.name ?? '') ? 'ctyrkolka' as const : 'rolba' as const, lat: v.Lat, lon: v.Lon, heading: v.Hed ?? 0, seenAt };
  }).filter(g => g.seenAt <= now + 6e5).sort((a, b) => b.seenAt - a.seenAt);
}
export const place = (seen: Seen[], d: Deska, now: number): Groomer[] => seen.map(({ lat, lon, ...g }) => { const at = d.toLocal(lat, lon); return { ...g, at: d.inSlab(at) ? at : null, active: now - g.seenAt < 5 * 60000 }; });

async function get(url: string, ms = 9000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${new URL(url).host} odpověděl ${r.status}`);
  return r;
}
/** síť tras je pro celé Orlické hory jedna, stahuje se jednou pro všechna střediska */
export const fetchSections = async (slug: Slug, now = Date.now()) => parseSections((await cached('bezky:trasy', 100_000, async () => (await get(`${BASE}/trasy.json`)).json() as Promise<unknown>)).value, now, deska(STREDISKA[slug]));
export const fetchNews = async (now = Date.now()) => parseNews(await (await get(`${BASE}/api/aktuality.json`)).json(), now);

let defs: { at: number; list: TrackerDef[] } | null = null;
/** Stream po připojení hned pošle poslední polohu všech strojů; přečteme úvodní dávku a odpojíme se. */
export async function fetchGroomers(now = Date.now()): Promise<Seen[]> {
  if (!defs || now - defs.at > 6 * 36e5) defs = { at: now, list: parseTrackers(await (await get(`${BASE}/`)).text()) };
  const text = await readStream(STREAM, UA);
  return parseStream(text, defs.list, now);
}
