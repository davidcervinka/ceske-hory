import { describe, expect, it } from 'vitest';
import { impossible, median, reading, toSeries, type Row } from '../../lib/chmu.ts';
import { levelsOf, precipAt, snowShare, toForecast, wetBulb, type OpenMeteo } from '../../lib/predpoved.ts';
import { prague } from '../../lib/cas.ts';

const LEVELS = levelsOf('destne'), H = 3_600_000, T0 = Date.parse('2026-12-27T11:50:00Z');
const row = (el: string, t: number, v: number | string): Row => ['x', el, new Date(t).toISOString(), v, '', 4];

describe('ČHMÚ', () => {
  const st = { id: 'dole' as const, name: 'Deštné', elevation: 656 };
  const rows: Row[] = [];
  for (let i = 0; i <= 6 * 37; i++) { const t = T0 - i * 600_000; rows.push(row('SCEa', t, i < 72 ? 12 : 15), row('T', t, 3.4), row('SRA10M', t, 0.1), row('Fprum', t, 2)); }
  it('vezme poslední neprázdnou hodnotu a převede vítr na km/h', () => {
    const r = reading(st, toSeries([...rows, row('T', T0 + 600_000, ''), row('H', T0, 100)]), toSeries(rows));
    expect(r).toMatchObject({ at: T0, temp: 3.4, snowCm: 12, humidity: 100, windKmh: 7.2, gustKmh: null, snowChange24h: -3, precip1h: 0.6 });
    expect(r.history).toHaveLength(37);
  });
  it('jednorázový výkyv čidla sněhu nic nezmění', () => {
    const noisy = rows.map((r): Row => (r[1] === 'SCEa' && Date.parse(r[2]) === T0 ? [...r.slice(0, 3), 80, '', 4] as unknown as Row : r));
    expect(reading(st, toSeries(noisy), null)).toMatchObject({ snowCm: 12, snowChange24h: -3 });
  });
  it('dlouho mlčící čidlo se nevydává za aktuální', () => {
    expect(reading(st, toSeries([row('T', T0, 1), row('H', T0 - 4 * H, 80)]), null)).toMatchObject({ temp: 1, humidity: null, snowCm: null, snowChange24h: null });
  });
  it('bez dat je všechno null', () => expect(reading(st, {}, null)).toMatchObject({ at: null, temp: null, snowCm: null, history: [] }));
  // Luisino údolí 1. 1. 2027: z 28 cm na nulu přes noc při −2 °C
  const drop = (from: number, to: number, temp: number, hoursAgo: number): Row[] => Array.from({ length: 6 * 48 }, (_, i) => T0 - i * 600_000).flatMap((t) => [row('SCEa', t, t > T0 - hoursAgo * H ? to : from), row('T', t, temp)]);
  it('sníh, který zmizel v mrazu, je porucha čidla, ne nula', () => {
    const r = reading(st, toSeries(drop(28, 0, -2, 12)), null); expect(r).toMatchObject({ temp: -2, snowCm: null, snowChange24h: null });
    expect(r.history.filter((h) => h.t > T0 - 11 * H).every((h) => h.snowCm === null)).toBe(true); expect(r.history.some((h) => h.snowCm === 28)).toBe(true);
  });
  it('opravdová obleva, sesednutí prašanu a málo sněhu zůstanou', () => {
    expect(reading(st, toSeries(drop(40, 18, 5, 12)), null).snowCm).toBe(18); expect(reading(st, toSeries(drop(50, 33, -4, 12)), null).snowCm).toBe(33); expect(reading(st, toSeries(drop(12, 0, -1, 12)), null).snowCm).toBe(0);
    expect(impossible([], [], T0, 0)).toBe(false);
  });
  it('medián', () => { expect(median([3, 1, 2])).toBe(2); expect(median([4, 1])).toBe(2.5); expect(median([])).toBeNull(); });
});

describe('sníh, nebo déšť', () => {
  it('vlhký teploměr podle Stulla', () => { expect(wetBulb(20, 50)).toBeCloseTo(13.7, 1); expect(wetBulb(2, 60)).toBeLessThan(0); });
  it('suchý vzduch udrží sníh i nad nulou, vlhký ne', () => {
    expect(precipAt(1, 2, 60).kind).toBe('snih');
    expect(precipAt(1, 3, 100).kind).toBe('dest');
    expect(precipAt(1, 1, 95).kind).toBe('smisene');
  });
  it('studený sníh je nadýchanější', () => expect(precipAt(2, -10, 90).snowCm).toBeGreaterThan(precipAt(2, -1, 90).snowCm));
  it('bez srážek nic', () => expect(precipAt(0.02, -5, 90)).toEqual({ kind: null, snowCm: 0, rainMm: 0 }));
  it('podíl je v mezích', () => { expect(snowShare(-5)).toBe(1); expect(snowShare(5)).toBe(0); });
});

describe('Open-Meteo', () => {
  const t0 = Date.parse('2026-12-26T00:00:00+01:00') / 1000, n = 72, c = (v: number) => Array<number>(n).fill(v);
  const one = (): OpenMeteo => ({ hourly: { time: c(0).map((_, i) => t0 + i * 3600), temperature_2m: c(-3), relative_humidity_2m: c(90), precipitation: c(1), weather_code: c(73), cloud_cover: c(100), cloud_cover_low: c(80), visibility: c(900), wind_speed_10m: c(20), wind_gusts_10m: c(45), wind_direction_10m: c(270) }, daily: { time: [t0], sunrise: [t0 + 7.9 * 3600], sunset: [t0 + 16 * 3600] } });
  it('převede na hodinové body se správným časem', () => {
    const f = toForecast(LEVELS.map(one), LEVELS, 5);
    expect(prague(f.levels.dole.hours[13].t)).toMatchObject({ date: '2026-12-26', hhmm: '13:00' });
    expect(f.levels.vrchol.hours[0]).toMatchObject({ temp: -3, kind: 'snih', gust: 45, cloudLow: 80 });
    expect(f.days[0].date).toBe('2026-12-26');
  });
  it('srážky a nárazy patří k hodině, ve které opravdu padaly', () => {
    const rain = () => { const o = one(); o.hourly.precipitation = c(0); o.hourly.precipitation[14] = 2; o.hourly.wind_gusts_10m = c(10); o.hourly.wind_gusts_10m[14] = 70; return o; };   // hodnota ve 14:00 = úhrn 13–14 h
    const h = toForecast(LEVELS.map(rain), LEVELS, 0).levels.dole.hours;
    expect([h[12].precip, h[13].precip, h[14].precip]).toEqual([0, 2, 0]); expect([h[13].gust, h[14].gust]).toEqual([70, 10]);
    expect(prague(h[13].t).hhmm).toBe('13:00');
  });
  it('neúplná odpověď je chyba', () => { expect(() => toForecast([one()], LEVELS, 0)).toThrow(); });
});
