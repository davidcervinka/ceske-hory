import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Network, Status } from '../../src/shared/types.ts';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, doubt, eveningOff, moninec, notes, parseInfo, parseProvoz, parseRozpis, parseUvod, pistesFrom, readState } from '../../lib/strediska/moninec.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { operationAt } from '../../src/logic/state.ts';
import { dayVerdict } from '../../src/logic/verdict.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';

/** stránky z 31. 12. 2026 v 11 hodin, oříznuté: Provoz lanovky čerstvá a z mezipaměti webu (jiný zápis háčků a čárek), úvod s běžící zprávou, Důležité informace */
const fx = (n: string) => readFileSync(new URL(`./fixtures/moninec/${n}.html`, import.meta.url), 'utf8');
const PROVOZ = fx('provoz'), ULOZENA = fx('provoz-ulozena'), UVOD = fx('uvod'), INFO = fx('informace');
const DNES = '2026-12-31', at = (d: string, h: number) => pragueTime(d, h), NOON = at(DNES, 12), VETA = 'V provozu lanová dráha, horní kotva a hotelová poma.', VSE = { lanovka: true, kotva: true, poma: true };
/** jiná věta o provozu místo dnešní */
const say = (s: string, html = PROVOZ) => html.replace(/<p><strong>V provozu[\s\S]*?<\/p>/, `<p>${s}</p>`);
const marquee = (s: string) => UVOD.replace(/Lyžujeme každý den[^<]*/g, `${s} `);
const st = (s: string, today = DNES) => readState([s], today);

