import { describe, expect, it } from 'vitest';
import type { Avalanche, TourLine, TrackFile } from '../../src/shared/types.ts';
import { trailAge } from '../../src/logic/nordic.ts';
import { staticTrails, tourLead, tourTrails, trailsTitle } from '../../src/logic/trasy.ts';

const now = Date.parse('2026-12-27T10:00:00Z');
const file: TrackFile = { tracks: [
  { name: 'A', difficulty: null, grooming: 'classic;skating', line: [[0, 0], [3000, 0], [3000, 4000]] },
  { name: null, difficulty: null, grooming: 'backcountry', line: [[0, 0], [0, 1000]] }, { name: null, difficulty: null, grooming: null, line: [[0, 0], [0, 500]] }] };
const tour = (id: string): TourLine => ({ id, code: id.slice(7), lengthKm: 10, upM: 500, topM: 1300, whole: true, lines: [[[0, 0], [100, 0]], [[200, 0], [300, 0]]], label: [0, 0] });
const bulletin: Avalanche = { level: 2, name: 'mírné', varies: false, issuedAt: Date.parse('2026-12-27T06:28:00Z'), problems: ['Navátý sníh nad 1200 m n. m.', 'Mokrý sníh nad 1200 m n. m.'], url: 'https://x' };

describe('trasy bez živých dat', () => {
  it('upravované se počítají zvlášť a nikdy netvrdí, že jela rolba', () => {
    const n = staticTrails(file); expect(n.summary.totalKm).toBeCloseTo(7); expect(trailsTitle(n)).toBe('7 km upravovaných běžeckých tras');
    expect(n.sections.map(s => trailAge(s, now))).toEqual(['trasa', 'volna', 'volna']); expect(n.sections.every(s => s.groomedAt === null)).toBe(true); expect(n.summary.lastGroomedAt).toBeNull();
  });
  it('vybraná skialpová trasa je nahoře, ostatní zblednou', () => {
    const t = [tour('skialp:1'), tour('skialp:2')]; expect(tourTrails(t, null).sections.every(s => s.kind === 'skialp')).toBe(true); expect(tourTrails(t, 'jiná').sections.every(s => s.kind === 'skialp')).toBe(true);
    const s = tourTrails(t, 'skialp:1').sections; expect(s.at(-1)).toMatchObject({ id: 'skialp:1', kind: 'skialp' }); expect(s[0]).toMatchObject({ id: 'skialp:2', kind: 'skialp-bok' }); expect(s).toHaveLength(4);
  });
});
describe('tourLead', () => {
  it('stupeň, kdo ho vydal a na co pozor', () => { const l = tourLead(bulletin, now, '2026-12-27'); expect(l.title).toBe('Laviny: 2.\u00a0stupeň, mírné'); expect(l.reasons.join(' ')).toMatch(/^Hlavní problémy: navátý sníh.*n\. m\. Vydala Horská služba dnes v 7:28.*Trasy nejsou zabezpečené/); });
  it('na jiný den stupeň nepřenáší', () => { expect(tourLead(bulletin, now, '2026-12-29').reasons[0]).toMatch(/platí pro dnešek/); });
  it('bez předpovědi nic nehádá', () => { const l = tourLead(null, now, '2026-12-27'); expect(l.title).toMatch(/nemáme/); expect(l.title).not.toMatch(/stupeň/); expect(l.reasons[0]).toMatch(/Horské služby/); });
});
