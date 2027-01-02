/** Obrázek pro sdílení úvodní stránky: otázka, odpověď a mapa s barevnými tečkami. Když přehled není po ruce, obrázek nic živého netvrdí. */
import { dayKey, nb, onDay } from '../src/logic/format.ts';
import { answer, dayOf, firstDay, listOf } from '../src/logic/prehled.ts';
import type { Overview } from '../src/shared/prehled.ts';
import { STREDISKA } from '../src/strediska/index.ts';
import { spot } from '../src/uvod/mapa.ts';
import { get } from './cache.ts';
import { DISPLAY, H, INK, TEXT, W, draw, el, img, jpeg } from './og.ts';
import { prague } from './cas.ts';
import { soFar } from './prehled.ts';

/** kde na pozadí public/og/uvod.jpg leží mapa; kreslí ho scripts/cesko.py */
const MAPA = { x: 476, y: 104, w: 700, h: 700 * (1140 / 1972) }, HOUR = 3_600_000;
const COLOR: Record<string, string> = { skvele: '#1E9E62', dobre: '#1E9E62', jdeto: '#FFC83D', spisne: '#8493AB' }, all = Object.values(STREDISKA), ski = all.filter((r) => !r.trailsOnly);

/** Přehled, na který se nečeká: na Vercelu z CDN, jinde co je zrovna v paměti. Kdo náhled stahuje, nemá patnáct vteřin. */
export async function atHand(now: number, site = process.env.VERCEL && process.env.VERCEL_PROJECT_PRODUCTION_URL): Promise<Overview | null> {
  const o = site ? await get(`https://${site}/api/prehled`, 3000).then((r) => (r.ok ? r.json() as Promise<Overview> : null), () => null) : soFar(now);
  return o && o.places.length > all.length * 0.8 && dayKey(o.generatedAt) === dayKey(now) && now - o.generatedAt < 3 * HOUR ? o : null;
}
export function words(o: Overview | null, now: number): { title: string; say: string; day: string } {
  if (!o) return { title: 'Kam na lyže?', say: `${ski.length} lyžařských středisek na jedné mapě: kde se jezdí, kolik je sněhu a který den vychází nejlíp.`, day: '' };
  const day = firstDay(o, now), a = answer(ski.length, o.places.filter((p) => !STREDISKA[p.slug].trailsOnly), day, now);
  return { title: `Kam ${onDay(day, now)} na lyže?`, say: `${a.where}${a.top.length ? ` Nejlíp vychází ${listOf(a.top.map((p) => STREDISKA[p.slug].name)).join('')}.` : ''}`, day };
}
export async function renderHome(o: Overview | null, now = Date.now()): Promise<Buffer> {
  const scene = await jpeg(new URL('../public/og/uvod.jpg', import.meta.url)), { title, say, day } = words(o, now), places = new Map(o?.places.map((p) => [p.slug, p]));
  const dots = all.map((r) => {
    const { x, y } = spot(r.center), d = r.trailsOnly ? undefined : dayOf(places.get(r.slug), day), color = d && (d.runs === 'jede' || d.runs === 'asi') ? COLOR[d.level] : undefined, s = color === COLOR.dobre ? 20 : 16;
    return { top: !color, node: el({ position: 'absolute', left: MAPA.x + (x / 100) * MAPA.w - s / 2, top: MAPA.y + (y / 100) * MAPA.h - s / 2, width: s, height: s, borderRadius: s, background: color ?? '#FFFFFF', border: `2px solid ${color ? '#FFFFFF' : o ? '#52617A' : INK}` }) };
  }).sort((a, b) => Number(b.top) - Number(a.top)).map((x) => x.node);
  const when = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  return draw(el({ width: W, height: H, position: 'relative', background: '#DCEBF6', fontFamily: TEXT, color: INK },
    scene ? img(scene, { left: 0, top: 0, width: W, height: H }) : null, ...dots,
    el({ position: 'absolute', left: 56, top: 44, width: 500, height: 542, flexDirection: 'column' },
      el({ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34 }, 'České hory'),
      el({ fontFamily: DISPLAY, fontWeight: 800, fontSize: 84, lineHeight: 1.02, marginTop: 66 }, title.replace(' na ', ' na\u00a0')),
      el({ fontSize: 32, fontWeight: 500, lineHeight: 1.35, marginTop: 24, width: 470 }, nb(say))),
    el({ position: 'absolute', left: 56, right: 56, bottom: 34, justifyContent: 'space-between', fontSize: 26, fontWeight: 600 }, el({}, process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'horyzive.cz'), o ? el({ fontWeight: 500, color: '#52617A' }, `${when}, ${prague(now).hhmm.replace(/^0/, '')}`) : null)));
}
