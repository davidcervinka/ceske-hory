/** Pravidla, která musí splnit každé středisko. Nové stačí zapsat do obou index.ts a tyhle testy ho projdou samy. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Network, TerrainMeta, TourLine, TrackFile } from '../src/shared/types.ts';
import { AREALY } from '../lib/strediska/index.ts';
import { READERS } from '../lib/uprava.ts';
import { byPath, isSlug, STREDISKA, type Slug } from '../src/strediska/index.ts';

/** odkazy jen šifrované; web Krušnohorského klubu https nemá a jiný zdroj o jeho okruzích není */
const WEB = /^(https:|http:\/\/www\.kbstopa\.cz\/)/;
const read = <T>(slug: Slug, f: string) => JSON.parse(readFileSync(`public/data/${slug}/${f}`, 'utf8')) as T;
describe('adresy', () => {
  it('každé středisko má adresu podle slugu, kořen žádnému nepatří', () => { for (const r of Object.values(STREDISKA)) expect(r.path).toBe(`/${r.slug}`); expect(byPath('/destne').slug).toBe('destne'); expect(byPath('/ricky/').slug).toBe('ricky'); expect(byPath('/spindl').slug).toBe('spindl'); expect(byPath('/neni').slug).toBe('destne'); });
  it('stránka 404 nabízí všechna střediska', () => { const html = readFileSync('public/404.html', 'utf8'); for (const r of Object.values(STREDISKA)) expect(html).toContain(`<a href="${r.path}">${r.name}</a>`); expect(html).toContain('<a href="/">'); });
  it('slug z cizího vstupu', () => { expect(isSlug('ricky')).toBe(true); for (const x of ['constructor', '__proto__', '', null, undefined]) expect(isSlug(x)).toBe(false); });
});
describe.each(Object.keys(STREDISKA) as Slug[])('%s', (slug) => {
  const r = STREDISKA[slug], areal = AREALY[slug], half = r.size / 2;
  it('nastavení sedí s mapou', () => {
    const t = read<TerrainMeta>(slug, 'teren.json'); expect(t.size).toBe(r.size); expect(t.center.lat).toBeCloseTo(r.center.lat, 4); expect(t.center.lon).toBeCloseTo(r.center.lon, 4);
    for (const l of Object.values(r.levels)) { expect(l.elevation).toBeGreaterThanOrEqual(t.hMin - 5); expect(l.elevation).toBeLessThanOrEqual(t.hMax + 5); }
    expect(r.levels.vrchol.elevation).toBeGreaterThanOrEqual(r.levels.nahore.elevation); expect(r.levels.nahore.elevation).toBeGreaterThan(r.levels.dole.elevation);
    for (const f of ['vysky.bin', 'stromy-1.bin', 'stromy-2.bin', 'stromy-3.bin', 'budovy.json', 'maska1.webp', 'maska2.webp']) expect(existsSync(`public/data/${slug}/${f}`), f).toBe(true);
  });
  it('pohledy míří na desku', () => {
    expect(r.views.map((v) => v.id)).toEqual(expect.arrayContaining(['areal', 'celek'])); expect(new Set(r.views.map((v) => v.id)).size).toBe(r.views.length);
    for (const s of [...r.views.map((v) => v.shot), ...(r.nordic ? [r.nordic.view] : []), ...(r.tours ? [r.tours.view] : [])]) { expect(Math.abs(s.x)).toBeLessThan(half); expect(Math.abs(s.z)).toBeLessThan(half); }
  });
  it('popis se vejde do vyhledávače', () => { expect(r.description.length).toBeLessThanOrEqual(165); expect(r.description).not.toMatch(/[<>"]/); });
  it('sjezdovky a vleky na mapě mají jedinečná id a leží na desce', () => {
    const n = read<Network>(slug, 'sit.json'), ids = [...n.pistes, ...n.lifts].map((x) => x.id); expect(new Set(ids).size).toBe(ids.length);
    for (const l of n.lifts) { expect(l.line.length).toBeGreaterThan(1); for (const [x, z] of l.line) { expect(Math.abs(x)).toBeLessThan(half); expect(Math.abs(z)).toBeLessThan(half); } }
    for (const p of n.pistes) expect(p.lines.flat().length, p.id).toBeGreaterThan(1);
  });
  const inside = (l: [number, number][]) => { expect(l.length).toBeGreaterThan(1); for (const [x, z] of l) { expect(Math.abs(x)).toBeLessThanOrEqual(half); expect(Math.abs(z)).toBeLessThanOrEqual(half); } };
  it('běžecké trasy bez živých dat mají čáry a odkaz na živý stav', () => {
    if (!r.nordic?.report) return; expect(r.nordic.report.url).toMatch(WEB); if (r.nordic.report.rest) expect(r.nordic.report.rest.url).toMatch(/^https:/); for (const t of r.nordic.tips ?? []) expect(t.url).toMatch(/^https:/);
    const f = read<TrackFile>(slug, 'bezky.json'); expect(f.tracks.length).toBeGreaterThan(0); f.tracks.forEach((t) => inside(t.line));
  });
  it('místa, kde hlásíme rolbu, leží na desce a tipy vedou na web nebo na jinou naši mapu', () => {
    for (const s of r.nordic?.spots ?? []) { expect(Math.abs(s.x)).toBeLessThan(half); expect(Math.abs(s.z)).toBeLessThan(half); }
    for (const t of r.nordic?.tips ?? []) if (t.url.startsWith('/')) expect(Object.values(STREDISKA).some((x) => x.path === t.url.split('?')[0] && x.nordic), t.url).toBe(true); else expect(t.url).toMatch(/^https:/);
    if (r.trailsOnly) { const n = read<Network>(slug, 'sit.json'); expect(r.nordic).toBeTruthy(); expect([n.pistes, n.lifts]).toEqual([[], []]); }
    if (r.nordic?.report?.live) expect(READERS[slug], 'zprávu o úpravě musí někdo číst').toBeTypeOf('function'); else expect(READERS[slug]).toBeUndefined();
  });
  it('obrázky pro sdílení existují', () => { for (const x of ['den', 'noc']) expect(existsSync(`public/og/${slug}-${x}.jpg`), x).toBe(true); });
  it('skialpové trasy: popis a čára patří k sobě', () => {
    if (!r.tours) return; const { tours } = read<{ tours: TourLine[] }>(slug, 'skialp.json'); expect(tours.map((t) => t.id).sort()).toEqual(r.tours.items.map((t) => t.id).sort());
    for (const t of tours) { t.lines.forEach(inside); inside([t.label, t.label]); expect(t.id).toBe(`skialp:${t.code}`); expect(t.lengthKm).toBeGreaterThan(1); expect(t.topM).toBeLessThan(1603); }
    for (const x of [...r.tours.items, ...r.tours.rules]) expect(x.url).toMatch(/^https:/); expect(areal.avalanche, 'bez lavinové předpovědi skialp neukazujeme').toMatch(/^https:/);
  });
  it('ví, pro které území platí výstrahy ČHMÚ', () => (r.polsko ? expect(areal.orp).toBeNull() : expect(areal.orp).toMatch(/^[1-8]\d{3}$/)));
  it('kamery: buď je umíme ukázat, nebo na ně jen odkazujeme', () => {
    for (const c of areal.cameras) {
      const src = [c.snapshot?.(400), c.snapshot?.(1920), c.player].filter((x) => x != null); expect(c.pageUrl).toMatch(WEB);
      if (!c.allowed) { expect(src, c.id).toEqual([]); expect(c.youtube).toBeUndefined(); expect(c.fogAt).toBeUndefined(); continue; }
      expect(src.length > 0 || !!c.youtube, `${c.id} nemá odkud brát obraz`).toBe(true); if (c.player) expect(c.player).toMatch(/^https:/);
      // obrázky z exports.holidayinfo.cz mají v adrese klíč vydaný areálu; bez souhlasu firmy Sitour na ně jen odkazujeme
      for (const x of src) expect(x, c.id).not.toMatch(/holidayinfo|[?&]dc=/);
      if (c.fogAt !== undefined) expect(slug, 'mlhu čteme jen z kamer v Deštném').toBe('destne');
    }
    expect(new Set(areal.cameras.map((c) => c.id)).size).toBe(areal.cameras.length);
  });
  it('kamery na mapě zná i server', () => { const net = read<Network>(slug, 'sit.json'); for (const c of net.cameras) expect(areal.cameras.find((x) => x.id === c.id), c.id).toBeDefined(); expect(new Set(net.cameras.map((c) => c.id)).size).toBe(net.cameras.length); });
});
