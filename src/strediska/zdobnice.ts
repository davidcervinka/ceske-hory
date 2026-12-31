import type { Stredisko } from './typy.ts';

export const zdobnice: Stredisko = {
  slug: 'zdobnice', path: '/zdobnice', name: 'Zdobnice', region: 'v Orlických horách', at: 've Zdobnici', from: 'ze Zdobnice', mountains: 'Orlické hory',
  description: 'Živá 3D mapa Ski centra Zdobnice v Orlických horách: otevřené sjezdovky Hlavní a Valčenka, vleky, večerní lyžování, sníh, předpověď a běžecké trasy.',
  web: { name: 'Ski centrum Zdobnice', host: 'skizdobnice.cz', url: 'https://www.skizdobnice.cz', news: 'https://www.skizdobnice.cz/aktualne.php' },
  // střed je 680 m východně od areálu: sjezdovky jsou v západní půlce a na desku se vejde i hřeben Zakletého, kam vede běžecký okruh
  center: { lat: 50.2342, lon: 16.4152 }, size: 5120,
  levels: {
    vrchol: { elevation: 991, lat: 50.2346, lon: 16.4496 },
    // nejvyšší místo areálu, horní stanice vleku Swoboda na Valčence; vlek u Hlavní končí v 690 m
    nahore: { elevation: 726, lat: 50.2343, lon: 16.39694 },
    dole: { elevation: 608, lat: 50.23348, lon: 16.40563 },
  },
  summit: { name: 'Zakletý', at: 'na Zakletém' },
  // průměr ledna a února z denních měření ČHMÚ: Rokytnice a Zdobnice 1996 až 2025, Luisino údolí 2003 až 2025
  usualSnow: [{ elevation: 577, cm: 20 }, { elevation: 671, cm: 39 }, { elevation: 875, cm: 47 }],
  // sjezdovky leží na dvou protilehlých stráních; první pohled je od západu přes Valčenku, z jihu ji zakrývá les
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -670, z: 40, lift: 0, dist: 1720, az: 246, pitch: 32 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -60, dist: 8300, az: 215, pitch: 28 } },
    { id: 'hlavni', name: 'Hlavní', shot: { x: -520, z: 90, lift: 0, dist: 1050, az: 258, pitch: 24 } },
    { id: 'valcenka', name: 'Valčenka', shot: { x: -970, z: -40, lift: 0, dist: 1400, az: 78, pitch: 24 } },
  ],
  nordic: {
    name: 'Zakletý', view: { x: 1000, z: -200, lift: 0, dist: 6500, az: 235, pitch: 42 },
    // kudy a kdy projela rolba, ukazuje web společný pro celé hory; okruh ze Zdobnice má v něm vlastní úseky
    report: { name: 'Běžky v Orlických horách', url: 'https://bezkyorlickehory.cz' },
    tips: [
      { name: 'Okruh Zdobnice', note: '9\u00a0km a asi 200\u00a0m převýšení, strojově upravovaný', url: 'https://www.skizdobnice.cz/sluzby_okruh.php' },
      { name: 'Nástup od vleku', note: 'od horní stanice vleku TLV vede na okruh upravená stopa', url: 'https://www.skizdobnice.cz/sluzby_okruh.php' },
      { name: 'Nástup nad kostelem', note: 'asi 200\u00a0m nad kostelem na žluté turistické značce', url: 'https://www.skizdobnice.cz/sluzby_okruh.php' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a vleky, výška sněhu, provozní doba, dny s večerním lyžováním a zprávy. Kdy stav sjezdovek naposledy změnil, areál neuvádí',
};
