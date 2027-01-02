import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../lib/api/prehled.ts';
import { clearCache } from '../../lib/cache.ts';
import { pool } from '../../lib/fronta.ts';
import { overview } from '../../lib/prehled.ts';
import { pace } from '../../lib/strediska/jizerky.ts';
import type { Overview } from '../../src/shared/prehled.ts';
import { STREDISKA } from '../../src/strediska/index.ts';

pace.gapMs = 0;
const T = Date.parse('2027-01-14T11:00:00+01:00'), ALL = Object.values(STREDISKA);
beforeEach(() => { vi.useFakeTimers({ now: T, shouldAdvanceTime: true, advanceTimeDelta: 5000 }); clearCache(); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });

describe('/api/prehled', () => {
  it('bez sítě odpoví, každé středisko je neznámé a CDN se brzy zeptá znovu', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('síť nejde')));
    const r = await GET(new Request('https://x/api/prehled')), o = await r.json() as Overview; expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toMatch(/s-maxage=60\b.*stale-while-revalidate=86400/);
    expect(new Set([...o.places.map((p) => p.slug), ...o.missing])).toEqual(new Set(ALL.map((x) => x.slug)));
    for (const p of o.places) { expect(p.days.every((d) => d.runs === 'nevime'), p.slug).toBe(true); expect(JSON.stringify(p)).not.toMatch(/nejezd|zavřen|nejede/i); }
    expect(JSON.stringify(o).length).toBeLessThan(90_000);
  });
  it('co se nestihne, to chybí, a odpověď neblokuje', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const wait = overview(Date.now(), 200); await vi.advanceTimersByTimeAsync(200); const o = await wait; expect(o.places).toEqual([]); expect(o.missing).toHaveLength(ALL.length);
    await vi.advanceTimersByTimeAsync(120_000);   // fronta se uvolní, až každému středisku vyprší čas
  });
  it('?cast=1 nic nestahuje a neukládá se', async () => {
    const net = vi.fn(() => Promise.reject(new Error('síť nejde'))); vi.stubGlobal('fetch', net);
    const r = await GET(new Request('https://x/api/prehled?cast=1')); expect(r.headers.get('cache-control')).toBe('no-store'); expect(net).not.toHaveBeenCalled(); const o = await r.json() as Overview; expect(o.places.length + o.missing.length).toBe(ALL.length);
  });
});
describe('fronta', () => {
  it('pustí najednou jen tolik prací, kolik smí, a chyba ji nezasekne', async () => {
    vi.useRealTimers(); const run = pool(3); let now = 0, peak = 0;
    const r = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => run(async () => { peak = Math.max(peak, ++now); await new Promise((ok) => setTimeout(ok, 2)); now--; if (i % 4 === 0) throw new Error('x'); return i; })));
    expect(peak).toBe(3); expect(now).toBe(0); expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(9);
  });
});
