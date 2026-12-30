import type { Stredisko } from './typy.ts';

export const cervenohorskeSedlo: Stredisko = {
  slug: 'cervenohorske-sedlo', path: '/cervenohorske-sedlo', name: 'Červenohorské sedlo', region: 'v Jeseníkách', at: 'na Červenohorském sedle', from: 'z Červenohorského sedla', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa Červenohorského sedla v Jeseníkách: otevřené sjezdovky, lanovka a vleky, večerní lyžování, sníh na sedle, předpověď na týden a běžecké trasy.',
  web: { name: 'Skiareál Červenohorské sedlo', host: 'cervenohorskesedlo.eu', url: 'https://cervenohorskesedlo.eu/', news: 'https://cervenohorskesedlo.eu/' },
  center: { lat: 50.124, lon: 17.155 }, size: 5120,
  levels: {
    vrchol: { elevation: 1333, lat: 50.14425, lon: 17.13598 },
    // čtyřsedačka na Velký Klínovec; sedlo samo leží v 1013 metrech mezi oběma stanicemi
    nahore: { elevation: 1159, lat: 50.11956, lon: 17.16246 },
    dole: { elevation: 872, lat: 50.12846, lon: 17.15928 },
  },
  summit: { name: 'Červená hora', at: 'na Červené hoře' },
  // průměr prosince až března 2004–2025 ze stanic ČHMÚ Kouty nad Desnou (765 m) a Šerák (1328 m)
  usualSnow: [{ elevation: 765, cm: 27 }, { elevation: 1328, cm: 63 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 95, z: -10, lift: 0, dist: 2850, az: 17, pitch: 23 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: -100, lift: -400, dist: 9300, az: 36, pitch: 30 } },
    { id: 'sever', name: 'Sever', shot: { x: 240, z: 0, lift: -15, dist: 2350, az: -10, pitch: 25 } },
    { id: 'jih', name: 'Jih', shot: { x: -385, z: -265, lift: -25, dist: 1200, az: 92, pitch: 27 } },
  ],
  nordic: {
    name: 'Běžky', view: { x: -300, z: -300, lift: 0, dist: 7200, az: 40, pitch: 40 },
    report: { name: 'mapy Jdeme na běžky', url: 'https://jeseniky.jdemenabezky.cz/?lng=17.155&lat=50.124&z=14&layers=624,13,646,743' },
    tips: [
      { name: 'Okruh Šindelná', note: '4,5\u00a0km ze sedla k\u00a0Šindelné hoře a\u00a0zpátky', url: 'https://www.kudyznudy.cz/aktivity/jeseniky-na-bezkach-okruh-na-cervenohorskem-sedle' },
      { name: 'Směr Švýcárna a Praděd', note: 'ze sedla jižním úbočím Velkého Klínovce', url: 'https://cervenohorskesedlo.eu/o-cervenohorskem-sedle/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovka a\u00a0vleky z\u00a0tabulek na webu areálu, provozní doba a\u00a0večerní lyžování z\u00a0úvodní stránky; čas je poslední úprava tabulek, ne kontrola svahu',
};
