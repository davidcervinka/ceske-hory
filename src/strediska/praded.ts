import type { Stredisko } from './typy.ts';

export const praded: Stredisko = {
  slug: 'praded', path: '/praded', name: 'Praděd', region: 'v Jeseníkách', at: 'na Pradědu', from: 'z Pradědu', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa skiareálu Praděd – Ovčárna v Jeseníkách: otevřené sjezdovky a vleky, výška sněhu, teplota a vítr na vrcholu, předpověď a běžecké trasy.',
  web: { name: 'Resort Praděd', host: 'resortpraded.cz', url: 'https://www.resortpraded.cz', news: 'https://www.resortpraded.cz/ski-areal/' },
  center: { lat: 50.073, lon: 17.234 }, size: 5120,
  levels: {
    vrchol: { elevation: 1491, lat: 50.0832, lon: 17.2304 },
    // pět samostatných vleků, hlavní lanovka tu není: nahoře je horní stanice vleku B, nejvyšší místo areálu, dole dolní stanice vleku A, místo nejnižší
    nahore: { elevation: 1440, lat: 50.0661, lon: 17.2349 },
    dole: { elevation: 1235, lat: 50.0744, lon: 17.2374 },
  },
  summit: { name: 'Praděd', at: 'na Pradědu' },
  // odhad jen pro kreslení, když Malý Děd i Jelení studánka mlčí
  usualSnow: [{ elevation: 870, cm: 30 }, { elevation: 1240, cm: 80 }, { elevation: 1490, cm: 110 }],
  naturalSnow: true,
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 20, z: 90, lift: 0, dist: 3600, az: 67, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -60, dist: 8200, az: 80, pitch: 29 } },
    { id: 'petrovy-kameny', name: 'Petrovy kameny', shot: { x: 260, z: 380, lift: 10, dist: 2000, az: 38, pitch: 24 } },
    { id: 'vaclavak', name: 'Velký Václavák', shot: { x: -480, z: -560, lift: 10, dist: 1500, az: 130, pitch: 24 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: -300, z: -1000, lift: 30, dist: 2100, az: 125, pitch: 17 } },
  ],
  nordic: {
    name: 'Hřeben', view: { x: -350, z: -200, lift: 0, dist: 5600, az: 130, pitch: 36 },
    // areál na tuhle mapu odkazuje sám, kvůli tomu, kde a jak čerstvě jsou stopy upravené
    report: { name: 'zimní Mapy.com', url: 'https://mapy.com/cs/zimni?x=17.2300&y=50.0800&z=13' },
    tips: [
      { name: 'Z Ovčárny na Praděd', note: '4\u00a0km, méně náročná trasa, na závěr stoupání k vysílači', url: 'https://www.resortpraded.cz/ski-areal/bezecke-lyzovani/' },
      { name: 'Z Ovčárny ke Švýcárně a zpátky', note: '9\u00a0km, méně náročná trasa, převýšení nejvýš 126\u00a0m', url: 'https://www.resortpraded.cz/ski-areal/bezecke-lyzovani/' },
      { name: 'Přes Švýcárnu na Červenohorské sedlo', note: '24\u00a0km tam a zpátky, náročná délkou i převýšením', url: 'https://www.resortpraded.cz/ski-areal/bezecke-lyzovani/' },
      { name: 'Kolem Petrových kamenů na Skřítek', note: '30\u00a0km tam a zpátky přes Jelení studánku, náročná', url: 'https://www.resortpraded.cz/ski-areal/bezecke-lyzovani/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, výška sněhu, provozní doba a čas poslední aktualizace',
};
