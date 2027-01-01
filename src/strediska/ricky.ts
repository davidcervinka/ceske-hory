import type { Stredisko } from './typy.ts';

export const ricky: Stredisko = {
  slug: 'ricky', path: '/ricky', name: 'Říčky', region: 'v Orlických horách', at: 'v Říčkách', from: 'z Říček', mountains: 'Orlické hory',
  description: 'Živá 3D mapa Ski centra Říčky v Orlických horách: otevřené sjezdovky a lanovka, sníh na tratích, teplota nahoře i dole, předpověď a běžecké stopy.',
  web: { name: 'Ski centrum Říčky', host: 'skiricky.cz', url: 'https://skiricky.cz', news: 'https://skiricky.cz/' },
  center: { lat: 50.2265, lon: 16.46 }, size: 5120,
  levels: {
    vrchol: { elevation: 991, lat: 50.2346, lon: 16.4496 },
    nahore: { elevation: 986, lat: 50.2333, lon: 16.4493 },
    dole: { elevation: 742, lat: 50.2256, lon: 16.4605 },
  },
  summit: { name: 'Zakletý', at: 'na Zakletém' },
  usualSnow: [{ elevation: 640, cm: 20 }, { elevation: 990, cm: 50 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -370, z: -280, lift: 0, dist: 2250, az: 118, pitch: 23 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 120, lift: -90, dist: 8300, az: 152, pitch: 27 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: -760, z: -720, lift: 30, dist: 1500, az: 165, pitch: 15.5 } },
    { id: 'udoli', name: 'Údolí', shot: { x: -230, z: 150, lift: 60, dist: 2900, az: 168, pitch: 15 } },
  ],
  nordic: { name: 'Hřeben', tips: [{ name: 'Hřeben: Jelenka a Homole', note: 'kdy tam naposledy jela rolba', url: '/hreben' }], view: { x: 350, z: -1080, lift: 0, dist: 5400, az: -150, pitch: 35 } },
  sourceNote: 'otevřené sjezdovky a vleky, výška a druh sněhu na tratích, denní zpráva, teplota u obou stanic lanovky',
};
