import type { Stredisko } from './typy.ts';

export const jested: Stredisko = {
  slug: 'jested', path: '/jested', name: 'Ještěd', region: 'nad Libercem', at: 'na Ještědu', from: 'z Ještědu', mountains: 'Jizerské hory a Ještěd',
  description: 'Živá 3D mapa Ještědu a Liberce: otevřené sjezdovky a lanovky, plán provozu, sníh, teplota, předpověď na týden a běžecké okruhy ve Vesci.',
  web: { name: 'Skiareál Ještěd', host: 'skijested.cz', url: 'https://www.skijested.cz', news: 'https://www.skijested.cz/resort/aktuality' },
  center: { lat: 50.733, lon: 15.04 }, size: 9600,
  levels: {
    vrchol: { elevation: 1012, lat: 50.7328, lon: 14.9839 },
    // čtyřsedačka Skalka
    nahore: { elevation: 892, lat: 50.7267, lon: 14.999 },
    dole: { elevation: 541, lat: 50.7362, lon: 15.0132 },
  },
  summit: { name: 'Ještěd', at: 'na Ještědu' },
  usualSnow: [{ elevation: 540, cm: 15 }, { elevation: 900, cm: 45 }, { elevation: 1010, cm: 55 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -2880, z: -40, lift: 90, dist: 4100, az: 32, pitch: 21 } },
    { id: 'celek', name: 'Celek', shot: { x: -300, z: 0, lift: -60, dist: 14500, az: 40, pitch: 28 } },
    { id: 'plane', name: 'Pláně', shot: { x: -2780, z: 1330, lift: 20, dist: 2100, az: 150, pitch: 26 } },
    { id: 'vrchol', name: 'Vrchol', shot: { x: -3800, z: 90, lift: 30, dist: 1500, az: 75, pitch: 15 } },
  ],
  nordic: {
    name: 'Vesec', view: { x: 1920, z: 660, lift: 0, dist: 2600, az: 150, pitch: 40 },
    report: { name: 'webu areálu Vesec', url: 'https://www.arealvesec.cz/', say: 'Kdy se stopy naposledy upravovaly, správce nezveřejňuje.' }, top: 'Ještěd',
    tips: [
      { name: 'Okruhy ve Vesci', note: 'smyčky 2,5 až 3,75 km v 400 až 460\u00a0m\u00a0n.\u00a0m., z mistrovství světa 2009', url: 'https://www.arealvesec.cz/about/history' },
      { name: 'Půjčovna a občerstvení Vesec', note: 'otevírací doba na webu areálu', url: 'https://www.arealvesec.cz/sluzby/pro-verejnost' },
      { name: 'Jizerská magistrála', note: 'výš v Jizerských horách, denní zprávy o úpravě stop', url: 'https://www.jizerskaops.cz/zimni-info/aktualni-uprava-stop/' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, plán provozu, sníh na tratích, provozní doba',
};
