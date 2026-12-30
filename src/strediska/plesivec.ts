import type { Stredisko } from './typy.ts';

export const plesivec: Stredisko = {
  slug: 'plesivec', path: '/plesivec', name: 'Plešivec', region: 'v Krušných horách', at: 'na Plešivci', from: 'z Plešivce', mountains: 'Krušné hory',
  description: 'Živá 3D mapa Skiareálu Plešivec v Krušných horách: otevřené sjezdovky a lanovky, večerní lyžování, teplota na vrcholu, předpověď na týden a běžecké trasy.',
  web: { name: 'Skiareál Plešivec', host: 'plesivec.cz', url: 'https://www.plesivec.cz', news: 'https://www.plesivec.cz/areal-a-z/aktualne-z-arealu/' },
  center: { lat: 50.357, lon: 12.8308 }, size: 5120,
  levels: {
    vrchol: { elevation: 1028, lat: 50.3556, lon: 12.8394 },
    // čtyřsedačka Pstruží, nejdelší lanovka areálu
    nahore: { elevation: 1012, lat: 50.355, lon: 12.8386 },
    dole: { elevation: 708, lat: 50.3469, lon: 12.8245 },
  },
  summit: { name: 'Plešivec', at: 'na Plešivci' },
  // stejná křivka jako u sousedního Klínovce, jen do výšky Plešivce
  usualSnow: [{ elevation: 750, cm: 25 }, { elevation: 1000, cm: 55 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 40, z: 190, lift: 0, dist: 3300, az: -92, pitch: 26 } },
    { id: 'abertamy', name: 'Renata', shot: { x: 650, z: -250, lift: 0, dist: 1400, az: -46, pitch: 29 } },
    { id: 'pstruzi', name: 'Pstruží', shot: { x: -110, z: 700, lift: 0, dist: 3500, az: -124, pitch: 30 } },
    { id: 'celek', name: 'Celek', shot: { x: -100, z: 60, lift: -60, dist: 7300, az: -78, pitch: 33 } },
  ],
  nordic: {
    name: 'Běžky', top: 'Vrchol', view: { x: 350, z: -1250, lift: 0, dist: 4900, az: -82, pitch: 42 },
    // na jejich mapě je i čas poslední úpravy, číst ji ale zatím neumíme
    report: { name: 'Krušné hory aktivně', url: 'https://www.krusnehoryaktivne.cz/mapa/#oblast=pernink' },
    tips: [
      { name: 'Pernink – Abertamy', note: 'mapa stop v nejbližší oblasti', url: 'https://www.krusnehoryaktivne.cz/mapa/#oblast=pernink' },
      { name: 'Boží Dar – Jáchymov', note: 'sousední oblast, leží výš', url: 'https://www.krusnehoryaktivne.cz/mapa/#oblast=bozidar' },
      { name: 'Zprávy z tras', note: 'co se upravilo a kde se dá jet', url: 'https://www.krusnehoryaktivne.cz/trate/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, provozní doba, večerní lyžování a výška sněhu z webu areálu, teploty na vrcholu z mapy areálu od Holidayinfo (© Sitour CZ), kterou má areál na svém webu',
};
