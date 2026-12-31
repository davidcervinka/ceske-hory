import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { headline } from '../../lib/og.ts';
import { CATALOG, DOBA, evidence, FACEBOOK, KRALICAK, kralicak, mentions, parseBoard, parseSeason, STAV, word } from '../../lib/strediska/kralicak.ts';
import { dayKey, pragueTime } from '../../src/logic/format.ts';
import { bestDays } from '../../src/logic/nejlepsi.ts';
import { blind, operationAt, stateAt } from '../../src/logic/state.ts';
import { dayVerdict, rateDay } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

const fx = (n: string) => readFileSync(new URL(`./fixtures/kralicak/${n}.html`, import.meta.url), 'utf8');
/** vzorky z 31. 12. 2026 v 11 hodin: nadpis říká sezona 2026/2027, seznam je ale z ledna 2026 */
const WEB = fx('stav'), HOURS = fx('doba');
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-31', NOON = at(DNES, 12);
const swap = (a: string, b: string, html = WEB) => { if (!html.includes(a)) throw new Error(`vzorek neobsahuje ${a}`); return html.replace(a, b); };
/** tatáž stránka s jiným datem v nadpisu seznamu */
const od = (kdy: string) => swap('OD SOBOTY 24. 1.', kdy);
/** minifikace: každá mezera uvnitř značky je zalomení řádku */
const lomeno = (html: string) => html.replace(/<[^>]+>/g, (t) => t.replace(/ /g, '\n'));
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const all = (r: Status['resort']) => [...r.pistes, ...r.lifts].map((x) => x.open);
const LEDEN = { 1: true, 2: true, 3: true, 4: true, 5: false, 6: false, 7: true, 8: false, 9: false };

describe('seznam sjezdovek', () => {
  it('přečte devět sjezdovek; úvodní věty „Info ze svahu“ do seznamu nepatří', () => {
    const b = parseBoard(WEB); expect(Object.fromEntries(b.open)).toEqual(LEDEN); expect([...b.open.keys()]).toEqual(CATALOG.pistes.map((x) => x.code));
    expect(parseBoard(lomeno(WEB))).toEqual(b); expect(parseBoard(WEB.replace(/\s+/g, ' '))).toEqual(b);
  });
  it('datum bere jen z bloku se seznamem, ne z prodeje skipasů („od 11. 11.“) ani z nadpisu sezony', () => {
    expect(WEB).toContain('od 11. 11.'); expect(WEB).toContain('2026/2027'); expect(parseBoard(WEB).dates).toEqual([{ weekday: 6, day: 24, month: 1, year: null }]);
  });
  it('slovo, které neznáme, není „zavřeno“', () => {
    expect(['v provozu', 'V PROVOZU - průjezdná jako propojení', 'v provozu- otevřeny oba pásy', 'v provozu v zúžené šířce', 'otevřena'].map(word)).toEqual([true, true, true, true, true]);
    expect(['mimo provoz', 'není v provozu', 'uzavřena', 'zavřeno'].map(word)).toEqual([false, false, false, false]);
    expect(['v provozu od pátku', 'v provozu jen o víkendu', 'připravujeme', 'částečně v provozu', 'zasněžujeme'].map(word)).toEqual([null, null, null, null, null]);
  });
  it('jiné jméno u známého čísla a rozpor dvou řádků je neznámý stav', () => {
    expect(parseBoard(swap('č. 6 - Dětská', 'č. 6 - Hynčická nová')).open.get('6')).toBeNull(); expect(parseBoard(swap('č. 6 - Dětská', 'č. 4 - Spojka')).open.get('4')).toBeNull();
    expect(parseBoard(swap('Magistrála </strong>- ', 'Magistrala </strong>– ')).open.get('3')).toBe(true);
  });
  it('cizí, zkrácenou nebo nesrozumitelnou stránku odmítne', () => {
    expect(() => parseBoard('<html>údržba</html>')).toThrow(/chybí nadpis AKTUÁLNĚ/); expect(() => parseBoard(WEB.slice(0, WEB.indexOf('č. 4 - Spojka')))).toThrow(/jen 3 sjezdovek/);
    expect(() => parseBoard(WEB.replace(/v provozu|mimo provoz/g, 'uvidíme'))).toThrow(/nerozumíme/);
  });
});

