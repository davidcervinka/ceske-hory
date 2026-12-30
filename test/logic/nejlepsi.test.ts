import { describe, expect, it } from 'vitest';
import type { Forecast, HourPoint, WindWarning } from '../../src/shared/types.ts';
import { addDays, pragueTime } from '../../src/logic/format.ts';
import { bestDays } from '../../src/logic/nejlepsi.ts';
import { fixtureForecast, fixtureStatus } from '../../src/ui/fixture.ts';

const D = '2026-12-27', at = (h: number) => pragueTime(D, h), WEEK = Array.from({ length: 7 }, (_, i) => addDays(D, i));
/** stejné počasí celý týden, s přepisem pro jednotlivé dny (0 = dnes) */
function week(over: (day: number) => Partial<HourPoint> = () => ({})): Forecast {
  const f = fixtureForecast(at(12));
  for (const k of ['vrchol', 'nahore', 'dole'] as const) {
    const h0 = f.levels[k].hours[0];
    f.levels[k].hours = Array.from({ length: 24 * 8 }, (_, i) => ({ ...h0, precip: 0, kind: null, snowCm: 0, rainMm: 0, gust: 20, cloud: 60, cloudLow: 20, visibility: 20000, humidity: 80, temp: -3, ...over(Math.floor(i / 24) - 1), t: at(0) + (i - 24) * 3_600_000 }));
  }
  return f;
}
const wet: Partial<HourPoint> = { precip: 1, kind: 'dest', rainMm: 1, temp: 1.9 };   // pod 2 °C, ať se nepočítá obleva s nočním mrazem
const run = (h: number, f: Forecast | null, wind: WindWarning[] = []) => { const s = { ...fixtureStatus(at(h)), wind }; s.resort.plan = WEEK.map(date => ({ ...s.resort.plan[0], date })); return bestDays(WEEK, at(h), s, f); };

describe('nejlepší den týdne', () => {
  it('vybere jediný suchý a mrazivý den', () => {
    const b = run(12, week(d => (d === 4 ? {} : wet)))!;
    expect(b.days.map(d => d.date)).toEqual([addDays(D, 4)]); expect(b.title).toBe('Nejlepší den v příštích 7 dnech');
    expect(b.days[0].far).toBe(true); expect(b.days[0].brief).toContain('sucho');
  });
  it('dva stejně dobré dny ukáže podle kalendáře', () => {
    const b = run(12, week(d => (d === 5 || d === 2 ? {} : wet)))!;
    expect(b.days.map(d => d.date)).toEqual([addDays(D, 2), addDays(D, 5)]); expect(b.title).toBe('Nejlepší dny v příštích 7 dnech');
  });
  it('propršený týden nevydává za dobrý', () => {
    const b = run(12, week(d => (d === 3 ? { ...wet, rainMm: 0.6, precip: 0.6 } : wet)))!;
    expect(b.title).toContain('nic moc'); expect(b.days.map(d => d.date)).toEqual([addDays(D, 3)]);
  });
  it('stejný týden řekne, že je to jedno', () => { expect(run(12, week())!.title).toContain('podobně'); });
  it('dnešek po odpoledni už nedoporučí', () => {
    const f = week(d => (d === 0 ? {} : wet));
    expect(run(9, f)!.days[0].date).toBe(D); expect(run(15, f)!.days.map(d => d.date)).not.toContain(D);
  });
  it('větrný den nedoporučí, dokud je v týdnu klidnější, i kdyby byl jinak hezčí', () => {
    const f = week(d => (d === 2 ? { gust: 65, cloud: 5 } : d === 4 ? {} : wet)); expect(run(12, f)!.days.map(d => d.date)).toEqual([addDays(D, 4)]);
    expect(run(12, week(d => (d === 2 ? { gust: 65 } : { ...wet, rainMm: 3, precip: 3 })))!.days.map(d => d.date)).toEqual([addDays(D, 2)]);   // jinak jen déšť
  });
  it('den, před kterým varuje ČHMÚ, vynechá i při klidné předpovědi', () => {
    const f = week(d => (d === 2 || d === 4 ? {} : wet)), warn = { gustKmh: 90, outlook: true }, night = { ...warn, from: pragueTime(addDays(D, 1), 21), to: pragueTime(addDays(D, 2), 5) };
    expect(run(12, f, [{ ...night, to: pragueTime(addDays(D, 2), 12) }])!.days.map(d => d.date)).toEqual([addDays(D, 4)]);
    expect(run(12, f, [night])!.days.map(d => d.date)).toEqual([addDays(D, 2), addDays(D, 4)]);   // skončí dřív, než se otevře
  });
  it('bez předpovědi mlčí', () => { expect(run(12, null)).toBeNull(); });
});
