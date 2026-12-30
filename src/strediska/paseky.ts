import type { Stredisko } from './typy.ts';

const TRATE = 'https://www.jizerkyprovas.cz/?page=bezecke-trate';
export const paseky: Stredisko = {
  slug: 'paseky', path: '/paseky', name: 'Paseky', region: 'v Krkonoších', at: 'v Pasekách', from: 'z Pasek', mountains: 'Krkonoše',
  description: 'Živá 3D mapa Skiareálu Paseky nad Jizerou v Krkonoších: otevřené sjezdovky, obě lanovky a vleky, sníh, teplota, předpověď a běžky kolem Hvězdy.',
  web: { name: 'Skiareál Paseky', host: 'skipaseky.cz', url: 'https://www.skipaseky.cz/cs/', news: 'https://www.skipaseky.cz/cs/aktualne-z-arealu' },
  center: { lat: 50.726, lon: 15.385 }, size: 5120,
  levels: {
    // les nad oběma lanovkami, nejvyšší místo desky
    vrchol: { elevation: 968, lat: 50.7397, lon: 15.3753 },
    // čtyřsedačka LD Paseky
    nahore: { elevation: 860, lat: 50.7298, lon: 15.3788 },
    dole: { elevation: 618, lat: 50.723, lon: 15.3906 },
  },
  summit: { name: 'Bílá skála', at: 'na Bílé skále' },
  // stejné dvě stanice a hodnoty jako v Rokytnici: Harrachov a Dvoračky
  usualSnow: [{ elevation: 675, cm: 25 }, { elevation: 1115, cm: 80 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 20, z: -40, lift: 0, dist: 2700, az: 140, pitch: 25 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -360, dist: 9700, az: 150, pitch: 30 } },
    { id: 'lanovka-paseky', name: 'Paseky', shot: { x: 55, z: 95, lift: 0, dist: 2500, az: 136, pitch: 25 } },
    { id: 'pizar', name: 'Pizár', shot: { x: 230, z: -300, lift: 0, dist: 1600, az: 145, pitch: 25 } },
  ],
  nordic: {
    name: 'Hvězda', top: 'Bílá skála', view: { x: -350, z: -850, lift: 0, dist: 6600, az: 150, pitch: 42 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/jizerske-hory' },
    tips: [
      { name: 'Vnější okruh kolem Hvězdy', note: '15\u00a0km přes Příchovice, středně těžký', url: TRATE },
      { name: 'Vnitřní okruh kolem Hvězdy', note: '8\u00a0km, lehký až středně těžký', url: TRATE },
      { name: 'Od horních stanic lanovek', note: 'okruhy navazují na Krkonošskou lyžařskou cestu i na Jizerskou magistrálu', url: 'https://www.skipaseky.cz/cs/ski-areal/na-bezky' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovky a\u00a0vleky, přibližná výška sněhu, provozní doba a\u00a0dny večerního lyžování; tabulky webu areálu dodává Sitour CZ (Holidayinfo)',
};