describe('kdy seznamu věříme', () => {
  const ev = (s: string, today = DNES) => evidence(mentions(s), today);
  it('den v týdnu prozradí minulou zimu', () => {
    expect(ev('OD SOBOTY 24. 1. VŠECHNY SJEZDOVKY V PROVOZU')).toEqual({ newest: null, old: '2026-01-24' }); expect(ev('od soboty 24. 1.', '2027-01-25')).toEqual({ newest: null, old: '2026-01-24' });
    expect(ev('Od neděle 24. 1. v provozu', '2027-01-25')).toEqual({ newest: '2027-01-24', old: null });
    // ani za rok nesmí ožít: v sobotu vychází 24. ledna znovu až v roce 2032
    expect(ev('od soboty 24. 1.', '2028-01-24')).toEqual({ newest: null, old: '2026-01-24' });
  });
  it('rok, holé datum, měsíc slovem i zkratka dne', () => {
    expect(ev('Aktualizace 29. 12. 2026').newest).toBe('2026-12-29'); expect(ev('stav k 30.12.').newest).toBe('2026-12-30'); expect(ev('Ve čtvrtek 31. prosince').newest).toBe(DNES); expect(ev('so 2. 1.', '2027-01-03').newest).toBe('2027-01-02');
    expect(ev('stav k 30. 12. 2025')).toEqual({ newest: null, old: '2025-12-30' });
    // příští zimu už by holé datum mohlo být zapomenuté z téhle
    expect(ev('stav k 3. 1.', '2028-01-04')).toEqual({ newest: null, old: null });
  });
  it('rozmezí, budoucnost, nesmyslný den a hodiny nic nedokazují', () => {
    for (const s of ['sezona 26.12.-15.3.2027', 'od 26. 12. do 15. 3.', 'od soboty 2. 1. bude v provozu', '31. 2.', 'denně 8.30 - 16.00', 'sjezdovka č. 5']) expect(ev(s).newest).toBeNull();
    expect(ev('od 29. 12., další zpráva 5. 1. 2027').newest).toBe('2026-12-29');
  });
});

describe('provozní doba', () => {
  it('zimní řádek, ne podzim ani léto', () => {
    const s = { from: '2026-12-26', to: '2027-03-15', hours: { from: '08:30', to: '16:00' } }; expect(parseSeason(HOURS)).toEqual(s); expect(parseSeason(lomeno(HOURS))).toEqual(s);
    expect(parseSeason(swap('8:30 - 16:00', '9.00 – 15:30', HOURS)).hours).toEqual({ from: '09:00', to: '15:30' }); expect(() => parseSeason('<html>údržba</html>')).toThrow(/chybí zimní sezona/); expect(() => parseSeason(swap('26.12.-15.3.2027', '26.12.-35.3.2027', HOURS))).toThrow(/nerozumíme/);
  });
});

