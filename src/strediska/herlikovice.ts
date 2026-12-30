import type { Stredisko } from './typy.ts';

export const herlikovice: Stredisko = {
  slug: 'herlikovice', path: '/herlikovice', name: 'Herlíkovice', region: 'v Krkonoších', at: 'v Herlíkovicích', from: 'z Herlíkovic', mountains: 'Krkonoše',
  description: 'Živá 3D mapa Skiareálu Herlíkovice – Bubákov u Vrchlabí: otevřené sjezdovky a lanovky, sníh, teplota, předpověď a běžecké trasy v okolí.',
  web: { name: 'Skiareál Herlíkovice', host: 'herlikovice.cz', url: 'https://www.herlikovice.cz', news: 'https://www.herlikovice.cz/zima/lyze-a-snowboard/' },
  center: { lat: 50.655, lon: 15.59 }, size: 5120,
  levels: {
    vrchol: { elevation: 1019, lat: 50.6582, lon: 15.5723 },
    // čtyřsedačka Herlíkovice – Žalý
    nahore: { elevation: 1004, lat: 50.6581, lon: 15.5754 },
    // dolní stanice Bubákova: leží níž než ta pod Žalým a areál u ní měří teplotu
    dole: { elevation: 552, lat: 50.6525, lon: 15.6028 },
  },
  summit: { name: 'Přední Žalý', at: 'na Předním Žalém' },
  usualSnow: [{ elevation: 550, cm: 20 }, { elevation: 800, cm: 45 }, { elevation: 1019, cm: 75 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 40, z: -20, lift: -15, dist: 4200, az: 120, pitch: 25 } },
    { id: 'celek', name: 'Celek', shot: { x: -150, z: 100, lift: -60, dist: 8600, az: 118, pitch: 30 } },
    { id: 'zaly', name: 'Žalý', shot: { x: -260, z: -340, lift: -20, dist: 3250, az: 85, pitch: 21 } },
    { id: 'bubakov', name: 'Bubákov', shot: { x: 440, z: 330, lift: 0, dist: 2450, az: 82, pitch: 22 } },
  ],
  nordic: {
    name: 'Okolí', top: 'Přední Žalý', view: { x: 50, z: 250, lift: 0, dist: 8400, az: 168, pitch: 42 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/krkonose' },
    tips: [
      { name: 'Ze Žalého na Křížovky a do Benecka', note: 'na Křížovky 14 km, do Benecka 6,2 km, z Herlíkovic na Horní Mísečky 7 km', url: 'https://www.herlikovice.cz/zima/bezky/' },
      { name: 'Běžecký areál Benecko', note: '4 km, převýšení 99\u00a0m, závodní okruhy a trasa k Žalému', url: 'https://www.krkonose.eu/bezecky-lyzarsky-areal-benecko' },
      { name: 'Strážné, Dolní Dvůr a Vrchlabí', note: '17,8 km, mírný terén i pro začátečníky', url: 'https://www.krkonose.eu/bezecke-trate-strazne-dolni-dvur-lanov-vrchlabi' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, výška sněhu, provozní doba, teplota u horní stanice Žalého a dolní stanice Bubákova; teploty jsou z\u00a0mapy Holidayinfo (© Sitour CZ), kterou má areál na svém webu',
};
