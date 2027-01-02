/** Dlouhá Louka a Fláje: Krušnohorský klub (Krušnohorská bílá stopa) na úvodní stránce kbstopa.cz vede u každého okruhu den poslední úpravy. Hodinu ani polohu rolby neuvádí. Web nemá https. */
import type { GroomReport } from '../src/shared/types.ts';
import { pragueTime } from '../src/logic/format.ts';
import { getText } from './cache.ts';
import { shorten } from './destne.ts';
import { text } from './html.ts';

export const KBS = 'http://www.kbstopa.cz/';
const day = (s: string | undefined): number | null => { const m = s?.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d\d)/); return m ? pragueTime(`${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`, 0) : null; };
const H = 3600_000;

export function parseKbs(html: string, now: number): GroomReport {
  const routes: NonNullable<GroomReport['routes']> = [];
  // jeden okruh: „upraveno 18.12.2026“, kolečko s délkou a výškami, pod ním jméno
  for (const [, date, body, label] of html.matchAll(/>upraveno\s*([\d.\s]+)<\/div>([\s\S]{0,900}?)<span style=['"]color:#111['"]>([^<]+)<\/span>/g)) {
    const at = day(date), name = text(label!).replace(/^Okruh\s+/i, '').replace(/^Magist\p{L}*/u, 'Magistrála'), km = Number(text(body!).match(/(\d+(?:[.,]\d+)?)\s*km/)?.[1]?.replace(',', '.'));
    if (at && at <= now && name) routes.push({ name, via: name.replace(/^Magistrála\s+/, ''), at, ...(km > 0 ? { km } : {}) });
  }
  if (!routes.length) throw new Error('kbstopa.cz: na stránce chybí okruhy s datem úpravy');
  routes.sort((a, b) => b.at! - a.at!);
  const bit = (cls: string) => text(html.match(new RegExp(`<div class=${cls}\\b[^>]*>([\\s\\S]*?)</div>`))?.[1] ?? '');
  const told = day(bit('date')), snow = bit('snow').match(/^\d+(?:\s*[-–]\s*\d+)?\s*cm/)?.[0]?.replace(/\s*[-–]\s*/, '–'), note = bit('note').replace(/[.\s]+$/, '');
  const board = text(html.match(/<span id=tx>([\s\S]*?)<\/span>/)?.[1] ?? ''), said = day(board.slice(0, 14)), recent = (t: number | null) => t !== null && t <= now && now - t < 72 * H;
  return {
    // vzkaz na tabuli mluví i o tom, co se teprve chystá: ukazujeme ho jen čerstvý a doslova, nikdy jako hotovou úpravu
    title: recent(said) ? shorten(board.replace(/^[\d.\s]+/, ''), 200) ?? '' : '', url: KBS, ...(recent(said) ? { said: said! } : {}), at: routes[0]!.at!, byDay: true, from: [], routes, notes: [],
    ...(recent(told) && (snow || note) ? { state: { at: told!, snow: snow ?? null, note: note || null } } : {}), older: [],
  };
}
export const fetchKbs = async (now = Date.now()): Promise<GroomReport> => parseKbs(await getText(KBS), now);
