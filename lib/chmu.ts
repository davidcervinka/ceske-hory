import type { StationId, StationReading } from '../src/shared/types.ts';
import { cached, get } from './cache.ts';
import { pool } from './fronta.ts';
import type { StationDef } from './strediska/typy.ts';

const BASE = 'https://opendata.chmi.cz/meteorology/climate/now/data';
const H = 3_600_000;
/** přehled všech středisek chce desítky stanic najednou, na cizí server ale víc spojení naráz neotevíráme */
const line = pool(16);
export type Row = [string, string, string, number | string | null, ...unknown[]];
export interface Series { [element: string]: [number, number][] }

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

/**
 * Sníh v mrazu nezmizí. Když čidlo za posledních 72 hodin ukazovalo o dost víc, než co mohlo sesednout (40 %) a roztát (0,5 cm na stupeň a hodinu, s velkou rezervou), je to porucha a hodnotě nevěříme.
 * Stalo se v Luisině údolí 1. 1. 2027: z 28 cm na nulu přes noc při −2 °C.
 */
export function impossible(snow: [number, number][], temp: [number, number][], t: number, cm: number): boolean {
  let warm = 0, newer = t;
  for (let h = Math.floor(t / H) * H; h > t - 72 * H; h -= H) {
    const was = median(within(snow, h - H / 2, h + H / 2)), c = median(within(temp, h - H / 2, h + H / 2)); warm += Math.max(0, c ?? 1) * (newer - h) / H; newer = h;
    if (was !== null && was - cm >= 15 && was - cm > was * 0.4 + 5 + warm * 0.5) return true;
  }
  return false;
}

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
  let snow = lastSnowT !== null && newest - lastSnowT <= 3 * H ? median(within(s.SCEa, lastSnowT - H / 2, lastSnowT)) : null;
  if (snow !== null && impossible(s.SCEa!, s.T ?? [], lastSnowT!, snow)) { snow = change = null; for (const h of history) if (h.snowCm !== null && impossible(s.SCEa!, s.T ?? [], h.t, h.snowCm)) h.snowCm = null; }
  return {
    id: st.id, name: st.name, elevation: st.elevation, owner: 'chmu', at: newest || null,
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
        const r = await line(() => get(`${BASE}/10m-${key}.json`));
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

export async function loadStations(defs: StationDef[], now = Date.now()): Promise<{ stations: StationReading[]; fetchedAt: number | null; dataAt: number | null; ok: boolean; error?: string }> {
  const errors: string[] = [], fetched: number[] = [];
  const stations = await Promise.all(defs.map(async (st) => {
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
