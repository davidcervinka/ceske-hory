import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, current, doubt, knezickyVrch, message, parsePage, parseState } from '../../lib/strediska/knezicky-vrch.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

/** stránka z 30. 12. 2026, táž mimo sezonu (srpen 2025) a s číslováním z ledna 2022, obě z webového archivu; oříznuté na stav */
const fx = (n: string) => readFileSync(new URL(`./fixtures/knezicky-vrch/${n}.html`, import.meta.url), 'utf8');
const WEB = fx('stav'), LETO = fx('leto'), STARA = fx('cisla-2022');
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-30', NOON = at(DNES, 12);
/** přepínač v řádku s daným číslem nebo písmenem */
const flip = (html: string, code: string, cls: string, word: string) => html.replace(new RegExp(`<span class="state [\\w-]*" title="[^"]*"></span></td><td class="text-center">${code}</td>`), `<span class="state ${cls}" title="${word}"></span></td><td class="text-center">${code}</td>`);
const areal = (html: string, cls: string, word: string) => html.replace(/(<strong>Areál<\/strong>)<span class="\w*">[^<]*<\/span>/, `$1<span class="${cls}">${word}</span>`);
const say = (html: string, s: string) => html.replace(/(<div class="infopanel-basic">)[\s\S]*?(<\/div>)/, `$1<p><strong>${s}</strong></p>$2`);
const OPEN = { 1: true, 2: false, 3: true, 4: false, 5: true, 6: true, 7: false, 8: true, 9: true }, LIFTS = { A: true, B: true, C: true, D: false, E: true, F: true, G: true };

