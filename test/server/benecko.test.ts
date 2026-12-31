import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { benecko, CATALOG, DATA, message, nights, parsePage, PROVOZ, state } from '../../lib/strediska/benecko.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network } from '../../src/shared/types.ts';
const A = readFileSync(new URL('./fixtures/benecko/stav.json', import.meta.url), 'utf8'), TAGS = (JSON.parse(A) as { tags: Record<string, string> }).tags;
/** soubor s jinými hodnotami; undefined = klíč chybí */
const js = (over: Record<string, string | undefined>) => JSON.stringify({ tags: { ...TAGS, ...over } });
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null) => a.filter((x) => x.open === open).map((x) => x.code);
const ZMENA = Date.parse('2026-12-30T08:44:13+01:00'), T = Date.parse('2026-12-30T21:50:00+01:00'), ST = 2, PA = 4, DEN = { from: '09:00', to: '17:00' }, VEC = { from: '19:00', to: '21:00' };
/** řádek tabulky s kódem; změní v něm první výskyt */
const row = (key: 'slopes_view_table' | 'lifts_view_table', code: string, from: string | RegExp, to: string) => { let hit = false; const out = TAGS[key]!.replace(/<tr[^>]*>[\s\S]*?<\/tr>/g, (r) => (r.includes(`_view_cell'>${code}</td>`) ? ((hit = r.replace(from, to) !== r), r.replace(from, to)) : r)); if (!hit) throw new Error(`řádek ${code} se nezměnil`); return js({ [key]: out }); };
const cell = (icon: string, title: string) => `<img src='https://www.benecko.info/wp-content/plugins/est_holidayinfo/images/${icon}.png' alt='${title}' title='${title}'>`;

