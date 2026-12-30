import type { Stredisko } from './typy.ts';

export const spicak: Stredisko = {
  slug: 'spicak', path: '/spicak', name: 'Špičák', region: 'na Šumavě', at: 'na Špičáku', from: 'ze Špičáku', mountains: 'Šumava',
  description: 'Živá 3D mapa areálu Špičák u Železné Rudy na Šumavě: otevřené sjezdovky, lanovka a vleky, večerní lyžování, sníh a předpověď počasí na týden.',
  web: { name: 'Šumavský Špičák', host: 'lyzovani.spicak.cz', url: 'https://lyzovani.spicak.cz/cz/', news: 'https://lyzovani.spicak.cz/cz/clanky/novinky-zima-1/' },
  // střed je posunutý na západ, aby se na desku vešlo celé Černé jezero
  center: { lat: 49.1676, lon: 13.2120 }, size: 5120,
  levels: {
    vrchol: { elevation: 1344, lat: 49.16866, lon: 13.18476 },
    // čtyřsedačka na Špičák
    nahore: { elevation: 1200, lat: 49.1726, lon: 13.2091 },
    dole: { elevation: 864, lat: 49.1652, lon: 13.2215 },
  },
  summit: { name: 'Jezerní hora', at: 'na Jezerní hoře' },
  // stanice ČHMÚ Kepelské Zhůří (928 m) a Zlatý stoleček (1197 m) 30. 12. 2026, údolí podle zpráv Bílé stopy (5 až 20 cm)
  usualSnow: [{ elevation: 740, cm: 10 }, { elevation: 930, cm: 20 }, { elevation: 1200, cm: 60 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 165, z: -65, lift: -40, dist: 2950, az: 126, pitch: 16 } },
    { id: 'celek', name: 'Celek', shot: { x: -100, z: 0, lift: -90, dist: 7900, az: 128, pitch: 27 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: -140, z: -440, lift: 40, dist: 1500, az: 118, pitch: 13 } },
    { id: 'jezera', name: 'Jezera', shot: { x: -1600, z: -400, lift: 0, dist: 4800, az: 78, pitch: 35 } },
  ],
  nordic: {
    name: 'Trasy', view: { x: 20, z: -530, lift: 0, dist: 8000, az: 110, pitch: 42 },
    report: { name: 'webu Bílá stopa', url: 'https://bilastopa.cz/cs/category/zeleznorudsko/', say: 'Které trasy na Železnorudsku jsou upravené, píše pravidelně infocentrum v\u00a0Železné Rudě.' },
    tips: [
      { name: 'Špičácké sedlo – Hojsova Stráž', note: 'asi 8\u00a0km pod Pancířem k\u00a0Zámečku', url: 'https://lyzovani.spicak.cz/cz/sekce/bezky-a-skitouring-41/' },
      { name: 'Okruh Belveder', note: 'asi 5\u00a0km u\u00a0Železné Rudy', url: 'https://lyzovani.spicak.cz/cz/sekce/bezky-a-skitouring-41/' },
      { name: 'Okruh pod areálem', note: '3\u00a0km po rovině na loukách pod Špičákem', url: 'https://lyzovani.spicak.cz/cz/sekce/bezky-a-skitouring-41/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovka a\u00a0vleky, výška sněhu, provozní doba a\u00a0dny večerního lyžování. Teplotu z\u00a0vrcholu Špičáku bereme z\u00a0mapy Holidayinfo (© Sitour CZ), kterou má areál na svém webu',
};
