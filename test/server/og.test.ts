import { decode } from 'jpeg-js';
import { expect, it } from 'vitest';
import type { Status } from '../../src/shared/types.ts';
import { CATALOG } from '../../lib/destne.ts';
import { reading } from '../../lib/chmu.ts';
import { fixtureForecast } from '../../src/ui/fixture.ts';
import { STREDISKA } from '../../src/strediska/index.ts';
import { headline, measuredAt, pisteSnow, plural, renderOg, shown, temp } from '../../lib/og.ts';
import { renderHome, words } from '../../lib/og-uvod.ts';
import type { Overview } from '../../src/shared/prehled.ts';

const at = (hhmm: string) => Date.parse(`2026-12-27T${hhmm}:00+01:00`);
const make = (open: string[] | null, evening: string[] = []): Status => ({
  generatedAt: 0,
  resort: {
    hoursDay: { from: '08:30', to: '16:00' }, hoursEvening: { from: '18:00', to: '21:00' }, message: null,
    pistes: CATALOG.pistes.map((p) => ({ ...p, open: open ? open.includes(p.id) : null })), lifts: [],
    plan: [{ date: '2026-12-27', day: open ?? [], evening }, { date: '2026-12-28', day: ['sjezdovka:4'], evening: [] }],
  },
  serlich: { open: null, hours: null, liftsText: null, groomingText: null },
  stations: [reading({ id: 'vrchol', name: 'Velká Deštná', elevation: 1105 }, { T: [[at('13:10'), -2.5]] }, null), reading({ id: 'dole', name: 'Deštné', elevation: 656 }, {}, null)],
  sources: [],
});
const two = ['sjezdovka:2', 'sjezdovka:4'];

it('titulek podle provozu a hodin', () => {
  expect(headline(make(two), at('10:00'))).toEqual({ title: 'Dnes se jezdí', sub: '2 z 10 sjezdovek v provozu, 8:30–16:00' });
  expect(headline(make(two, two), at('17:00'))).toEqual({ title: 'Dnes se jezdí i večer', sub: '2 osvětlené sjezdovky, 18:00–21:00' });
  expect(headline(make(two), at('17:00'))).toEqual({ title: 'Dnes už je zavřeno', sub: 'Zítra se jezdí od 8:30' });
  expect(headline(make([]), at('10:00')).title).toBe('Dnes se nejezdí');
});
it('po zavření řekne, kdy vyrazit a jak bude zítra', () => {
  const now = at('17:00'), f = fixtureForecast(now), s = make(two); s.resort.lifts = CATALOG.lifts.map((l) => ({ ...l, open: true })); s.resort.plan = Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${27 + i}`, day: [...two, 'vlek:9'], evening: [] })).filter((d) => d.date <= '2026-12-31');
  const a = headline(s, now, f); expect(a.title).toMatch(/^Nejlíp (zítra|ve? )/); expect(a.sub).toMatch(/^Zítra 8:30–16:00: .*°/);
  const none = make([]); none.resort.plan = s.resort.plan; none.resort.lifts = s.resort.lifts.map((l) => ({ ...l, open: false })); expect(headline(none, now, f)).toEqual(a);   // areály po zavření hlásí všechno zavřené
  expect(headline(none, at('10:00'), f).title).toBe('Dnes se nejezdí'); expect(headline(s, now, null).title).toBe('Dnes už je zavřeno');
});
it('neznámý stav nevydává za zavřeno', () => expect(headline(make(null), at('10:00')).title).toBe('Jak se dnes lyžuje'));
it('česká čísla', () => {
  expect(temp(-2.5)).toBe('−2,5 °C'); expect(temp(2)).toBe('2,0 °C'); expect(temp(null)).toBe('bez dat');
  expect([1, 3, 5].map((n) => plural(n, 'sjezdovka', 'sjezdovky', 'sjezdovek'))).toEqual(['sjezdovka', 'sjezdovky', 'sjezdovek']);
  expect(measuredAt(make(two).stations)).toBe('13:10');
});
it('vykreslí JPEG pod limitem WhatsAppu i s chybějícími daty', async () => {
  const img = await renderOg(make(null), STREDISKA.destne, at('10:00')), { width, height } = decode(img);
  expect([width, height]).toEqual([1200, 630]);
  expect(img.length).toBeLessThan(400_000);
});
it('výšku sněhu na sjezdovkách bere jen z otevřených', () => {
  const s = make(two); expect(pisteSnow(s)).toBeNull();
  s.resort.pistes = s.resort.pistes.map((p) => ({ ...p, snowCm: p.id === 'sjezdovka:2' ? 35 : p.id === 'sjezdovka:4' ? 60 : 10 })); expect(pisteSnow(s)).toBe('35–60 cm');
});
it('stanice: sníh, jen když něco říká o areálu, jinak teploty', () => {
  const st = (id: string, elevation: number, snowCm: number | null, t: number | null = 1, owner = 'chmu') => ({ id, name: id, elevation, snowCm, temp: t, owner, at: 0 }) as unknown as Status['stations'][number];
  const pick = (slug: 'zadov' | 'plesivec' | 'bila' | 'klinovec' | 'lipno', ...stations: Status['stations']) => { const x = shown({ ...make(null), stations }, STREDISKA[slug], false); return [x.warmth ? 'teploty' : 'sníh', ...x.stations.map((y) => y.id)]; };
  expect(pick('zadov', st('vrchol', 1118, null), st('snih', 1052, 19))).toEqual(['sníh', 'snih', 'vrchol']);
  expect(pick('plesivec', st('dole', 842, 0), st('vrchol', 1020, null, 0, 'areal'))).toEqual(['teploty', 'dole', 'vrchol']);
  expect(pick('bila', st('stred', 711, 0), st('dole', 613, 0))).toEqual(['teploty', 'stred', 'dole']); expect(pick('bila', st('stred', 711, 12), st('dole', 613, 0))).toEqual(['sníh', 'stred', 'dole']);
  expect(pick('klinovec', st('vrchol', 1236, null), st('dole', 955, null, 2, 'areal'))).toEqual(['teploty', 'vrchol', 'dole']);
  expect(pick('lipno', st('snih', 559, 0))).toEqual(['sníh']);
  expect(pick('bila', st('snih', 956, 0), st('snih', 593, 0))).toEqual(['teploty']); expect(pick('bila', st('snih', 956, 5), st('snih', 593, 0))).toEqual(['sníh', 'snih', 'snih']);
});
it('obrázek úvodní stránky bez dat nic netvrdí, s daty ano', async () => {
  const none = words(null, at('10:00')); expect(none.title).toBe('Kam na lyže?'); expect(none.say).not.toMatch(/jezdí se v|nejezd/i);
  const o: Overview = { generatedAt: at('10:00'), missing: [], places: (['pec', 'bila'] as const).map((slug) => ({ slug, at: at('10:00'), hours: '8:30–16:00', pistes: 9, snow: { pistes: null, nature: null }, temp: null, best: null, days: ['2026-12-27', '2026-12-28'].map((date) => ({ date, runs: 'jede' as const, level: 'dobre' as const, title: 'Dobrý den na lyže', brief: null, pistes: 5, rank: 1 })) })) };
  expect(words(o, at('10:00'))).toMatchObject({ title: 'Kam dnes na lyže?', day: '2026-12-27' }); expect(words(o, at('10:00')).say).toContain('Nejlíp vychází'); expect(words(o, at('18:00')).title).toBe('Kam zítra na lyže?');
  const img = await renderHome(o, at('10:00')), { width, height } = decode(img); expect([width, height]).toEqual([1200, 630]); expect(img.length).toBeLessThan(400_000);
});