describe('soubor areálu', () => {
  const x = parsePage(A, ST);
  it('stav, barva, délka, kapacita, hodiny a sníh', () => {
    expect(codes(x.pistes, true)).toEqual(['1', '4', '5', '6', '7', '9a', '9b', '10', '14']); expect(codes(x.pistes, false)).toEqual(['2', '8', '11', '12', '13']);
    expect(codes(x.lifts, true)).toEqual(['B', 'C', 'D', 'F', 'G', 'I', 'J', 'K', 'O']); expect(codes(x.lifts, false)).toEqual(['A', 'H', 'L', 'N']);
    expect(x.pistes.find((p) => p.code === '2')).toEqual({ id: 'sjezdovka:2', code: '2', name: 'Liška', difficulty: 'cerna', lengthM: 550, lit: false, open: false, snowCm: null, snowType: null, area: 'Kejnos a Liška' });
    expect(x.lifts.find((l) => l.code === 'B')).toEqual({ id: 'vlek:b', code: 'B', name: 'Kejnos', lengthM: 850, perHour: 2400, seats: 4, open: true, area: 'Kejnos a Liška', lit: true });
    expect(x).toMatchObject({ changedAt: ZMENA, hours: DEN, hoursNote: null, night: VEC, snow: { min: 50, max: 80, type: 'vlhký', fresh: null }, notes: ['Lyžařský areál v provozu 9-17.', 'Večerní lyžování denně 19-21 mimo Silvestra.'] });
  });
  it('počty sedí se souhrnem areálu', () => { expect([codes(x.pistes, true).length, x.pistes.length, codes(x.lifts, true).length, x.lifts.length].map(String)).toEqual([TAGS.slope_free, TAGS.slope_cnt, TAGS.lift_free, TAGS.lift_cnt]); });
  it('osvětlené jsou Kejnos a HSK, sjezdovka i vlek', () => { expect([...x.pistes, ...x.lifts].filter((y) => y.lit).map((y) => y.id)).toEqual(['sjezdovka:1', 'sjezdovka:4', 'vlek:b', 'vlek:c']); });
  it('neznámý obrázek, slovo nebo jejich rozpor je „bez dat“, nikdy zavřeno', () => {
    expect(state(cell('state_open', 'Otevřena'), ST)).toBe(true); expect(state(cell('state_close', 'mimo provoz'), ST)).toBe(false);
    for (const c of [cell('state_partial', 'v provozu'), cell('state_open', 'připravujeme'), cell('state_open', 'mimo provoz'), cell('state_close', 'v provozu'), cell('state_open', ''), 'v provozu', '']) expect(state(c, ST), c).toBeNull();
    const y = parsePage(row('lifts_view_table', 'B', /title='[^']*'/, "title='připravujeme'"), ST); expect(codes(y.lifts, null)).toEqual(['B']); expect(codes(y.lifts, false)).toEqual(['A', 'H', 'L', 'N']);
  });
  it('provoz jen v některé dny', () => { expect([ST, PA, 5, 6].map((d) => state(cell('state_open', 'provoz pá-ne'), d))).toEqual([false, true, true, true]); });
  it('areál mimo provoz zavře i vleky, které zůstaly zapnuté', () => { const y = parsePage(js({ operation_text: 'mimo provoz' }), ST); expect([...y.pistes, ...y.lifts].every((z) => z.open === false)).toBe(true); });
  it('při změně souboru spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>', ST)).toThrow(); expect(() => parsePage('0', ST)).toThrow(/čas poslední změny/); expect(() => parsePage('null', ST)).toThrow(/čas poslední změny/);
    expect(() => parsePage(js({ lastchange: 'včera' }), ST)).toThrow(/čas poslední změny/); expect(() => parsePage(js({ slopes_view_table: undefined }), ST)).toThrow(/chybí tabulka sjezdovek/);
    expect(() => parsePage(js({ lifts_view_table: TAGS.lifts_view_table!.replace('Kapacita', 'Sedadla') }), ST)).toThrow(/tabulka vleků má jiné sloupce/);
    expect(() => parsePage(js({ lifts_view_table: TAGS.lifts_view_table!.replace(/(<\/tr>)(<tr[\s\S]*)<\/table>/, '$1</table>') }), ST)).toThrow(/jen 0 řádků/);
    expect(() => parsePage(js({ slopes_view_table: TAGS.slopes_view_table!.replaceAll('state_open', 'x').replaceAll('state_close', 'y'), lifts_view_table: TAGS.lifts_view_table!.replaceAll('state_open', 'x').replaceAll('state_close', 'y') }), ST)).toThrow(/nerozumíme/);
  });
  it('nečitelná provozní doba nesmaže stav, ocituje se', () => {
    const y = parsePage(js({ opertime_start: '', opertime_end: '', opertime: 'dle počasí' }), ST); expect(y).toMatchObject({ hours: null, hoursNote: 'dle počasí' }); expect(codes(y.lifts, true)).toHaveLength(9);
    expect(message(y, T)).toContain('Provozní doba podle webu: dle počasí.');
  });
});

describe('známý seznam', () => {
  it('odpovídá tabulkám areálu', () => {
    const x = parsePage(A, ST), bare = <X extends { id: string }>(a: X[]) => a.map((y) => ({ ...y, open: null }));
    expect(bare(x.pistes)).toEqual(CATALOG.pistes); expect(bare(x.lifts)).toEqual(CATALOG.lifts);
  });
  it('má stejná id, názvy a barvy jako mapa', () => {
    const net = JSON.parse(readFileSync(new URL('../../public/data/benecko/sit.json', import.meta.url), 'utf8')) as Network;
    const key = (a: { id: string; code: string; name: string; difficulty?: string }[]) => a.map((x) => [x.id, x.code, x.name, x.difficulty].join('|')).sort();
    expect(key(net.pistes)).toEqual(key(CATALOG.pistes)); expect(key(net.lifts)).toEqual(key(CATALOG.lifts));
  });
});

