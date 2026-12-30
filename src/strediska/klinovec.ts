import type { Stredisko } from './typy.ts';

export const klinovec: Stredisko = {
  slug: 'klinovec', path: '/klinovec', name: 'Klínovec', region: 'v Krušných horách', at: 'na Klínovci', from: 'z Klínovce', mountains: 'Krušné hory',
  description: 'Živá 3D mapa Klínovce, Neklidu a Božího Daru: otevřené sjezdovky a lanovky, večerní lyžování, teplota, vítr, předpověď a běžecké stopy.',
  web: { name: 'Skiareál Klínovec', host: 'klinovec.cz', url: 'https://klinovec.cz', news: 'https://klinovec.cz/aktualne-z-klinovce/' },
  center: { lat: 50.3981, lon: 12.9535 }, size: 6000,
  levels: {
    vrchol: { elevation: 1244, lat: 50.3962, lon: 12.968 },
    // čtyřsedačka CineStar Express na severní straně, u obou stanic má areál teploměr
    nahore: { elevation: 1237, lat: 50.3963, lon: 12.969 },
    dole: { elevation: 955, lat: 50.4057, lon: 12.978 },
  },
  summit: { name: 'Klínovec', at: 'na Klínovci' },
  usualSnow: [{ elevation: 750, cm: 25 }, { elevation: 1000, cm: 55 }, { elevation: 1240, cm: 90 }],
  views: [
    { id: 'areal', name: 'Sever', shot: { x: 1480, z: -340, lift: 20, dist: 3300, az: 14, pitch: 25 } },
    { id: 'jachymov', name: 'Jáchymov', shot: { x: 80, z: 860, lift: 30, dist: 3900, az: -128, pitch: 24 } },
    { id: 'neklid', name: 'Neklid', shot: { x: -1270, z: -400, lift: 20, dist: 2150, az: 8, pitch: 31 } },
    { id: 'bozi-dar', name: 'Boží Dar', shot: { x: -1620, z: -1260, lift: 0, dist: 2300, az: -62, pitch: 30 } },
    { id: 'celek', name: 'Celek', shot: { x: -50, z: 0, lift: -60, dist: 9800, az: 12, pitch: 36 } },
  ],
  nordic: {
    name: 'Běžky', top: 'Vrchol', view: { x: -500, z: -560, lift: 0, dist: 9300, az: 8, pitch: 50 },
    // na jejich mapě je i čas poslední úpravy, číst ji ale zatím neumíme
    report: { name: 'Krušné hory aktivně', url: 'https://www.krusnehoryaktivne.cz/' },
    tips: [
      { name: 'Boží Dar – Klínovec', note: '5 km', url: 'https://www.bozidar.cz/cs/aktivity/zimni/bezecke-lyzovani.html' },
      { name: 'Okruh Karlův běh', note: '20 km z Božího Daru', url: 'https://www.bozidar.cz/cs/aktivity/zimni/bezecke-lyzovani.html' },
      { name: 'Špičácký okruh', note: '6 km pro bruslení', url: 'https://www.bozidar.cz/cs/aktivity/zimni/bezecke-lyzovani.html' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, provozní doba, večerní lyžování, výška sněhu, teploty u stanic CineStar Express',
};
