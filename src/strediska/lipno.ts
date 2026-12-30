import type { Stredisko } from './typy.ts';

export const lipno: Stredisko = {
  slug: 'lipno', path: '/lipno', name: 'Lipno', region: 'na Šumavě', at: 'na Lipně', from: 'z Lipna', mountains: 'Šumava',
  description: 'Živá 3D mapa Skiareálu Lipno na Šumavě: otevřené sjezdovky a lanovky, večerní lyžování, sníh a předpověď počasí na týden pro vrchol i nástup u jezera.',
  web: { name: 'Skiareál Lipno', host: 'lipno.info', url: 'https://www.lipno.info', news: 'https://www.lipno.info/zazitky/skiareal-lipno.html' },
  center: { lat: 48.6505, lon: 14.2326 }, size: 5120,
  levels: {
    // nejvyšší hora v okolí; sjezdovky začínají o sto metrů níž, na hřebeni u stezky korunami stromů
    vrchol: { elevation: 993, lat: 48.6566, lon: 14.2097 },
    // čtyřsedačka Lipno Express
    nahore: { elevation: 898, lat: 48.6526, lon: 14.2324 },
    dole: { elevation: 738, lat: 48.6443, lon: 14.2219 },
  },
  summit: { name: 'Kaliště', at: 'na Kališti' },
  // odhad jen pro kreslení, když Vyšší Brod mlčí
  usualSnow: [{ elevation: 560, cm: 5 }, { elevation: 740, cm: 20 }, { elevation: 990, cm: 45 }],
  views: [
    { id: 'areal', name: 'Severní strana', shot: { x: 480, z: -330, lift: 0, dist: 2520, az: 38, pitch: 20.5 } },
    { id: 'jih', name: 'Jižní strana', shot: { x: -430, z: 290, lift: 0, dist: 2450, az: -146, pitch: 21 } },
    { id: 'jezero', name: 'Jezero', shot: { x: -450, z: 720, lift: 0, dist: 3900, az: -160, pitch: 19 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 200, lift: -90, dist: 9300, az: -150, pitch: 28 } },
  ],
  nordic: null,
  sourceNote: 'otevřené sjezdovky a lanovky, provozní doba, výška sněhu; stav tratí areál přebírá z holidayinfo.cz (© Sitour CZ)',
};
