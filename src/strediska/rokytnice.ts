import type { Stredisko } from './typy.ts';

export const rokytnice: Stredisko = {
  slug: 'rokytnice', path: '/rokytnice', name: 'Rokytnice', region: 'v Krkonoších', at: 'v Rokytnici', from: 'z Rokytnice', mountains: 'Krkonoše',
  description: 'Živá 3D mapa skiareálu Rokytnice nad Jizerou v Krkonoších: sjezdovky a lanovky na Horní Domky a Lysou horu, sníh, teplota, předpověď a běžky.',
  web: { name: 'Nahoru Resort Rokytnice', host: 'rokytnice.nhr.cz', url: 'https://rokytnice.nhr.cz/svahy', news: 'https://rokytnice.nhr.cz/' },
  center: { lat: 50.746, lon: 15.495 }, size: 5120,
  levels: {
    vrchol: { elevation: 1344, lat: 50.7539, lon: 15.5097 },
    // čtyřsedačka Lysá hora
    nahore: { elevation: 1309, lat: 50.7539, lon: 15.5064 },
    // čtyřsedačka Horní Domky, nejnižší místo areálu a hlavní nástup
    dole: { elevation: 652, lat: 50.7372, lon: 15.4789 },
  },
  summit: { name: 'Lysá hora', at: 'na Lysé hoře' },
  usualSnow: [{ elevation: 652, cm: 25 }, { elevation: 1115, cm: 80 }, { elevation: 1320, cm: 120 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -120, z: 45, lift: 45, dist: 4800, az: -155, pitch: 15.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 100, lift: -90, dist: 8300, az: -150, pitch: 27 } },
    { id: 'domky', name: 'Horní Domky', shot: { x: -520, z: 400, lift: 30, dist: 2900, az: -150, pitch: 20 } },
    { id: 'lysa', name: 'Lysá hora', shot: { x: 330, z: -480, lift: 30, dist: 2900, az: -160, pitch: 15.5 } },
    { id: 'dvoracky', name: 'Dvoračky', shot: { x: 930, z: -130, lift: 20, dist: 2300, az: -168, pitch: 18.5 } },
  ],
  nordic: {
    name: 'Magistrála', view: { x: 0, z: -300, lift: 0, dist: 6200, az: -160, pitch: 38 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/krkonose' },
    tips: [
      { name: 'Lanovkou na Lysou horu', note: 'pěší a běžkaře vozí v zimě celý den, nahoře navazuje magistrála', url: 'https://rokytnice.nhr.cz/svahy' },
      { name: 'Lanovkou na Horní Domky', note: 'pěší a běžkaře vozí v zimě od 8:15 do 8:30 a pak až po 16. hodině', url: 'https://rokytnice.nhr.cz/svahy' },
      { name: 'Krkonošská magistrála', note: '72 km po hřebenech z Harrachova do Žacléře', url: 'https://www.krkonose.eu/krkonosska-magistrala' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, výška sněhu, provozní doba a zpráva z úvodní stránky; tabulky webu areálu dodává Holidayinfo (© Sitour CZ)',
};
