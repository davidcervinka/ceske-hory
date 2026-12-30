import type { Stredisko } from './typy.ts';

const STOPY = 'https://www.krusnehoryaktivne.cz/mapa/#oblast=bublava';
export const bublava: Stredisko = {
  slug: 'bublava', path: '/bublava', name: 'Bublava', region: 'v Krušných horách', at: 'na Bublavě', from: 'z Bublavy', mountains: 'Krušné hory',
  description: 'Živá 3D mapa Ski Centra Bublava-Stříbrná v Krušných horách: otevřené sjezdovky, lanovka a vleky, večerní lyžování, předpověď na týden a běžecké trasy.',
  web: { name: 'Ski Centrum Bublava-Stříbrná', host: 'bublava.cz', url: 'https://www.bublava.cz/cs', news: 'https://www.bublava.cz/cs/novinky' },
  center: { lat: 50.3695, lon: 12.5134 }, size: 5120,
  levels: {
    // Kamenáč na hranici je nejvyšší kopec na desce; Olověný vrch, ze kterého se lyžuje, má jen o dva metry víc než horní stanice
    vrchol: { elevation: 936, lat: 50.38953, lon: 12.50882 },
    // čtyřsedačka Stříbrný potok, nejdelší v areálu; hned vedle ní nahoře končí i kotva z Bublavy
    nahore: { elevation: 800, lat: 50.36738, lon: 12.51212 },
    dole: { elevation: 616, lat: 50.37112, lon: 12.52132 },
  },
  summit: { name: 'Kamenáč', at: 'na Kamenáči' },
  // průměr ledna a února 1991–2025 z denních dat ČHMÚ: Oloví a Přebuz
  usualSnow: [{ elevation: 450, cm: 10 }, { elevation: 904, cm: 38 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 90, z: 60, lift: 0, dist: 2300, az: 20, pitch: 24 } },
    { id: 'bublava', name: 'Bublava', shot: { x: -170, z: 0, lift: 0, dist: 1500, az: 0, pitch: 24 } },
    { id: 'stribrna', name: 'Stříbrná', shot: { x: 230, z: 60, lift: 0, dist: 1700, az: 70, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -90, dist: 8500, az: 25, pitch: 30 } },
  ],
  nordic: {
    // od jihu: stopy stoupají přes Bublavu a hřeben ke Kamenáči na obzoru
    name: 'Běžky', top: 'Kamenáč', view: { x: -1000, z: -1150, lift: 0, dist: 5700, az: 163, pitch: 42 },
    // jejich mapa u každé stopy píše, kdy tudy jela rolba; data z ní nebereme, jen na ni odkazujeme
    report: { name: 'Krušné hory aktivně', url: STOPY },
    tips: [
      { name: 'Bublava – Přebuz – Rolava', note: 'mapa stop v nejbližší oblasti', url: STOPY },
      { name: 'Zprávy z tras', note: 'co se upravilo a kde se dá jet', url: 'https://www.krusnehoryaktivne.cz/trate/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, provozní doba, výška sněhu a dny večerního lyžování; u teplot areál nepíše, kdo a kdy je měřil, proto je nebereme',
};
