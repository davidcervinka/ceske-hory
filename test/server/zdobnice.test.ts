import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, doubt, evenings, message, parseDays, parseHome, parseIcon, parseList, parseSpan, quote, said, zdobnice, type News } from '../../lib/strediska/zdobnice.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

/** Seznam sjezdovek a úvodní stránka z 31. 12. 2026 v 11:06, za provozu; oříznuté. Seznam byl do posledního znaku stejný jako den předtím ve 23:51. */
const fx = (n: string) => readFileSync(new URL(`./fixtures/zdobnice/${n}.html`, import.meta.url), 'utf8');
const STAV = fx('stav'), UVOD = fx('uvod'), LIST = parseList(STAV), HOME = parseHome(UVOD);
const states = (a: { code: string; open: boolean | null }[]) => Object.fromEntries(a.map((x) => [x.code, x.open]));
const at = (d: string, h: number) => pragueTime(d, h), DNES = '2026-12-31', NOON = at(DNES, 12);
const OPEN = { 1: true, 2: false, '2a': false, 3: false, 4: true, 5: true, 6: true }, LIFTS = { A: true, B: false, C: true, D: true, E: true, P: true };
/** obrázek v řádku, který začíná daným popisem */
const flip = (html: string, label: string, img: string) => { const out = html.replace(new RegExp(`(<strong>${label}[^<]*</strong></td><td><img src=\\.\\./images/)[\\w-]+(?=\\.png)`), `$1${img}`); if (out === html) throw new Error(label); return out; };
/** úvodní stránka s jedinou zprávou */
const say = (date: string, title: string, text: string): string => { const [y, m, d] = date.split('-').map(Number); return UVOD.replace(/<h3>[\s\S]*<\/h3>/, `<h3><table><tr> <td><strong><font color=#1E90FF>${title}</font></strong></td></tr><tr><td><strong>${d}. ${m}. ${y} 09:00:00</strong></td></tr><tr><td>${text}</td></tr></table></h3>`); };
const box = (dt: string, dd: string) => { const out = UVOD.replace(new RegExp(`(>${dt}</dt>\\s*<dd[^>]*>)[^<]*`), `$1${dd}`); if (out === UVOD) throw new Error(dt); return out; };
/** zmenšené HTML: místo každé mezery konec řádku, i uvnitř značek (31. 12. ráno na tom ztroskotala jiná stránka) */
const broken = (html: string) => html.replace(/ /g, '\n');

