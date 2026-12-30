import { describe, expect, it } from 'vitest';
import type { Status } from '../../src/shared/types.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { eveningFor, operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';

const now = pragueTime('2026-12-27', 11), f = fixtureForecast(now), base = fixtureStatus(now);
const make = (x: Partial<Status['resort']> = {}): Status => ({ ...base, serlich: null, resort: { ...base.resort, hoursEvening: null, plan: [], ...x } });

describe('areál, který plán dopředu nezveřejňuje', () => {
  it('na další dny počítá s tím, co jede dnes, a přizná to', () => {
    const p = planFor(make(), '2026-12-29'); expect(p?.guess).toBe(true); expect(p?.day).toContain('vlek:11'); expect(p?.day).not.toContain('vlek:8');
    expect(operationAt(pragueTime('2026-12-29', 11), now, make())).toMatchObject({ phase: 'den', known: 'odhad', running: true });
    expect(dayVerdict('2026-12-29', now, make(), f).reasons[0]).toContain('Když pojede totéž co dnes');
  });
  it('dnešek bere jen z hlášení', () => { expect(planFor(make(), '2026-12-27')).toBeNull(); expect(operationAt(now, now, make()).known).toBe('hlaseni'); });
  it('nehádá po konci sezony, ani když dnes nic nejede nebo stav nezná', () => {
    expect(planFor(make({ seasonEnd: '2026-12-28' }), '2026-12-29')).toBeNull();
    for (const open of [false, null]) expect(planFor(make({ lifts: base.resort.lifts.map(l => ({ ...l, open })), pistes: base.resort.pistes.map(p => ({ ...p, open })) }), '2026-12-29')).toBeNull();
  });
  it('večer počítá s osvětlenou sjezdovkou a jejím vlekem, i dnes', () => {
    const s = make({ hoursEvening: { from: '18:00', to: '21:00' }, pistes: base.resort.pistes.map((p, i) => ({ ...p, open: true, lit: i === 0 })), lifts: base.resort.lifts.map((l, i) => ({ ...l, open: true, lit: i === 0 })) });
    const want = [s.resort.pistes[0].id, s.resort.lifts[0].id];
    for (const d of ['2026-12-27', '2026-12-29']) {
      expect(eveningFor(s, d)).toEqual(want);
      const op = operationAt(pragueTime(d, 19), now, s); expect(op).toMatchObject({ phase: 'vecer', known: 'odhad', running: true }); expect(Object.keys(op.open).filter(k => op.open[k])).toEqual(want);
    }
    expect(eveningFor(make(), '2026-12-29')).toEqual([]);   // bez večerní doby nic nehádá
  });
  it('neznámý stav není „zavřeno“ a otevřené sjezdovky bez hlášených vleků nejsou „nejezdí se“', () => {
    const [first, ...rest] = base.resort.lifts, s = make({ pistes: base.resort.pistes.map(p => ({ ...p, open: true })), lifts: [{ ...first, open: false }, ...rest.map(l => ({ ...l, open: null }))] });
    const op = operationAt(now, now, s); expect(op).toMatchObject({ phase: 'den', known: 'hlaseni', running: false }); expect(op.open[first.id]).toBe(false); expect(rest.some(l => l.id in op.open)).toBe(false);
    const v = dayVerdict('2026-12-27', now, s, f); expect(v.level).not.toBe('zavreno'); expect(v.title).not.toContain('nejezdí'); expect(v.reasons.join(' ')).toContain('u vleků stav neznáme');
    expect(operationAt(pragueTime('2026-12-27', 22), now, s).phase).toBe('po');
    // když areál všechny vleky opravdu hlásí zavřené, nejezdí se dál
    const off = make({ lifts: base.resort.lifts.map(l => ({ ...l, open: false })) }); expect(operationAt(now, now, off).phase).toBe('zavreno'); expect(dayVerdict('2026-12-27', now, off, f).level).toBe('zavreno');
  });
  it('kdo plán má, tomu ho nedomýšlíme', () => expect(planFor(base, '2027-02-20')).toBeNull());
  it('výška sněhu na tratích je v důvodech', () => {
    const s = make({ pistes: base.resort.pistes.map((p, i) => ({ ...p, snowCm: 30 + i })) }); expect(dayVerdict('2026-12-27', now, s, f).reasons.join(' ')).toMatch(/Na otevřených sjezdovkách leží 30 až \d+\scm sněhu/);
  });
});
