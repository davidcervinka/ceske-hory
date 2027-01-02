/** Přehled všech středisek pro úvodní stránku. Nemá žádné vlastní zdroje: složí ho ze stejných čteček, jaké používají stránky středisek, takže platí i jejich mezipaměť a pauzy mezi dotazy. */
import type { Overview, PlaceBrief } from '../src/shared/prehled.ts';
import type { Forecast } from '../src/shared/types.ts';
import { knowsTrails, placeBrief } from '../src/logic/prehled.ts';
import { STREDISKA } from '../src/strediska/index.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { cached, finishLater, get } from './cache.ts';
import { pool } from './fronta.ts';
import { loadForecast } from './predpoved.ts';
import { loadStatus } from './stav.ts';
import { loadTrails } from './stopy.ts';

const MIN = 60_000, SLUGS = Object.keys(STREDISKA) as Slug[];
/** kolik středisek se načítá najednou; platí dohromady pro všechny souběžné dotazy */
export const WIDTH = 9;
/** déle na jedno středisko nečekáme: v přehledu u něj bude „stav neznáme“, rozdělané stahování ale doběhne do mezipaměti */
export const LIMIT = 16_000;
/** celý přehled musí odejít dřív, než funkci na Vercelu dojde 30 s */
export const PATIENCE = 24_000;

/** Open-Meteo odmítne (429) zhruba osmý souběžný dotaz */
const slot = pool(WIDTH), sky = pool(4);
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined; const late = new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('středisko se nenačetlo včas')), ms); });
  finishLater(work); return Promise.race([work, late]).finally(() => clearTimeout(t));
}
/**
 * Open-Meteo dává 10 000 dotazů denně a předpověď jednoho střediska jich spotřebuje asi 3,6. Přehled by při každém studeném startu sáhl pro všechna střediska znovu.
 * Na Vercelu si proto předpovědi bere z naší vlastní /api/predpoved, kterou drží CDN: stejná adresa a stejná čísla jako na stránce střediska a zdroj se neptá vícekrát než dosud.
 */
async function forecastOf(slug: Slug, site = process.env.VERCEL && process.env.VERCEL_PROJECT_PRODUCTION_URL): Promise<Forecast> {
  if (!site) return loadForecast(slug);
  return (await cached(`predpoved:cdn:${slug}`, 30 * MIN, async () => { const r = await get(`https://${site}/api/predpoved${slug === 'destne' ? '' : `?misto=${slug}`}`, 12_000); if (!r.ok) throw new Error(`předpověď: ${r.status}`); return await r.json() as Forecast; })).value;
}
async function build(slug: Slug): Promise<Ready> {
  const r = STREDISKA[slug], now = Date.now();
  const [s, f, n] = await Promise.all([loadStatus(slug, now, { brief: true }), sky(() => forecastOf(slug)).catch(() => null), knowsTrails(r) ? loadTrails(slug) : null]);
  const brief = placeBrief(r, now, s, f, n); return { at: now, brief, whole: brief.at !== null && !!f && s.sources.every((x) => x.ok || x.id !== 'vystrahy') };
}
/** whole = nic podstatného nechybí: web areálu odpověděl a předpověď i výstrahy máme */
interface Ready { at: number; brief: PlaceBrief; whole: boolean }
const ready = new Map<Slug, Ready>();
async function place(slug: Slug): Promise<PlaceBrief> {
  // kde něco chybělo, zkusíme to brzy znovu, ne až za pět minut
  const { value } = await cached(`prehled:${slug}`, ready.get(slug)?.whole === false ? 45_000 : 5 * MIN, () => slot(() => within(LIMIT, build(slug))));
  ready.set(slug, value); return value.brief;
}
const shape = (now: number, got: Map<Slug, PlaceBrief>): Overview => ({ generatedAt: now, places: SLUGS.flatMap((s) => got.get(s) ?? []), missing: SLUGS.filter((s) => !got.has(s)) });

export async function overview(now = Date.now(), patience = PATIENCE): Promise<Overview> {
  const got = new Map<Slug, PlaceBrief>(), all = Promise.all(SLUGS.map((s) => place(s).then((b) => void got.set(s, b), () => {})));
  finishLater(all);
  let t: ReturnType<typeof setTimeout> | undefined; await Promise.race([all, new Promise<void>((ok) => { t = setTimeout(ok, patience); })]); clearTimeout(t);
  return shape(now, got);
}
/** Co už je v paměti, zatímco se zbytek načítá. Sama nic nestahuje. */
export function soFar(now = Date.now()): Overview {
  const got = new Map<Slug, PlaceBrief>(); for (const [s, x] of ready) if (now - x.at < 30 * MIN) got.set(s, x.brief);
  return shape(now, got);
}
