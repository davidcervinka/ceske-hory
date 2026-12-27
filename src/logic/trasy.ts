/** Trasy bez živých dat: běžecké z OpenStreetMap a skialpové podle Správy KRNAP. Převádí je na úseky, které umí nakreslit scéna. */
import type { Avalanche, Nordic, NordicSection, TourLine, TrackFile, TrailKind, XZ } from '../shared/types.ts';
import { dayKey, num } from './format.ts';
import { moment } from './nordic.ts';

const km = (line: XZ[]) => line.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0), 0) / 1000;
const section = (id: number | string, area: string, kind: TrailKind, line: XZ[]): NordicSection => ({ id, area, closed: false, groomedAt: null, lengthKm: km(line), line: line.map(([x, z]) => [x, z, 0]), kind });
const still = (sections: NordicSection[], totalKm: number): Nordic => ({ generatedAt: 0, sections, summary: { totalKm, km24h: 0, km72h: 0, lastGroomedAt: null }, groomers: [], news: [], sources: [] });
/** upravovaná = v OpenStreetMap má uvedenou strojovou úpravu pro klasiku nebo bruslení */
export const isGroomed = (grooming: string | null) => /classic|skating/.test(grooming ?? '');
export function staticTrails(f: TrackFile): Nordic {
  const s = f.tracks.map((t, i) => section(i, t.name ?? '', isGroomed(t.grooming) ? 'trasa' : 'volna', t.line));
  return still(s, s.reduce((a, x) => a + (x.kind === 'trasa' ? x.lengthKm : 0), 0));
}
/** vybraná trasa jde do popředí, ostatní zblednou */
export function tourTrails(tours: TourLine[], selected: string | null): Nordic {
  const one = tours.some((t) => t.id === selected);
  const s = tours.flatMap((t) => t.lines.map((l) => section(t.id, t.code, one && t.id !== selected ? 'skialp-bok' : 'skialp', l)));
  return still(s.sort((a, b) => Number(a.kind === 'skialp') - Number(b.kind === 'skialp')), tours.reduce((a, t) => a + t.lengthKm, 0));
}
export const trailsTitle = (n: Nordic) => `${num(Math.round(n.summary.totalKm))} km upravovaných běžeckých tras`;

/** „mokrý sníh nad 1200 m n. m., nový sníh“ */
export const problemsText = (a: Avalanche) => `${a.problems.length > 1 ? 'Hlavní problémy' : 'Hlavní problém'}: ${a.problems.map((p) => p.charAt(0).toLocaleLowerCase('cs') + p.slice(1)).join(', ').replace(/\.$/, '')}.`;
/** Titulek vrstvy Skialp: nejdřív laviny, pak všechno ostatní. Nikdy neříká, že je bezpečno. */
export function tourLead(a: Avalanche | null | undefined, now: number, day: string, fog: string | null = null): { title: string; reasons: string[] } {
  const rules = 'Trasy nejsou zabezpečené a z velké části ani vyznačené.';
  if (!a) return { title: 'Lavinovou předpověď teď nemáme', reasons: ['Než vyrazíte, najděte si ji na webu Horské služby.', rules] };
  // nejdřív na co pozor: na telefonu je vidět jen první řádek
  const reasons = a.problems.length ? [problemsText(a)] : [];
  reasons.push(`Vydala Horská služba ${moment(a.issuedAt, now)}${a.varies ? ', během dne nebo podle výšky se mění a tohle je ten vyšší stupeň' : ''}.`);
  if (day !== dayKey(now)) reasons.unshift('Stupeň platí pro dnešek, na další dny ho zatím nikdo nezná.');
  if (fog) reasons.push(fog);
  return { title: `Laviny: ${a.level}.\u00a0stupeň, ${a.name}`, reasons: [...reasons, rules] };
}
