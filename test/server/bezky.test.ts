import { describe, expect, it } from 'vitest';
import { areaOf, parseNews, parseSections, parseStream, place, parseTrackers } from '../../lib/bezky.ts';
import { parsePosts } from '../../lib/facebook.ts';
import { deska } from '../../lib/geo.ts';
import { STREDISKA } from '../../src/strediska/index.ts';

const now = Date.parse('2026-12-27T13:00:00Z'), D = deska(STREDISKA.destne), { toLocal } = D;
const bod = (lat: number, lon: number, t?: string) => ({ edges: { bod: { lat, lon, posledni_prujezd: t } } });
const usek = (id: number, nazev: string, body: ReturnType<typeof bod>[], extra = {}) => ({ id, nazev, ...extra, edges: { clenove: body.map((b, i) => ({ poradi: i, ...b })) } });

describe('souřadnice', () => {
  it('střed desky je počátek a osy míří na východ a na jih', () => {
    expect(Math.hypot(...toLocal(50.308, 16.3715))).toBeLessThan(0.01);
    expect(toLocal(50.308, 16.3815)[0]).toBeGreaterThan(690);
    expect(toLocal(50.298, 16.3715)[1]).toBeGreaterThan(1100);
  });
});

describe('úseky stop', () => {
  it('počítá délku a čerstvost jen mezi body, kterými rolba opravdu projela', () => {
    const r = parseSections([usek(1, 'DST_A', [bod(50.308, 16.3715, '2026-12-27T06:00:00Z'), bod(50.308, 16.3815, '2026-12-27T06:05:00Z'), bod(50.308, 16.3915, '2026-12-20T06:00:00Z')])], now, D);
    expect(r.summary.totalKm).toBeCloseTo(1.4, 1);
    expect(r.summary.km24h).toBeCloseTo(0.7, 1);
    expect(r.sections[0]).toMatchObject({ area: 'Deštné', closed: false });
    expect(r.summary.lastGroomedAt).toBe(Date.parse('2026-12-27T06:05:00Z'));
  });
  it('ořízne úseky na desku, ale do součtu bere celou síť', () => {
    const r = parseSections([usek(2, 'RCK-x', [bod(50.2, 16.5, '2026-12-26T20:00:00Z'), bod(50.2, 16.51, '2026-12-26T20:00:00Z')])], now, D);
    expect(r.sections).toHaveLength(0);
    expect(r.summary.km24h).toBeGreaterThan(0.6);
  });
  it('uzavřený úsek označí, skrytý vynechá a neznámý tvar odmítne', () => {
    const b = [bod(50.308, 16.3715), bod(50.309, 16.3715)];
    const r = parseSections([usek(3, 'OZ-a', b, { uzavreno: { duvod: 'těžba' } }), usek(4, 'OZ-b', b, { disabled: true })], now, D);
    expect(r.sections).toHaveLength(1);
    expect(r.sections[0]).toMatchObject({ closed: true, groomedAt: null });
    expect(() => parseSections({ chyba: 1 }, now, D)).toThrow();
  });
  it('pozná oblast z názvu', () => { expect(areaOf('Ricky1')).toBe('Říčky'); expect(areaOf('RCK-hanicka2')).toBe('Říčky'); expect(areaOf('XX')).toBe('Orlické hory'); });
});

describe('rolby a zprávy', () => {
  const defs = parseTrackers('const trackers = [{"imei":"111","owner":"Deštné","name":"Rolba 1"}]; const x');
  it('bere poslední polohu a přežije useknutý konec streamu', () => {
    const s = 'data: {"Tracker":"111","Lat":50.29,"Lon":16.38,"Hed":0,"Valid":true,"Utc":"2026-12-27T12:00:00Z"}\n\ndata: {"Tracker":"111","Lat":50.31,"Lon":16.38,"Hed":90,"Valid":true,"Utc":"2026-12-27T12:59:00Z"}\n\ndata: {"Tracker":"1';
    const [g, ...rest] = place(parseStream(s, defs, now), D, now);
    expect(rest).toHaveLength(0);
    expect(g).toMatchObject({ name: 'Rolba Deštné', heading: 90, active: true });
    // stejný stroj z pohledu Říček: mimo desku, poloha se neukáže
    expect(place(parseStream('data: {"Tracker":"111","Lat":50.33,"Lon":16.38,"Hed":0,"Valid":true,"Utc":"2026-12-27T12:00:00Z"}\n', defs, now), deska(STREDISKA.ricky), now)[0]!.at).toBeNull();
  });
  it('zahodí prošlé aktuality', () => {
    expect(parseNews([{ id: 1, text: 'a', vytvoreno: '2026-12-26T08:00:00Z', plati_do: '2026-12-29T00:00:00Z' }, { id: 2, text: 'b', vytvoreno: '2026-12-01T08:00:00Z', plati_do: '2026-12-02T00:00:00Z' }], now)).toHaveLength(1);
  });
  it('z Facebooku bere jen správnou stránku a řadí od nejnovějšího', () => {
    const p = parsePosts([{ time: '2026-12-25T07:00:00Z', text: 'starší', url: 'https://www.facebook.com/bezky.destne/posts/abcdefghijklmnopq', pageName: 'bezky.destne' }, { time: '2026-12-27T06:31:00Z', text: 'nový https://x.cz', url: 'https://www.facebook.com/bezky.destne/posts/zzzzzzzzzzzzzzzzz', pageName: 'bezky.destne' }, { time: '2026-12-27T06:31:00Z', text: 'jiný', url: 'https://f.com/a', pageName: 'jina' }]);
    expect(p.map(x => x.text)).toEqual(['nový', 'starší']);
  });
});
