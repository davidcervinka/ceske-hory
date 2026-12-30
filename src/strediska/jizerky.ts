import type { Stredisko } from './typy.ts';

export const jizerky: Stredisko = {
  slug: 'jizerky', path: '/jizerky', name: 'Jizerské hory', region: 'nad Jabloncem', at: 'v Jizerských horách', from: 'z Jizerských hor', mountains: 'Jizerské hory a Ještěd',
  description: 'Živá 3D mapa Jizerských hor: Jizerská magistrála, Tanvaldský Špičák a Severák. Otevřené sjezdovky a vleky, sníh, teplota a předpověď.',
  web: { name: 'Skiaréna Jizerky', host: 'skijizerky.cz', url: 'https://www.skijizerky.cz', news: 'https://www.skijizerky.cz/cz/zima/informace/novinky' },
  center: { lat: 50.803, lon: 15.243 }, size: 16000,
  levels: {
    // nejvyšší je Jizera (1122 m), měří se ale na Rozmezí uprostřed magistrály, předpověď proto počítáme pro něj
    vrchol: { elevation: 993, lat: 50.82287, lon: 15.22405 },
    // čtyřsedačka Tanvaldský Špičák I
    nahore: { elevation: 806, lat: 50.7515, lon: 15.282 },
    dole: { elevation: 539, lat: 50.7595, lon: 15.2723 },
  },
  summit: { name: 'Rozmezí', at: 'na Rozmezí' },
  usualSnow: [{ elevation: 560, cm: 20 }, { elevation: 780, cm: 55 }, { elevation: 1000, cm: 90 }],
  views: [
    { id: 'areal', name: 'Špičák', shot: { x: 2430, z: 5260, lift: 40, dist: 3300, az: -6, pitch: 21 } },
    { id: 'severak', name: 'Severák', shot: { x: -3900, z: 2990, lift: 20, dist: 2300, az: 8, pitch: 27 } },
    { id: 'bedrichov', name: 'Bedřichov', shot: { x: -6250, z: 0, lift: 0, dist: 5200, az: 10, pitch: 32 } },
    { id: 'jizerka', name: 'Jizerka', shot: { x: 6400, z: -1650, lift: 0, dist: 4700, az: 162, pitch: 32 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 200, lift: -90, dist: 27000, az: -20, pitch: 34 } },
  ],
  nordic: {
    name: 'Magistrála', view: { x: -600, z: -1900, lift: 0, dist: 14500, az: 180, pitch: 44 },
    report: { name: 'Jizerská, o. p. s.', url: 'https://www.jizerskaops.cz/zimni-info/aktualni-uprava-stop/', live: true },
    tips: [
      { name: 'Pětka v Bedřichově', note: 'okruh 5 km ze stadionu', url: 'https://www.jizerskaops.cz/zimni-info/5-km-okruh/' },
      { name: 'Trať Jizerské padesátky', note: '50 km přes Rozmezí, Jizerku a Smědavu, závod je 14. února 2027', url: 'https://www.kudyznudy.cz/akce/jizerska-50' },
      { name: 'Kde nastoupit a zaparkovat', note: '23 míst, u parkovišť je počet aut', url: 'https://www.jizerskaops.cz/magistrala/nastupni-mista/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, výška sněhu, provozní doba, teplota u spodní stanice Špičáku; ta je z\u00a0mapy Holidayinfo (© Sitour CZ), kterou má areál na svém webu',
};