describe('večerní lyžování', () => {
  const eve = (comment: string, over: Record<string, string> = {}, now = T) => nights(parsePage(js({ text_comment: comment, ...over }), ST), now), DNY = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'];
  const on = (comment: string) => { const e = eve(comment); return e && DNY.map((d) => (e.on(d) ? 1 : 0)).join(''); };
  it('denně mimo Silvestra, i jinými slovy', () => {
    for (const s of ['Večerní lyžování denně 19-21 mimo\nSilvestra.', 'Večerní lyžování denně (19-21) mimo Silvestra (31.12.)', 'Večerní lyžování denně 19:00 - 21:00 kromě 31.12.']) { expect(on(s), s).toBe('101111'); expect(eve(s)).toMatchObject({ hours: VEC, only: null }); }
    expect(on('Večerní lyžování denně 19-21.')).toBe('111111'); expect(on('Večerní lyžování denně 19-21 mimo 31.12. a 1.1.')).toBe('100111');
  });
  it('vypsané dny a jen jeden svah', () => {
    expect(on('Večerní lyžování každý pátek a sobotu 19-21.')).toBe('001100');
    expect(eve('Večerní lyžování na HSK denně 19-21.')?.only).toBe('HSK'); expect(eve('Večerní lyžování denně 19-21 na lanovce Kejnos.')?.only).toBe('Kejnos'); expect(eve('Večerní lyžování na HSK i lanovce Kejnos denně 19-21.')?.only).toBeNull();
  });
  it('bez věty v poznámce víme jen o dnešku', () => { expect(on('Lyžařský areál v provozu 9-17.')).toBe('100000'); expect(on('')).toBe('100000'); });
  it('v den bez večera areál večer v souboru vypne; další večery pak platí podle věty', () => {
    // tak to v souboru bylo 31. 12.: „mimo provoz“, žádné hodiny, a v poznámce „denně 19-21 mimo Silvestra“
    const off = { slope_nightski_yn: 'mimo provoz', nightskiingtime_start: '', nightskiingtime_end: '' }, silvestr = Date.parse('2026-12-31T11:00:00+01:00'), e = eve('Večerní lyžování denně 19-21 mimo\nSilvestra.', off, silvestr);
    expect(e).toMatchObject({ hours: VEC }); expect(['2026-12-31', '2027-01-01', '2027-01-02'].map((d) => e!.on(d))).toEqual([false, true, true]);
    // věta bez hodin nebo dnešek, který nevylučuje, nestačí
    expect(eve('Večerní lyžování denně mimo Silvestra.', off, silvestr)).toBeNull(); expect(eve('Večerní lyžování denně 19-21 mimo Silvestra.', off)).toBeNull();
  });
  it('čemu nerozumí, to neslibuje', () => {
    for (const s of ['Večerní lyžování se dnes nekoná.', 'Večerní lyžování denně 19-21 mimo školních prázdnin.', 'Večerní lyžování dle počasí 19-21.', 'Večerní lyžování denně 19-21. Zítra večer nejezdíme.', 'Večerní lyžování mimo provoz.']) expect(eve(s), s).toBeNull();
    expect(eve('Večerní lyžování denně 19-21.', { slope_nightski_yn: 'mimo provoz' })).toBeNull(); expect(eve('Večerní lyžování denně 19-21.', { slope_nightski_yn: '' })).toBeNull();
  });
});

describe('zpráva', () => {
  const say = (comment: string | undefined, now = T, over: Record<string, string> = {}) => message(parsePage(js({ ...(comment !== undefined && { text_comment: comment }), ...over }), ST), now);
  it('sníh, večer a vleky bez světel; denní dobu ukazuje stránka sama', () => {
    expect(say(undefined)).toBe('Areál hlásí na sjezdovkách 50–80\u00a0cm sněhu, sníh je vlhký. Večerní lyžování denně 19–21 mimo Silvestra. Vleky bez osvětlení můžou skončit dřív než v\u00a017.00.'); expect(message(null, T)).toBeNull();
  });
  it('mimořádná věta je první; včerejší „dnes“ už neplatí', () => {
    expect(say('Dnes je vlek HSK mimo provoz. Lyžařský areál v provozu 9-17.')).toMatch(/^Dnes je vlek HSK mimo provoz\. Areál hlásí/); expect(say('Dnes je vlek HSK mimo provoz.', T + 86_400_000)).toMatch(/^Areál hlásí/);
    expect(say('Večerní lyžování se dnes nekoná.')).toContain('Večerní lyžování se dnes nekoná.');
  });
  it('nový sníh a chybějící údaje', () => {
    expect(say('', T, { snowheight_new: '10' })).toContain('50–80\u00a0cm sněhu, z toho 10\u00a0cm nového, sníh'); expect(say('', T, { snowheight_slopes_min: '', snowheight_slopes_max: '', snowtype_text: '' })).toMatch(/^Areál hlásí na sjezdovkách 65\u00a0cm sněhu\. /);
    expect(say('', T, { snowheight_slopes_min: '', snowheight_slopes_max: '', snowheight_slopes: '' })).not.toContain('sněhu');
  });
});

