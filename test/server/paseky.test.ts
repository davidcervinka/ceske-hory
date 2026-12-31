import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { CATALOG, eveningDays, message, parseDepths, parseEvening, parseEveningPage, parsePage, parseState, paseky, STAV, ungroomed, VECER } from '../../lib/strediska/paseky.ts';
import { operationAt } from '../../src/logic/state.ts';
import type { Network, Status } from '../../src/shared/types.ts';
const fx = (n: string) => readFileSync(new URL(`./fixtures/paseky/${n}.html`, import.meta.url), 'utf8');
const S = fx('stav'), V = fx('vecer');
const at = (s: string) => Date.parse(`${s}:00+01:00`), T = at('2026-12-30T10:30'), DEN = { from: '08:00', to: '16:00' }, VEC = { from: '16:30', to: '20:30' };
const codes = (a: { code: string; open: boolean | null }[], open: boolean | null) => a.filter((x) => x.open === open).map((x) => x.code);
/** změní v textu první výskyt a pohlídá, že tam opravdu byl */
const swap = (from: string | RegExp, to: string, html = S) => { const out = html.replace(from, to); if (out === html) throw new Error(`„${from}“ ve vzorku není`); return out; };
/** totéž jen v řádku tabulky, ve kterém je dané jméno */
const row = (name: string, from: string | RegExp, to: string, html = S) => { let hit = false; const out = html.replace(/<tr>[\s\S]*?<\/tr>/g, (r) => { if (!r.includes(name)) return r; const n = r.replace(from, to); hit ||= n !== r; return n; }); if (!hit) throw new Error(`řádek ${name} se nezměnil`); return out; };
/** 31. 12. 2026 dopoledne: ve zprávě chybí řádek „Upraveno…“, tabulky mají čas 07:24 */
const S31 = swap(/<div id="aktualne"[\s\S]*?<h3>Mapa otevřených sjezdovek<\/h3>/, `${fx('aktualne-31-12')}<h3>Mapa otevřených sjezdovek</h3>`, swap('30. 12. 2026, 07:57', '31. 12. 2026, 07:24')), T31 = at('2026-12-31T11:30');
const NOC = 'Noční lyžování bude spuštěno od soboty 2. ledna 2027, probíhá vždy ve středu - pátek - sobotu od 16:30 do 20:30.';