describe('celé načtení', () => {
  beforeEach(() => clearCache()); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  async function load(now: number, x: { w?: string | number; h?: string | number } = {}) {
    clearCache(); vi.useFakeTimers({ now, toFake: ['Date'] });
    const pages: Record<string, string | number> = { [STAV]: x.w ?? WEB, [DOBA]: x.h ?? HOURS };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { const p = pages[url] ?? 404; return typeof p === 'number' ? new Response('', { status: p }) : new Response(p, { status: 200 }); }));
    const r = await kralicak.load(now), status: Status = { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources }; return { ...r, status, src: r.sources[0]! };
  }
  /** všechno, co appka o dni řekne */
  const said = (now: number, s: Status, f = fixtureForecast(now)) => { const v = dayVerdict(dayKey(now), now, s, f), o = headline(s, now, f); return [v.title, ...v.reasons, o.title, o.sub].join(' | '); };

  it('seznam z minulé zimy: nic není otevřené ani zavřené a je u toho proč', async () => {
    const r = await load(NOON); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2); expect(all(r.resort).every((x) => x === null)).toBe(true); expect(r.resort.pistes).toEqual(CATALOG.pistes); expect(r.resort.lifts).toEqual(CATALOG.lifts);
    expect(r.resort).toMatchObject({ plan: [], hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: null, seasonEnd: '2027-03-15', summed: true, message: 'Hlavní sezonu má areál podle svého webu od 26.\u00a012. do 15.\u00a03.' });
    expect(r.resort.unknown).toEqual({ why: 'Stav sjezdovek z\u00a0téhle zimy areál na webu nemá.', more: 'Seznam, který tam visí, je ještě z\u00a0ledna 2026. Než vyrazíte, zkuste', link: { name: 'Facebook areálu', url: FACEBOOK } });
    expect(r.src).toMatchObject({ id: 'areal', ok: false, dataAt: null, fetchedAt: NOON, error: 'seznam sjezdovek na webu je z\u00a024.\u00a01.\u00a02026' });
  });
  it('appka v neznámém stavu nikdy neřekne, že se nejezdí, ani ráno, ani po zavření', async () => {
    for (const [h, phase] of [[7, 'pred'], [12, 'den'], [15.5, 'den'], [18, 'po'], [23, 'po']] as const) {
      const now = at(DNES, h), { status } = await load(now), op = operationAt(now, now, status), text = said(now, status); expect(op).toMatchObject({ phase, running: false }); expect(Object.values(op.open).some((x) => x)).toBe(false);
      if (phase !== 'po') expect(Object.keys(op.open)).toEqual([]);   // na značkách „neznámo“, ne „zavřeno“
      expect(text).not.toMatch(/nejezdí|dojeto|mimo provoz|v provozu|jezdí se/i); expect(text).toContain('Stav sjezdovek z\u00a0téhle zimy areál na webu nemá');
      expect(said(now, status, null as never)).not.toMatch(/nejezdí|dojeto|mimo provoz|jezdí se/i);
    }
  });
  it('další dny hodnotí podle počasí a provoz netvrdí', async () => {
    const { status } = await load(NOON), f = fixtureForecast(NOON), day = '2027-01-02', op = operationAt(at(day, 11), NOON, status); expect(op).toMatchObject({ phase: 'den', running: false, open: {}, known: 'ne' });
    const v = rateDay(day, NOON, status, f); expect(v.level).not.toBe('zavreno'); expect(v.title).not.toMatch(/jezdí/); expect(v.reasons[0]).toBe('Plán provozu na tenhle den areál zatím nezveřejnil.'); expect(bestDays([DNES, '2027-01-01', day], NOON, status, f)).not.toBeNull();
    const po = dayVerdict(DNES, at(DNES, 18), (await load(at(DNES, 18))).status, fixtureForecast(at(DNES, 18))); expect(po.title).toBe('Dnes už je zavřeno'); expect(po.reasons[0]).toMatch(/^Zítra /);
    expect(blind(status, '2027-03-15')).toBe(true); expect(blind(status, '2027-03-16')).toBe(false);
  });
  it('jakmile areál připíše čerstvé datum, seznam se ukáže sám', async () => {
    for (const [kdy, now] of [['OD ČTVRTKA 31. 12.', NOON], ['OD SOBOTY 2. 1.', at('2027-01-05', 10)], ['STAV K 3. 1. 2027:', at('2027-01-10', 10)], ['3. 1.', at('2027-01-03', 10)]] as const) {
      const r = await load(now, { w: od(kdy) }); expect(states(r.resort.pistes)).toEqual(LEDEN); expect(r.resort.unknown).toBeUndefined(); expect(r.src).toMatchObject({ ok: true }); expect(r.src.error).toBeUndefined();
      // vleky seznam nezná; pásy na zavřených hřištích stojí
      expect(states(r.resort.lifts)).toEqual({ A: null, B: null, C: false, D: null, E: false }); expect(operationAt(now, now, r.status).phase).toBe('den');
      const v = dayVerdict(dayKey(now), now, r.status, fixtureForecast(now)); expect(v.reasons.join(' ')).toContain('Přes den v provozu 4 ze 6 sjezdovek, u vleků stav neznáme.'); expect(v.title).not.toMatch(/nejezdí/);
    }
    const r = await load(NOON, { w: lomeno(od('OD STŘEDY 30. 12.')) }); expect(states(r.resort.pistes)).toEqual(LEDEN); expect(r.resort.message).toBe('Poslední datum, které areál u\u00a0stavu sjezdovek uvádí, je 30.\u00a012.');
  });
  it('po sedmi dnech, bez data a s datem v budoucnu zase nevíme', async () => {
    const w = od('OD SOBOTY 2. 1.'); expect((await load(at('2027-01-09', 10), { w })).resort.unknown).toBeUndefined();
    const stary = await load(at('2027-01-10', 10), { w }); expect(all(stary.resort).every((x) => x === null)).toBe(true); expect(stary.resort.unknown!.why).toBe('Poslední zpráva areálu o\u00a0sjezdovkách je z\u00a02.\u00a01., dnes už nemusí platit.');
    const bez = await load(NOON, { w: od('AKTUÁLNĚ') }); expect(all(bez.resort).every((x) => x === null)).toBe(true); expect(bez.resort.unknown!.why).toBe('Z\u00a0kdy je stav sjezdovek na webu areálu, se nedá poznat.');
    expect(all((await load(NOON, { w })).resort).every((x) => x === null)).toBe(true);
  });
  it('mimo sezonu: před začátkem a v létě zavřeno, po hlavní sezoně nevíme', async () => {
    for (const d of ['2026-12-10', '2027-07-01']) { const r = await load(at(d, 12)); expect(all(r.resort).every((x) => x === false)).toBe(true); expect(r.resort.unknown).toBeUndefined(); expect(r.src.ok).toBe(true); }
    const r = await load(at('2027-03-20', 12)); expect(all(r.resort).every((x) => x === null)).toBe(true); expect(r.resort).toMatchObject({ seasonEnd: null, message: null }); expect(r.resort.unknown!.why).toBe('Hlavní sezona skončila 15.\u00a03., jestli se ještě jezdí, web areálu neříká.');
    // příští zimu, když provozní dobu nikdo nepřepíše
    const dalsi = await load(at('2027-12-28', 12)); expect(all(dalsi.resort).every((x) => x === null)).toBe(true); expect(dalsi.resort.unknown!.why).toContain('z\u00a0téhle zimy areál na webu nemá');
  });
  it('výpadek webu a nečitelná stránka: známý seznam bez stavu a jiný důvod', async () => {
    const a = await load(NOON, { w: 503, h: 503 }); expect(a.resort.pistes).toEqual(CATALOG.pistes); expect(a.resort).toMatchObject({ hoursDay: { from: '08:30', to: '16:00' }, seasonEnd: '2027-03-15' }); expect(a.resort.unknown!.why).toBe('Web areálu teď neodpovídá, stav sjezdovek neznáme.'); expect(a.src).toMatchObject({ ok: false, fetchedAt: null }); expect(a.src.error).toBeTruthy();
    expect(said(NOON, a.status)).not.toMatch(/nejezdí|dojeto/); const b = await load(NOON, { w: '<html>údržba</html>' }); expect(b.resort.unknown!.why).toBe('Stav sjezdovek na webu areálu teď neumíme přečíst.'); expect(b.src.error).toMatch(/chybí nadpis/);
  });
  it('bez značky unknown se u ostatních středisek nic nemění', async () => {
    const { status } = await load(NOON), jine: Status = { ...status, resort: { ...status.resort, unknown: undefined } }; expect(blind(jine, DNES)).toBe(false); expect(operationAt(NOON, NOON, jine).phase).toBe('zavreno'); expect(headline(jine, NOON, null)).toEqual({ title: 'Jak se dnes lyžuje', sub: 'Stav sjezdovek se teď nepodařilo načíst' });
    expect(stateAt(NOON, NOON, status, fixtureForecast(NOON)).scene).toMatchObject({ running: false, open: {} });
  });
});

