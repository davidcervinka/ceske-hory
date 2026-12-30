import type { Forecast, HourPoint, LevelId, PrecipKind } from '../src/shared/types.ts';
import { STREDISKA, type Slug } from '../src/strediska/index.ts';
import { cached, get } from './cache.ts';
import { prague } from './cas.ts';

type Level = { id: LevelId; elevation: number; lat: number; lon: number };
/** Hladiny předpovědi podle nastavení střediska */
export const levelsOf = (slug: Slug): Level[] => (['vrchol', 'nahore', 'dole'] as const).map((id) => ({ id, ...STREDISKA[slug].levels[id] }));

/** Teplota vlhkého teploměru (Stull 2011), °C; platí pro vlhkost 5–99 % */
export function wetBulb(t: number, rh: number): number {
  const h = Math.min(99, Math.max(5, rh));
  return t * Math.atan(0.151977 * Math.sqrt(h + 8.313659)) + Math.atan(t + h) - Math.atan(h - 1.676331) + 0.00391838 * h ** 1.5 * Math.atan(0.023101 * h) - 4.686035;
}
/** Podíl sněhu ve srážkách: pod 0 °C vlhkého teploměru všechno, nad 1,6 °C nic */
export const snowShare = (tw: number): number => Math.min(1, Math.max(0, (1.6 - tw) / 1.6));
/** Kolik cm nového sněhu z 1 mm vody: mokrý sníh kolem nuly 0,7, prašan pod −10 °C 1,5 */
export const snowRatio = (t: number): number => 0.7 + 0.8 * Math.min(1, Math.max(0, -t / 10));
const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;

export function precipAt(precip: number, temp: number, humidity: number): { kind: PrecipKind | null; snowCm: number; rainMm: number } {
  if (!(precip >= 0.05)) return { kind: null, snowCm: 0, rainMm: 0 };
  const f = snowShare(wetBulb(temp, humidity));
  return { kind: f > 0.8 ? 'snih' : f < 0.2 ? 'dest' : 'smisene', snowCm: r2(precip * f * snowRatio(temp)), rainMm: r2(precip * (1 - f)) };
}

export interface OpenMeteo { hourly: Record<string, (number | null)[]>; daily: { time: number[]; sunrise: number[]; sunset: number[] } }
export function toForecast(raw: OpenMeteo[], places: Level[], fetchedAt: number): Forecast {
  if (!Array.isArray(raw) || raw.length !== places.length) throw new Error('Open-Meteo: nečekaná odpověď');
  const levels = Object.fromEntries(places.map((lv, i) => {
    const h = raw[i].hourly; const n = (k: string, j: number) => h[k]?.[j] ?? null;
    const hours: HourPoint[] = [];
    (h.time ?? []).forEach((s, j) => {
      const temp = n('temperature_2m', j), humidity = n('relative_humidity_2m', j);
      if (s === null || temp === null || humidity === null) return;
      // Open-Meteo dává srážky, nárazy a kód počasí za PŘEDCHOZÍ hodinu; bod v čase t tu popisuje hodinu t až t+1, proto hodnota o řádek dál
      const ahead = (k: string) => n(k, j + 1) ?? n(k, j);
      const precip = ahead('precipitation') ?? 0, wind = n('wind_speed_10m', j) ?? 0;
      hours.push({
        t: s * 1000, temp: r1(temp), precip: r2(precip), ...precipAt(precip, temp, humidity),
        wind: Math.round(wind), gust: Math.round(ahead('wind_gusts_10m') ?? wind), dir: Math.round(n('wind_direction_10m', j) ?? 0),
        humidity: Math.round(humidity), cloud: n('cloud_cover', j) ?? 0, cloudLow: n('cloud_cover_low', j) ?? 0,
        visibility: n('visibility', j), code: ahead('weather_code') ?? 0,
      });
    });
    if (hours.length < 48) throw new Error('Open-Meteo: předpověď je neúplná');
    return [lv.id, { elevation: lv.elevation, hours }];
  })) as Forecast['levels'];
  const d = raw[0].daily;
  return {
    generatedAt: fetchedAt, model: 'Open-Meteo, nejlepší dostupný model pro dané místo', levels,
    days: d.sunrise.map((s, i) => ({ date: prague(s * 1000).date, sunrise: s * 1000, sunset: d.sunset[i] * 1000 })),
    source: { id: 'openmeteo', name: 'Open-Meteo', url: 'https://open-meteo.com', ok: true, fetchedAt, dataAt: fetchedAt },
  };
}

const HOURLY = 'temperature_2m,relative_humidity_2m,precipitation,weather_code,cloud_cover,cloud_cover_low,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m';
export async function loadForecast(slug: Slug): Promise<Forecast> {
  // modely se počítají jednou za několik hodin; volný tarif má 10 000 dotazů denně a jedno středisko jich na jedno načtení spotřebuje asi 3,6
  const places = levelsOf(slug), c = await cached(`openmeteo:${slug}`, 30 * 60_000, async () => {
    const q = (k: 'lat' | 'lon' | 'elevation') => places.map((l) => l[k]).join(',');
    const r = await get(`https://api.open-meteo.com/v1/forecast?latitude=${q('lat')}&longitude=${q('lon')}&elevation=${q('elevation')}&hourly=${HOURLY}&daily=sunrise,sunset&past_days=1&forecast_days=7&timezone=Europe%2FPrague&timeformat=unixtime&wind_speed_unit=kmh`);
    if (!r.ok) throw new Error(`Open-Meteo vrátil ${r.status}`);
    return toForecast((await r.json()) as OpenMeteo[], places, Date.now());
  });
  return c.error ? { ...c.value, source: { ...c.value.source, ok: false, error: c.error } } : c.value;
}
