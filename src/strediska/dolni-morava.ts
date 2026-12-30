import type { Stredisko } from './typy.ts';

export const dolniMorava: Stredisko = {
  slug: 'dolni-morava', path: '/dolni-morava', name: 'Dolní Morava', region: 'pod Králickým Sněžníkem', at: 'v Dolní Moravě', from: 'z Dolní Moravy', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa Dolní Moravy pod Králickým Sněžníkem: otevřené sjezdovky a lanovky, sníh a teplota na Slaměnce, předpověď na týden a běžecké okruhy.',
  web: { name: 'Horský resort Dolní Morava', host: 'dolnimorava.cz', url: 'https://www.dolnimorava.cz', news: 'https://www.dolnimorava.cz/provozni-doby' },
  center: { lat: 50.148, lon: 16.823 }, size: 5120,
  levels: {
    // Králický Sněžník (1424 m) je 6 km severně mimo mapu; Slamník je nejvyšší místo, kam vede vlek
    vrchol: { elevation: 1232, lat: 50.15456, lon: 16.83806 },
    // čtyřsedačka Sněžník
    nahore: { elevation: 1115, lat: 50.1505, lon: 16.8314 },
    dole: { elevation: 746, lat: 50.1523, lon: 16.8159 },
  },
  summit: { name: 'Slamník', at: 'na Slamníku' },
  usualSnow: [{ elevation: 660, cm: 20 }, { elevation: 1105, cm: 60 }, { elevation: 1230, cm: 75 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: -200, z: 90, lift: -40, dist: 4450, az: -128, pitch: 23.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -80, dist: 8600, az: -70, pitch: 28 } },
    { id: 'sneznik', name: 'Sněžník', shot: { x: 60, z: -440, lift: 10, dist: 3250, az: -88, pitch: 21 } },
    { id: 'slon', name: 'U Slona', shot: { x: -470, z: 400, lift: -20, dist: 2950, az: -98, pitch: 21 } },
    { id: 'slamnik', name: 'Slamník', shot: { x: 780, z: -480, lift: 20, dist: 2000, az: -118, pitch: 21 } },
  ],
  nordic: {
    name: 'Okruhy', view: { x: 450, z: -400, lift: 0, dist: 6400, az: 132, pitch: 35 }, top: 'Slamník',
    report: { name: 'stránky Jdeme na běžky', url: 'https://jdemenabezky.cz/?x=16.80731865526201&y=50.142672245211294&z=14&layers=1044,624,600' },
    tips: [
      { name: 'Od chaty Slaměnka', note: 'nástup na upravované stopy u horní stanice lanovky Sněžník', url: 'https://www.dolnimorava.cz/bezky' },
      { name: 'Kolik kilometrů je otevřeno', note: 'číslo z areálu ve sněhovém zpravodajství', url: 'https://www.dolnimorava.cz/provozni-doby' },
      { name: 'Půjčovna běžek', note: 'u dolní stanice lanovky Sněžník', url: 'https://www.dolnimorava.cz/pujcovny-a-ski-servis' },
    ],
  },
  sourceNote: 'otevřené sjezdovky, výška a druh sněhu, provozní doba; které lanovky a vleky jezdí, píše areál jen v textu, proto ho porovnáváme s tabulkou a s počtem vleků a u nejasných stav neuvádíme',
};
