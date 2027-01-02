import type { Stredisko } from './typy.ts';

export const zieleniec: Stredisko = {
  slug: 'zieleniec', path: '/zieleniec', name: 'Zieleniec', region: 'v polských Orlických horách', at: 'v Zielenci', from: 'ze Zielence', mountains: 'Orlické hory', polsko: true,
  description: 'Živá 3D mapa polského Zielence za hřebenem Orlických hor: otevřené sjezdovky a vleky celé arény, sníh, večerní lyžování a předpověď po hodinách.',
  // stav celé arény čteme z webu jednoho z provozovatelů; společný web zieleniec.pl robotům číst nedovoluje
  web: { name: 'Zieleniec Sport Arena', host: 'winterpol.eu', url: 'https://winterpol.eu/trasy-i-wyciagi-zieleniec', news: 'https://winterpol.eu/trasy-i-wyciagi-zieleniec' },
  center: { lat: 50.3365, lon: 16.3835 }, size: 5120,
  // nahoře a dole = stanice lanovky Skyway Express, výšky z terénu GUGiK
  levels: {
    vrchol: { elevation: 1084, lat: 50.35325, lon: 16.36063 },
    nahore: { elevation: 1006, lat: 50.32768, lon: 16.38537 },
    dole: { elevation: 826, lat: 50.33044, lon: 16.39486 },
  },
  summit: { name: 'Vrchmezí', at: 'na Vrchmezí' },
  // stejný hřeben, stejná měření ČHMÚ jako v Olešnici a v Deštném
  usualSnow: [{ elevation: 577, cm: 20 }, { elevation: 671, cm: 39 }, { elevation: 875, cm: 47 }],
  // sjezdovky klesají od hraničního hřebene k východu, proto se na ně díváme od údolí
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 240, z: 220, lift: 0, dist: 3600, az: 80, pitch: 34 } },
    { id: 'celek', name: 'Celek', shot: { x: -150, z: 0, lift: -60, dist: 8700, az: 62, pitch: 28 } },
    { id: 'nartorama', name: 'Nartorama', shot: { x: 480, z: 860, lift: 0, dist: 2050, az: 62, pitch: 30 } },
    { id: 'gryglowka', name: 'Gryglówka', shot: { x: 110, z: 280, lift: 0, dist: 1650, az: 75, pitch: 30 } },
    { id: 'winterpol', name: 'Winterpol', shot: { x: 90, z: -150, lift: 0, dist: 2150, az: 70, pitch: 32 } },
  ],
  nordic: { name: 'Hřeben', tips: [{ name: 'Hřeben: Šerlich, Jelenka a Homole', note: 'kdy tam naposledy jela rolba', url: '/hreben' }], view: { x: -500, z: 250, lift: 0, dist: 5800, az: 58, pitch: 36 } },
  sourceNote: 'otevřené sjezdovky a vleky celé arény, výška sněhu na sjezdovkách a teplota. Čteme hlášení, které zveřejňuje jeden z provozovatelů, Winterpol; společný web zieleniec.pl robotům číst nedovoluje. Čísla, názvy, délky, obtížnost a osvětlení jsou z mapy arény na zimu 2026/27, provozní doba z ceníku. Lewa a Prawa znamená vlevo a vpravo na té mapě. Kudy přesně sjezdovky vedou, kreslíme přibližně. Kde stojí teploměr, aréna nepíše, výšku 910 m jsme odhadli z tlaku vzduchu',
};
