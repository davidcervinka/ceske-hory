import type { Stredisko } from './typy.ts';

export const mladeBuky: Stredisko = {
  slug: 'mlade-buky', path: '/mlade-buky', name: 'Mladé Buky', region: 'v Krkonoších', at: 'v Mladých Bukách', from: 'z Mladých Buků', mountains: 'Krkonoše',
  description: 'Živá 3D mapa skiareálu Mladé Buky v Krkonoších: otevřené sjezdovky a vleky, večerní lyžování, výška sněhu, plán provozu a předpověď počasí na týden.',
  web: { name: 'Skiareál Mladé Buky', host: 'mladebuky.cz', url: 'https://mladebuky.cz/lyzarske-centrum-ski-buky/', news: 'https://mladebuky.cz/lyzarske-centrum-ski-buky/' },
  center: { lat: 50.599, lon: 15.846 }, size: 5120,
  levels: {
    // nejvyšší kóta kopce hned nad horní stanicí; bod se jménem v mapách leží o 350 m jižněji a o pět metrů níž
    vrchol: { elevation: 588, lat: 50.59607, lon: 15.84797 },
    // lanovka Buky
    nahore: { elevation: 586, lat: 50.59642, lon: 15.84842 },
    dole: { elevation: 478, lat: 50.60098, lon: 15.84574 },
  },
  summit: { name: 'Pekelský vrch', at: 'na Pekelském vrchu' },
  // průměr ledna a února v zimách 2016 až 2025 na stanicích ČHMÚ Trutnov (437 m) a Žacléř (644 m)
  usualSnow: [{ elevation: 437, cm: 6 }, { elevation: 644, cm: 12 }],
  // areál má jen 400 × 500 m, proto jsou záběry mnohem blíž než jinde
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 15, z: -35, lift: 0, dist: 990, az: -39, pitch: 16.5 } },
    { id: 'kidpark', name: 'Kidpark', shot: { x: -128, z: -192, lift: 0, dist: 310, az: 38, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -90, dist: 7800, az: -20, pitch: 28 } },
  ],
  // upravované stopy v okolí nejsou ani v OpenStreetMap
  nordic: null,
  sourceNote: 'otevřené sjezdovky a\u00a0vleky, rozpis provozu na dva týdny, večerní lyžování a\u00a0výška sněhu. Sníh areál měří jednou za pár dní, proto u\u00a0něj píšeme datum a\u00a0čísla starší než týden vynecháváme',
};
