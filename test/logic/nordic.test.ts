import { describe, expect, it } from 'vitest';
import type { Nordic, StationReading } from '../../src/shared/types.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { clip, groomerState, lastOnMap, moment, nordicLead, trailAge } from '../../src/logic/nordic.ts';
const now = pragueTime('2026-12-27', 14), fri = pragueTime('2026-12-25', 19) + 40 * 60000;
const n: Nordic = { generatedAt: now, sections: [{ id: 1, area: 'Deštné', closed: false, groomedAt: fri, lengthKm: 9, line: [] }, { id: 2, area: 'Deštné', closed: true, groomedAt: now, lengthKm: 2, line: [] }, { id: 3, area: 'Deštné', closed: false, groomedAt: null, lengthKm: 2, line: [] }],
  summary: { totalKm: 163.6, km24h: 0, km72h: 48.4, lastGroomedAt: now - 3600e3 * 7 }, groomers: [], news: [], sources: [] };
const st = { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, at: now - 3600e3, temp: 0.7, snowCm: 44 } as StationReading;
describe('běžky', () => {
  it('okamžik česky', () => { expect(moment(fri, now)).toBe('v pátek 25. 12. v 19:40'); expect(moment(now - 3600e3, now)).toBe('dnes ve 13:00'); expect(moment(now - 20 * 3600e3, now)).toBe('včera v 18:00'); });
  it('bere úpravu stopy na mapě, ne osamocený přejezd ani uzavřený úsek', () => expect(lastOnMap(n)).toBe(fri));
  it('úvodní řádky jsou fakta', () => {
    const l = nordicLead(n, st, now);
    expect(l.title).toBe('Stopy upravené v pátek 25. 12. v 19:40');
    expect(l.reasons).toEqual(['Za 24 hodin upraveno 0 km, za 3 dny 48 km z celkových 164 km.', '1 úsek je uzavřený.']);
    expect(nordicLead(n, { ...st, temp: 2 }, now).reasons.at(-1)).toContain('měkká');
    expect(nordicLead(null, null, now)).toEqual({ title: 'Stopy: data teď nejsou', reasons: [] });
  });
  it('stáří stopy', () => { const f = (groomedAt: number | null, closed = false) => trailAge({ closed, groomedAt }, now); expect([f(now - 3600e3), f(fri), f(now - 100 * 3600e3), f(null), f(now, true)]).toEqual(['den', 'tri', 'starsi', 'nevim', 'zavreno']); });
  it('rolba', () => { const g = { id: '1', name: 'Rolba', kind: 'rolba', at: null, heading: 0, seenAt: fri, active: false } as const; expect(groomerState(g, now)).toBe('stojí, poslední signál v pátek 25. 12. v 19:40'); expect(groomerState({ ...g, active: true }, now)).toBe('jede právě teď'); });
  it('zkracuje na slova', () => { expect(clip('krátké')).toEqual(['krátké', false]); const [s, c] = clip('slovo '.repeat(80)); expect(c).toBe(true); expect(s.length).toBeLessThan(285); expect(s.endsWith('slovo…')).toBe(true); });
});
