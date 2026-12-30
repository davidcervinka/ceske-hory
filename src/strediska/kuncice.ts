import type { Stredisko } from './typy.ts';

export const kuncice: Stredisko = {
  // „pod Králickým Sněžníkem“ jako u Dolní Moravy by na telefonu zajelo pod tlačítka; „pod Sněžníkem“ má v názvu i Staré Město, kam Kunčice patří
  slug: 'kuncice', path: '/kuncice', name: 'Kunčice', region: 'pod Sněžníkem', at: 'v Kunčicích', from: 'z Kunčic', mountains: 'Jeseníky a Králický Sněžník',
  description: 'Živá 3D mapa SKI Kunčice u Starého Města pod Sněžníkem: otevřené sjezdovky, lanovka Triangl a vleky, provozní doba, sníh a předpověď na týden.',
  web: { name: 'SKI Kunčice', host: 'skikuncice.cz', url: 'https://skikuncice.cz', news: 'https://skikuncice.cz/' },
  center: { lat: 50.1881, lon: 16.9355 }, size: 5120,
  levels: {
    // sjezdovky končí v 749 m; Kunčická hora je nejvyšší kopec přímo nad vsí
    vrchol: { elevation: 943, lat: 50.20461, lon: 16.94039 },
    // čtyřsedačka Triangl
    nahore: { elevation: 749, lat: 50.18861, lon: 16.93235 },
    dole: { elevation: 607, lat: 50.18641, lon: 16.93909 },
  },
  summit: { name: 'Kunčická hora', at: 'na Kunčické hoře' },
  // průměr ledna a února z denních měření ČHMÚ: Františkov a Kunčice 1991 až 2025, Paprsek 2004 až 2021
  usualSnow: [{ elevation: 548, cm: 22 }, { elevation: 649, cm: 31 }, { elevation: 1001, cm: 61 }],
  // svah spadá k východu, proto se na něj díváme od vsi
  views: [
    { id: 'areal', name: 'Areál', shot: { x: 40, z: 250, lift: 0, dist: 1750, az: 92, pitch: 24 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -80, dist: 8700, az: 100, pitch: 30 } },
    { id: 'triangl', name: 'Triangl', shot: { x: 90, z: 60, lift: 0, dist: 1330, az: 80, pitch: 25 } },
    { id: 'hajovna', name: 'Hájovna', shot: { x: 110, z: 440, lift: 0, dist: 1300, az: 108, pitch: 25 } },
  ],
  // v OSM je v okolí strojově upravovaných jen půl kilometru stop a trasa od horní stanice Trianglu, o které píše areál, v něm chybí
  nordic: null,
  sourceNote: 'otevřené sjezdovky, lanovka a\u00a0vleky, provozní doba po dnech, výška sněhu a\u00a0konec sezony. Areál píše, že stav aktualizuje každé ráno před otevřením; kdy naposledy, neuvádí, takže zapomenutý stav nepoznáme',
};