describe('načtení', () => {
  const urls: string[] = [];
  const serve = (body: string | number = A) => vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return typeof body === 'number' ? new Response('', { status: body }) : new Response(body); });
  beforeEach(() => { clearCache(); urls.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  type R = Awaited<ReturnType<typeof benecko.load>>;
  const all = (r: R) => [...r.resort.pistes, ...r.resort.lifts], status = (r: R, t: number) => ({ generatedAt: t, resort: r.resort, serlich: null, stations: [], sources: [] });
  const jede = async (date: string, h: number) => { const t = pragueTime(date, h), r = await benecko.load(t), op = operationAt(t, t, status(r, t)); return { phase: op.phase, running: op.running, open: Object.entries(op.open).filter(([, o]) => o).map(([id]) => id).sort() }; };
  const SVETLA = ['sjezdovka:1', 'sjezdovka:4', 'vlek:b', 'vlek:c'];
  it('stačí jeden dotaz', async () => {
    serve(); const r = await benecko.load(T);
    expect(r.sources).toEqual([{ id: 'areal', name: 'Skiareál Benecko', url: PROVOZ, ok: true, fetchedAt: expect.any(Number), dataAt: ZMENA }]);
    expect(r.resort).toMatchObject({ hoursDay: DEN, hoursEvening: VEC, eveningOff: ['2026-12-31'], plan: [], seasonEnd: null, summed: true }); expect(r.resort.eveningDays).toBeUndefined(); expect(all(r).filter((x) => x.open)).toHaveLength(18);
    await benecko.load(T); expect(urls).toEqual([DATA]);
  });
  it('přes den jede vše otevřené, mezi 17. a 19. je pauza, večer jen Kejnos a HSK', async () => {
    serve(); expect((await jede('2026-12-30', 12)).open).toHaveLength(18); expect(await jede('2026-12-30', 18)).toEqual({ phase: 'pauza', running: false, open: SVETLA });
    expect(await jede('2026-12-30', 20)).toEqual({ phase: 'vecer', running: true, open: SVETLA }); expect(await jede('2026-12-30', 21.5)).toEqual({ phase: 'po', running: false, open: [] });
  });
  it('na Silvestra večer ne, na Nový rok zase ano', async () => { serve(); expect((await jede('2026-12-31', 20)).open).toEqual([]); expect((await jede('2027-01-01', 20)).open).toEqual(SVETLA); });
  it('když areál jmenuje jen HSK, Kejnos večer nejede', async () => { serve(js({ text_comment: 'Večerní lyžování na HSK denně 19-21.' })); expect((await jede('2026-12-30', 12)).open).toHaveLength(18); expect((await jede('2026-12-30', 20)).open).toEqual(['sjezdovka:4', 'vlek:c']); });
  it('bez věty o večeru platí jen dnešek', async () => { serve(js({ text_comment: '' })); const r = await benecko.load(T); expect(r.resort).toMatchObject({ hoursEvening: VEC, eveningDays: ['2026-12-30'] }); expect(r.resort.eveningOff).toBeUndefined(); });
  it('starý stav nevydává za dnešní', async () => {
    serve(); const r = await benecko.load(Date.parse('2027-01-03T12:00:00+01:00'));
    expect(all(r)).toHaveLength(27); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.resort).toMatchObject({ message: null, hoursEvening: null });
    expect(r.sources[0]).toMatchObject({ ok: false, dataAt: ZMENA, error: 'benecko.info neaktualizoval stav sjezdovek od 2026-12-30' });
  });
  it('když web neodpovídá nebo pošle něco jiného, vrátí seznam s neznámým stavem', async () => {
    for (const b of [503, '0', '<html>údržba</html>']) {
      clearCache(); serve(b); const r = await benecko.load(T); expect(all(r)).toHaveLength(27); expect(all(r).every((x) => x.open === null)).toBe(true);
      expect(r.resort).toMatchObject({ hoursDay: DEN, hoursEvening: null, message: null }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.any(String) });
    }
  });
});
