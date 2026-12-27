import type { StationId, StationReading } from '../src/shared/types.ts';
import { cached, get } from './cache.ts';

const BASE = 'https://opendata.chmi.cz/meteorology/climate/now/data';
const H = 3_600_000;
export type Row = [string, string, string, number | string | null, ...unknown[]];
export interface Series { [element: string]: [number, number][] }

const STATIONS: { id: StationId; name: string; elevation: number; wsi: string; rainWsi: string | null }[] = [
  { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, wsi: '0-203-0-10201053001', rainWsi: null },
  { id: 'stred', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: '0-203-0-10201037001' },
  { id: 'dole', name: 'Deštné', elevation: 656, wsi: '0-203-0-11674', rainWsi: '0-203-0-11674' },
];

export function toSeries(rows: Row[]): Series {
  const s: Series = {};
  for (const [, el, dt, val] of rows) {
    if (val === '' || val === null || val === undefined || !Number.isFinite(Number(val))) continue;
    (s[el] ??= []).push([Date.parse(dt), Number(val)]);
  }
  for (const k in s) s[k].sort((a, b) => a[0] - b[0]);
  return s;
}
export function median(a: number[]): number | null {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y), m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}
const within = (a: [number, number][] | undefined, from: number, to: number) => (a ?? []).filter(([t]) => t >= from && t <= to).map(([, v]) => v);

export function reading(st: { id: StationId; name: string; elevation: number }, s: Series, rain: Series | null): StationReading {
  const newest = Math.max(0, ...['T', 'SCEa'].map((k) => s[k]?.at(-1)?.[0] ?? 0));
  // poslední neprázdná hodnota prvku, ale jen když není o víc než 3 h starší než zbytek
  const last = (k: string): number | null => { const v = s[k]?.at(-1); return v && newest - v[0] <= 3 * H ? v[1] : null; };
  const kmh = (v: number | null) => (v === null ? null : Math.round(v * 36) / 10);
  const lastSnowT = s.SCEa?.at(-1)?.[0] ?? null;
  let change: number | null = null;
  if (lastSnowT !== null) {
    const now = median(within(s.SCEa, lastSnowT - H, lastSnowT)), then = median(within(s.SCEa, lastSnowT - 24.5 * H, lastSnowT - 23.5 * H));
    if (now !== null && then !== null) change = Math.round(now - then);
  }
  const rainLast = rain?.SRA10M?.at(-1)?.[0];
  const rainSum = rainLast !== undefined && newest - rainLast <= 3 * H ? within(rain!.SRA10M, rainLast - 50 * 60_000, rainLast).reduce((a, b) => a + b, 0) : null;
  const history: StationReading['history'] = [];
  if (newest) for (let t = Math.floor(newest / H) * H - 36 * H; t <= newest; t += H) {
    const temp = median(within(s.T, t - 600_000, t + 600_000)), snowCm = median(within(s.SCEa, t - H / 2, t + H / 2));
    if (temp !== null || snowCm !== null) history.push({ t, temp: temp === null ? null : Math.round(temp * 10) / 10, snowCm: snowCm === null ? null : Math.round(snowCm) });
  }
  const snow = lastSnowT !== null && newest - lastSnowT <= 3 * H ? median(within(s.SCEa, lastSnowT - H / 2, lastSnowT)) : null;
  return {
    id: st.id, name: st.name, elevation: st.elevation, at: newest || null,
    temp: last('T'), snowCm: snow === null ? null : Math.round(snow), humidity: last('H'),
    windKmh: kmh(last('Fprum') ?? last('F')), gustKmh: kmh(last('Fmax')), windDir: last('Dprum') ?? last('D'),
    snowChange24h: change, precip1h: rainSum === null ? null : Math.round(rainSum * 10) / 10, history,
  };
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
async function rows(wsi: string, now: number): Promise<{ rows: Row[]; fetchedAt: number; error?: string }> {
  const days = await Promise.all([0, 1, 2].map(async (back): Promise<{ value: Row[]; fetchedAt: number; error?: string }> => {
    const key = `${wsi}-${ymd(now - back * 24 * H)}`;
    try {
      return await cached(`chmu:${key}`, back === 0 ? 5 * 60_000 : back === 1 ? H : 12 * H, async () => {
        const r = await get(`${BASE}/10m-${key}.json`);
        if (r.status === 404) return [] as Row[];          // těsně po půlnoci dnešní soubor ještě není
        if (!r.ok) throw new Error(`opendata.chmi.cz vrátil ${r.status}`);
        const v = ((await r.json()) as { data?: { data?: { values?: Row[] } } }).data?.data?.values;
        if (!Array.isArray(v)) throw new Error('opendata.chmi.cz: soubor má jiný tvar');
        return v;
      });
    } catch (e) { return { value: [], fetchedAt: 0, error: (e as Error).message }; }
  }));
  const all = days.flatMap((d) => d.value);
  if (!all.length) throw new Error(days.find((d) => d.error)?.error ?? `ČHMÚ nemá data stanice ${wsi}`);
  return { rows: all, fetchedAt: days[0].fetchedAt || Math.max(...days.map((d) => d.fetchedAt)), ...(days[0].error ? { error: days[0].error } : {}) };
}

export async function loadStations(now = Date.now()): Promise<{ stations: StationReading[]; fetchedAt: number | null; dataAt: number | null; ok: boolean; error?: string }> {
  const errors: string[] = [], fetched: number[] = [];
  const stations = await Promise.all(STATIONS.map(async (st) => {
    try {
      const own = await rows(st.wsi, now);
      const s = toSeries(own.rows);
      let rain: Series | null = null;
      if (st.rainWsi === st.wsi) rain = s;
      else if (st.rainWsi) rain = await rows(st.rainWsi, now).then((r) => toSeries(r.rows), () => null);
      fetched.push(own.fetchedAt);
      if (own.error) errors.push(`${st.name}: ${own.error}`);
      return reading(st, s, rain);
    } catch (e) {
      errors.push(`${st.name}: ${(e as Error).message}`);
      return reading(st, {}, null);
    }
  }));
  const at = stations.map((s) => s.at).filter((x): x is number => x !== null);
  return {
    stations, fetchedAt: fetched.length ? Math.max(...fetched) : null, dataAt: at.length ? Math.max(...at) : null,
    ok: errors.length === 0 && at.length > 0, ...(errors.length ? { error: errors.join('; ') } : {}),
  };
}
