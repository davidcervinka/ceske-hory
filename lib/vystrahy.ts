/** Výstrahy ČHMÚ před větrem (opendata.chmi.cz, formát CAP). Patří sem i „výhled jevů“, kterým ČHMÚ varuje den až dva předem. Území se poznává podle obce s rozšířenou působností (číselník CISORP). */
import type { WindWarning } from '../src/shared/types.ts';
import { type Cached, cached, finishLater, get, getText } from './cache.ts';
import { decode } from './html.ts';

const BASE = 'https://opendata.chmi.cz/meteorology/weather/alerts/cap/';
export interface Wind extends WindWarning { orp: string[] }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Nejnovější soubor meteorologických výstrah (cap_50; cap_70 je sucho). Číslo v názvu se po měsíci opakuje, rozhoduje čas uložení. */
export function newestFile(index: string): string | null {
  let best: { name: string; t: number } | null = null;
  for (const [, name, d, m, y, hh, mm] of index.matchAll(/href="(alert_cap_50_\d+\.xml)"[^<]*<\/a>\s+(\d\d)-([A-Z][a-z]{2})-(\d{4}) (\d\d):(\d\d)/g)) {
    const t = Date.UTC(Number(y), MONTHS.indexOf(m!), Number(d), Number(hh), Number(mm)); if (!best || t > best.t) best = { name: name!, t };
  }
  return best?.name ?? null;
}
const tag = (s: string, k: string) => decode(s.match(new RegExp(`<${k}>([^<]*)</${k}>`))?.[1] ?? '').trim();

/** České bloky, které mluví o větru. Bloky „Žádná výstraha…“ mají pravděpodobnost Unlikely a do výsledku nepatří. */
export function parseWind(xml: string): Wind[] {
  if (!xml.includes('urn:oasis:names:tc:emergency:cap')) throw new Error('opendata.chmi.cz: výstrahy mají jiný tvar');
  if (tag(xml, 'status') !== 'Actual') return [];
  const out: Wind[] = [];
  for (const [, info] of xml.matchAll(/<info>([\s\S]*?)<\/info>/g)) {
    if (tag(info!, 'language') !== 'cs' || tag(info!, 'certainty') === 'Unlikely') continue;
    const text = tag(info!, 'description'), outlook = /<value>OUTLOOK<\/value>/.test(info!);
    if (!/v[ěí]t(r|er)/i.test(outlook ? text : tag(info!, 'event'))) continue;
    // konec bývá v expires, u výhledu i v parametru; výstraha „do odvolání“ ho nemá
    const from = Date.parse(tag(info!, 'onset')), to = Date.parse(tag(info!, 'expires') || (info!.match(/<valueName>eventEndingTime<\/valueName>\s*<value>([^<]+)/)?.[1] ?? ''));
    if (!Number.isFinite(from)) continue;
    const speeds = [...text.matchAll(/(\d{2,3})\s*km\/h/g)].map((m) => Number(m[1]));
    out.push({ from, to: Number.isFinite(to) ? to : null, gustKmh: speeds.length ? Math.max(...speeds) : null, outlook, orp: [...info!.matchAll(/<valueName>CISORP<\/valueName>\s*<value>(\d+)</g)].map((m) => m[1]!) });
  }
  return out;
}

/** Výpis složky je malý, soubor má přes 1,5 MB, chodí nekomprimovaný a občas déle než 8 s: stahujeme ho, jen když vyjde nový, a dáme mu čas. */
export const loadWind = () => cached('vystrahy', 20 * 60_000, async (): Promise<Wind[]> => {
  const name = newestFile(await getText(BASE)); if (!name) throw new Error('opendata.chmi.cz: ve složce nejsou výstrahy');
  return (await cached(`vystrahy:${name}`, 24 * 3600_000, async () => parseWind(await getText(BASE + name, WHOLE)))).value;
});
/** Stav střediska na výstrahy dlouho nečeká, stahování ale nechá doběhnout, ať je má další dotaz po ruce. Na Vercelu si pro ně funkce chodí na vlastní /api/vystrahy, kterou drží CDN: každá nová instance by jinak znovu stahovala celý soubor. */
const PATIENCE = 4000, WHOLE = 25_000;
const shared = async (site: string): Promise<Cached<Wind[]>> => {
  const { value, error } = await cached('vystrahy:cdn', 5 * 60_000, async () => { const r = await get(`https://${site}/api/vystrahy`, WHOLE); if (!r.ok) throw new Error('výstrahy ČHMÚ se teď nedaří načíst'); return await r.json() as { fetchedAt: number; wind: Wind[] }; });
  return { value: value.wind, fetchedAt: value.fetchedAt, ...(error ? { error } : {}) };
};
export function windSoon(site = process.env.VERCEL && process.env.VERCEL_PROJECT_PRODUCTION_URL, patience = PATIENCE): Promise<Cached<Wind[]>> {
  const work = site ? shared(site) : loadWind(); finishLater(work);
  let t: ReturnType<typeof setTimeout> | undefined; const late = new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('výstrahy ČHMÚ se ještě stahují')), patience); });
  return Promise.race([work, late]).finally(() => clearTimeout(t));
}
export const windFor = (all: Wind[], orp: string, now: number): WindWarning[] => all.filter((w) => w.orp.includes(orp) && (w.to === null || w.to > now)).map(({ orp: _, ...w }) => w);
