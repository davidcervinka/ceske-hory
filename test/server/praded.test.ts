import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, message, parsePage, parseState, parseUpdated, praded } from '../../lib/strediska/praded.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt, planFor } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { praded as nastaveni } from '../../src/strediska/praded.ts';

const PAGE = readFileSync(new URL('./fixtures/praded/ski-areal.html', import.meta.url), 'utf8');
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), NOON = at('2026-12-30', 12);
/** stránka s jinou výškou sněhu */
const snow = (s: string) => PAGE.replace(/(<small>Sníh<\/small><b[^>]*>)[^<]*/, `$1${s}`);
/** stránka s jiným časem aktualizace */
const say = (s: string) => PAGE.replace('Aktualizováno dnes 11:09', s);
const shut = PAGE.replace('data-hours="8:30–16:00" data-open="1"', 'data-hours="8:30–16:00" data-open="0"');
/** přepne jednu tečku v mapě: atribut, třídu i popisek */
const flip = (html: string, id: string, open: boolean) => html.replace(new RegExp(`<button[^>]*data-id="${id}"[^>]*>`), (t) => t
  .replace(/data-open="\d"/, `data-open="${open ? 1 : 0}"`).replace(' is-closed', '').replace(/class="([^"]*)"/, (_, c: string) => `class="${c}${open ? '' : ' is-closed'}"`)
  .replace(/– (?:v provozu|mimo provoz)"/, open ? '– v provozu"' : '– mimo provoz"').replace(/– (?:otevřeno|zavřeno)"/, open ? '– otevřeno"' : '– zavřeno"'));
const IDS = [...PAGE.matchAll(/data-id="(\w+)"/g)].map((m) => m[1]!);

describe('mapa areálu', () => {
  const x = parsePage(PAGE, NOON);
  it('přečte stav všech sjezdovek a vleků, stejně jako je areál sám sčítá', () => {
    expect(states(x.pistes)).toEqual({ 1: false, 2: false, 3: true, 4: true, 6: false, 7: true, 8: true });
    expect(states(x.lifts)).toEqual({ A: false, B: true, C: false, VV: true, MV: true });
    const counts = [...PAGE.matchAll(/data-count="(\d+)"/g)].map((m) => Number(m[1]));
    expect(counts).toEqual([x.lifts, x.pistes].map((a) => a.filter((y) => y.open).length));
  });
  it('jména, délky a obtížnosti jsou tytéž jako v seznamu', () => {
    const bare = (a: { open: boolean | null }[]) => a.map(({ open: _o, ...y }) => y);
    expect(bare(x.pistes)).toEqual(bare(CATALOG.pistes)); expect(bare(x.lifts)).toEqual(bare(CATALOG.lifts));
    expect([...CATALOG.pistes, ...CATALOG.lifts].every((y) => y.open === null)).toBe(true);
  });
  it('provozní doba, sníh a čas aktualizace', () => {
    expect(x).toMatchObject({ hours: { from: '08:30', to: '16:00' }, snow: '50–70\u00a0cm', updated: { date: '2026-12-30', at: at('2026-12-30', 11.15) } });
    expect(parsePage(snow('40 cm'), NOON).snow).toBe('40\u00a0cm');
    for (const s of ['0 cm', '–', 'dostatek', '']) expect(parsePage(snow(s), NOON).snow, s).toBeNull();
    expect(parsePage(PAGE.replace('data-hours="8:30–16:00"', 'data-hours="dle počasí"'), NOON).hours).toBeNull();
  });
  it('atribut, třída a popisek musí souhlasit, neznámé slovo není „zavřeno“', () => {
    const c = (open: string, cls: string, label: string) => parseState({ 'data-open': open, class: cls, 'aria-label': `Vlek A – ${label}` });
    expect([c('1', 'pin pin-lift', 'v provozu'), c('1', 'pin', 'otevřeno'), c('0', 'pin is-closed', 'mimo provoz'), c('0', 'pin is-closed', 'zavřeno')]).toEqual([true, true, false, false]);
    expect([c('0', 'pin', 'v provozu'), c('1', 'pin is-closed', 'otevřeno'), c('0', 'pin is-closed', 'otevřeno'), c('2', 'pin', 'v provozu'), c('', 'pin is-closed', 'zavřeno'), c('0', 'pin is-closed', 'připravujeme'), parseState({})]).toEqual(Array(7).fill(null));
    expect(states(parsePage(PAGE.replace('Vlek A – mimo provoz', 'Vlek A – v přípravě'), NOON).lifts)).toEqual({ A: null, B: true, C: false, VV: true, MV: true });
  });
  it('všechno otevřené a všechno zavřené', () => {
    for (const open of [true, false]) { const y = parsePage(IDS.reduce((h, id) => flip(h, id, open), PAGE), NOON); expect(new Set([...y.pistes, ...y.lifts].map((z) => z.open)), `${open}`).toEqual(new Set([open])); }
  });
  it('zavřený areál má přednost před tečkami, které v mapě zůstaly', () => { const y = parsePage(shut, NOON); expect([...y.pistes, ...y.lifts].every((z) => z.open === false)).toBe(true); });
  it('novou sjezdovku přidá', () => {
    const y = parsePage(PAGE.replace('data-name="Sjezdovka Malý Václavák"', 'data-name="Sjezdovka Nová"').replace('<span>8</span>', '<span>5</span>'), NOON);
    expect(y.pistes.at(-1)).toMatchObject({ id: 'sjezdovka:5', code: '5', name: 'Sjezdovka Nová', difficulty: 'modra', open: true });
  });
  it('při změně stránky spadne', () => {
    expect(() => parsePage('<html>údržba</html>', NOON)).toThrow(/chybí stav areálu/);
    expect(() => parsePage(PAGE.replace('data-open="1"', 'data-open="možná"'), NOON)).toThrow(/neznámý stav areálu/);
    expect(() => parsePage(PAGE.replaceAll('pin pin-slope', 'bod'), NOON)).toThrow(/jen 0 sjezdovek a 5 vleků/);
    expect(() => parsePage(PAGE.replaceAll('data-open="', 'data-stav="').replace('data-stav="', 'data-open="'), NOON)).toThrow(/nerozumíme/);
    expect(() => parsePage(PAGE.replace('data-level="easy"', 'data-level="freeride"').replace('<span>1</span>', '<span>9</span>'), NOON)).toThrow(/neznámá sjezdovka „9“/);
  });
});