describe('stránka se stavem', () => {
  const x = parsePage(WEB);
  it('přečte devět sjezdovek a sedm vleků', () => {
    expect(states(x.pistes)).toEqual(OPEN); expect(states(x.lifts)).toEqual(LIFTS);
    expect(x.pistes.map((q) => ({ ...q, open: null }))).toEqual(CATALOG.pistes); expect(x.lifts.map((q) => ({ ...q, open: null }))).toEqual(CATALOG.lifts);
  });
  it('přečte provoz, hodiny a sníh; prázdný nový sníh není nula', () => expect(x).toMatchObject({ runs: true, hours: { from: '08:30', to: '16:00' }, hoursNote: null, snowCm: 40, newCm: null }));
  it('barva a slovo musí souhlasit, neznámé slovo není „zavřeno“', () => {
    expect(parseState('state--on', 'Otevřena')).toBe(true); expect(parseState('state--off', 'Mimo provoz')).toBe(false); expect(parseState('green', 'V provozu')).toBe(true);
    for (const [c, w] of [['state--on', 'Zavřena'], ['state--off', 'V provozu'], ['state--on', 'Příprava'], ['state--warn', 'Otevřena'], ['red', ''], ['', '']] as const) expect(parseState(c, w), `${c} ${w}`).toBeNull();
    const y = parsePage(flip(flip(WEB, '5', 'state--part', 'Částečně'), 'C', 'state--off', 'V provozu')); expect(states(y.pistes)).toEqual({ ...OPEN, 5: null }); expect(states(y.lifts)).toEqual({ ...LIFTS, C: null });
  });
  it('„mimo provoz“ u celého areálu platí i pro zapnuté řádky, nejasný stav areálu nic nemění', () => {
    const off = parsePage(areal(WEB, 'red', 'Mimo provoz')); expect([...off.pistes, ...off.lifts].every((q) => q.open === false)).toBe(true);
    const what = parsePage(areal(WEB, 'orange', 'Omezený provoz')); expect(what.runs).toBeNull(); expect(states(what.pistes)).toEqual(OPEN);
  });
  it('mimo sezonu je všechno zavřené a výška sněhu chybí', () => { const y = parsePage(LETO); expect(y).toMatchObject({ runs: false, snowCm: null }); expect([...y.pistes, ...y.lifts].map((q) => q.open)).toEqual(Array(16).fill(false)); expect(message(y, at('2026-08-01', 12))).toBeNull(); expect(doubt(y, '2026-08-01')).toBeNull(); });
  it('prázdné tabulky, jiné sloupce nebo samé neznámé značky odmítne', () => {
    expect(() => parsePage('<html>údržba</html>')).toThrow(/chybí tabulka/); expect(() => parsePage(WEB.replace(/<tr><td[\s\S]*?<\/tr>/g, ''))).toThrow(/jen 0 řádků/);
    expect(() => parsePage(WEB.replaceAll('<td>Ano', '<td>x</td><td>Ano'))).toThrow(/jiné sloupce/); expect(() => parsePage(WEB.replace(/state--(on|off)/g, 'state--x'))).toThrow(/nerozumíme/);
    expect(() => parsePage(WEB.replace('text-center">9</td>', 'text-center">12</td>').replace(/(>12<\/td>[\s\S]*?title=")lehká/, '$1divoká'))).toThrow(/neznámá obtížnost/);
  });
  it('hodiny, kterým nerozumí, ocituje', () => { const y = parsePage(WEB.replace(' 8:30-16:00', ' So a Ne 9-15')); expect(y).toMatchObject({ hours: null, hoursNote: 'So a Ne 9-15' }); expect(message(y, NOON)).toContain('Provozní doba podle webu: So a Ne 9-15.'); });
});

describe('věrohodnost', () => {
  it('jiné číslování sjezdovek pozná, jednu opravenou délku nechá být', () => {
    expect(doubt(parsePage(WEB), DNES)).toBeNull(); expect(parsePage(STARA).pistes).toHaveLength(10); expect(doubt(parsePage(STARA), DNES)).toMatch(/přečísloval/);
    expect(doubt(parsePage(WEB.replace('350&thinsp;m', '260&thinsp;m')), DNES)).toBeNull(); expect(doubt(parsePage(WEB.replace('286&thinsp;m', '428&thinsp;m').replace(/1\s050&thinsp;m/, '50&thinsp;m')), DNES)).toMatch(/přeznačil/);
  });
  it('otevřeno v létě je zapomenutá stránka', () => { expect(doubt(parsePage(WEB), '2027-06-10')).toMatch(/mimo zimu/); expect(doubt(parsePage(WEB), '2027-04-02')).toBeNull(); });
});

describe('zpráva', () => {
  const m = (s: string, now = NOON) => message(parsePage(say(WEB, s)), now);
  it('prošlé oznámení nepřevezme', () => { expect(message(parsePage(WEB), NOON)).toBe('Areál hlásí 40\u00a0cm sněhu.'); expect(message(parsePage(WEB), at('2026-12-20', 12))).toBe('Areál hlásí 40\u00a0cm sněhu. Na webu stojí: „Pravidelný provoz zahájíme 26.12.2026, pohodový sváteční čas přejeme z Kněžického vrchu!“'); });
  it('konec provozu platí i po svém datu, loňský už ne', () => {
    const s = 'Lanovka Kněžický expres ukončuje provoz 1.3.2027, lanovka a poma Kebrlák bude v provozu do 8.3.'; for (const d of ['2027-02-25', '2027-03-05', '2027-03-20']) expect(current(s, at(d, 12)), d).toBe(true); expect(current(s, at('2027-12-05', 12))).toBe(false);
    expect(current('Od 17.2. bude areál uzavřen', at('2027-02-20', 9))).toBe(true); expect(current('Dnes jezdíme do 15 hodin', NOON)).toBe(true); expect(current('O víkendu 12.-13.12. bude v provozu lanovka', at('2026-12-13', 20))).toBe(true); expect(current('O víkendu 12.-13.12. bude v provozu lanovka', at('2026-12-14', 0.5))).toBe(false);
  });
  it('slevy vynechá, emoji a vykřičníky uklidí, nový sníh připíše', () => {
    expect(m('Lednová akce 10% sleva na skipasy zakoupené v našem eshopu!!')).toBe('Areál hlásí 40\u00a0cm sněhu.'); expect(m('Jezdí obě lanovky ❄️')).toBe('Areál hlásí 40\u00a0cm sněhu. Na webu stojí: „Jezdí obě lanovky.“');
    expect(message(parsePage(WEB.replace('<strong>  cm</strong>', '<strong> 10 cm</strong>')), NOON)).toBe('Areál hlásí 40\u00a0cm sněhu, z toho 10\u00a0cm nového.');
  });
});

describe('celé středisko', () => {
  const load = async (now: number, web: string | number = WEB) => {
    vi.stubGlobal('fetch', vi.fn(async () => (typeof web === 'number' ? new Response('', { status: web }) : new Response(web))));
    const r = await knezickyVrch.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status };
  };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('stačí mu jedna stránka a čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, summed: true, plan: [], seasonEnd: null }); expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]);
  });
  it('přes den jede, co hlásí areál, a po zavírací době je dojeto, ne „nejezdí se“', async () => {
    const { status } = await load(NOON); expect(operationAt(NOON, NOON, status)).toMatchObject({ phase: 'den', known: 'hlaseni', running: true, open: { 'vlek:c': true, 'sjezdovka:5': true } });
    // stav zůstává na webu zapnutý i v noci
    expect(operationAt(at(DNES, 20), at(DNES, 20), status).phase).toBe('po'); expect(dayVerdict(DNES, at(DNES, 20), status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto');
  });
  it('když web neodpovídá nebo mu nejde věřit, zůstane seznam bez stavu', async () => {
    for (const [web, why] of [[503, /503/], ['<html></html>', /chybí tabulka/], [STARA, /přečísloval/]] as const) {
      clearCache(); const r = await load(NOON, web); expect(r.resort.pistes).toEqual(CATALOG.pistes); expect(r.resort.lifts).toEqual(CATALOG.lifts); expect(r.resort.message).toBeNull();
      expect(r.sources[0]).toMatchObject({ ok: false, dataAt: null, error: expect.stringMatching(why) });
    }
  });
  it('mapa a seznam mají stejná id, názvy i barvy', () => {
    const n = JSON.parse(readFileSync('public/data/knezicky-vrch/sit.json', 'utf8')) as Network, short = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => [id, code, name]);
    expect(short(n.pistes)).toEqual(short(CATALOG.pistes)); expect(n.pistes.map((q) => q.difficulty)).toEqual(CATALOG.pistes.map((q) => q.difficulty)); expect(short(n.lifts)).toEqual(short(CATALOG.lifts));
    for (const c of n.cameras) expect(knezickyVrch.cameras.find((q) => q.id === c.id)?.name).toBe(c.name);
  });
});
