/** Lavinová předpověď Horské služby: čtení stránky a její platnost. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isValid, parseAvalanche } from '../../lib/laviny.ts';

const html = readFileSync('test/server/fixtures/spindl/laviny.html', 'utf8'), URL = 'https://www.horskasluzba.cz/x';
describe('parseAvalanche', () => {
  it('stupeň, čas vydání a problémy', () => {
    const a = parseAvalanche(html, URL);
    expect(a.level).toBeGreaterThanOrEqual(1); expect(a.level).toBeLessThanOrEqual(5); expect(a.name).toMatch(/^(nízké|mírné|značné|vysoké|velmi vysoké)$/);
    expect(new Date(a.issuedAt).toISOString()).toBe('2026-12-27T06:28:00.000Z'); expect(a.url).toBe(URL);
    for (const p of a.problems) { expect(p).not.toMatch(/[<>]|\s{2}/); expect(p.length).toBeGreaterThan(3); }
  });
  it('když se stupeň liší, platí ten vyšší', () => {
    const one = html.match(/title="[1-5]\. stupeň lavinového nebezpečí - [^"]+"/)![0], a = parseAvalanche(html.replace(one, `${one}><i title="3. stupeň lavinového nebezpečí - značné"`), URL);
    expect(a).toMatchObject({ level: 3, name: 'značné', varies: true });
  });
  it('stupeň z výhledu na zítřek se nepočítá', () => {
    const x = parseAvalanche(html, URL), y = parseAvalanche(`${html}<div class="avalancheTendencyPanel"><i title="5. stupeň lavinového nebezpečí - velmi vysoké"></i></div>`, URL);
    expect(y.level).toBe(x.level);
  });
  it('změněná stránka je chyba, ne stupeň nula', () => { expect(() => parseAvalanche('<h2>Nic</h2>', URL)).toThrow(/datum/); expect(() => parseAvalanche('<h2>Lavinová předpověď 27. 12. 2026, 07:28</h2>', URL)).toThrow(/stupeň/); });
  it('starší než 30 hodin neplatí', () => { const a = parseAvalanche(html, URL); expect(isValid(a, a.issuedAt + 29 * 36e5)).toBe(true); expect(isValid(a, a.issuedAt + 31 * 36e5)).toBe(false); expect(isValid(a, a.issuedAt - 2 * 36e5)).toBe(false); });
});
