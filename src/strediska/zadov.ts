import type { Stredisko } from './typy.ts';

export const zadov: Stredisko = {
  slug: 'zadov', path: '/zadov', name: 'Zadov', region: 'na Šumavě', at: 'na Zadově', from: 'ze Zadova', mountains: 'Šumava',
  description: 'Živá 3D mapa Zadova a Churáňova na Šumavě: otevřené sjezdovky a vleky na Kobyle, večerní lyžování, sníh na Churáňově a předpověď počasí na týden.',
  web: { name: 'Lyžařský areál Zadov', host: 'lazadov.cz', url: 'https://www.lazadov.cz/la/', news: 'https://www.lazadov.cz/la/snih_zadov.asp' },
  center: { lat: 49.0671, lon: 13.6267 }, size: 5120,
  levels: {
    // stojí na něm stanice ČHMÚ Churáňov; o dva kilometry dál je stejně vysoká Výška, ta je ale mimo areál
    vrchol: { elevation: 1118, lat: 49.0682, lon: 13.6156 },
    // čtyřsedačka na Kobyle
    nahore: { elevation: 1104, lat: 49.0603, lon: 13.6284 },
    dole: { elevation: 952, lat: 49.0663, lon: 13.6316 },
  },
  summit: { name: 'Churáňovský vrch', at: 'na Churáňovském vrchu' },
  // průměr ledna a února 1991–2025 z denních dat ČHMÚ: Kašperské Hory, Horská Kvilda a Churáňov
  usualSnow: [{ elevation: 728, cm: 9 }, { elevation: 1052, cm: 32 }, { elevation: 1118, cm: 34 }],
  views: [
    { id: 'areal', name: 'Celý areál', shot: { x: 80, z: 10, lift: 0, dist: 3100, az: 38, pitch: 18.5 } },
    { id: 'kobyla', name: 'Kobyla', shot: { x: 215, z: 440, lift: 0, dist: 1950, az: 22, pitch: 17 } },
    { id: 'churanov', name: 'Churáňov', shot: { x: -30, z: -475, lift: 0, dist: 2600, az: 72, pitch: 18.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -90, dist: 9300, az: 28, pitch: 28 } },
  ],
  // Areál u běžeckých tras píše jen „upravené“ nebo „neupravené“, ne kdy tudy jela rolba. Jeho větu o tratích ukazuje zpráva dne.
  nordic: null,
  sourceNote: 'otevřené sjezdovky a vleky, provozní doba a výška sněhu z ranního hlášení, výhled na zítřek',
};
