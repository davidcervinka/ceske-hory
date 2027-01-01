import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { headline, trailHeadline } from '../../lib/og.ts';
import { loadStatus } from '../../lib/stav.ts';
import { AREALY } from '../../lib/strediska/index.ts';
import { pace } from '../../lib/strediska/jizerky.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { operationAt } from '../../src/logic/state.ts';
import { STREDISKA } from '../../src/strediska/index.ts';
import type { Slug } from '../../src/strediska/typy.ts';

pace.gapMs = 0;
/** čtvrtek 14. ledna 2027 v 11:00, všude plná sezona a denní provoz */
const T = Date.parse('2027-01-14T11:00:00+01:00');
beforeEach(() => { vi.useFakeTimers({ now: T, shouldAdvanceTime: true, advanceTimeDelta: 5000 }); clearCache(); vi.stubGlobal('fetch', () => Promise.reject(new Error('síť nejde'))); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });

describe('když žádný web neodpovídá, neříkáme, že se nejezdí', () => {
  it.each((Object.keys(AREALY) as Slug[]).filter((x) => !STREDISKA[x].trailsOnly))('%s', async (slug) => {
    const s = await loadStatus(slug, T), all = [...s.resort.pistes, ...s.resort.lifts], op = operationAt(T, T, s), v = dayVerdict('2027-01-14', T, s, null), og = headline(s, T);
    expect(all.length).toBeGreaterThan(0); expect(all.every((x) => x.open === null)).toBe(true); expect(s.sources.find((x) => x.id === 'areal')?.ok).toBe(false);
    expect(s.resort.unknown?.why).toMatch(/nepodařilo načíst|areál/); expect(s.resort.unknown?.link.url).toMatch(/^https:\/\//);
    expect(op.phase).toBe('den'); expect(Object.values(op.open).some((x) => x === false)).toBe(false);
    for (const t of [v.title, ...v.reasons, og.title, og.sub ?? '']) expect(t).not.toMatch(/nejezd|zavřen|nejede/i);
  });
  it.each((Object.keys(AREALY) as Slug[]).filter((x) => STREDISKA[x].trailsOnly))('%s: stránka jen pro běžky o sjezdovkách nemluví vůbec', async (slug) => {
    const s = await loadStatus(slug, T); expect([...s.resort.pistes, ...s.resort.lifts]).toEqual([]); expect(s.sources.some((x) => x.id === 'areal')).toBe(false);
    expect(trailHeadline(null, STREDISKA[slug], T)).toEqual({ title: 'Kdy tudy jela rolba', sub: 'Stav stop se teď nepodařilo načíst' });
  });
});
