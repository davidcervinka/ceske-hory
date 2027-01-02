import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../lib/api/bezky.ts';
import { clearCache } from '../../lib/cache.ts';
import { KBS, parseKbs } from '../../lib/kbstopa.ts';
import { trailHeadline } from '../../lib/og.ts';
import { circuitsLead, dayText, reportedPlaces, stateLine, wordLead } from '../../src/logic/nordic.ts';
import type { GroomReport, Nordic } from '../../src/shared/types.ts';
import { STREDISKA } from '../../src/strediska/index.ts';

const html = readFileSync('test/server/fixtures/kbstopa/2027-01-02.html', 'utf8'), T = Date.parse('2027-01-02T12:00:00+01:00'), day = (d: string) => Date.parse(`${d}T00:00:00+01:00`), D = 86_400_000;
const by = STREDISKA.cinovec.nordic!.report!, nordic = (report: GroomReport | null): Nordic => ({ generatedAt: T, sections: [], summary: { totalKm: 0, km24h: 0, km72h: 0, lastGroomedAt: null }, groomers: [], news: [], sources: [], report });

describe('kbstopa.cz, okruhy u Dlouhé Louky', () => {
  const r = parseKbs(html, T);
  it('přečte okruhy s délkou a dnem úpravy, od posledního', () => {
    expect(r.routes.map((x) => [x.name, x.km, x.at])).toEqual([
      ['Fláje', 12, day('2026-12-18')], ['Magistrála Nové Město – Fláje', 14, day('2026-12-18')], ['Žebrácký roh', 20, day('2026-12-17')], ['Vrch Tří pánů', 8.5, day('2026-12-17')],
      ['Vlčí hora', 3, day('2026-12-17')], ['Loučná', 5.3, day('2026-12-17')], ['Vysoká Mýť', 6, expect.any(Number)]]);
    expect(r.routes.at(-1)!.at).toBeLessThan(day('2026-09-01')); expect(r).toMatchObject({ byDay: true, at: day('2026-12-18'), url: KBS, from: [], older: [] });
  });
  it('stav tratí a vzkaz nese jen čerstvé a s datem', () => {
    expect(r.state).toEqual({ at: day('2027-01-02'), snow: '10–20 cm', note: 'tratě zaváté' }); expect(stateLine(r)).toBe('Klub k 2. 1. uvádí: sníh 10–20 cm, tratě zaváté');
    expect(r.title).toMatch(/^NAPADLO/); expect(r.title.length).toBeLessThanOrEqual(201); expect(r.said).toBe(day('2027-01-02'));
    const old = parseKbs(html, T + 4 * D); expect(old.title).toBe(''); expect(old.state).toBeUndefined(); expect(old.said).toBeUndefined(); expect(old.routes).toHaveLength(7);
  });
  it('úprava, kterou klub teprve chystá, se nikde netváří jako hotová', () => {
    // vzkaz z 2. 1. slibuje Louky, Vlčí horu a Loučnou; u okruhů ale pořád stojí 17. 12.
    const l = wordLead(r, T, by); expect(l.title).toBe('U Dlouhé Louky upraveno 18. 12.');
    expect(l.reasons).toEqual(['Klub k 2. 1. uvádí: sníh 10–20 cm, tratě zaváté.', 'Upravené okruhy: Fláje a Magistrála Nové Město – Fláje, píše Krušnohorský klub.']);
    for (const p of ['Fláje', 'Loučná', 'Vlčí hora', 'Cínovec']) expect(reportedPlaces(r, T)(p), p).toBe(false);
  });
  it('datum z budoucnosti nebere a na cizí stránce se ozve', () => { expect(parseKbs(html, day('2026-12-17') + D / 2).routes.map((x) => x.name)).not.toContain('Fláje'); expect(() => parseKbs('<main>údržba</main>', T)).toThrow(/okruhy/); });
});
describe('titulek podle dnů úpravy', () => {
  const at = (t: number, more: number[] = []): GroomReport => ({ title: '', url: KBS, at: t, byDay: true, from: [], notes: [], older: [], routes: [t, ...more].map((x, i) => ({ name: `Okruh ${i + 1}`, via: i ? 'Loučná' : 'Fláje', at: x })) });
  it('den píše slovem, minulou zimu za upravenou nepovažuje', () => {
    expect([day('2027-01-02'), day('2027-01-01'), day('2026-12-18'), day('2026-03-02')].map((t) => dayText(t, T))).toEqual(['dnes', 'včera', '18. 12.', 'tuto zimu ne']);
    expect(dayText(day('2026-12-18'), Date.parse('2027-10-01T12:00:00+02:00'))).toBe('tuto zimu ne');
  });
  it('dnes, včera i zima bez úpravy', () => {
    expect(circuitsLead(at(day('2027-01-02')), T, 'klub', 'u Dlouhé Louky')).toEqual({ title: 'U Dlouhé Louky upraveno dnes', reasons: ['Upravený okruh: Okruh 1, píše klub.'] });
    expect(circuitsLead(at(day('2026-03-02')), T, 'klub', 'u Dlouhé Louky')).toEqual({ title: 'U Dlouhé Louky tuto zimu zatím neupraveno', reasons: [] });
  });
  it('cedulku na mapě dostane jen místo, jehož okruh se upravoval do dvou dnů', () => { const said = reportedPlaces(at(day('2027-01-02'), [day('2026-12-17')]), T); expect(said('Fláje')).toBe(true); expect(said('Loučná')).toBe(false); });
});
describe('sdílecí obrázek', () => {
  const r = STREDISKA.cinovec;
  it('mluví jen o okruzích, které klub uvádí', () => {
    expect(trailHeadline(nordic(parseKbs(html, T)), r, T)).toEqual({ title: 'U Dlouhé Louky upraveno 18. 12.', sub: 'Klub k 2. 1. uvádí: sníh 10–20 cm, tratě zaváté' });
    expect(trailHeadline(nordic(parseKbs(html, T + 4 * D)), r, T + 4 * D).sub).toBe('Upravené okruhy: Fláje a Magistrála Nové Město – Fláje, píše Krušnohorský klub.');
  });
  it('stránka s pevnými čarami o úpravě nic netvrdí', () => {
    const still = { ...r, nordic: { ...r.nordic!, report: { name: 'nordic.report', url: 'https://nordic.report/', say: 'Kdo tu upravuje, nevíme.' } } };
    expect(trailHeadline(null, still, T)).toEqual({ title: 'Běžecké trasy na mapě', sub: 'Kdo tu upravuje, nevíme.' });
  });
});
describe('/api/bezky pro Cínovec', () => {
  afterEach(() => { vi.unstubAllGlobals(); clearCache(); });
  const ask = async () => (await (await GET(new Request('https://x.cz/api/bezky?misto=cinovec'))).json()) as Nordic;
  it('vrátí zprávu klubu; hodinu dat neuvádí, protože ji neznáme', async () => {
    const f = vi.fn(async (_: string) => new Response(html)); vi.stubGlobal('fetch', f); const n = await ask();
    expect(f.mock.calls.map((c) => c[0])).toEqual([KBS]); expect(n.report!.routes).toHaveLength(7); expect(n.sources).toMatchObject([{ id: 'uprava', name: 'Krušnohorský klub', ok: true, dataAt: null }]); expect(n.sections).toEqual([]);
  });
  it('výpadek přizná', async () => { vi.stubGlobal('fetch', async () => { throw new Error('síť'); }); const n = await ask(); expect(n.report).toBeNull(); expect(n.sources).toMatchObject([{ id: 'uprava', ok: false }]); });
});
