import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newestFile, parseWind, windFor } from '../../lib/vystrahy.ts';

const xml = readFileSync('test/server/fixtures/vystrahy/vyhled.xml', 'utf8'), at = (s: string) => Date.parse(`${s}:00+01:00`);
const row = (name: string, when: string) => `<a href="${name}">${name}</a>                            ${when}             1637732\n`;

describe('výstrahy ČHMÚ', () => {
  it('vezme naposledy uložený soubor, ne ten s nejvyšším číslem, a sucho vynechá', () => {
    const list = row('alert_cap_50_300910.xml', '30-Dec-2026 09:10') + row('alert_cap_50_310910.xml', '31-Oct-2026 09:10') + row('alert_cap_70_301200.xml', '30-Dec-2026 13:10') + row('alert_cap_50_290859.xml', '29-Dec-2026 09:00');
    expect(newestFile(list)).toBe('alert_cap_50_300910.xml'); expect(newestFile('<html></html>')).toBeNull();
  });
  it('z výhledu vyčte dobu i nárazy na horách', () => {
    const all = parseWind(xml); expect(all).toHaveLength(1);
    expect(windFor(all, '5105', at('2026-12-30T21:00'))).toEqual([{ from: at('2027-01-01T21:00'), to: at('2027-01-02T12:00'), gustKmh: 90, outlook: true }]);
  });
  it('platí jen pro uvedené území a po skončení zmizí', () => {
    const all = parseWind(xml); expect(windFor(all, '9999', at('2026-12-30T21:00'))).toEqual([]); expect(windFor(all, '5105', at('2027-01-02T12:01'))).toEqual([]);
  });
  it('výstrahu bez konce nechá platit do odvolání', () => {
    const w = parseWind(xml.replaceAll('OUTLOOK', 'WIND').replaceAll('Výhled jevů', 'Silný vítr').replace(/<expires>[^<]*<\/expires>/g, '').replace(/<valueName>eventEndingTime<\/valueName>\s*<value>[^<]*/g, '<valueName>x</valueName><value>'));
    expect(w).toHaveLength(1); expect(w[0]).toMatchObject({ to: null, outlook: false });
  });
  it('výhled bez větru, cvičnou zprávu ani cizí soubor za výstrahu nebere', () => {
    expect(parseWind(xml.replace(/Nárazy větru[^<]*/, 'Silné sněžení na horách.'))).toEqual([]); expect(parseWind(xml.replace('<status>Actual', '<status>Exercise'))).toEqual([]);
    expect(() => parseWind('<html>údržba</html>')).toThrow(/jiný tvar/);
  });
});