describe('čas aktualizace', () => {
  const day = (s: string, now = NOON) => parseUpdated(s, now);
  it('dnes, včera, předevčírem a před několika dny', () => {
    expect(day('Aktualizováno dnes 11:09')).toEqual({ date: '2026-12-30', at: at('2026-12-30', 11.15) });
    expect(day('Aktualizováno včera v 15:30')).toEqual({ date: '2026-12-29', at: at('2026-12-29', 15.5) });
    expect(day('Aktualizováno předevčírem 7:30')).toEqual({ date: '2026-12-28', at: at('2026-12-28', 7.5) });
    expect(day('Aktualizováno včera')).toEqual({ date: '2026-12-29', at: null });
    expect(day('Aktualizováno před 5 dny')).toEqual({ date: '2026-12-25', at: null });
  });
  it('datum číslem i slovem, s rokem i bez', () => {
    for (const s of ['28. 12. 2026 9:00', '28.12. v 9:00', '28. prosince 9:00', '28. prosince 2026, 9:00']) expect(day(`Aktualizováno ${s}`), s).toEqual({ date: '2026-12-28', at: at('2026-12-28', 9) });
    expect(day('Aktualizováno 31. 12.', at('2027-01-02', 9))).toEqual({ date: '2026-12-31', at: null });   // bez roku nejbližší minulý
  });
  it('„dnes“ s časem v budoucnosti je stránka z předchozího dne', () => expect(day('Aktualizováno dnes 11:09', at('2026-12-31', 0.1))).toEqual({ date: '2026-12-30', at: at('2026-12-30', 11.15) }));
  it('jiné znění znamená, že čas neznáme', () => {
    for (const s of ['', 'Aktualizováno', 'Aktualizováno ráno', 'Aktualizováno zítra 8:00', 'Aktualizováno dnes 25:00', 'Aktualizováno dnes 11:75', 'Aktualizováno 31. 2.', 'Aktualizováno 5. 13.', 'Aktualizováno 24. 12. 2027', 'Naposledy dnes 11:09']) expect(day(s), s).toBeNull();
  });
});

describe('zpráva', () => {
  const of = (s: string, now = NOON) => message(parsePage(say(s), now), now);
  it('dnešní stav ohlásí jen sníh, starší i den', () => {
    expect(of('Aktualizováno dnes 11:09')).toBe('Areál hlásí 50–70\u00a0cm sněhu.');
    expect(of('Aktualizováno včera 11:09')?.replaceAll('\u00a0', ' ')).toBe('Areál hlásí 50–70 cm sněhu. Stav sjezdovek areál naposledy upravil 29. 12. v 11:09.');
    expect(of('Aktualizováno včera')?.replaceAll('\u00a0', ' ')).toBe('Areál hlásí 50–70 cm sněhu. Stav sjezdovek areál naposledy upravil 29. 12.');
  });
});