describe('seznam sjezdovek a vleků', () => {
  it('přečte sedm sjezdovek a šest vleků se stavem, délkou a číslem', () => {
    expect(states(LIST.pistes)).toEqual(OPEN); expect(states(LIST.lifts)).toEqual(LIFTS); expect(LIST.extra).toEqual([]);
    expect(LIST.pistes.map((q) => ({ ...q, open: null }))).toEqual(CATALOG.pistes); expect(LIST.lifts.map((q) => ({ ...q, open: null }))).toEqual(CATALOG.lifts);
    expect(LIST.night).toEqual({ open: true, days: [3, 5], hours: { from: '17:30', to: '20:30' } });
  });
  it('nezáleží na mezerách ani koncích řádků, ani uvnitř značek', () => { expect(parseList(broken(STAV))).toEqual(LIST); expect(parseList(STAV.replace(/\s+/g, ' '))).toEqual(LIST); expect(parseHome(broken(UVOD))).toEqual(HOME); });
  it('neznámý nebo chybějící obrázek není „zavřeno“', () => {
    expect(parseIcon('<img src=../images/otev1.png>')).toBe(true); expect(parseIcon('<img\nalt="x"\nsrc="/images/zav2.gif">')).toBe(false); for (const x of ['<img src=../images/castecne.png>', '<img src=../images/neotev1.png>', '<img src=../images/zavora.png>', '<img alt=otev1>', '', 'otev1.png']) expect(parseIcon(x), x).toBeNull();
    const y = parseList(flip(flip(STAV, 'Valčenka', 'priprava'), 'vlek Swoboda', 'porucha')); expect(states(y.pistes)).toEqual({ ...OPEN, 4: null }); expect(states(y.lifts)).toEqual({ ...LIFTS, C: null });
  });
  it('samé neznámé obrázky, prázdnou tabulku a jinou stránku odmítne', () => {
    expect(() => parseList(STAV.replace(/(?:otev|zav)1\.png/g, 'x.png'))).toThrow(/nerozumíme/); expect(() => parseList('<html>údržba</html>')).toThrow(/chybí sjezdovky/);
    expect(() => parseList(STAV.replace(/<h6[^>]*>Vleky<\/h6>/, ''))).toThrow(/chybí vleky/); expect(() => parseList(STAV.replace(/<tr>[\s\S]*?<\/tr>/g, ''))).toThrow(/jen 0 sjezdovek/);
  });
  it('přečíslované sjezdovky odmítne, změněnou délku převezme a řádek navíc jen ohlásí', () => {
    expect(() => parseList(STAV.replace('Loučky 200 m (3)', 'Parková 200 m (3)'))).toThrow(/přečísloval/); expect(parseList(STAV.replace('Valčenka 650 m', 'Valčenka 700 m')).pistes[4]).toMatchObject({ code: '4', lengthM: 700, difficulty: 'cervena' });
    const y = parseList(STAV.replace('<tr> <td><strong>Dětská 50 m', '<tr> <td><strong>Snowpark (7):&nbsp;</strong></td><td><img src=../images/otev1.png></td></tr>$&')); expect(states(y.pistes)).toEqual(OPEN); expect(y.extra).toEqual(['Snowpark']); expect(message(y, null, null, NOON)).toBe('V seznamu sjezdovek je i Snowpark, na mapě ale chybí.');
  });
  it('vlek, který v katalogu není, nedostane cizí id', () => { const y = parseList(STAV.replace('Dětský pojízdný pás:', 'vlek Nový (F):')); expect(y.lifts.at(-1)).toMatchObject({ code: 'F', name: 'Vlek Nový', id: 'vlek:vlek-novy', lit: false, open: true }); });
  it('bez části o večeru platí seznam dál', () => expect(parseList(STAV.replace(/<h6[^>]*>Večerní lyžování<\/h6>[\s\S]*/, ''))).toMatchObject({ pistes: LIST.pistes, night: { open: null, days: null, hours: null } }));
});

describe('hodiny a dny', () => {
  it('rozumí oběma zápisům areálu', () => { expect(parseDays('čt a so')).toEqual([3, 5]); expect(parseDays('út,st,čt,so')).toEqual([1, 2, 3, 5]); expect(parseDays('Pátek - neděle')).toEqual([4, 5, 6]); expect(parseDays('so-po')).toEqual([0, 5, 6]); expect(parseDays('každý čtvrtek a sobotu')).toEqual([3, 5]); expect(parseDays('denně')).toHaveLength(7); });
  it('čemu nerozumí, je null', () => { for (const s of ['', 'ne', 'dle počasí', 'čt a svátky', 'čt-so-ne']) expect(parseDays(s), s).toBeNull(); for (const s of ['', 'zavřeno', '9 - 16', '9:00 - 12:00, 13:00 - 16:00', '16:00 - 9:00']) expect(parseSpan(s), s).toBeNull(); expect(parseSpan('Po-Pá 9:00–16:00')).toEqual({ from: '09:00', to: '16:00' }); });
});

