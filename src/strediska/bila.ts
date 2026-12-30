import type { Stredisko } from './typy.ts';

export const bila: Stredisko = {
  slug: 'bila', path: '/bila', name: 'Bílá', region: 'v Beskydech', at: 'v Bílé', from: 'z Bílé', mountains: 'Beskydy',
  description: 'Živá 3D mapa Ski areálu Bílá v Beskydech: otevřené sjezdovky a vleky, plán na týden, večerní lyžování, sníh, předpověď počasí a běžecké trasy.',
  web: { name: 'Ski areál Bílá', host: 'skibila.cz', url: 'https://www.skibila.cz', news: 'https://www.skibila.cz/zima/aktualni-stav/' },
  center: { lat: 49.4426, lon: 18.4586 }, size: 5120,
  levels: {
    // na jejím úbočí je Jižní svah; o něco vyšší hřeben na slovenské hranici je až v rohu desky a s areálem nesouvisí
    vrchol: { elevation: 832, lat: 49.4498, lon: 18.4359 },
    // šestisedačka Zbojník II.
    nahore: { elevation: 767, lat: 49.436, lon: 18.4639 },
    dole: { elevation: 540, lat: 49.4423, lon: 18.4581 },
  },
  summit: { name: 'Javořina', at: 'na Javořině' },
  // průměr ledna a února v zimách 2016 až 2025 na stanicích ČHMÚ Samčanka (527 m) a Hlavatá (770 m)
  usualSnow: [{ elevation: 527, cm: 15 }, { elevation: 770, cm: 22 }],
  views: [
    { id: 'areal', name: 'Severní svah', shot: { x: 130, z: 330, lift: 45, dist: 2350, az: -22, pitch: 17 } },
    { id: 'jih', name: 'Jižní svah', shot: { x: -210, z: -440, lift: 45, dist: 1850, az: 130, pitch: 18 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 100, lift: -90, dist: 7800, az: -30, pitch: 28 } },
  ],
  nordic: {
    name: 'Trasy', view: { x: 0, z: 150, lift: 60, dist: 6300, az: -25, pitch: 33 }, top: 'Javořina',
    // u každé trasy píše, kdy po ní naposledy jela rolba nebo kolik je z ní sjízdné
    report: { name: 'stránky areálu', url: 'https://www.skibila.cz/zima/aktualni-stav/' },
    tips: [
      { name: 'Osvětlený okruh u Zámečku', note: '2\u00a0km kolem obory a podél promenády', url: 'https://www.skibila.cz/zima/vecerni-lyzovani/' },
      { name: 'Modrá trasa', note: '19,8\u00a0km přes Javořinu a Mezivodí, nahoru jde vyjet vlekem Jih', url: 'https://www.skibila.cz/zima/bezecke-trate/' },
      { name: 'Lanovkou na hřeben', note: 'od horní stanice vede žlutá trasa na Bumbálku', url: 'https://www.skibila.cz/zima/bezecke-trate/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, výška sněhu a plán na týden, zvlášť pro Severní a Jižní svah. Které sjezdovky pojedou v dalších dnech, areál nepíše, počítáme s těmi, které jsou otevřené teď. Čas dat říká, kdy areál stránku naposledy upravil',
};
