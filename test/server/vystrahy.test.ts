import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../lib/api/vystrahy.ts';
import { clearCache } from '../../lib/cache.ts';
import { newestFile, parseWind, windFor, windSoon } from '../../lib/vystrahy.ts';

const xml = readFileSync('test/server/fixtures/vystrahy/vyhled.xml', 'utf8'), at = (s: string) => Date.parse(`${s}:00+01:00`);
const row = (name: string, when: string) => `<a href="${name}">${name}</a>                            ${when}             1637732\n`;

describe('výstrahy ČHMÚ', () => {
  it('vezme naposledy uložený soubor, ne ten s nejvyšším číslem, a sucho vynechá', () => {
    const list = row('alert_cap_50_300910.xml', '30-Dec-2026 09:10') + row('alert_cap_50_310910.xml', '31-Oct-2026 09:10') + row('alert_cap_70_301200.xml', '30-Dec-2026 13:10') + row('alert_cap_50_290859.xml', '29-Dec-2026 09:00');
    expect(newestFile(list)).toBe('alert_cap_50_300910.xml'); expect(newestFile('<html></html>')).toBeNull();
  });
  it('z výhledu vyčte dobu i nárazy na horách', () => {
    const all = parseWind(xml); expect(all).toHaveLength(1);
    expect(windFor(all, '5105', at('2026-12-30T21:00'))).toEqual([{ from: at('2027-01-01T21:00'), to: at('2027-01-02T12:00'), gustKmh: 90, outlook: true }]);
  });
  it('platí jen pro uvedené území a po skončení zmizí', () => {
    const all = parseWind(xml); expect(windFor(all, '9999', at('2026-12-30T21:00'))).toEqual([]); expect(windFor(all, '5105', at('2027-01-02T12:01'))).toEqual([]);
  });
  it('výstrahu bez konce nechá platit do odvolání', () => {
    const w = parseWind(xml.replaceAll('OUTLOOK', 'WIND').replaceAll('Výhled jevů', 'Silný vítr').replace(/<expires>[^<]*<\/expires>/g, '').replace(/<valueName>eventEndingTime<\/valueName>\s*<value>[^<]*/g, '<valueName>x</valueName><value>'));
    expect(w).toHaveLength(1); expect(w[0]).toMatchObject({ to: null, outlook: false });
  });
  it('výhled bez větru, cvičnou zprávu ani cizí soubor za výstrahu nebere', () => {
    expect(parseWind(xml.replace(/Nárazy větru[^<]*/, 'Silné sněžení na horách.'))).toEqual([]); expect(parseWind(xml.replace('<status>Actual', '<status>Exercise'))).toEqual([]);
    expect(() => parseWind('<html>údržba</html>')).toThrow(/jiný tvar/);
  });
});

describe('výstrahy bez dlouhého čekání', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });
  const list = row('alert_cap_50_300910.xml', '30-Dec-2026 09:10');
  const chmu = (slow = 0) => vi.stubGlobal('fetch', vi.fn(async (u: string) => { if (u.endsWith('/')) return new Response(list); if (slow) await new Promise((ok) => setTimeout(ok, slow)); return new Response(xml); }));
  it('vlastní adresa vydá zmenšené výstrahy, při výpadku 503 bez ukládání', async () => {
    chmu(); const r = await GET(), d = await r.json() as { fetchedAt: number; wind: unknown[] }; expect(r.status).toBe(200); expect(d.wind).toEqual(parseWind(xml)); expect(r.headers.get('cache-control')).toContain('s-maxage=1200');
    clearCache(); vi.stubGlobal('fetch', async () => new Response('', { status: 500 })); const bad = await GET(); expect(bad.status).toBe(503); expect(bad.headers.get('cache-control')).toBe('no-store');
  });
  it('pomalé stahování vzdá po čtyřech vteřinách, ale nechá ho doběhnout', async () => {
    vi.useFakeTimers(); chmu(9000); const first = windSoon('').then(() => null, (e: Error) => e.message); await vi.advanceTimersByTimeAsync(4000); expect(await first).toMatch(/ještě stahují/);
    await vi.advanceTimersByTimeAsync(5000); expect((await windSoon('')).value).toHaveLength(1);
  });
  it('na Vercelu si řekne o dokončení stahování i po odeslání odpovědi', async () => {
    const key = Symbol.for('@vercel/request-context'), kept: Promise<unknown>[] = [], g = globalThis as Record<symbol, unknown>; g[key] = { get: () => ({ waitUntil: (p: Promise<unknown>) => kept.push(p) }) };
    try {
      vi.useFakeTimers(); vi.stubGlobal('fetch', async () => { await new Promise((ok) => setTimeout(ok, 6000)); return Response.json({ fetchedAt: 5, wind: [] }); });
      const first = windSoon('priklad.cz').then(() => null, (e: Error) => e.message); await vi.advanceTimersByTimeAsync(4000); expect(await first).toMatch(/ještě stahují/); expect(kept).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2000); await kept[0]; expect(await windSoon('priklad.cz')).toEqual({ value: [], fetchedAt: 5 });
    } finally { delete g[key]; }
  });
  it('na ostrém webu se ptá vlastní adresy a čas stažení nechá původní', async () => {
    const asked: string[] = []; vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return Response.json({ fetchedAt: 123, wind: parseWind(xml) }); });
    expect(await windSoon('priklad.cz')).toEqual({ value: parseWind(xml), fetchedAt: 123 }); await windSoon('priklad.cz'); expect(asked).toEqual(['https://priklad.cz/api/vystrahy']);
  });
});