describe('mapa, stanice a kamery', () => {
  const net = JSON.parse(readFileSync(new URL('../../public/data/kralicak/sit.json', import.meta.url), 'utf8')) as Network;
  it('na mapě je přesně to, co v seznamu; zbouraná Kaple nikde', () => {
    expect(net.pistes.map((x) => [x.id, x.name, x.difficulty])).toEqual(CATALOG.pistes.map((x) => [x.id, x.name, x.difficulty])); expect(net.lifts.map((x) => [x.id, x.name])).toEqual(CATALOG.lifts.map((x) => [x.id, x.name])); expect(JSON.stringify([net, CATALOG])).not.toMatch(/Kapl/);
    expect(CATALOG.pistes.reduce((a, x) => a + x.lengthM!, 0)).toBe(6233);   // areál píše „více než 6 km“
  });
  it('kamery jen odkazem na web areálu, holidayinfo nikde', () => {
    expect(kralicak.cameras.every((c) => c.snapshot === null && !c.allowed && c.fogAt === undefined && c.pageUrl === `${KRALICAK}/kamera.htm`)).toBe(true); for (const c of net.cameras) expect(kralicak.cameras.some((x) => x.id === c.id)).toBe(true);
    expect(JSON.stringify(kralicak)).not.toContain('holidayinfo'); expect(kralicak.stations.every((s) => s.id === 'snih')).toBe(true); expect(kralicak.orp).toBe('7111');
  });
});
