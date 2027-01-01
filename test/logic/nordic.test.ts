import { describe, expect, it } from 'vitest';
import type { Nordic, StationReading, WindWarning } from '../../src/shared/types.ts';
import { pragueTime } from '../../src/logic/format.ts';
import { clip, groomerState, lastOnMap, moment, nordicLead, passedAt, passedText, reportLead, reportedPlaces, spotsLine, startPoints, trailAge, windLine } from '../../src/logic/nordic.ts';
const now = pragueTime('2026-12-27', 14), fri = pragueTime('2026-12-25', 19) + 40 * 60000;
const n: Nordic = { generatedAt: now, sections: [{ id: 1, area: 'Deštné', closed: false, groomedAt: fri, lengthKm: 9, line: [] }, { id: 2, area: 'Deštné', closed: true, groomedAt: now, lengthKm: 2, line: [] }, { id: 3, area: 'Deštné', closed: false, groomedAt: null, lengthKm: 2, line: [] }],
  summary: { totalKm: 163.6, km24h: 0, km72h: 48.4, lastGroomedAt: now - 3600e3 * 7 }, groomers: [], news: [], sources: [] };
const st = { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, at: now - 3600e3, temp: 0.7, snowCm: 44 } as StationReading;
describe('běžky', () => {
  it('okamžik česky', () => { expect(moment(fri, now)).toBe('v pátek 25. 12. v 19:40'); expect(moment(now - 3600e3, now)).toBe('dnes ve 13:00'); expect(moment(now - 20 * 3600e3, now)).toBe('včera v 18:00'); });
  it('bere úpravu stopy na mapě, ne osamocený přejezd ani uzavřený úsek', () => expect(lastOnMap(n)).toBe(fri));
  it('úvodní řádky jsou fakta', () => {
    const l = nordicLead(n, st, now);
    expect(l.title).toBe('Stopy upravené v pátek 25. 12. v 19:40');
    expect(l.reasons).toEqual(['Za 24 hodin upraveno 0 km, za 3 dny 48 km z celkových 164 km.', '1 úsek je uzavřený.']);
    expect(nordicLead(n, { ...st, temp: 2 }, now).reasons.at(-1)).toContain('měkká');
    expect(nordicLead(null, null, now)).toEqual({ title: 'Stopy: data teď nejsou', reasons: [] });
  });
  it('stáří stopy', () => { const f = (groomedAt: number | null, closed = false) => trailAge({ closed, groomedAt }, now); expect([f(now - 3600e3), f(fri), f(now - 100 * 3600e3), f(null), f(now, true)]).toEqual(['den', 'tri', 'starsi', 'nevim', 'zavreno']); });
  it('rolba', () => { const g = { id: '1', name: 'Rolba', kind: 'rolba', at: null, heading: 0, seenAt: fri, active: false } as const; expect(groomerState(g, now)).toBe('stojí, poslední signál v pátek 25. 12. v 19:40'); expect(groomerState({ ...g, active: true }, now)).toBe('jede právě teď'); });
  it('zkracuje na slova', () => { expect(clip('krátké')).toEqual(['krátké', false]); const [s, c] = clip('slovo '.repeat(80)); expect(c).toBe(true); expect(s.length).toBeLessThan(285); expect(s.endsWith('slovo…')).toBe(true); });
});

