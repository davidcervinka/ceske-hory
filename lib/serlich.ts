import type { Status } from '../src/shared/types.ts';
import { text } from './html.ts';
import { toMinutes } from './cas.ts';

export const SERLICH = 'https://skidestne.cz';
/** Přehled „Provoz / Vleky / Úprava“ na úvodní stránce skidestne.cz */
export function parseSerlich(html: string, minutesNow: number): Status['serlich'] {
  const cells = [...html.matchAll(/<div class="[^"]*sdt-report-cell[^"]*">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
  const cell = (name: string) => cells.find((c) => text(c).startsWith(name));
  const provoz = cell('Provoz');
  if (!provoz) throw new Error('skidestne.cz: chybí přehled provozu');
  const state = provoz.match(/data-current-operation-state="([a-z-]+)"/)?.[1];
  const h = text(provoz).match(/(\d{1,2}):(\d\d)\s*[–-]\s*(\d{1,2}):(\d\d)/);
  const hours = h ? { from: `${h[1].padStart(2, '0')}:${h[2]}`, to: `${h[3].padStart(2, '0')}:${h[4]}` } : null;
  const part = (c: string | undefined) => (c ? [...c.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])).slice(1).filter(Boolean) : []);
  const lifts = part(cell('Vleky')), grooming = part(cell('Úprava'));
  const running = lifts[0]?.match(/^(\d+)\s*\/\s*\d+$/)?.[1];
  if (!state && running === undefined) throw new Error('skidestne.cz: nečitelný stav provozu');
  // web hlásí „zavřeno“ i mimo provozní dobu; o tom, zda se dnes jezdí, pak rozhodují vleky
  const outside = hours ? minutesNow < toMinutes(hours.from) || minutesNow >= toMinutes(hours.to) : false;
  const open = state === 'open' ? true : outside && running !== undefined ? Number(running) > 0 : state ? false : Number(running) > 0;
  return { open, hours, liftsText: lifts.join(' · ') || null, groomingText: grooming.join(' · ') || null };
}
