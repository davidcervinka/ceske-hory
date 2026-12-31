import type { Stredisko } from './typy.ts';

export const moninec: Stredisko = {
  slug: 'moninec', path: '/moninec', name: 'Monínec', region: 'u Sedlce-Prčice', at: 'na Monínci', from: 'z Monínce', mountains: 'Střední Čechy',
  description: 'Živá 3D mapa Monínce u Sedlce-Prčice: otevřené sjezdovky, lanovka a vleky, večerní lyžování, sníh, předpověď na týden a běžecké trasy v České Sibiři.',
  web: { name: 'Nahoru Resort Monínec', host: 'moninec.nhr.cz', url: 'https://moninec.nhr.cz/cs', news: 'https://moninec.nhr.cz/cs/provoz-lanovky-zima' },
  center: { lat: 49.5462, lon: 14.5145 }, size: 5120,
  levels: {
    // Javorová skála je nejvyšší vrchol desky, 650 m západně od horní stanice; vedou k ní i běžecké stopy
    vrchol: { elevation: 723, lat: 49.54318, lon: 14.50239 },
    // čtyřsedačková lanová dráha
    nahore: { elevation: 694, lat: 49.54296, lon: 14.5113 },
    dole: { elevation: 482, lat: 49.54986, lon: 14.52137 },
  },
  summit: { name: 'Javorová skála', at: 'na Javorové skále' },
  // denní měření ČHMÚ, průměr ledna a února 2016–2025: Votice 450 m (3,4 cm) a Nadějkov, Větrov 616 m (6,0 cm).
  usualSnow: [{ elevation: 450, cm: 3 }, { elevation: 616, cm: 6 }],
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 150, z: -70, lift: 0, dist: 2200, az: 22, pitch: 23 } },
    { id: 'celek', name: 'Celek', shot: { x: -100, z: 50, lift: -60, dist: 8600, az: 45, pitch: 31 } },
    { id: 'nahore', name: 'Horní kotva', shot: { x: -20, z: 160, lift: 0, dist: 1250, az: 22, pitch: 23 } },
    { id: 'hotel', name: 'Hotelová', shot: { x: 160, z: 235, lift: 0, dist: 700, az: 58, pitch: 25 } },
  ],
  nordic: {
    name: 'Česká Sibiř', top: 'Javorová skála', view: { x: -200, z: 250, lift: 0, dist: 7600, az: 45, pitch: 44 },
    report: { name: 'webu Čertova břemene', url: 'https://www.certovo-bremeno.cz/bezkarske-trasy/', say: 'Stopy se tu upravují, jen když na to stačí přírodní sníh.' },
    tips: [
      { name: 'Okolí Monínce', note: 'podle areálu asi 54\u00a0km tratí', url: 'https://moninec.nhr.cz/cs/bezkarske-trasy' },
      { name: 'Lanovkou nahoru', note: 'běžkaře vozí areál zdarma', url: 'https://moninec.nhr.cz/cs/cenik-zima' },
      { name: 'Česká Sibiř na běžkách', note: '65 až 85\u00a0km značených tras, upravují se jen na víkend', url: 'https://www.kudyznudy.cz/aktivity/ceska-sibir-na-bezkach-bezkarske-trasy-certovo-br' },
    ],
  },
  sourceNote: 'které vleky jedou, výška sněhu a\u00a0provozní doba. Sjezdovky areál jednotlivě neuvádí, jejich stav odvozujeme z\u00a0lanovky a\u00a0vleků. Kdy zprávu o\u00a0provozu naposledy změnil, nepíše. Pásy a\u00a0vlek lyžařské školy na mapě nejsou, jsou jen pro její žáky',
};
