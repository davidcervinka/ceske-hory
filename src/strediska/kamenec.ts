import type { Stredisko } from './typy.ts';

export const kamenec: Stredisko = {
  slug: 'kamenec', path: '/kamenec', name: 'Kamenec', region: 'v Jablonci nad Jizerou', at: 'na Kamenci', from: 'z Kamence', mountains: 'Krkonoše',
  description: 'Živá 3D mapa skiareálu Kamenec v Jablonci nad Jizerou: otevřené sjezdovky a vleky, večerní lyžování, teploty nahoře i dole, sníh a předpověď na týden.',
  web: { name: 'Skiareál Kamenec', host: 'skikamenec.cz', url: 'https://skikamenec.cz', news: 'https://skikamenec.cz/' },
  center: { lat: 50.697, lon: 15.4206 }, size: 5120,
  levels: {
    vrchol: { elevation: 688, lat: 50.69346, lon: 15.41608 },
    // LV 1000, jediný vlek od parkoviště až nahoru; Tatrapoma jezdí jen v horní polovině svahu
    nahore: { elevation: 679, lat: 50.69354, lon: 15.41714 },
    dole: { elevation: 454, lat: 50.70123, lon: 15.42305 },
  },
  summit: { name: 'Kamenec', at: 'na Kamenci' },
  // průměr ledna a února z denních měření ČHMÚ: Semily 2017 až 2025 a Vysoké nad Jizerou 2016 až 2025
  usualSnow: [{ elevation: 370, cm: 7 }, { elevation: 695, cm: 21 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 20, z: -90, lift: 0, dist: 2350, az: 20, pitch: 18 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -60, dist: 8200, az: 25, pitch: 27 } },
    { id: 'nahore', name: 'Horní svah', shot: { x: -60, z: 150, lift: 0, dist: 1450, az: 30, pitch: 17 } },
    { id: 'dole', name: 'Od parkoviště', shot: { x: 110, z: -270, lift: 0, dist: 1300, az: 14, pitch: 20 } },
  ],
  // areál uvádí 4 km dlouhou trať Kamenecká, její stopa ale v OSM není a z jeho mapy ji převzít nemůžeme; stav, který k ní píše, je ve zprávě areálu
  nordic: null,
  sourceNote: 'otevřené sjezdovky a vleky, výška sněhu, provozní doba a dny s večerním lyžováním, k tomu teploty z vlastních teploměrů u horní a dolní stanice. Kdy stav sjezdovek naposledy změnil, areál neuvádí',
};