describe('stránka Provoz lanovky', () => {
  it('přečte větu, rozpis a sníh; z mezipaměti webu totéž', () => {
    const x = parseProvoz(PROVOZ); expect(x.lines.slice(0, 5)).toEqual([`${VETA} Hotelová poma v provozu pouze na denní lyžování 9 - 16 hodin.`, 'Hlavní sezona | od 25. 12. 2026 - 14. 3. 2027', 'Každý den:', 'Denní lyžování 9:00–16:00', 'Večerní lyžování 18:00–21:00']); expect(x.snowCm).toBe(65);
    expect(readState(x.lines, DNES)).toEqual(VSE); expect(parseProvoz(ULOZENA)).toEqual(x);
  });
  it('nevadí zalomení řádku uvnitř značky', () => { const zlom = (h: string) => h.replace(/<[^>]+>/g, (t) => t.replace(/ /g, '\n')); for (const h of [PROVOZ, ULOZENA]) expect(parseProvoz(zlom(h))).toEqual(parseProvoz(PROVOZ)); expect(parseUvod(zlom(UVOD))).toEqual(parseUvod(UVOD)); expect(parseInfo(zlom(INFO))).toEqual(parseInfo(INFO)); });
  it('popis lanovky „v provozu v zimě i v létě“ pod kamerami nečte', () => { expect(PROVOZ).toContain('je v provozu v zimě i v létě'); expect(readState(parseProvoz(say('Lanová dráha mimo provoz.')).lines, DNES)).toEqual({ lanovka: false }); });
  it('bez rámečku nebo bez kamer pod ním radši nic', () => { for (const h of ['<html>údržba</html>', PROVOZ.replace('id="webkamery"', ''), PROVOZ.replace(/<div\s+class="html-content js[\s\S]*?<\/div>/, '')]) expect(() => parseProvoz(h)).toThrow(/chybí rámeček/); });
  it('úvod: nápis u hodin a běžící zpráva', () => { expect(parseUvod(UVOD)).toEqual({ runs: true, snowCm: 65, lines: ['Lyžujeme každý den 9:00–16:00 a 18:00–21:00. Bobová dráha otevřena od 25. 12. denně 13:00–19:00.'] }); expect(parseUvod(UVOD.replace('v provozu', 'mimo provoz')).runs).toBe(false); expect(parseUvod(UVOD.replace('<p>v provozu</p>', '')).runs).toBeNull(); expect(() => parseUvod('<html></html>')).toThrow(/chybí provozní doba/); });
});

describe('věta o provozu', () => {
  it('jmenovaný vlek jede, o nejmenovaném nevíme', () => {
    expect(st(VETA)).toEqual(VSE); expect(st('V provozu lanová dráha a horní kotva.')).toEqual({ lanovka: true, kotva: true }); expect(st('Lanovka i kotva jedou.')).toEqual({ lanovka: true, kotva: true });
    expect(st('V provozu vlek horní kotva.')).toEqual({ kotva: true }); expect(st('V PROVOZU: LANOVÁ DRÁHA – HORNÍ KOTVA – HOTELOVÁ POMA')).toEqual(VSE);
  });
  it('„mimo provoz“ a „není v provozu“', () => {
    for (const s of ['Lanová dráha mimo provoz.', 'Lanová dráha není v provozu.', 'Dnes není lanová dráha v provozu.', 'Lanová dráha dnes není z důvodu silného větru v provozu.', 'Provoz lanové dráhy je z důvodu větru přerušen.', 'Na lanové dráze provoz přerušen.', 'Kvůli větru je lanová dráha mimo provoz, omlouváme se.', 'Lanová dráha stojí.', 'Lanová dráha mimo provoz (do 2. 1.).']) expect(st(s), s).toEqual({ lanovka: false });
    expect(st('V provozu lanová dráha a horní kotva, hotelová poma mimo provoz.')).toEqual({ ...VSE, poma: false }); expect(st('Hotelová poma není v provozu. V provozu lanová dráha a horní kotva.')).toEqual({ ...VSE, poma: false }); expect(st('V provozu není hotelová poma.')).toEqual({ poma: false });
    expect(st('V provozu hotelová poma, lanová dráha a horní kotva stojí.')).toEqual({ lanovka: false, kotva: false, poma: true });
  });
  it('„pouze“ u vleku vylučuje ostatní, „pouze na denní lyžování“ ne', () => {
    expect(st('V provozu pouze horní kotva.')).toEqual({ lanovka: false, kotva: true, poma: false }); expect(st('V provozu je jen lanová dráha.')).toEqual({ lanovka: true, kotva: false, poma: false }); expect(st('Pouze lanová dráha v provozu.')).toEqual({ lanovka: true, kotva: false, poma: false });
    expect(st('Z důvodu poruchy lanové dráhy v provozu pouze horní kotva.')).toEqual({ lanovka: false, kotva: true, poma: false }); expect(st('Hotelová poma v provozu pouze na denní lyžování 9 - 16 hodin.')).toEqual({ poma: true });
  });
  it('celý areál a výjimky', () => {
    for (const s of ['Areál mimo provoz.', 'Dnes je areál uzavřen.', 'Z důvodu oblevy je celý areál mimo provoz.', 'Dnes mimo provoz.', 'Provoz přerušen z důvodu silného větru.', 'Areál dnes zavřen, zítra jedeme.', 'Dnes nelyžujeme.']) expect(st(s), s).toEqual({ lanovka: false, kotva: false, poma: false });
    expect(st('Vše v provozu bez omezení.')).toEqual(VSE); expect(st('V provozu všechny vleky, kromě hotelové pomy.')).toEqual({ kotva: true, poma: false }); expect(st('V provozu lanová dráha, ostatní vleky mimo provoz.')).toEqual({ lanovka: true, kotva: false, poma: false }); expect(st('V provozu lanová dráha bez hotelové pomy.')).toEqual({ lanovka: true, poma: false });
  });
  it('jiný den, zítřek, víkend a večer o dnešku nic neříkají', () => {
    for (const s of ['Lanová dráha mimo provoz 30. 12.', 'Lanová dráha mimo provoz, a to do 30. 12.', 'Horní kotva v provozu od 2. 1.', 'Od 2. 1. bude v provozu i horní kotva.', 'Horní kotva zítra mimo provoz.', 'Stav k 30. 12.: v provozu lanová dráha', 'V sobotu 2. 1. v provozu lanová dráha, horní kotva.', 'Večer jezdí pouze lanová dráha.', 'Večerní lyžování dnes nebude.']) expect(st(s), s).toEqual({});
    expect(st('Lanová dráha 31. 12. mimo provoz.')).toEqual({ lanovka: false }); expect(st('Dnes ve čtvrtek 31. 12. v provozu lanová dráha.')).toEqual({ lanovka: true }); expect(st('Horní kotva mimo provoz do 2. 1.')).toEqual({ kotva: false }); expect(st('Horní kotva mimo provoz do 2. 1.', '2027-01-03')).toEqual({});
    expect(st('V provozu lanová dráha, horní kotva a od 2. 1. hotelová poma.')).toEqual({ lanovka: true }); expect(st('V provozu lanová dráha, hotelová poma jen o víkendu.')).toEqual({ lanovka: true });
  });
  it('slovo, kterému nerozumí, a dvojsmysl znamenají „nevíme“', () => {
    expect(st('Lanová dráha jezdí podle větru.')).toEqual({ lanovka: null }); expect(st('V provozu lanová dráha, pouze v horní části.')).toEqual({ lanovka: null }); expect(st('V provozu lanová dráha a horní kotva mimo provoz.')).toEqual({ lanovka: null, kotva: null });
    expect(readState([VETA, 'Lanová dráha mimo provoz.'], DNES)).toEqual({ ...VSE, lanovka: null }); expect(st('Lanová dráha v omezeném provozu.')).toEqual({});
  });
  it('restaurace, pokladna a bobová dráha nejsou vlek', () => { for (const s of ['Restaurace u lanové dráhy otevřena do 22:00.', 'Pokladna lanové dráhy otevřena od 8:00.', 'Bobová dráha mimo provoz.', 'Eskalátor mimo provoz.']) expect(st(s), s).toEqual({}); expect(readState(parseInfo(INFO), DNES)).toEqual(VSE); expect(readState(parseUvod(UVOD).lines, DNES)).toEqual({}); });
  it('letní text téhož webu lanovku zavře', () => expect(st('Lanová dráha mimo provoz. Děkujeme za letní sezonu, těšíme se na vás opět v zimní sezoně 2026/27 - startujeme už 15. 11. 2026 !')).toEqual({ lanovka: false }));
});

describe('sjezdovky z vleků', () => {
  const p = (s: Parameters<typeof pistesFrom>[0], main = true, d?: ReturnType<typeof doubt>) => Object.values(pistesFrom(s, main, d));
  it('jede, k čemu vede jedoucí vlek; zavřená je, až když nejede žádný', () => {
    expect(p(VSE)).toEqual([true, true, true]); expect(p({ lanovka: false, kotva: true, poma: false })).toEqual([null, true, false]); expect(p({ lanovka: true })).toEqual([true, null, null]); expect(p({ lanovka: false, kotva: false })).toEqual([false, false, null]); expect(p({ lanovka: false })).toEqual([null, null, null]);
  });
  it('před hlavní sezonou o celé Velké neví', () => expect(p(VSE, false)).toEqual([null, true, true]));
  it('zpráva o sjezdovce má přednost před vlekem', () => {
    expect(doubt(['Lyžuje se pouze na horní polovině sjezdovky.'], DNES)).toEqual({ main: true, hotel: false }); expect(doubt(['Hotelová sjezdovka uzavřena.'], DNES)).toEqual({ main: false, hotel: true }); expect(doubt(['Hlavní sjezdovka 5. 1. uzavřena.'], DNES)).toEqual({ main: false, hotel: false });
    expect(doubt([...parseProvoz(PROVOZ).lines, ...parseUvod(UVOD).lines, ...parseInfo(INFO)], DNES)).toEqual({ main: false, hotel: false }); expect(p(VSE, true, { main: true, hotel: true })).toEqual([null, null, null]);
  });
});

describe('rozpis', () => {
  const l = parseProvoz(PROVOZ).lines;
  it('hlavní sezona: každý den i večer', () => {
    expect(parseRozpis(l, DNES)).toMatchObject({ main: true, to: '2027-03-14', over: false, day: { hours: { from: '09:00', to: '16:00' } }, evening: { hours: { from: '18:00', to: '21:00' } } }); expect(parseRozpis(l, '2026-12-20')).toMatchObject({ main: false, over: false }); expect(parseRozpis(l, '2027-03-15')).toMatchObject({ main: false, over: true });
  });
  it('sezona s vybranými dny vedle hlavní', () => {
    const two = ['Zahájení sezony | od 15. 11. 2026 - 24. 12. 2026', 'Úterý–sobota:', 'Denní lyžování 9:00–16:00', 'Večerní lyžování 18:00–21:00', ...l.slice(1)], a = parseRozpis(two, '2026-12-01'); expect(a).toMatchObject({ main: false, to: '2026-12-24' }); expect([...a.day!.days!].sort()).toEqual([2, 3, 4, 5, 6]); expect(parseRozpis(two, DNES).main).toBe(true);
    expect(parseRozpis(['Denní lyžování 9:00–15:30', 'Večerní lyžování pátek a sobota 17.00–20.00'], DNES)).toMatchObject({ to: null, day: { hours: { from: '09:00', to: '15:30' }, days: null }, evening: { hours: { from: '17:00', to: '20:00' }, days: new Set([5, 6]) } });
  });
});

describe('výjimky a zpráva', () => {
  const off = (s: string) => eveningOff([s], DNES), H = [{ from: '09:00', to: '16:00' }, { from: '18:00', to: '21:00' }];
  it('zrušené večerní lyžování', () => {
    expect(off('Dne 5. 1. 2027 se z důvodu závodů večerní lyžování nekoná.')).toEqual({ days: ['2027-01-05'], undated: false }); expect(off('Dnes večerní lyžování nebude.')).toEqual({ days: [DNES], undated: false }); expect(off('Od 5. 1. do 7. 1. není večerní lyžování.')).toEqual({ days: ['2027-01-05', '2027-01-06', '2027-01-07'], undated: false });
    expect(off('Večer se nelyžuje.')).toEqual({ days: [], undated: true }); expect(off('Večerní lyžování 24. 12. není.')).toEqual({ days: [], undated: false }); expect(off('Restaurace je večer zavřena.')).toEqual({ days: [], undated: false }); expect(eveningOff([...parseProvoz(PROVOZ).lines, ...parseUvod(UVOD).lines, ...parseInfo(INFO)], DNES)).toEqual({ days: [], undated: false });
  });
  it('do zprávy jde jen to, co neříká seznam a hodiny', () => {
    expect(notes([...parseProvoz(PROVOZ).lines, ...parseUvod(UVOD).lines, ...parseInfo(INFO)], DNES, H)).toEqual(['Hotelová poma v provozu pouze na denní lyžování 9 - 16 hodin.']);
    expect(notes(['V provozu lanová dráha, pouze v horní části.', 'Závody 28. 12.: lanová dráha mimo provoz.', 'Lyžujeme každý den 9:00–16:00.', 'Hlavní sjezdovka 5. 1. od 14 hodin uzavřena.'], DNES, H)).toEqual(['V provozu lanová dráha, pouze v horní části.', 'Lyžujeme každý den 9:00–16:00.', 'Hlavní sjezdovka 5. 1. od 14 hodin uzavřena.']);
  });
});

describe('celé středisko', () => {
  type Web = { provoz?: string | number; uvod?: string | number; info?: string | number; saved?: number };
  const load = async (now: number, w: Web = {}) => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    const answer = (x: string | number, headers = {}) => (typeof x === 'number' ? new Response('', { status: x }) : new Response(x, { headers }));
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('provoz-lanovky') ? answer(w.provoz ?? PROVOZ, w.saved ? { 'laravel-responsecache': new Date(w.saved).toUTCString() } : {}) : u.includes('dulezite') ? answer(w.info ?? INFO) : answer(w.uvod ?? UVOD))));
    const r = await moninec.load(now), open = (a: { open: boolean | null }[]) => a.map((x) => x.open); return { ...r, p: open(r.resort.pistes), l: open(r.resort.lifts), status: { generatedAt: now, resort: r.resort, serlich: null, stations: [], sources: r.sources } as Status };
  };
  beforeEach(clearCache); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); clearCache(); });

  it('dnešek: všechno jede, večer jen osvětlené, čas změny si nevymýšlí', async () => {
    const r = await load(NOON); expect(r.p).toEqual([true, true, true]); expect(r.l).toEqual([true, true, true]); expect(vi.mocked(fetch)).toHaveBeenCalledTimes(3);
    expect(r.resort).toMatchObject({ hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, plan: [], seasonEnd: '2027-03-14', summed: true, message: '„Hotelová poma v provozu pouze na denní lyžování 9 - 16 hodin.“ Areál hlásí 65\u00a0cm sněhu.' }); expect(r.resort).not.toHaveProperty('eveningOff'); expect(r.resort).not.toHaveProperty('eveningDays');
    expect(r.sources).toEqual([{ id: 'areal', name: 'Nahoru Resort Monínec', url: 'https://moninec.nhr.cz/cs/provoz-lanovky-zima', ok: true, fetchedAt: NOON, dataAt: null }]);
    expect(operationAt(NOON, NOON, r.status)).toMatchObject({ phase: 'den', running: true, open: { 'vlek:poma': true, 'sjezdovka:velka': true } });
    const night = operationAt(at(DNES, 19), at(DNES, 19), r.status); expect(night).toMatchObject({ phase: 'vecer', open: { 'vlek:lanovka': true, 'vlek:kotva': true, 'sjezdovka:velka': true } }); for (const id of ['vlek:poma', 'sjezdovka:hotelova']) expect(night.open[id], id).not.toBe(true);
  });
  it('mezi denním a večerním provozem je pauza a po deváté dojeto, ne „nejezdí se“', async () => { const { status } = await load(at(DNES, 16.9)); expect(operationAt(at(DNES, 17), at(DNES, 17), status).phase).toBe('pauza'); expect(operationAt(at(DNES, 21.5), at(DNES, 21.5), status).phase).toBe('po'); expect(dayVerdict(DNES, at(DNES, 21.5), status, fixtureForecast(NOON)).title).toBe('Dnes už je dojeto'); });
  it('zrušený večer z běžící zprávy', async () => { const r = await load(NOON, { uvod: marquee('Dnes z důvodu závodů večerní lyžování nebude.') }); expect(r.resort.eveningOff).toEqual([DNES]); expect(r.l).toEqual([true, true, true]); expect(r.resort.message).toContain('„Dnes z důvodu závodů večerní lyžování nebude.“'); expect(operationAt(at(DNES, 19), at(DNES, 19), r.status).phase).toBe('po'); clearCache(); expect((await load(NOON, { uvod: marquee('Večerní lyžování není.') })).resort.hoursEvening).toBeNull(); });
  it('odstávka v běžící zprávě a věta o provozu si odporují: nevíme', async () => { const r = await load(NOON, { uvod: marquee('Lanová dráha je z důvodu silného větru mimo provoz.') }); expect(r.l).toEqual([null, true, true]); expect(r.p).toEqual([null, true, true]); expect(r.resort.message).toContain('silného větru'); });
  it('věta, které nerozumí, se ocituje a stav zůstane neznámý', async () => { const r = await load(NOON, { provoz: say('Jezdíme podle počasí, sledujte vleky na místě. Lyžujeme od 10 hodin.') }); expect(r.l).toEqual([null, null, null]); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringMatching(/nerozumíme/) }); expect(r.resort.message).toContain('Lyžujeme od 10 hodin'); });
  it('nápis „mimo provoz“ na úvodu platí jen v provozní době', async () => { const uvod = UVOD.replace('v provozu', 'mimo provoz'); const d = await load(NOON, { uvod }); expect(d.l).toEqual([null, null, null]); expect(d.sources[0]!.error).toMatch(/hlásí areál mimo provoz/); clearCache(); const n = await load(at(DNES, 21.5), { uvod }); expect(n.l).toEqual([true, true, true]); expect(n.sources[0]!.ok).toBe(true); });
  it('kopii stránky z jiného dne nevěří, dnešní ano', async () => { const r = await load(NOON, { provoz: ULOZENA, saved: at('2026-12-30', 10) }); expect(r.l).toEqual([null, null, null]); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringMatching(/uloženou 2026-12-30/) }); clearCache(); expect((await load(NOON, { provoz: ULOZENA, saved: at(DNES, 11.2) })).l).toEqual([true, true, true]); });
  it('po skončení vypsané sezony zapomenuté „v provozu“ nepřevezme, „mimo provoz“ ano', async () => { const d = at('2027-03-20', 12), r = await load(d); expect(r.l).toEqual([null, null, null]); expect(r.sources[0]!.error).toMatch(/končí 2027-03-14/); clearCache(); expect((await load(d, { provoz: say('Areál mimo provoz.'), info: 503 })).l).toEqual([false, false, false]); });
  it('den, kdy se podle rozpisu přes den nejezdí', async () => {
    const provoz = PROVOZ.replace('Každý den:', 'Úterý–sobota:'), sun = at('2027-01-03', 12), r = await load(sun, { provoz }); expect(r.l).toEqual([false, false, false]); expect(r.resort.message).toContain('jen v tyto dny: úterý, středa, čtvrtek, pátek, sobota.'); expect(r.resort.eveningDays).toEqual(['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']);
  });
  it('když web neodpovídá, zůstane seznam bez stavu; bez úvodu a informací se obejde', async () => {
    const down = await load(NOON, { provoz: 503, uvod: 503, info: 503 }); expect(down.resort.pistes).toEqual(CATALOG.pistes); expect(down.resort.lifts).toEqual(CATALOG.lifts); expect(down.resort).toMatchObject({ message: null, hoursDay: { from: '09:00', to: '16:00' }, hoursEvening: null }); expect(down.sources[0]).toMatchObject({ ok: false, dataAt: null, error: expect.stringMatching(/503/) });
    clearCache(); const r = await load(NOON, { uvod: 503, info: '<html></html>' }); expect(r.l).toEqual([true, true, true]); expect(r.sources[0]!.ok).toBe(true); expect(r.resort.message).toContain('65\u00a0cm');
  });
  it('mapa a seznam mají stejná id, názvy i barvy', () => {
    const n = JSON.parse(readFileSync('public/data/moninec/sit.json', 'utf8')) as Network, short = (a: { id: string; code: string; name: string }[]) => a.map(({ id, code, name }) => [id, code, name]);
    expect(short(n.pistes)).toEqual(short(CATALOG.pistes)); expect(n.pistes.map((q) => q.difficulty)).toEqual(CATALOG.pistes.map((q) => q.difficulty)); expect(short(n.lifts)).toEqual(short(CATALOG.lifts)); for (const c of n.cameras) expect(moninec.cameras.find((q) => q.id === c.id)?.name).toBe(c.name);
  });
});
