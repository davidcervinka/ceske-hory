import type { Stredisko } from './typy.ts';

export const knezickyVrch: Stredisko = {
  slug: 'knezicky-vrch', path: '/knezicky-vrch', name: 'Kněžický vrch', region: 've Vrchlabí', at: 'na Kněžickém vrchu', from: 'z Kněžického vrchu', mountains: 'Krkonoše',
  description: 'Živá 3D mapa Skiareálu Vrchlabí – Kněžický vrch v Krkonoších: otevřené sjezdovky, lanovky a vleky, sníh, předpověď na týden a běžecké trasy v okolí.',
  web: { name: 'Skiareál Kněžický vrch', host: 'skivrchlabi-knezice.cz', url: 'https://www.skivrchlabi-knezice.cz', news: 'https://www.skivrchlabi-knezice.cz/skiareal/' },
  // střed je asi 600 m západně od dolních stanic: sjezdovky jsou uprostřed a na desku se vejde i hřeben Žalého, kam areál navazuje běžkami
  center: { lat: 50.637, lon: 15.5952 }, size: 5120,
  levels: {
    // Kněžický vrch má 709 m, stejně jako horní stanice lanovky. Nejvyšší hora na desce je Přední Žalý, 2,5 km na sever; má ji i mapa areálu
    vrchol: { elevation: 1019, lat: 50.6582, lon: 15.5723 },
    // čtyřsedačka Kněžický Express
    nahore: { elevation: 709, lat: 50.6366, lon: 15.5874 },
    dole: { elevation: 548, lat: 50.636, lon: 15.6024 },
  },
  summit: { name: 'Přední Žalý', at: 'na Předním Žalém' },
  // 482 m: průměr ledna a února 1996–2025 na stanici ČHMÚ Vrchlabí; výš stejně jako u sousedních Herlíkovic pod týmž hřebenem
  usualSnow: [{ elevation: 482, cm: 16 }, { elevation: 800, cm: 45 }, { elevation: 1019, cm: 75 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 70, z: 30, lift: 0, dist: 1820, az: 120, pitch: 19 } },
    { id: 'celek', name: 'Celek', shot: { x: -150, z: -200, lift: -60, dist: 8600, az: 118, pitch: 30 } },
    // tak říká areál ve svých zprávách trojsedačce A a vleku B („lanovka a poma Kebrlák“)
    { id: 'kebrlak', name: 'Kebrlák', shot: { x: 170, z: -10, lift: 0, dist: 1620, az: 72, pitch: 20 } },
    { id: 'rokle', name: 'Rokle', shot: { x: -470, z: -120, lift: 0, dist: 1150, az: 112, pitch: 22 } },
  ],
  nordic: {
    name: 'Vrchlabí', top: 'Přední Žalý', view: { x: 60, z: 540, lift: 0, dist: 9900, az: 170, pitch: 44 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/krkonose' },
    tips: [
      { name: 'Vejsplachy u rybníka Kačák', note: 'zasněžované tratě, denně do 20 hodin osvětlené', url: 'https://www.kudyznudy.cz/aktivity/vrchlabske-bezecke-trate' },
      { name: 'Z Kněžického vrchu na Benecko a Mísečky', note: 'navazující tratě mají až 50\u00a0km', url: 'https://www.skivrchlabi-knezice.cz/skiareal/' },
      { name: 'Strážné, Dolní Dvůr a Vrchlabí', note: '17,8\u00a0km, mírný terén i pro začátečníky', url: 'https://www.krkonose.eu/bezecke-trate-strazne-dolni-dvur-lanov-vrchlabi' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, lanovky a vleky, výška sněhu a provozní doba. Kdy stav naposledy změnil, areál neuvádí, takže zapomenutou stránku nepoznáme',
};
