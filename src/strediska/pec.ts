import type { Stredisko } from './typy.ts';

export const pec: Stredisko = {
  slug: 'pec', path: '/pec', name: 'Černá hora – Pec', region: 'v Krkonoších', at: 'na Černé hoře a v Peci', from: 'z Černé hory a z Pece', mountains: 'Krkonoše',
  description: 'Živá 3D mapa SkiResortu Černá hora – Pec: sjezdovky a lanovky v Janských Lázních, Peci, Velké Úpě a Černém Dole, sníh, teplota a předpověď.',
  web: { name: 'SkiResort Černá hora – Pec', host: 'skiresort.cz', url: 'https://www.skiresort.cz', news: 'https://www.skiresort.cz/informace/lanovky-a-vleky/' },
  center: { lat: 50.668, lon: 15.748 }, size: 9600,
  levels: {
    vrchol: { elevation: 1299, lat: 50.6528, lon: 15.7418 },
    // kabinka Černohorský Express z Janských Lázní
    nahore: { elevation: 1256, lat: 50.6481, lon: 15.7516 },
    dole: { elevation: 685, lat: 50.6314, lon: 15.7704 },
  },
  summit: { name: 'Černá hora', at: 'na Černé hoře' },
  usualSnow: [{ elevation: 600, cm: 20 }, { elevation: 1000, cm: 65 }, { elevation: 1297, cm: 110 }],
  views: [
    { id: 'areal', name: 'Černá hora', shot: { x: 1360, z: 3350, lift: 20, dist: 5100, az: 137, pitch: 25 } },
    { id: 'pec', name: 'Pec', shot: { x: -1830, z: -1430, lift: 30, dist: 4700, az: -8, pitch: 27 } },
    { id: 'upa', name: 'Velká Úpa', shot: { x: 1450, z: -3080, lift: 20, dist: 3300, az: 165, pitch: 23 } },
    { id: 'dul', name: 'Černý Důl', shot: { x: -3060, z: 3100, lift: 10, dist: 3000, az: 170, pitch: 25 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 300, lift: -90, dist: 17000, az: 162, pitch: 34 } },
  ],
  nordic: {
    name: 'Okruhy', view: { x: 200, z: -200, lift: 0, dist: 11500, az: 175, pitch: 44 },
    report: { name: 'webu SkiResortu', url: 'https://www.skiresort.cz/aktivity/bezecke-trate/', say: 'Které trasy jsou upravené, píše areál na svém webu. Kdy naposledy jela rolba, neuvádí.' },
    tips: [
      { name: 'Okruhy Černá hora', note: 'velký 12 km, malý 4 km, nahoru kabinkou', url: 'https://www.skiresort.cz/aktivity/bezecke-trate/' },
      { name: 'Okruh Světlá hora', note: '14 km', url: 'https://www.skiresort.cz/aktivity/bezecke-trate/' },
      { name: 'Krkonošská magistrála', note: '71 km po hřebenech z Harrachova do Žacléře', url: 'https://www.krkonose.eu/bezkarske-trasy' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, provozní doba, večerní lyžování a sníh po částech areálu; zdroj dat: www.holidayinfo.cz, (c) Sitour CZ',
};
