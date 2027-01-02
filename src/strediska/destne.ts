import type { Stredisko } from './typy.ts';

export const destne: Stredisko = {
  slug: 'destne', path: '/destne', name: 'Deštné', region: 'v Orlických horách', at: 'v Deštném', from: 'z Deštného', mountains: 'Orlické hory',
  description: 'Živá 3D mapa Skicentra Deštné v Orlických horách: otevřené sjezdovky a lanovky, sníh a teplota z měření, předpověď po hodinách a šest webkamer.',
  web: { name: 'Skicentrum Deštné', host: 'destne.cz', url: 'https://destne.cz', news: 'https://destne.cz/aktuality' },
  center: { lat: 50.308, lon: 16.3715 }, size: 5120,
  levels: {
    vrchol: { elevation: 1105, lat: 50.3031, lon: 16.3965 },
    nahore: { elevation: 872, lat: 50.2929, lon: 16.3716 },
    dole: { elevation: 664, lat: 50.299, lon: 16.3662 },
  },
  summit: { name: 'Velká Deštná', at: 'na Velké Deštné' },
  usualSnow: [{ elevation: 656, cm: 20 }, { elevation: 1105, cm: 60 }],
  // zkušenost místních z komentáře na Facebooku, 1. 1. 2027; druhý den seděla: nárazy přes 90 km/h od 227 do 255° a areál jezdil
  windLocal: { calm: { from: 168, to: 258, say: 'Od jihu a jihozápadu ale vítr areál většinou netrápí.' }, worst: { from: 22, to: 68, say: 'Vítr od severovýchodu je pro areál nejhorší.' } },
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -300, z: 1330, lift: 64, dist: 1960, az: -13, pitch: 16.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 40, z: 120, lift: -90, dist: 8300, az: -31, pitch: 27 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: 1880, z: 696, lift: 30, dist: 1500, az: 78, pitch: 15.5 } },
    { id: 'udoli', name: 'Údolí', shot: { x: -1180, z: 420, lift: 30, dist: 2100, az: -38, pitch: 23 } },
  ],
  nordic: { name: 'Hřeben', tips: [{ name: 'Hřeben: Jelenka a Homole', note: 'kdy tam naposledy jela rolba', url: '/hreben' }], view: { x: 1330, z: -430, lift: 0, dist: 5600, az: -84, pitch: 33 } },
  sourceNote: 'otevřené sjezdovky a vleky, plán provozu, denní zpráva, pět kamer',
};