describe('zpráva o úpravě stop', () => {
  const r = { title: 't', url: 'https://x.cz', at: Date.parse('2026-12-26T19:23:00Z'), from: ['Bedřichov', 'Jizerka, Mořina', 'Jizerka, Panský dům', 'Smědava', 'Souš', 'Hrabětice', 'Bílá Desná', 'Mariánská Hora'], routes: [{ name: 'Ze Smědavy', via: 'a – b' }], notes: ['Krásná Máří: pozor vytátá místa.'], older: [] };
  const at = Date.parse('2026-12-27T13:00:00Z');
  it('mluví o hlášení, ne o průjezdu rolby', () => {
    const l = reportLead(r, at, 'Jizerská, o. p. s.'); expect(l.title).toBe('Úprava stop hlášená včera ve 20:23');
    expect(l.reasons).toEqual(['Jizerská, o. p. s., hlásí úpravu z těchto míst: Bedřichov, Jizerka, Smědava, Souš, Hrabětice a další\u00a02.', 'Krásná Máří: pozor vytátá místa.']); expect(startPoints(r)).toHaveLength(7);
  });
  it('stará zpráva už neříká, že je upraveno teď, a varování z ní nebereme', () => {
    const l = reportLead(r, at + 9 * 864e5, 'X'); expect(l.title).toBe('Úprava stop naposledy hlášená 26. 12.'); expect(l.reasons).toHaveLength(1);
    expect(reportLead({ ...r, from: [] }, at, 'X').reasons[0]).toBe('X, hlásí úpravu: Ze Smědavy.'); expect(reportLead({ ...r, from: [], routes: [], notes: [] }, at, 'X').reasons).toEqual([]);
  });
  it('na mapě označí jen místa, která zpráva opravdu jmenuje', () => {
    const on = reportedPlaces({ ...r, routes: [{ name: 'x', via: 'Rozmezí – U bunkru – Krásná Máří' }] }, at);
    for (const x of ['Jizerka', 'Mořina', 'Smědava', 'U Bunkru', 'Krásná Máří']) expect(on(x), x).toBe(true);
    for (const x of ['Čihadla', 'Josefův Důl, Lesní brána', 'Jizera']) expect(on(x), x).toBe(false);
    expect(reportedPlaces(r, at + 9 * 864e5)('Jizerka')).toBe(false); expect(reportedPlaces(null, at)('Jizerka')).toBe(false);
  });
});

describe('místa na hřebeni', () => {
  const min = (t: number) => Math.round(t / 60_000), today = pragueTime('2026-12-27', 11) + 31 * 60_000, old = pragueTime('2026-12-22', 8);
  const sec = (id: number, line: [number, number, number][], closed = false): Nordic['sections'][number] => ({ id, area: 'Deštné', closed, groomedAt: now, lengthKm: 1, line });
  const sections = [sec(1, [[0, 0, min(old)], [100, 0, min(today)], [400, 0, min(now)]]), sec(2, [[1000, 0, min(old)]]), sec(3, [[1000, 10, min(now)]], true), sec(4, [[2000, 0, 0]])];
  const A = { name: 'Pod Homolí', at: 'pod Homolí', x: 0, z: 0 }, B = { name: 'Pod Jelenkou', at: 'pod Jelenkou', x: 1000, z: 0 }, C = { name: 'Jinde', at: 'jinde', x: 2000, z: 0 };
  it('bere poslední průjezd do 120 metrů; uzavřený úsek, bod bez času a minulou zimu ne', () => {
    expect(passedAt(sections, A, now)).toBe(today); expect(passedAt(sections, B, now)).toBe(old); expect(passedAt(sections, C, now)).toBeNull(); expect(passedAt(sections, B, now + 70 * 864e5)).toBeNull(); expect(passedAt([], A, now)).toBeNull();
  });
  it('řekne to jednou větou a o čem nic neví, o tom mlčí', () => {
    expect(passedText(today, now)).toBe('dnes v 11:31'); expect(passedText(old, now)).toBe('22. 12. v 8:00');
    expect(spotsLine(sections, [A, B], now)).toBe('Pod Homolí jela rolba naposledy dnes v 11:31, pod Jelenkou 22. 12. v 8:00'); expect(spotsLine(sections, [C, B], now)).toBe('Pod Jelenkou jela rolba naposledy 22. 12. v 8:00'); expect(spotsLine(sections, [C], now)).toBeNull();
    expect(nordicLead({ ...n, sections }, null, now, null, '', [A, B]).reasons.slice(0, 2)).toEqual(['Pod Homolí jela rolba naposledy dnes v 11:31, pod Jelenkou 22. 12. v 8:00.', 'V celých Orlických horách za 24 hodin upraveno 0 km, za 3 dny 48 km z celkových 164 km.']);
  });
  it('výstraha před větrem: jen platná nebo blízká, pevná má přednost', () => {
    const w = (x: Partial<WindWarning>): WindWarning => ({ from: now - 3600e3, to: now + 3600e3, gustKmh: 70, outlook: false, ...x });
    expect(windLine([w({})], now)).toBe('ČHMÚ varuje před větrem, nárazy kolem 70 km/h. Platí do 27. 12. 15:00.');
    expect(windLine([w({ outlook: true, gustKmh: 100 }), w({ from: now + 3600e3, to: null, gustKmh: null })], now)).toBe('ČHMÚ varuje před větrem. Platí od 27. 12. 15:00.');
    expect(windLine([w({ to: now - 1 })], now)).toBeNull(); expect(windLine([w({ from: now + 30 * 3600e3, to: null })], now)).toBeNull(); expect(windLine(undefined, now)).toBeNull();
  });
});