describe('stránka areálu', () => {
  const x = parsePage(S, T);
  it('stav, barva, délka, kapacita, hodiny a čas aktualizace', () => {
    expect(codes(x.pistes, true)).toEqual(['3', '7', '10', '11']); expect(codes(x.pistes, false)).toEqual(['1', '2', '4', '5', '6', '8', '9']); expect(codes(x.lifts, true)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(x.pistes.find((p) => p.code === '3')).toEqual({ id: 'sjezdovka:3', code: '3', name: 'Víťova', difficulty: 'cervena', lengthM: 1250, lit: false, open: true, snowCm: null, snowType: null, area: 'Paseky' });
    expect(x.lifts[0]).toEqual({ id: 'vlek:a', code: 'A', name: 'LD Paseky', lengthM: 1150, perHour: 2200, seats: 4, open: true, area: 'Paseky' });
    expect(x).toMatchObject({ updatedAt: at('2026-12-30T07:57'), hours: DEN, snowCm: 65, off: false, notice: { at: at('2026-12-30T10:00') } });
  });
  it('počty lanovek a vleků sedí se záhlavím webu', () => { expect(S).toMatch(/alt="Lanovka"[^>]*>2\/2/); expect(S).toMatch(/alt="Vlek"[^>]*>4\/4/); expect(x.lifts.filter((l) => l.name.startsWith('LD'))).toHaveLength(2); expect(x.lifts).toHaveLength(6); });
  it('večer svítí jen Johanka s vlekem B', () => { expect([...x.pistes, ...x.lifts].filter((y) => y.lit).map((y) => y.id)).toEqual(['sjezdovka:10', 'vlek:b']); });
  it('vypnutou tabulku v poznámce šablony nečte', () => {
    expect(S).toMatch(/<!--[\s\S]*?Výška sněhu:<\/td>[\s\S]*?-->/);
    const y = parsePage(swap(/(<!--[\s\S]*?)65 cm([\s\S]*?-->)/, '$1999 cm$2'), T); expect(y.snowCm).toBe(65); expect(y.hours).toEqual(DEN);
  });
  it('obrázek, popisek a nápověda musí souhlasit, jinak nevíme', () => {
    const img = (f: string, a: string, t = a) => `<img src="https://x/images/vysvetlivky/${f}.png" alt="${a}" title="${t}" uk-tooltip />`;
    expect([img('provoz-vprovozu', 'v provozu'), img('provoz-vprovozu', 'otevřená'), img('provoz-mimoprovoz', 'zavřená'), img('provoz-mimoprovoz', 'mimo provoz')].map(parseState)).toEqual([true, true, false, false]);
    for (const c of [img('provoz-vprovozu', 'zavřená'), img('provoz-mimoprovoz', 'zavřená', 'otevřená'), img('provoz-pripravuje', 'připravuje se'), img('provoz-mimoprovoz', 'jen pro závod'), img('constructor', 'constructor'), '', 'v provozu']) expect(parseState(c)).toBeNull();
    const y = parsePage(row('Víťova', 'title="otevřená"', 'title="částečně"'), T); expect(codes(y.pistes, null)).toEqual(['3']); expect(codes(y.pistes, true)).toEqual(['7', '10', '11']);
  });
  it('při změně stránky spadne, nehlásí zavřeno', () => {
    expect(() => parsePage('<html>údržba</html>', T)).toThrow(/nemají čas aktualizace/); expect(() => parsePage(swap('Datum poslední aktualizace: 30. 12. 2026, 07:57', ''), T)).toThrow(/nemají čas aktualizace/);
    expect(() => parsePage(swap(/>\s*Sjezdovky\s*<\/h3>/, '>Tratě</h3>'), T)).toThrow(/chybí tabulka „Sjezdovky“/); expect(() => parsePage(row('Potůček', /<td>600<\/td>/, ''), T)).toThrow(/jiné sloupce/);
    expect(() => parsePage(S.replace(/provoz-(?:vprovozu|mimoprovoz)\.png/g, 'nove.png'), T)).toThrow(/nerozumíme/); expect(() => parsePage(row('Potůček', '2.&nbsp;', ''), T)).toThrow(/bez čísla/);
    expect(() => parsePage(S.replace(/<tr>(?:(?!<\/tr>)[\s\S])*sjezdovka-cervena[\s\S]*?<\/tr>/g, ''), T)).toThrow(/jen \d řádků/);
  });
  it('přečíslovaný vlek pozná podle jména, na mapě zůstane na svém místě', () => {
    const y = parsePage(row('Pepíček', '<td>D</td>', '<td>E</td>', row('u&nbsp;P4', '<td>E</td>', '<td>D</td>')), T); expect(y.lifts.find((l) => l.name.endsWith('Pepíček'))).toMatchObject({ id: 'vlek:d', code: 'E' }); expect(y.lifts.find((l) => l.name.endsWith('P4'))).toMatchObject({ id: 'vlek:e', code: 'D' });
  });
  it('záhlaví s vypnutým provozem a nadpis zprávy „mimo provoz“, ten jen s čerstvým datem', () => {
    expect(parsePage(swap('picto-switch-on', 'picto-switch-off'), T).off).toBe(true); const m = swap(/AREÁL DENNĚ V PROVOZU/, 'AREÁL MIMO PROVOZ'); expect(parsePage(m, T).off).toBe(true); expect(parsePage(swap('Upraveno 30.12. v 10:00', 'Upraveno 20.12. v 10:00', m), T).off).toBe(false);
  });
  it('hodiny bere z čerstvé zprávy, jinak z tabulky', () => {
    const m = swap(/8:00 - 16:00\*\*/, '9:00 - 15:00'); expect(parsePage(m, T).hours).toEqual({ from: '09:00', to: '15:00' }); expect(parsePage(swap('Upraveno 30.12. v 10:00', '', swap('** 1. 1. 2027 bude', 'O svátku bude', m)), T).hours).toEqual(DEN);
  });
});

describe('výška sněhu ze zprávy', () => {
  it('patří jen sjezdovkám, u kterých ji areál píše', () => { expect(parseDepths(parsePage(S, T).notice.lines)).toEqual(new Map([['sjezdovka:3', { cm: 80, tech: true }], ['sjezdovka:7', { cm: 85, tech: true }]])); });
  it('věta o dvou tratích nebo se dvěma výškami nic neurčí', () => { expect(parseDepths(['Víťova (3) a Turistická (7) mají 60 cm.', 'Na Zvonička (9) leží 40 cm, místy 20 cm.', 'Napadlo 10 cm.', 'Víťova (7) 50 cm']).size).toBe(0); });
});

describe('večerní lyžování', () => {
  const e = { hours: VEC, from: '2027-01-02', days: [2, 4, 5] };
  it('zpráva i stálá stránka říkají totéž', () => { expect(parseEvening(parsePage(S, T).notice.night, T)).toEqual(e); expect(parseEvening(parseEveningPage(V), T)).toEqual(e); expect(() => parseEveningPage('<main>nic</main>')).toThrow(/vypadá jinak/); });
  it('vypíše dny od prvního večera, na Nový rok žádný', () => { expect(eveningDays(e, T)).toEqual(['2027-01-02', '2027-01-06', '2027-01-08']); expect(eveningDays({ ...e, from: null }, T)).toEqual(['2026-12-30', '2027-01-01', '2027-01-02', '2027-01-06', '2027-01-08']); });
  it('co nepochopí celé, to neuhodne', () => {
    for (const s of [NOC.replace('od 16:30 do 20:30', 'večer'), NOC.replace('soboty', 'neděle'), NOC.replace('středu - pátek - sobotu', 'středu - sobotu'), `${NOC} Kromě 6. 1. 2027.`, NOC.replace('bude spuštěno', 'nebude spuštěno'), NOC.replace('vždy ve středu - pátek - sobotu', 'podle počasí'), 'Noční lyžování je dnes zrušeno.']) expect(parseEvening([s], T), s).toBeNull();
    expect(parseEvening([], T)).toBeUndefined(); expect(parseEvening(['Večerní lyžování každý den od 17:00 do 20:00.'], T)).toEqual({ hours: { from: '17:00', to: '20:00' }, from: null, days: [0, 1, 2, 3, 4, 5, 6] });
  });
});

describe('zpráva', () => {
  const x = parsePage(S, T), e = parseEvening(x.notice.night, T);
  it('večer vlastními slovy, pokyny areálu v uvozovkách, bez omluv a výčtu provozu', () => {
    const m = message(x, e, T)!; expect(m).toMatch(/^Večer se jezdí na Johance od 2\.\u00a01\. vždy ve středu, v\u00a0pátek a\u00a0v\u00a0sobotu od 16\.30 do 20\.30\. „Při parkování .*“$/); expect(m).toContain('nejezděte na P5.'); expect(m).toContain('lanovky A a C'); expect(m).not.toMatch(/omlouv|UPOZORN|Pepíček|cm|Upraveno/); expect(m.length).toBeLessThanOrEqual(310);
  });
  it('po startu večerů už datum nepíše', () => { expect(message(x, e, at('2027-01-02T09:00'))).toMatch(/^Večer se jezdí na Johance vždy ve středu/); });
  it('stará zpráva se necituje; pak platí souhrnná výška ze záhlaví', () => { const m = message(x, e, at('2027-01-04T09:00'))!; expect(m).not.toContain('„'); expect(m).toMatch(/Areál hlásí 65\u00a0cm sněhu\.$/); });
  it('nejasný večer ocituje', () => { expect(message({ ...x, notice: { ...x.notice, night: ['Noční lyžování je dnes zrušeno.'] } }, null, T)).toMatch(/^„Noční lyžování je dnes zrušeno\./); });
});

describe('zpráva bez řádku „Upraveno…“', () => {
  const x = parsePage(S31, T31), e = parseEvening(x.notice.night, T31), bez = (from: string | RegExp, to: string) => parsePage(swap(from, to, S31), T31).notice.at;
  it('když jmenuje den od včerejška do týdne dopředu, platí od času tabulek', () => {
    expect(S31).not.toContain('Upraveno'); expect(x).toMatchObject({ updatedAt: at('2026-12-31T07:24'), hours: DEN, notice: { at: at('2026-12-31T07:24') } });
    expect(parseDepths(x.notice.lines)).toEqual(new Map([['sjezdovka:3', { cm: 60, tech: true }], ['sjezdovka:7', { cm: 65, tech: true }]]));
  });
  it('bez takového dne, s cizím datem nebo s nečitelným „Upraveno“ zůstane bez data', () => {
    for (const d of ['V lednu', '29. 12. 2026', '8. 1. 2027', '1. 1. 2026']) expect(bez('1. 1. 2027 bude', `${d} bude`), d).toBeNull(); for (const d of ['30. 12. 2026', '31. 12.', '7. 1. 2027']) expect(bez('1. 1. 2027 bude', `${d} bude`), d).toBe(at('2026-12-31T07:24'));
    expect(bez('<ul>', '<p>Upraveno minulý týden</p><ul>')).toBeNull();   // první večer sezony („od soboty 2. ledna“) se nepočítá, ten na stránce visí týdny
    expect(message(parsePage(swap('1. 1. 2027 bude', 'V lednu bude', S31), T31), e, T31)).toMatch(/od 16\.30 do 20\.30\. Areál hlásí 65\u00a0cm sněhu\.$/);
  });
  it('nejdřív parkování a omezení, pak zítřek; testování lyží až nakonec', () => {
    const m = message(x, e, T31)!; expect(m).toBe('Večer se jezdí na Johance od 2.\u00a01. vždy ve středu, v\u00a0pátek a\u00a0v\u00a0sobotu od 16.30 do 20.30. „Při parkování se řiďte světelným značením na začátku P1 a také pokyny obsluhy parkoviště. Pokud nemáte 4x4 raději nejezděte na P5. 1. 1. 2027 bude skiareál v běžném denním provoz od 8:00 do 16:00.“'); expect(m.length).toBeLessThanOrEqual(300);
    // s opraveným rokem („2. - 3. 1. 2026“ je překlep) a bez věty o večeru se vejde víc, testování je pořád poslední
    const y = parsePage(swap('2. - 3. 1. 2026', '2. - 3. 1. 2027', swap(/<h3>UPOZORNĚNÍ[\s\S]*?<\/h3>/, '', S31)), T31), k = message({ ...y, notice: { ...y.notice, lines: y.notice.lines.filter((s) => !/Prdeck|oficiálně/.test(s)) } }, undefined, T31)!;
    expect(k).toMatch(/^„Pokud nemáte 4x4 .* P5\. 1\. 1\. 2027 bude .* Mezi horní stanicí .* lyžích\.“ Dětský vlek Pepíček a\u00a0dětský pás u\u00a0P4 už areál strojově neupravuje, je tam málo sněhu\.$/);
    expect(message({ ...y, notice: { ...y.notice, lines: ['2. - 3. 1. 2027 proběhne testování lyží HEAD!', 'Pokud nemáte 4x4 raději nejezděte na P5.'] } }, undefined, T31)).toMatch(/„Pokud nemáte 4x4 raději nejezděte na P5\. 2\. - 3\. 1\. 2027 proběhne testování lyží HEAD!“$/); expect(k.length).toBeLessThanOrEqual(300);
  });
  it('písmena vleků překládá podle zprávy, ne podle tabulky', () => {
    expect(ungroomed(x.notice.lines)).toBe('Dětský vlek Pepíček a\u00a0dětský pás u\u00a0P4 už areál strojově neupravuje, je tam málo sněhu.'); expect(ungroomed(['Vlek E není strojově upravován.'])).toBeNull(); expect(ungroomed(['Vlek E a F v provozu.'])).toBeNull();
  });
  it('po Novém roce prošlou větu necituje a uzavřenou sjezdovku neodtrhne od jména', () => {
    const t = at('2027-01-02T09:00'); expect(message(x, e, t)).not.toContain('1. 1. 2027 bude');
    const only = (re: RegExp) => message({ ...x, snowCm: null, notice: { ...x.notice, lines: x.notice.lines.filter((s) => re.test(s)) } }, undefined, t); expect(only(/Prdeck|oficiálně/)).toMatch(/^„Sjezdovka Prdecká magistrála \(1\) .* Sjezdovka je oficiálně pro lyžaře uzavřena, .*“$/); expect(only(/oficiálně/)).toBeNull();
  });
  it('do stavu se dostanou výšky sněhu a zpráva', async () => {
    clearCache(); vi.stubGlobal('fetch', async () => new Response(S31)); const r = await paseky.load(T31); vi.unstubAllGlobals(); clearCache();
    expect(r.resort.pistes.filter((p) => p.snowCm).map((p) => [p.code, p.snowCm])).toEqual([['3', 60], ['7', 65]]); expect(r.resort.message).toContain('nejezděte na P5.'); expect(r.resort.eveningDays).toEqual(['2027-01-02', '2027-01-06', '2027-01-08', '2027-01-09']);
  });
});

describe('načtení', () => {
  const asked: string[] = [];
  const serve = (over: { S?: string | number; V?: string | number } = {}) => vi.stubGlobal('fetch', async (u: string) => { asked.push(String(u)); const b = String(u).includes('vecerni') ? over.V ?? V : over.S ?? S; return typeof b === 'number' ? new Response('', { status: b }) : new Response(b); });
  const all = (r: Awaited<ReturnType<typeof paseky.load>>) => [...r.resort.pistes, ...r.resort.lifts];
  beforeEach(() => { clearCache(); asked.length = 0; });
  afterEach(() => vi.unstubAllGlobals());
  it('stačí jeden dotaz, o večerech píše už stránka se stavem', async () => {
    serve(); const r = await paseky.load(T); expect(asked).toEqual([STAV]); expect(all(r).filter((x) => x.open)).toHaveLength(10);
    expect(r.resort).toMatchObject({ hoursDay: DEN, hoursEvening: VEC, eveningDays: ['2027-01-02', '2027-01-06', '2027-01-08'], plan: [], seasonEnd: null, summed: true });
    expect(r.resort.pistes.filter((p) => p.snowCm).map((p) => [p.code, p.snowCm, p.snowType])).toEqual([['3', 80, 'technický sníh'], ['7', 85, 'technický sníh']]);
    expect(r.sources).toMatchObject([{ id: 'areal', url: STAV, ok: true, dataAt: at('2026-12-30T07:57') }]);
  });
  it('když zpráva o večerech mlčí, zeptá se stálé stránky; její výpadek stav nezkazí', async () => {
    const bez = swap(/<h3[^>]*>(?:(?!<\/h3>)[\s\S])*NOČNÍ LYŽOVÁNÍ[\s\S]*?<\/ul>/i, ''); serve({ S: bez }); let r = await paseky.load(T); expect(asked).toEqual([STAV, VECER]); expect(r.resort.eveningDays).toEqual(['2027-01-02', '2027-01-06', '2027-01-08']);
    clearCache(); serve({ S: bez, V: 500 }); r = await paseky.load(T); expect(r.resort.hoursEvening).toBeNull(); expect(r.resort.eveningDays).toBeUndefined(); expect(all(r).filter((x) => x.open)).toHaveLength(10); expect(r.sources[0]!.ok).toBe(true);
  });
  it('když web neodpovídá, vrátí seznam s neznámým stavem', async () => {
    serve({ S: 503, V: 503 }); const r = await paseky.load(T); expect(r.resort.pistes).toHaveLength(11); expect(r.resort.lifts).toHaveLength(6); expect(all(r).every((x) => x.open === null)).toBe(true);
    expect(r.resort).toMatchObject({ message: null, hoursDay: DEN, hoursEvening: null }); expect(r.sources[0]).toMatchObject({ ok: false, fetchedAt: null, dataAt: null, error: expect.stringContaining('503') });
  });
  it('tři dny stará tabulka už nic neříká', async () => {
    serve(); const r = await paseky.load(at('2027-01-02T09:00')); expect(all(r).every((x) => x.open === null && !('snowCm' in x && x.snowCm))).toBe(true); expect(r.resort.message).toBeNull(); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('od 2026-12-30') });
  });
  it('záhlaví „mimo provoz“ a otevřené tabulky si odporují: nevíme', async () => {
    serve({ S: swap('picto-switch-on', 'picto-switch-off') }); const r = await paseky.load(T); expect(all(r).every((x) => x.open === null)).toBe(true); expect(r.sources[0]).toMatchObject({ ok: false, error: expect.stringContaining('mimo provoz') });
  });
  it('kamery jsou jen odkazy na web areálu', () => { expect(paseky.cameras.every((c) => !c.allowed && c.snapshot === null && c.pageUrl === 'https://www.skipaseky.cz/cs/ski-areal/kamery')).toBe(true); });
});

