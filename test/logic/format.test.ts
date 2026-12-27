import { describe, expect, it } from 'vitest';
import { atHour, weekdayAcc, ago, clock, cm, dayKey, degrees, hourOf, onDay, plural, pragueTime, temp, time, windName, nb } from '../../src/logic/format.ts';

describe('formát', () => {
  it('píše teploty česky', () => {
    expect(temp(-2.5)).toBe('−2,5 °C'); expect(temp(3)).toBe('3,0 °C'); expect(temp(null)).toBe('bez dat');
    expect(degrees(-0.2)).toBe('0°'); expect(degrees(-7.6)).toBe('−8°');
  });
  it('výška sněhu', () => { expect(cm(27)).toBe('27 cm'); expect(cm(1.3)).toBe('1,3 cm'); });
  it('skloňuje', () => {
    const s = (n: number) => `${n} ${plural(n, 'sjezdovka', 'sjezdovky', 'sjezdovek')}`;
    expect([s(1), s(2), s(4), s(5), s(0), s(12)]).toEqual(['1 sjezdovka', '2 sjezdovky', '4 sjezdovky', '5 sjezdovek', '0 sjezdovek', '12 sjezdovek']);
  });
  it('počítá v pražském čase i přes změnu času', () => {
    expect(pragueTime('2026-12-27', 8.5)).toBe(Date.UTC(2026, 11, 27, 7, 30));
    expect(pragueTime('2026-07-01', 0)).toBe(Date.UTC(2026, 5, 30, 22));
    const t = pragueTime('2026-12-29', 9);
    expect(dayKey(t)).toBe('2026-12-29'); expect(hourOf(t)).toBe(9); expect(time(t)).toBe('9:00');
    expect(dayKey(pragueTime('2026-12-29', 0))).toBe('2026-12-29');
  });
  it('hodiny a dny', () => {
    expect(clock(8.5)).toBe('8:30'); expect(clock(16)).toBe('16:00');
    const now = pragueTime('2026-12-27', 14);
    expect(onDay('2026-12-27', now)).toBe('dnes'); expect(onDay('2026-12-28', now)).toBe('zítra'); expect(onDay('2026-12-30', now)).toBe('ve středu');
  });
  it('stáří', () => {
    const now = 1e12;
    expect(ago(now - 20e3, now)).toBe('právě teď'); expect(ago(now - 60e3, now)).toBe('před 1 minutou');
    expect(ago(now - 5 * 60e3, now)).toBe('před 5 minutami'); expect(ago(now - 2 * 3600e3, now)).toBe('před 2 hodinami');
  });
  it('předložka před hodinou a 4. pád dne', () => { expect(['8:30', '14:00', '16:00', '2:00', '20:15', '0:10'].map(atHour)).toEqual(['v 8:30', 've 14:00', 'v 16:00', 've 2:00', 've 20:15', 'v 0:10']); expect([weekdayAcc('2027-01-02'), weekdayAcc('2026-12-30')]).toEqual(['sobotu', 'středu']); });
  it('vítr', () => { expect(windName(271)).toBe('západní'); expect(windName(359)).toBe('severní'); });
  it('nedělitelné mezery', () => expect(nb('Stopy v pátek 25. 12. v 17:37, 48 km z 164 km a metr')).toBe('Stopy v\u00a0pátek 25.\u00a012. v\u00a017:37, 48\u00a0km z\u00a0164\u00a0km a\u00a0metr'));
});
