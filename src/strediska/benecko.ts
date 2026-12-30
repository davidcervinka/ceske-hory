import type { Stredisko } from './typy.ts';

export const benecko: Stredisko = {
  slug: 'benecko', path: '/benecko', name: 'Benecko', region: 'v Krkonoších', at: 'na Benecku', from: 'z Benecka', mountains: 'Krkonoše',
  description: 'Živá 3D mapa Skiareálu Benecko pod Žalým: otevřené sjezdovky a vleky, výška sněhu, večerní lyžování, předpověď počasí a běžecké trasy v okolí.',
  web: { name: 'Skiareál Benecko', host: 'benecko.info', url: 'https://www.benecko.info/zima/skiareal-benecko/', news: 'https://www.benecko.info/zima/skiareal-benecko/provoz-lanovek-a-vleku/' },
  center: { lat: 50.664, lon: 15.551 }, size: 5120,
  levels: {
    // nejvyšší místo v desce; rozhledna stojí na nižším Předním Žalém
    vrchol: { elevation: 1036, lat: 50.6652, lon: 15.5685 },
    // čtyřsedačka Kejnos
    nahore: { elevation: 851, lat: 50.6626, lon: 15.5556 },
    dole: { elevation: 668, lat: 50.6579, lon: 15.548 },
  },
  summit: { name: 'Zadní Žalý', at: 'na Zadním Žalém' },
  // průměr ledna a února z denních měření ČHMÚ: Vrchlabí (posledních deset zim), Benecko (2016 až 2025), Dvoračky (2020 až 2025)
  usualSnow: [{ elevation: 482, cm: 9 }, { elevation: 780, cm: 33 }, { elevation: 1115, cm: 66 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 20, z: 10, lift: 0, dist: 3500, az: -83, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 200, z: 0, lift: -60, dist: 8500, az: -98, pitch: 30 } },
    { id: 'kejnos', name: 'Kejnos', shot: { x: 80, z: 400, lift: 0, dist: 2200, az: -112, pitch: 21 } },
    { id: 'family', name: 'Family aréna', shot: { x: -310, z: -400, lift: 0, dist: 1850, az: -76, pitch: 25 } },
  ],
  nordic: {
    name: 'Okruhy', top: 'Žalý', view: { x: 480, z: -640, lift: 0, dist: 7200, az: -115, pitch: 40 },
    // živý počet upravených kilometrů je v hlavičce stránky skiareálu, stránka o běžkách ho nemá
    report: { name: 'webu areálu', url: 'https://www.benecko.info/zima/skiareal-benecko/', say: 'Kolik kilometrů stop je upravených, píše areál na svém webu. Kdy naposledy jela rolba, neuvádí.' },
    tips: [
      { name: 'Běžecký areál Benecko', note: '4 km, převýšení 99\u00a0m, závodní okruhy a trasa k Žalému', url: 'https://www.krkonose.eu/bezecky-lyzarsky-areal-benecko' },
      { name: 'Trasy z Benecka', note: 'na Žalý, Rovinku a Horní Mísečky', url: 'https://www.benecko.info/zima/bezecke-lyzovani/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, výška a druh sněhu, provozní doba, večerní lyžování a poznámka areálu; data mu dodává Holidayinfo (© Sitour CZ)',
};