describe('provoz podle hodin', () => {
  beforeEach(() => clearCache()); afterEach(() => vi.unstubAllGlobals());
  it('ve dne se jezdí, večer jen v ohlášené dny', async () => {
    const day = (d: string) => S.replace('30. 12. 2026, 07:57', d); vi.stubGlobal('fetch', async () => new Response(day('2. 1. 2027, 07:57')));
    const { resort } = await paseky.load(at('2027-01-02T09:00')), op = (t: string) => operationAt(at(t), at(t), { resort } as Status), open = (t: string) => { const o = op(t).open; return Object.keys(o).filter((k) => o[k]).sort(); };
    expect(op('2027-01-02T10:00')).toMatchObject({ phase: 'den', known: 'hlaseni', running: true }); expect(open('2027-01-02T10:00')).toHaveLength(10);
    expect(op('2027-01-02T17:30').phase).toBe('vecer'); expect(open('2027-01-02T17:30')).toEqual(['sjezdovka:10', 'vlek:b']); expect(op('2027-01-02T21:00').phase).toBe('po'); expect(op('2027-01-03T17:30').phase).not.toBe('vecer');
  });
});

describe('mapa', () => {
  const net = JSON.parse(readFileSync(new URL('../../public/data/paseky/sit.json', import.meta.url), 'utf8')) as Network;
  it('sedí se seznamem areálu a ten s tabulkami', () => {
    const by = <X extends { id: string }>(a: X[]) => a.slice().sort((x, y) => (x.id < y.id ? -1 : 1)), bare = <X extends { id: string }>(a: X[]) => a.map((y) => ({ ...y, open: null })), x = parsePage(S, T);
    expect(bare(x.pistes)).toEqual(CATALOG.pistes); expect(bare(x.lifts)).toEqual(CATALOG.lifts);
    expect(by(net.pistes).map((y) => [y.id, y.name, y.difficulty])).toEqual(by(CATALOG.pistes).map((y) => [y.id, y.name, y.difficulty])); expect(by(net.lifts).map((y) => [y.id, y.name])).toEqual(by(CATALOG.lifts).map((y) => [y.id, y.name]));
    const cams = new Set(paseky.cameras.map((c) => c.id)); expect(net.cameras.length).toBeGreaterThan(0); expect(net.cameras.every((c) => cams.has(c.id))).toBe(true);
  });
});
