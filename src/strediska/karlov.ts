import type { Stredisko } from './typy.ts';

const TRASY = 'https://jeseniky.cz/cz/turisticke-cile/313-lyzarske-bezecke-trasy-karlov-pod-pradedem.html';
export const karlov: Stredisko = {
  slug: 'karlov', path: '/karlov', name: 'Karlov', region: 'v Jeseníkách', at: 'v Karlově', from: 'z Karlova', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa Ski Karlov pod Pradědem v Jeseníkách: otevřené sjezdovky, lanovky a vleky, večerní lyžování, předpověď na týden a běžecké trasy.',
  web: { name: 'Ski Karlov', host: 'skikarlov.cz', url: 'https://www.skikarlov.cz', news: 'https://www.skikarlov.cz/lyzovani/sjezdovky-lanovky-a-vleky/' },
  // střed je v údolí mezi hlavními svahy a Klobouk s Olomoučákem je na desce celý
  center: { lat: 50.0195, lon: 17.282 }, size: 5120,
  levels: {
    // Klobouk je nejvyšší kopec, na který areál vyváží; Praděd je o 530 m vyšší a s počasím na sjezdovkách nemá mnoho společného
    vrchol: { elevation: 961, lat: 50.0197, lon: 17.2624 },
    // čtyřsedačka Roháč Express, nejdelší v areálu a jediná, která jezdí i večer
    nahore: { elevation: 845, lat: 50.0123, lon: 17.2846 },
    dole: { elevation: 724, lat: 50.0182, lon: 17.2864 },
  },
  summit: { name: 'Klobouk', at: 'na Klobouku' },
  usualSnow: [{ elevation: 650, cm: 20 }, { elevation: 850, cm: 40 }, { elevation: 1100, cm: 65 }],
  // Klobouk vlastní pohled nemá: jeho sjezdovky areál v seznamu nevede, byl by na něm jen Olomoučák
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 640, z: 330, lift: 0, dist: 2350, az: 8, pitch: 22 } },
    { id: 'celek', name: 'Celek', shot: { x: -40, z: -20, lift: -120, dist: 8700, az: 18, pitch: 28 } },
    { id: 'rohac', name: 'Roháč', shot: { x: 350, z: 335, lift: 10, dist: 1600, az: -6, pitch: 22 } },
    { id: 'mysak', name: 'Myšák', shot: { x: 800, z: 340, lift: 10, dist: 1600, az: 14, pitch: 22 } },
  ],
  nordic: {
    name: 'Karlov', top: 'Klobouk', view: { x: 250, z: 250, lift: 0, dist: 5600, az: 12, pitch: 32 },
    report: { name: 'mapy Jdeme na běžky', url: 'https://jeseniky.jdemenabezky.cz/?lng=17.29&lat=50.02&z=14&layers=624,13,646,743' },
    tips: [
      { name: 'Spojka Karlov – Mravencovka', note: '2,7\u00a0km a 142\u00a0m stoupání na Jesenickou lyžařskou magistrálu', url: TRASY },
      { name: 'Okruh přes Alfrédku', note: '7,9\u00a0km, stoupání 233\u00a0m, nejvýš 1\u00a0115\u00a0m\u00a0n.\u00a0m.', url: TRASY },
      { name: 'Velký okruh z\u00a0Karlova', note: '24\u00a0km přes Mravencovku, Alfrédku a Novou Ves', url: 'https://www.resortpraded.cz/ski-areal/bezecke-lyzovani/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovky a vleky, výška sněhu, provozní doba a večerní lyžování. Kdy stav naposledy změnil, areál neuvádí, proto ho porovnáváme s jeho zprávou na téže stránce, a když si odporují, stav neukazujeme. Sjezdovky na Klobouku ve svém seznamu nemá',
};
