import { describe, expect, it } from 'vitest';
import type { CameraFog, Status } from '../../src/shared/types.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';
import { HOUR, pragueTime } from '../../src/logic/format.ts';
import { fogAt, fogNow } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';

const now = pragueTime('2026-12-27', 11), f = fixtureForecast(now);
const at = (seen: [number, boolean][], age = 60_000): Status => ({ ...fixtureStatus(now), fog: { at: now - age, seen: seen.map(([elevation, foggy]) => ({ id: String(elevation), elevation, foggy })) } satisfies CameraFog });

describe('mlha na mapě', () => {
  it('začíná mezi poslední čistou kamerou a první v mlze', () => {
    const x = fogAt(now, now, at([[650, false], [663, false], [751, true], [872, true]]), f);
    expect(x).toMatchObject({ from: 'kamery', clearBelow: true, density: 0.95 }); expect(x.base).toBeGreaterThan(663); expect(x.base).toBeLessThan(751);
  });
  it('v mlze celý kopec', () => expect(fogAt(now, now, at([[650, true], [872, true]]), f)).toMatchObject({ clearBelow: false, base: 430 }));
  it('když kamery vidí, model je nepřebije', () => { const x = fogAt(now, now, at([[650, false], [872, false]]), f); expect(x.from).toBe('model'); expect(x.base).toBeGreaterThanOrEqual(1002); });
  it('model nezakryje údolí, i když je vidět na pár metrů', () => {
    const thick = structuredClone(f); for (const l of Object.values(thick.levels)) { l.elevation -= 200; for (const h of l.hours) { h.visibility = 100; h.cloudLow = 100; } }
    const x = fogAt(now + 5 * HOUR, now, null, thick), { dole, nahore } = thick.levels;
    expect(x.density).toBeGreaterThan(0.8); expect(x.base).toBeGreaterThan(dole.elevation + (nahore.elevation - dole.elevation) * 0.3); expect(x.base).toBeLessThan(nahore.elevation);
  });
  it('na jindy a se starým snímkem platí model', () => { const s = at([[650, false], [872, true]]); expect(fogAt(now + 5 * HOUR, now, s, f).from).toBe('model'); expect(fogAt(now, now, at([[872, true]], HOUR), f).from).toBe('model'); });
  it('řekne to i v textu', () => {
    const s = at([[650, false], [872, true]]); expect(fogNow(now, s, f)).toBe('Podle kamer je nahoře hustá mlha, dole je vidět dobře.');
    expect(dayVerdict('2026-12-27', now, s, f).reasons[0]).toContain('hustá mlha');
  });
});
