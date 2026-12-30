import type { Stredisko } from './typy.ts';

export const kouty: Stredisko = {
  slug: 'kouty', path: '/kouty', name: 'Kouty', region: 'v Jeseníkách', at: 'v Koutech', from: 'z Koutů', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa Skiareálu Kouty v Jeseníkách: otevřené sjezdovky, lanovka a vleky, večerní lyžování, předpověď na týden a běžecké trasy u Dlouhých strání.',
  web: { name: 'Skiareál Kouty', host: 'kouty.cz', url: 'https://kouty.cz', news: 'https://kouty.cz/provozni-doba/' },
  // střed je posunutý k jihovýchodu, aby se na desku vešel i Mravenečník s horní nádrží Dlouhých strání
  center: { lat: 50.089, lon: 17.133 }, size: 5120,
  levels: {
    vrchol: { elevation: 1344, lat: 50.0717, lon: 17.1453 },
    // šestisedačka Medvědí hora
    nahore: { elevation: 1093, lat: 50.0864, lon: 17.139 },
    dole: { elevation: 609, lat: 50.0991, lon: 17.1216 },
  },
  summit: { name: 'Mravenečník', at: 'na Mravenečníku' },
  usualSnow: [{ elevation: 560, cm: 15 }, { elevation: 1100, cm: 50 }, { elevation: 1350, cm: 80 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -480, z: -540, lift: 0, dist: 4400, az: -50, pitch: 19 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 100, lift: -90, dist: 8300, az: -35, pitch: 27 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: 260, z: 100, lift: 40, dist: 2450, az: -54, pitch: 14 } },
    { id: 'strane', name: 'Dlouhé stráně', shot: { x: 1760, z: 1500, lift: 30, dist: 3300, az: -24, pitch: 23 } },
  ],
  nordic: {
    name: 'Mravenečník', view: { x: 900, z: 1050, lift: 0, dist: 5600, az: -35, pitch: 32 },
    report: { name: 'mapy Jdeme na běžky', url: 'https://jeseniky.jdemenabezky.cz/?lng=17.15&lat=50.08&z=14&layers=624,13,646,743' },
    tips: [
      { name: 'Okruh Mravenečník', note: '15\u00a0km od horní stanice lanovky a zpátky', url: 'https://kouty.cz/bezkarske-trasy/' },
      { name: 'Okruh kolem horní nádrže', note: '2,5\u00a0km nad přečerpávací elektrárnou Dlouhé stráně', url: 'https://kouty.cz/bezkarske-trasy/' },
      { name: 'Běžkařský skipas', note: 'třikrát lanovkou tam a zpátky, ceny na webu areálu', url: 'https://kouty.cz/cenik/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky z\u00a0tabulky na webu areálu. Které vleky jedou a kdy je večerní lyžování, píše areál jen větou na stránce s provozní dobou; vlek, který v ní není, má stav neznámý. Výšku sněhu má areál v mapě od holidayinfo.cz (© Sitour CZ)',
};
