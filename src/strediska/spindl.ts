import type { Stredisko } from './typy.ts';

export const spindl: Stredisko = {
  slug: 'spindl', path: '/spindl', name: 'Špindlerův Mlýn', region: 'v Krkonoších', at: 've Špindlerově Mlýně', from: 'ze Špindlerova Mlýna',
  description: 'Živá 3D mapa Skiareálu Špindlerův Mlýn v Krkonoších: otevřené sjezdovky a lanovky, sníh na tratích, měřená teplota a předpověď po hodinách.',
  web: { name: 'Skiareál Špindlerův Mlýn', host: 'skiareal.cz', url: 'https://www.skiareal.cz', news: 'https://www.skiareal.cz/resort/zima/aktuality' },
  center: { lat: 50.7362, lon: 15.5995 }, size: 8000,
  levels: {
    // Medvědín i Pláň převyšuje hřeben; nahoře měří Labská bouda, předpověď proto počítáme pro ni
    vrchol: { elevation: 1320, lat: 50.7699, lon: 15.5449 },
    // šestisedačka innogy line Svatý Petr
    nahore: { elevation: 1183, lat: 50.707, lon: 15.6165 },
    dole: { elevation: 743, lat: 50.7206, lon: 15.6124 },
  },
  summit: { name: 'Labská bouda', at: 'na Labské boudě' },
  usualSnow: [{ elevation: 743, cm: 25 }, { elevation: 1115, cm: 80 }, { elevation: 1320, cm: 120 }],
  views: [
    { id: 'areal', name: 'Svatý Petr', shot: { x: 730, z: 2280, lift: 60, dist: 3900, az: -8, pitch: 18.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 200, lift: -90, dist: 13500, az: -25, pitch: 28 } },
    { id: 'medvedin', name: 'Medvědín', shot: { x: -350, z: -100, lift: 40, dist: 3600, az: 115, pitch: 20 } },
    { id: 'misecky', name: 'Mísečky', shot: { x: -1700, z: -50, lift: 30, dist: 2700, az: -135, pitch: 20 } },
    { id: 'labska', name: 'Labská', shot: { x: -1620, z: 1830, lift: 20, dist: 2700, az: 122, pitch: 24 } },
  ],
  nordic: null,
  sourceNote: 'otevřené sjezdovky a lanovky, sníh na tratích, provozní doba',
};
