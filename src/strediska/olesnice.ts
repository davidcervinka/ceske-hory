import type { Stredisko } from './typy.ts';

export const olesnice: Stredisko = {
  slug: 'olesnice', path: '/olesnice', name: 'Olešnice', region: 'v Orlických horách', at: 'v Olešnici', from: 'z Olešnice', mountains: 'Orlické hory',
  description: 'Živá 3D mapa Skiareálu Olešnice v Orlických horách: hlášení o provozu, večerní lyžování, předpověď po hodinách a běžecké trasy kolem Vrchmezí.',
  web: { name: 'Skiareál Olešnice', host: 'skiolesnice.cz', url: 'https://www.skiolesnice.cz', news: 'https://www.skiolesnice.cz/' },
  // střed je 1,3 km východně od areálu: na desku se tak vejde i hřeben s Vrchmezím a běžecké trasy z Čihalky
  center: { lat: 50.358, lon: 16.3265 }, size: 5120,
  levels: {
    vrchol: { elevation: 1084, lat: 50.35325, lon: 16.36063 },
    nahore: { elevation: 730, lat: 50.35836, lon: 16.3091 },
    dole: { elevation: 646, lat: 50.36239, lon: 16.30657 },
  },
  summit: { name: 'Vrchmezí', at: 'na Vrchmezí' },
  // průměr ledna a února z denních měření ČHMÚ na hřebeni Orlických hor: Rokytnice a Zdobnice 1996 až 2025, Luisino údolí 2003 až 2025
  usualSnow: [{ elevation: 577, cm: 20 }, { elevation: 671, cm: 39 }, { elevation: 875, cm: 47 }],
  // svah klesá k severu, proto se na něj díváme od severu
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -1300, z: -270, lift: 0, dist: 1350, az: -22, pitch: 30 } },
    { id: 'celek', name: 'Celek', shot: { x: 100, z: -100, lift: -60, dist: 8300, az: -58, pitch: 28 } },
    { id: 'kotvy', name: 'Kotvy', shot: { x: -1330, z: -300, lift: 0, dist: 760, az: 20, pitch: 24 } },
    { id: 'vrchmezi', name: 'Vrchmezí', shot: { x: 2200, z: 500, lift: 30, dist: 2600, az: -70, pitch: 20 } },
  ],
  nordic: { name: 'Hřeben', view: { x: 1500, z: 0, lift: 0, dist: 6300, az: -62, pitch: 38 } },
  sourceNote: 'jestli je areál v provozu, provozní doba, večerní lyžování, půjčovna a škola. Které sjezdovky a vleky jedou, areál nepíše a nepíše ani výšku sněhu. Čísla a názvy sjezdovek na mapě jsou naše',
};
