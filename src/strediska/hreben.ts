import type { Stredisko } from './typy.ts';

export const hreben: Stredisko = {
  slug: 'hreben', path: '/hreben', name: 'Hřeben', region: 'Orlických hor', at: 'na hřebeni', from: 'z hřebene', mountains: 'Orlické hory', trailsOnly: true,
  description: 'Živá 3D mapa hřebene Orlických hor pro běžkaře: kdy naposledy jela rolba pod Jelenkou, pod Homolí a na Velké Deštné, sníh, vítr a předpověď po hodinách.',
  web: { name: 'Běžky v Orlických horách', host: 'bezkyorlickehory.cz', url: 'https://bezkyorlickehory.cz', news: 'https://bezkyorlickehory.cz' },
  center: { lat: 50.296, lon: 16.413 }, size: 8000,
  levels: {
    vrchol: { elevation: 1105, lat: 50.3031, lon: 16.3965 },
    nahore: { elevation: 1083, lat: 50.29, lon: 16.4165 },   // Jelenka
    dole: { elevation: 875, lat: 50.287, lon: 16.3883 },     // Luisino údolí
  },
  summit: { name: 'Velká Deštná', at: 'na Velké Deštné' },
  usualSnow: [{ elevation: 730, cm: 25 }, { elevation: 1105, cm: 60 }],
  // první pohled nahrazuje v běžkách nordic.view; sem míří pozadí sdíleného obrázku
  views: [
    { id: 'areal', name: 'Hřeben', shot: { x: -2000, z: 900, lift: 1100, dist: 8800, az: 165, pitch: 27 } },
    { id: 'celek', name: 'Celek', shot: { x: 100, z: 100, lift: -90, dist: 12600, az: 40, pitch: 34 } },
    { id: 'homole', name: 'Homole', shot: { x: 1750, z: 2200, lift: 20, dist: 2300, az: 50, pitch: 26 } },
    { id: 'jelenka', name: 'Jelenka', shot: { x: 120, z: 150, lift: 20, dist: 2600, az: 62, pitch: 26 } },
    { id: 'serlich', name: 'Šerlich', shot: { x: -1900, z: -2900, lift: 10, dist: 2700, az: 120, pitch: 25 } },
  ],
  nordic: {
    name: 'Hřeben', view: { x: 900, z: 1100, lift: 0, dist: 8000, az: 165, pitch: 33 }, top: 'Hřeben',
    spots: [
      { name: 'Pod Homolí', at: 'pod Homolí', x: 1732, z: 2197 }, { name: 'Pod Jelenkou', at: 'pod Jelenkou', x: 18, z: -248 },
      { name: 'Velká Deštná, rozcestí u srubu', at: 'na Velké Deštné', x: -929, z: -677 }, { name: 'Masarykova chata', at: 'u Masarykovy chaty', x: -1972, z: -3295 },
    ],
    tips: [
      { name: 'Pěticestí a Říčky', note: 'hřeben dál na jih', url: '/ricky?vrstva=bezky' }, { name: 'Deštné a okolí', note: 'stopy i zprávy Běžek Deštné', url: '/destne?vrstva=bezky' },
    ],
  },
  sourceNote: '',
  cameraNote: 'Přímo na hřebeni žádnou veřejnou kameru neznáme. Nejblíž jsou tyhle dvě, obě asi o 200 metrů níž:',
};
