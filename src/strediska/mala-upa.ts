import type { Stredisko } from './typy.ts';

const TRATE = 'https://www.skimu.cz/zima/bezecke-trate';
export const malaUpa: Stredisko = {
  slug: 'mala-upa', path: '/mala-upa', name: 'Malá Úpa', region: 'v Krkonoších', at: 'v Malé Úpě', from: 'z Malé Úpy', mountains: 'Krkonoše',
  description: 'Živá 3D mapa skiareálu Malá Úpa v Krkonoších: otevřené sjezdovky a vleky na Pomezkách a U Kostela, sníh, předpověď na týden a běžecké trasy.',
  web: { name: 'Skiareál Malá Úpa', host: 'skimu.cz', url: 'https://www.skimu.cz', news: 'https://www.skimu.cz/novinky' },
  center: { lat: 50.7375, lon: 15.817 }, size: 5120,
  levels: {
    vrchol: { elevation: 1284, lat: 50.7529, lon: 15.7922 },
    // vlek Pomezky končí na Lesním hřebeni, pár set metrů pod Čelem
    nahore: { elevation: 1248, lat: 50.7538, lon: 15.8167 },
    // U Kostela 1000: nejnižší místo areálu
    dole: { elevation: 997, lat: 50.7284, lon: 15.8176 },
  },
  summit: { name: 'Tabule', at: 'na Tabuli' },
  // stejné hodnoty jako u sousední Pece
  usualSnow: [{ elevation: 600, cm: 20 }, { elevation: 1000, cm: 65 }, { elevation: 1297, cm: 110 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 230, z: -230, lift: 0, dist: 5150, az: 210, pitch: 25 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -90, dist: 8600, az: 200, pitch: 30 } },
    { id: 'pomezky', name: 'Pomezky', shot: { x: 210, z: -800, lift: 0, dist: 3500, az: 188, pitch: 25 } },
    { id: 'kostel', name: 'U Kostela', shot: { x: 480, z: 900, lift: 0, dist: 2300, az: 262, pitch: 24 } },
  ],
  nordic: {
    name: 'Okruhy', top: 'Tabule', view: { x: -200, z: 350, lift: 0, dist: 8900, az: 200, pitch: 40 },
    report: { name: 'webu areálu', url: TRATE, say: 'Které tratě jsou v provozu, píše areál na svém webu. Kdy naposledy jela rolba, neuvádí.' },
    tips: [
      { name: 'Okruh Haida', note: '6\u00a0km kolem vrchu Haida', url: TRATE },
      { name: 'Okruh Kraví hora', note: '3\u00a0km lesem, z\u00a0Pomezek a zpátky 10\u00a0km', url: TRATE },
      { name: 'Magistrála z\u00a0Pomezních Bud ke\u00a0Kostelu', note: '2,5\u00a0km pravidelně upravované trasy', url: TRATE },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, provozní doba, výška sněhu a upozornění areálu. Kdy stav naposledy změnil, areál neuvádí',
};
