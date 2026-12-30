import type { Stredisko } from './typy.ts';

export const harrachov: Stredisko = {
  slug: 'harrachov', path: '/harrachov', name: 'Harrachov', region: 'v Krkonoších', at: 'v Harrachově', from: 'z Harrachova', mountains: 'Krkonoše',
  description: 'Živá 3D mapa skiareálu Harrachov v Krkonoších: sjezdovky a lanovky na Čertovu horu, večerní lyžování, sníh, teplota, předpověď a běžky.',
  web: { name: 'Sportovní areál Harrachov', host: 'skiareal.com', url: 'https://skiareal.com/sjezdovky/', news: 'https://skiareal.com/' },
  center: { lat: 50.766, lon: 15.434 }, size: 5120,
  levels: {
    vrchol: { elevation: 1022, lat: 50.761727, lon: 15.4304 },
    // lanovka Delta z centra, nejdelší v areálu; nahoře končí i Alfa z Rýžoviště
    nahore: { elevation: 1022, lat: 50.7617, lon: 15.4295 },
    dole: { elevation: 666, lat: 50.7726, lon: 15.4257 },
  },
  summit: { name: 'Čertova hora', at: 'na Čertově hoře' },
  // stejné dvě stanice a hodnoty jako v Rokytnici: Harrachov a Dvoračky
  usualSnow: [{ elevation: 675, cm: 25 }, { elevation: 1115, cm: 80 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 70, z: 0, lift: 30, dist: 3800, az: 27, pitch: 23 } },
    { id: 'celek', name: 'Celek', shot: { x: 60, z: 0, lift: -90, dist: 8500, az: 35, pitch: 28 } },
    { id: 'centrum', name: 'Centrum', shot: { x: -420, z: -140, lift: 60, dist: 3250, az: -12, pitch: 20 } },
    { id: 'ryzoviste', name: 'Rýžoviště', shot: { x: 260, z: 560, lift: 50, dist: 3100, az: 72, pitch: 20 } },
  ],
  nordic: {
    name: 'Běžky', top: 'Čertova hora', view: { x: 0, z: 0, lift: 0, dist: 7600, az: 25, pitch: 42 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/harrachov' },
    tips: [
      { name: 'Krkonošská magistrála', note: '72 km po hřebenech z Harrachova do Žacléře', url: 'https://www.krkonose.eu/krkonosska-magistrala' },
      { name: 'Z Rokytnice nad Jizerou', note: '16 km přes Dvoračky do Harrachova, převýšení 582 m', url: 'https://www.krkonose.eu/z-vitkovic-do-harrachova' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, provozní doba, večerní lyžování, výška sněhu a teplota na Čertově hoře. Amálku a Zákoutí provozuje někdo jiný a jejich stav odtud spolehlivě nezjistíme, proto u nich píšeme „neznámo“',
};