describe('úvodní stránka', () => {
  it('přečte provoz, sníh, večery a zprávy s datem', () => {
    expect(HOME).toMatchObject({ hours: { from: '09:00', to: '16:00' }, hoursNote: null, snow: '40–110', nightDays: [1, 2, 3, 5], nightHours: { from: '17:30', to: '20:30' } });
    expect(HOME.news.map((n) => [n.date, n.title])).toEqual([['2026-12-30', 'Dnes a zítra večerní lyžování'], ['2026-12-27', 'Od zítra večerní lyžování'], ['2026-12-25', 'Od soboty jede i Valčenka']]); expect(HOME.news[0]!.text).toMatch(/^Dnes ve středu.*v sobotu\.$/);
  });
  it('sníh bez čísla není nula a hodiny, kterým nerozumí, ocituje', () => {
    expect(parseHome(box('Sníh', ' cm ')).snow).toBeNull(); expect(parseHome(box('Sníh', '0 cm')).snow).toBeNull(); expect(parseHome(box('Sníh', '60 cm')).snow).toBe('60');
    const y = parseHome(box('Provozní doba', 'podle počasí')); expect(y).toMatchObject({ hours: null, hoursNote: 'podle počasí' }); expect(message(LIST, y, null, at('2027-01-20', 12))).toBe('Areál hlásí 40–110 cm sněhu. Provozní doba podle webu: podle počasí.');
  });
  it('bez provozní doby to není úvodní stránka', () => expect(() => parseHome('<html>údržba</html>')).toThrow(/chybí provozní doba/));
});

