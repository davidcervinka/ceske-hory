import type { Stredisko } from './typy.ts';

const BEZKY = 'https://www.skibukovka.cz/cz/lyzovani/bezecke-trate';
export const bukovaHora: Stredisko = {
  slug: 'bukova-hora', path: '/bukova-hora', name: 'Buková hora', region: 'v Orlických horách', at: 'na Bukové hoře', from: 'z Bukové hory', mountains: 'Orlické hory',
  description: 'Živá 3D mapa Bukové hory v Orlických horách: sjezdovky a lanovky v Červené Vodě a Čenkovicích, výška sněhu, předpověď na týden a běžecké trasy.',
  web: { name: 'Horský resort Buková hora', host: 'skibukovka.cz', url: 'https://www.skibukovka.cz', news: 'https://www.skibukovka.cz/cz/novinky/provozni-doba' },
  // hora je uprostřed, na východě Červená Voda, na západě Čenkovice
  center: { lat: 50.0115, lon: 16.7131 }, size: 5120,
  levels: {
    vrchol: { elevation: 958, lat: 50.0096, lon: 16.7095 },
    // čtyřsedačka z Červené Vody, nejdelší lanovka areálu a jeho nejnižší místo
    nahore: { elevation: 955, lat: 50.0092, lon: 16.7101 },
    dole: { elevation: 554, lat: 50.0059, lon: 16.7324 },
  },
  summit: { name: 'Buková hora', at: 'na Bukové hoře' },
  // Orličky 570 m: průměr ledna a února 2016 až 2025; Suchý vrch 995 m: leden a únor 2026 a konec prosince 2026 (obojí ČHMÚ)
  usualSnow: [{ elevation: 570, cm: 14 }, { elevation: 995, cm: 25 }],
  // na Areálu je celá delší strana z Červené Vody, na Čenkovice je vidět z Celku a z vlastního pohledu; obě strany naráz ukáže jen pohled ze severu
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 560, z: 440, lift: 0, dist: 4200, az: 112, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 100, lift: -90, dist: 8300, az: 35, pitch: 28 } },
    { id: 'cervena-voda', name: 'Červená Voda', shot: { x: 1040, z: 515, lift: 15, dist: 1850, az: 80, pitch: 20 } },
    { id: 'cenkovice', name: 'Čenkovice', shot: { x: -930, z: -50, lift: 10, dist: 2400, az: -48, pitch: 22 } },
  ],
  nordic: {
    name: 'Hřeben', view: { x: 0, z: -500, lift: 0, dist: 6000, az: 160, pitch: 36 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/orlicke-hory' },
    tips: [
      { name: 'Lanovkou na hřeben', note: 'běžkaře vyveze lanovka a zpátky je to z\u00a0kopce', url: BEZKY },
      { name: 'Hřebenové trasy kolem Bukové hory', note: 'podle areálu přes 60\u00a0km mírných cest, upravují se na klasiku i\u00a0bruslení', url: BEZKY },
      { name: 'Parkování', note: 'v\u00a0Červené Vodě zdarma, v\u00a0Čenkovicích vybírá poplatek obec', url: BEZKY },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovky a\u00a0vleky, výška sněhu a\u00a0provozní doba obou stran hory. Kdy stav naposledy změnil, areál neuvádí. Porovnáváme ho proto s\u00a0titulky novinek a\u00a0s\u00a0úvodní stránkou, a\u00a0když si odporují, stav neukazujeme',
};
