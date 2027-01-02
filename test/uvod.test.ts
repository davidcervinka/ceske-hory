/** Úvodní stránka: co vznikne při sestavení, kam vedou staré odkazy a jestli čísla sedí s nastavením. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOUNTAINS, STREDISKA } from '../src/strediska/index.ts';
import { LABELS, VYREZ, spot } from '../src/uvod/mapa.ts';
import { ORDERED, SKI, landing } from '../src/uvod/html.ts';

const all = Object.values(STREDISKA), source = readFileSync('uvod.html', 'utf8'), html = landing(source), main = readFileSync('src/uvod/main.ts', 'utf8');
describe('HTML při sestavení', () => {
  it('odkazuje na každé středisko právě jednou v seznamu a má pro ně tečku v mapě', () => {
    const list = html.slice(html.indexOf('<ul id="seznam"'), html.indexOf('</ul>')); expect(ORDERED).toHaveLength(all.length);
    for (const r of all) { expect(list.split(`<a href="/${r.slug}">`), r.slug).toHaveLength(2); expect(list).toContain(`<b>${r.name}</b>`); expect(html.split(`<i data-slug="${r.slug}"`)).toHaveLength(2); }
  });
  it('počty bere z nastavení, ne z textu', () => {
    expect(SKI).toBe(all.filter((r) => !r.trailsOnly).length); expect(html).toContain(`data-ski="${SKI}"`); expect(html).toContain(`${SKI} lyžařských středisek`);
    expect(source).not.toMatch(/\d+ (lyžařsk|středis|map)/); expect(html).not.toContain('{{');
  });
  it('popis se vejde do vyhledávače a náhled má vlastní obrázek a adresu', () => {
    expect(html.match(/name="description" content="([^"]+)"/)![1]!.length).toBeLessThanOrEqual(165); expect(html).toContain('og:image" content="%VITE_SITE_URL%/api/og?stranka=uvod"'); expect(html).toContain('og:url" content="%VITE_SITE_URL%/"'); expect(html).toMatch(/rel="canonical"[^>]*href="%VITE_SITE_URL%\/"/);
  });
  it('na Deštné vede zvlášť i odkaz nahoře', () => expect(html).toMatch(/<a class="pill" href="\/destne">Hledáte Deštné\?<\/a>/));
  it('netahá 3D ani nastavení středisek', () => { expect(main).not.toMatch(/from '\.\.\/(scene|strediska)\/|ui\/store|from 'three/); });
});
describe('mapa', () => {
  it('výřez je stejný jako ve skriptu, který ji kreslí', () => expect(readFileSync('scripts/cesko.py', 'utf8')).toContain(`VYREZ=(${VYREZ.join(',')})`));
  it('tečky leží na obrázku a pohoří mají popisek', () => { for (const r of all) { const { x, y } = spot(r.center); expect(x).toBeGreaterThan(3); expect(x).toBeLessThan(97); expect(y).toBeGreaterThan(3); expect(y).toBeLessThan(97); } for (const m of MOUNTAINS) expect(LABELS[m].short.length).toBeLessThan(15); });
  it('sever je nahoře a východ vpravo', () => { const a = spot(STREDISKA.jizerky.center), b = spot(STREDISKA.lipno.center), c = spot(STREDISKA.bila.center); expect(a.y).toBeLessThan(b.y); expect(a.x).toBeLessThan(c.x); });
});
describe('staré odkazy na kořen', () => {
  const code = source.match(/<script>([\s\S]*?)<\/script>/)![1]!;
  const go = (search: string, redirectCount = 0) => { let to: string | null = null; new Function('performance', 'location', code)({ getEntriesByType: () => [{ redirectCount }] }, { search, replace: (x: string) => { to = x; } }); return to; };
  it('parametry stránky střediska vedou na Deštné a zůstanou', () => { for (const q of ['?vrstva=bezky', '?den=2027-01-03&h=10', '?h=18.5', '?kamera=3', '?od=x&vrstva=bezky']) expect(go(q)).toBe(`/destne${q}`); });
  it('holý kořen a cizí parametry zůstávají na přehledu', () => { for (const q of ['', '?od=x', '?utm_source=fb', '?oden=1', '?fbclid=den']) expect(go(q)).toBeNull(); });
  it('kdo sem přišel přesměrováním, toho zpátky neposíláme', () => expect(go('?vrstva=bezky', 1)).toBeNull());
  it('pokrývají všechno, co umí adresa střediska', () => { const store = readFileSync('src/ui/store.ts', 'utf8'); const keys = [...store.matchAll(/q\.push\(`(\w+)=/g)].map((m) => m[1]!); expect(keys.length).toBeGreaterThan(2); for (const k of keys) expect(go(`?${k}=x`), k).toBe(`/destne?${k}=x`); });
  it('server nepřesměrovává ani jedním směrem', () => { for (const f of ['scripts/vercel.mjs', 'server.ts']) expect(readFileSync(f, 'utf8')).not.toMatch(/destne|location:/); });
});
