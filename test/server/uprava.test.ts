import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { GET } from '../../lib/api/bezky.ts';
import { parseList, parseReport } from '../../lib/uprava.ts';
import type { Nordic } from '../../src/shared/types.ts';

const read = (f: string) => readFileSync(`test/server/fixtures/uprava/${f}.html`, 'utf8');
describe('zprávy o úpravě Jizerské magistrály', () => {
  it('seznam bere od nejnovější a s dnem vydání', () => {
    const l = parseList(read('seznam')); expect(l.length).toBeGreaterThan(3);
    expect(l[0]).toMatchObject({ title: 'V neděli ráno budou upraveny trasy Jizerské magistrály', url: expect.stringMatching(/^https:\/\/www\.jizerskaops\.cz\/zimni-info\/aktualni-uprava-stop\/.+-860cs\.html$/), at: Date.parse('2026-12-25T23:00:00Z') });
    for (let i = 1; i < l.length; i++) expect(l[i]!.at).toBeLessThanOrEqual(l[i - 1]!.at);
    expect(() => parseList('<main></main>')).toThrow();
  });
  it('ze zprávy vybere čas, nástupní místa, trasy a varování', () => {
    const r = parseReport(read('2026-12-26'));
    expect(r.at).toBe(Date.parse('2026-12-26T19:23:00Z'));
    expect(r.from).toEqual(['Bedřichov', 'Smědava', 'Jizerka, Mořina', 'Jizerka, Panský dům', 'Mariánská Hora', 'Bílá Desná', 'Josefův Důl, Peklo', 'Hrabětice', 'Prezidentská chata']);
    expect(r.routes.map((x) => x.name)).toEqual(['Magentová stopa z Bedřichova', 'ČEZ Jizerská 50 z Bedřichova', 'Okruh Sudop z Mariánské Hory', 'Ze Smědavy']);
    expect(r.routes[1]!.via).toContain('Čihadla – Krásná Máří – Hřebínek'); expect(r.notes).toEqual(['Krásná Máří: pozor vytátá místa.']);
  });
  it('zvládne i zprávy psané jinak a nic si nedomýšlí', () => {
    const a = parseReport(read('2026-12-25')); expect(a.from).toHaveLength(8); expect(a.from[0]).toBe('Bedřichov'); expect(a.notes).toEqual(['V okolí Krásné Máří se objevují vytátá místa.']);
    const b = parseReport(read('2026-12-21')); expect(b.from).toEqual([]); expect(b.routes.map((x) => x.name)).toContain('Dr. Max z Bedřichova');
    const c = parseReport(read('2026-12-12')); expect(c.routes.length).toBe(2); expect(c.routes[0]!.name).toBe('Bedřichov, stadion – Bedřichov');
    const d = parseReport(read('2026-03-07')); expect(d.routes[0]!.name).toBe('Z Mariánské Hory'); expect(d.notes[0]).toMatch(/opatrnosti/);
    for (const r of [a, b, c, d]) for (const x of [...r.routes.map((y) => y.name + y.via), ...r.notes, ...r.from]) expect(x).not.toMatch(/[<>‼]|https?:|&\w+;/);
    expect(() => parseReport('<div>jiný web</div>')).toThrow();
  });
});
describe('/api/bezky pro Jizerky', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });
  const ask = async () => { vi.useFakeTimers({ toFake: ['setTimeout'] }); const p = GET(new Request('https://x.cz/api/bezky?misto=jizerky')); await vi.advanceTimersByTimeAsync(5000); return (await (await p).json()) as Nordic; };
  it('když web neodpovídá, stránka dostane prázdnou zprávu a chybu u zdroje', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('síť'); }); const n = await ask();
    expect(n.report).toBeNull(); expect(n.sources).toMatchObject([{ id: 'uprava', ok: false }]);
  });
  it('vrátí nejnovější zprávu a starší jen odkazem', async () => {
    const f = vi.fn(async (u: string) => new Response(read(u.endsWith('.html') ? '2026-12-26' : 'seznam'))); vi.stubGlobal('fetch', f); const n = await ask();
    expect(f).toHaveBeenCalledTimes(2); expect(n.report).toMatchObject({ title: 'V neděli ráno budou upraveny trasy Jizerské magistrály', from: expect.arrayContaining(['Smědava']) });
    expect(n.report!.older[0]).toMatchObject({ title: 'Naskočte ráno do upravené stopy!' }); expect(n.sources[0]).toMatchObject({ ok: true, dataAt: n.report!.at }); expect(n.sections).toEqual([]);
  });
});