describe('celé středisko', () => {
  const load = async (now: number, body: string | number = PAGE) => {
    vi.stubGlobal('fetch', vi.fn(async () => (typeof body === 'number' ? new Response('', { status: body }) : new Response(body))));
    const r = await praded.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status };
  };
  const all = (r: { resort: { pistes: { open: boolean | null }[]; lifts: { open: boolean | null }[] } }) => new Set([...r.resort.pistes, ...r.resort.lifts].map((x) => x.open));
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('poskládá stav z jediné stránky', async () => {
    const r = await load(NOON);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, plan: [], seasonEnd: null, message: 'Areál hlásí 50–70\u00a0cm sněhu.' });
    expect(states(r.resort.lifts)).toEqual({ A: false, B: true, C: false, VV: true, MV: true });
    expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: at('2026-12-30', 11.15) })]); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('v provozní době jede, po ní je dojeto, ne „nejezdí se“', async () => {
    const { status } = await load(NOON), op = operationAt(NOON, NOON, status);
    expect(op).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); expect(Object.keys(op.open).filter((k) => op.open[k])).toEqual(['sjezdovka:3', 'sjezdovka:4', 'sjezdovka:7', 'sjezdovka:8', 'vlek:b', 'vlek:vv', 'vlek:mv']);
    const t = at('2026-12-30', 19); expect(operationAt(t, t, status).phase).toBe('po'); expect(dayVerdict('2026-12-30', t, status, fixtureForecast(t)).title).toBe('Dnes už je dojeto');
  });
  it('zítřek jen odhaduje podle dneška a večer nehádá', async () => { const { status } = await load(NOON); expect(planFor(status, '2026-12-31')).toMatchObject({ guess: true, evening: [] }); });
  it('zavřený areál stojí', async () => { const { status, ...r } = await load(NOON, shut); expect(all(r)).toEqual(new Set([false])); expect(operationAt(NOON, NOON, status).phase).toBe('zavreno'); });
  it('stav starý nejvýš tři dny platí, ale řekne, z kdy je', async () => {
    const r = await load(NOON, say('Aktualizováno 27. 12. 9:00')); expect(all(r)).toEqual(new Set([true, false])); expect(r.sources[0]!.ok).toBe(true); expect(r.resort.message).toContain('naposledy upravil');
  });
  it('starší stav už neplatí', async () => {
    const r = await load(NOON, say('Aktualizováno 26. 12. 9:00')); expect(all(r)).toEqual(new Set([null])); expect(r.resort.message).toBeNull();
    expect(r.sources[0]).toMatchObject({ ok: false, error: 'resortpraded.cz neaktualizoval stav sjezdovek od 2026-12-26' });
  });
  it('bez srozumitelného času stav ukáže a čas neuvádí', async () => { const r = await load(NOON, say('Aktualizováno průběžně')); expect(all(r)).toEqual(new Set([true, false])); expect(r.sources[0]).toMatchObject({ ok: true, dataAt: null }); });
  it('když web neodpovídá nebo se změní, vrátí známý seznam bez stavu', async () => {
    for (const body of [503, '<html>údržba</html>']) {
      clearCache(); const r = await load(NOON, body);
      expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, message: null, pistes: CATALOG.pistes, lifts: CATALOG.lifts }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.any(String) });
    }
  });
});

describe('nastavení a mapa', () => {
  const n = JSON.parse(readFileSync('public/data/praded/sit.json', 'utf8')) as Network;
  it('sjezdovky a vleky na mapě odpovídají seznamu', () => {
    const pick = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => ({ id, code, name }));
    expect(pick(n.pistes)).toEqual(pick(CATALOG.pistes)); expect(pick(n.lifts)).toEqual(pick(CATALOG.lifts)); expect(n.pistes.map((p) => p.difficulty)).toEqual(CATALOG.pistes.map((p) => p.difficulty));
    expect(n.lamps).toEqual([]);   // večer se tu nelyžuje
  });
  it('stanice na mapě jsou mezi těmi, které čteme', () => { const ids = praded.stations.map((s) => s.id); for (const x of n.places) if (x.station) expect(ids).toContain(x.station); });
  it('kamera je jen odkaz a na mapě není', () => { expect(praded.cameras).toHaveLength(1); expect(praded.cameras[0]).toMatchObject({ allowed: false, snapshot: null }); expect(n.cameras).toEqual([]); });
  it('popis se vejde do vyhledávače', () => expect(nastaveni.description.length).toBeLessThanOrEqual(160));
});
