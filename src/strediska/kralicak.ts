import type { Stredisko } from './typy.ts';

export const kralicak: Stredisko = {
  // „pod Králickým Sněžníkem“ by na telefonu zajelo pod tlačítka; Sušina je hora přímo nad areálem a má ji v názvu i ves
  slug: 'kralicak', path: '/kralicak', name: 'Kraličák', region: 'pod Sušinou', at: 'na Kraličáku', from: 'z Kraličáku', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa areálu Kraličák na Štvanici, ve Stříbrnicích a Hynčicích pod Sušinou: sjezdovky, lanovka D-line, předpověď na týden a běžecké trasy.',
  web: { name: 'Areál Kraličák', host: 'mujkralicak.cz', url: 'https://www.mujkralicak.cz', news: 'https://www.mujkralicak.cz/zima-novinky.htm' },
  center: { lat: 50.17, lon: 16.895 }, size: 5120,
  levels: {
    vrchol: { elevation: 1321, lat: 50.17377, lon: 16.86332 },
    // šestisedačka ze Stříbrnic na Štvanici
    nahore: { elevation: 863, lat: 50.17054, lon: 16.89916 },
    dole: { elevation: 621, lat: 50.17718, lon: 16.90826 },
  },
  summit: { name: 'Sušina', at: 'na Sušině' },
  // jako u sousedních Kunčic: průměr ledna a února z denních měření ČHMÚ, Františkov a Kunčice 1991 až 2025, Paprsek 2004 až 2021
  usualSnow: [{ elevation: 548, cm: 22 }, { elevation: 649, cm: 31 }, { elevation: 1001, cm: 61 }],
  // Štvanice má sjezdovky na dvě strany: do Stříbrnic na severovýchod a do Hynčic na jihozápad; od východu jsou vidět obě
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 330, z: -250, lift: 0, dist: 3700, az: 96, pitch: 23 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -80, dist: 8700, az: 92, pitch: 29 } },
    { id: 'stribrnice', name: 'Stříbrnice', shot: { x: 650, z: -510, lift: 0, dist: 2550, az: 48, pitch: 23 } },
    { id: 'hyncice', name: 'Hynčice', shot: { x: -230, z: 260, lift: 0, dist: 1700, az: 170, pitch: 27 } },
  ],
  nordic: {
    name: 'Štvanice', top: 'Sušina', view: { x: -200, z: -300, lift: 0, dist: 6900, az: 120, pitch: 40 },
    report: { name: 'mapy Jdeme na běžky', url: 'https://jeseniky.jdemenabezky.cz/?lng=16.89&lat=50.174&z=14&layers=624,13,646,743' },
    tips: [
      { name: 'Z Hynčic na chatu Návrší', note: '8\u00a0km, lehká trasa i\u00a0pro rodiny', url: 'https://www.zima.ski-school-kralicak.cz/bezky.htm' },
      { name: 'Od horní stanice lanovky na Návrší', note: '12\u00a0km, lehká trasa', url: 'https://www.zima.ski-school-kralicak.cz/bezky.htm' },
      { name: 'Okruh přes Návrší a\u00a0Padesátky', note: '13\u00a0km z\u00a0Hynčic, středně těžký', url: 'https://www.zima.ski-school-kralicak.cz/bezky.htm' },
    ],
  },
  sourceNote: 'seznam sjezdovek, který areál píše na web ručně, a\u00a0provozní doba. Seznamu věříme, jen když u\u00a0něj je datum z\u00a0posledních sedmi dnů, jinak stav ukazujeme jako neznámý. Které vleky jedou, web neříká',
};