describe('večerní lyžování', () => {
  const [n30, n27, n25] = HOME.news as [News, News, News];
  it('zprávám rozumí po dnech', () => {
    expect(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map((d) => said(n30, d))).toEqual([true, true, false, true, undefined]);
    expect(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-31', '2027-01-01', '2027-01-02'].map((d) => said(n27, d))).toEqual([undefined, true, true, true, undefined, true]);
    expect(['2026-12-26', '2026-12-27', '2026-12-30', '2027-01-02'].map((d) => said(n25, d))).toEqual([true, undefined, true, true]);
  });
  it('zrušený večer, konec večerů a začátek řady', () => {
    const n = (text: string): News => ({ date: '2027-01-14', title: 'Zpráva', text });
    expect(said(n('Dnes večerní lyžování nebude.'), '2027-01-14')).toBe(false); expect(said(n('Dnes večerní lyžování nebude.'), '2027-01-16')).toBeUndefined();
    expect(said(n('Večerní lyžování ukončeno.'), '2027-02-20')).toBe(false); expect(said(n('Večerní lyžování ukončeno.'), '2027-01-13')).toBeUndefined();
    expect(said(n('Od 19. 1. pravidelně večerní lyžování každé úterý.'), '2027-01-19')).toBeUndefined(); expect(said(n('Lyžařská škola 16. 1. nebude.'), '2027-01-16')).toBeUndefined();
  });
  it('31. 12.: podle zprávy se jezdí dnes, na Nový rok ne, dál jen dny, na kterých se obě stránky shodnou', () => {
    const e = evenings(LIST.night, HOME, DNES); expect(e).toEqual({ hours: { from: '17:30', to: '20:30' }, days: [DNES, '2027-01-02', '2027-01-07', '2027-01-09'], torn: { home: ['2027-01-05', '2027-01-06'], list: [] } });
    expect(message(LIST, HOME, e, NOON)).toBe('Areál hlásí 40–110 cm sněhu. Na úvodní stránce má areál večerní lyžování i v úterý 5.\u00a01. a ve středu 6.\u00a01., v seznamu sjezdovek ne.');
    // večer v jiných hodinách nebo den, který osa neukazuje, ve zprávě zůstane; ostatní věty taky
    const say = (text: string) => quote({ ...HOME, news: [{ date: '2026-12-30', title: 'Zpráva', text }] }, NOON, e);
    expect(say('V sobotu 2. 1. jede večerní lyžování od 17:30 do 20:30.')).toBeNull(); expect(say('V sobotu 2. 1. jede večerní lyžování od 17:30 do 22:00.')).toMatch(/do 22:00/); expect(say('V sobotu 2. 1. večerní lyžování nebude.')).toMatch(/nebude/);
    expect(say('V neděli 3. 1. jede večerní lyžování. V sobotu 2. 1. jede večerní lyžování. Školička je otevřená.')).toBe('Zpráva z 30.\u00a012.: „V neděli 3. 1. jede večerní lyžování. Školička je otevřená.“');
  });
  it('středa 30. 12. jede, i když ji seznam sjezdovek nemá', () => expect(evenings(LIST.night, HOME, '2026-12-30').days).toContain('2026-12-30'));
  it('bez zprávy rozhoduje shoda obou stránek, i v hodinách', () => {
    const mute = { ...HOME, news: [] }; expect(evenings(LIST.night, mute, '2027-01-11').days).toEqual(['2027-01-14', '2027-01-16']); expect(evenings(LIST.night, { ...mute, nightHours: { from: '18:00', to: '21:00' } }, '2027-01-11').hours).toEqual({ from: '18:00', to: '20:30' });
    // bez úvodní stránky stačí seznam
    expect(evenings(LIST.night, null, '2027-01-11')).toEqual({ hours: { from: '17:30', to: '20:30' }, days: ['2027-01-14', '2027-01-16'], torn: { home: [], list: [] } });
  });
  it('vypnutý obrázek nebo nesrozumitelné dny večer neslibují', () => {
    const off = parseList(flip(STAV, 'večerní lyžování', 'zav1')).night; expect(off.open).toBe(false); expect(evenings(off, HOME, DNES).days).toEqual(['2027-01-02']); expect(evenings(off, { ...HOME, news: [] }, DNES)).toMatchObject({ hours: null, days: [] });
    expect(evenings({ ...LIST.night, days: null }, { ...HOME, news: [] }, DNES)).toMatchObject({ hours: null, days: [], torn: { home: [], list: [] } });
  });
});

describe('zpráva a věrohodnost', () => {
  it('prošlou zprávu necituje a z cizí budoucnosti ji nebere', () => { expect(quote(HOME, at('2027-01-10', 12))).toBeNull(); expect(quote(HOME, at('2026-12-29', 12))).toBeNull(); expect(quote(HOME, at('2027-01-02', 12))).toMatch(/^Zpráva z 30\.\u00a012\.: „.*2\. 1\. a potom vždy ve čtvrtek a v sobotu\.“$/); expect(quote(null, NOON)).toBeNull(); });
  it('věta bez data platí dva dny', () => { const y = parseHome(say('2027-01-11', 'Jede se', 'Jezdí oba velké vleky')); expect(quote(y, at('2027-01-13', 9))).toBe('Zpráva z 11.\u00a01.: „Jezdí oba velké vleky.“'); expect(quote(y, at('2027-01-14', 9))).toBeNull(); });
  it('konec sezony ve zprávě a otevřeno v létě znamenají zapomenutý seznam', () => {
    const why = (s: string, date: string) => doubt(LIST, parseHome(say('2027-03-15', 'Informace', s)), date);
    expect(doubt(LIST, HOME, DNES)).toBeNull(); expect(doubt(LIST, null, '2027-07-02')).toMatch(/mimo zimu/);
    for (const s of ['Děkujeme, ukončili jsme zimní sezónu.', 'Máme ukončenou zimní sezónu.', 'Lyžařská sezóna je ukončena.', 'Středisko je mimo provoz.', 'Areál je od 17. 3. zavřen kvůli oblevě.']) expect(why(s, '2027-03-18'), s).toMatch(/podle zprávy z 15\.\u00a03\. se nejezdí/);
  });
  it('ohlášený konec sezony platí až po svém dni a „dnes zavřeno“ jen ten den', () => {
    const why = (s: string, date: string) => doubt(LIST, parseHome(say('2027-03-15', 'Informace', s)), date) !== null;
    const end = 'Zimní sezóna bude ukončena 21. 3.'; expect(['2027-03-18', '2027-03-21', '2027-03-22'].map((d) => why(end, d))).toEqual([false, false, true]);
    const shut = 'Areál je dnes zavřen kvůli dešti.'; expect(['2027-03-15', '2027-03-16'].map((d) => why(shut, d))).toEqual([true, false]);
    for (const s of ['Ukončení sezóny zatím neplánujeme.', 'Areál je otevřen, vlek B je zavřen.']) expect(why(s, '2027-03-18'), s).toBe(false);
  });
  it('všechno zavřené je v pořádku i v létě', () => {
    const off = parseList(STAV.replaceAll('otev1', 'zav1')); expect(doubt(off, HOME, '2027-07-02')).toBeNull();
  });
});

describe('celé středisko', () => {
  const load = async (now: number, list: string | number = STAV, home: string | number = UVOD) => {
    vi.stubGlobal('fetch', vi.fn(async (u: string | URL) => { const x = String(u).includes('sjezdvlek') ? list : home; return typeof x === 'number' ? new Response('', { status: x }) : new Response(x); }));
    const r = await zdobnice.load(now); return { ...r, status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status };
  };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); clearCache(); });

  it('stačí mu dvě stránky a čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2); expect(states(r.resort.pistes)).toEqual(OPEN); expect(states(r.resort.lifts)).toEqual(LIFTS);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: { from: '17:30', to: '20:30' }, eveningDays: [DNES, '2027-01-02', '2027-01-07', '2027-01-09'], summed: true, plan: [], seasonEnd: null }); expect(r.sources).toEqual([expect.objectContaining({ id: 'areal', ok: true, dataAt: null })]);
  });
  it('přes den jede, co hlásí areál; večer jen Hlavní s vlekem A a jen ve dnech, kdy se večer jezdí', async () => {
    const { status } = await load(NOON), open = (d: string, h: number) => { const o = operationAt(at(d, h), NOON, status); return [o.phase, Object.keys(o.open).filter((k) => o.open[k]).sort()]; };
    expect(open(DNES, 12)).toEqual(['den', ['sjezdovka:1', 'sjezdovka:4', 'sjezdovka:5', 'sjezdovka:6', 'vlek:a', 'vlek:c', 'vlek:d', 'vlek:e', 'vlek:p']]); expect(open(DNES, 19)).toEqual(['vecer', ['sjezdovka:1', 'vlek:a']]);
    expect(open('2027-01-01', 19)[1]).toEqual([]); expect(open('2027-01-02', 19)).toEqual(['vecer', ['sjezdovka:1', 'vlek:a']]);
  });
  it('po zavírací době je dojeto, ne „nejezdí se“', async () => {
    // stav zůstává na webu zapnutý i v noci
    const now = at(DNES, 22), { status } = await load(now); expect(operationAt(now, now, status).phase).toBe('po'); expect(dayVerdict(DNES, now, status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto');
  });
  it('když seznam neodpovídá nebo mu nejde věřit, zůstane katalog bez stavu', async () => {
    for (const [list, home, why] of [[503, 503, /503/], ['<html></html>', UVOD, /chybí sjezdovky/], [STAV, say('2026-12-31', 'Informace', 'Areál je dnes zavřen.'), /se nejezdí/]] as const) {
      clearCache(); const r = await load(NOON, list, home); expect(r.resort.pistes).toEqual(CATALOG.pistes); expect(r.resort.lifts).toEqual(CATALOG.lifts); expect(r.resort.hoursEvening).toBeNull();
      expect(r.sources[0]).toMatchObject({ ok: false, dataAt: null, error: expect.stringMatching(why) });
    }
  });
  it('výpadek úvodní stránky stav nezruší, jen chybí sníh a zprávy', async () => { const r = await load(NOON, STAV, 500); expect(states(r.resort.pistes)).toEqual(OPEN); expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, message: null }); expect(r.sources[0]!.ok).toBe(true); });
  it('mapa a seznam mají stejná id, názvy i barvy', () => {
    const n = JSON.parse(readFileSync('public/data/zdobnice/sit.json', 'utf8')) as Network, short = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => [id, code, name]);
    expect(short(n.pistes)).toEqual(short(CATALOG.pistes)); expect(n.pistes.map((q) => q.difficulty)).toEqual(CATALOG.pistes.map((q) => q.difficulty)); expect(short(n.lifts)).toEqual(short(CATALOG.lifts));
    for (const c of n.cameras) expect(zdobnice.cameras.find((q) => q.id === c.id)?.name).toBe(c.name);
  });
});
