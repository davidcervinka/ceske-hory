import type { Stredisko } from './typy.ts';

export const spindl: Stredisko = {
  slug: 'spindl', path: '/spindl', name: 'Špindlerův Mlýn', region: 'v Krkonoších', at: 've Špindlerově Mlýně', from: 'ze Špindlerova Mlýna', mountains: 'Krkonoše',
  description: 'Živá 3D mapa Skiareálu Špindlerův Mlýn v Krkonoších: otevřené sjezdovky a lanovky, sníh, teplota, předpověď, běžecké a skialpové trasy.',
  web: { name: 'Skiareál Špindlerův Mlýn', host: 'skiareal.cz', url: 'https://www.skiareal.cz', news: 'https://www.skiareal.cz/resort/zima/aktuality' },
  center: { lat: 50.7362, lon: 15.5995 }, size: 8000,
  levels: {
    // Medvědín i Pláň převyšuje hřeben; nahoře měří Labská bouda, předpověď proto počítáme pro ni
    vrchol: { elevation: 1320, lat: 50.7699, lon: 15.5449 },
    // šestisedačka innogy line Svatý Petr
    nahore: { elevation: 1183, lat: 50.707, lon: 15.6165 },
    dole: { elevation: 743, lat: 50.7206, lon: 15.6124 },
  },
  summit: { name: 'Labská bouda', at: 'na Labské boudě' },
  usualSnow: [{ elevation: 743, cm: 25 }, { elevation: 1115, cm: 80 }, { elevation: 1320, cm: 120 }],
  views: [
    { id: 'areal', name: 'Svatý Petr', shot: { x: 730, z: 2280, lift: 60, dist: 3900, az: -8, pitch: 18.5 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 200, lift: -90, dist: 13500, az: -25, pitch: 28 } },
    { id: 'medvedin', name: 'Medvědín', shot: { x: -350, z: -100, lift: 40, dist: 3600, az: 115, pitch: 20 } },
    { id: 'misecky', name: 'Mísečky', shot: { x: -1700, z: -50, lift: 30, dist: 2700, az: -135, pitch: 20 } },
    { id: 'labska', name: 'Labská', shot: { x: -1620, z: 1830, lift: 20, dist: 2700, az: 122, pitch: 24 } },
  ],
  nordic: {
    name: 'Hřeben', view: { x: -900, z: -900, lift: 0, dist: 8200, az: 150, pitch: 36 },
    report: { name: 'Bílé stopy', url: 'https://www.bilestopy.cz/cs/nordic/cz/krkonose' },
    tips: [
      { name: 'Závodní okruhy Horní Mísečky', note: '1,5 až 10 km, klasika i bruslení', url: 'https://www.krkonose.eu/zavodni-bezecke-okruhy-horni-misecky' },
      { name: 'Buď fit Labským dolem', note: '9 km, stoupání 157 m, klasika', url: 'https://www.krkonose.eu/trasa-bud-fit-labskym-dolem' },
      { name: 'Krkonošská magistrála', note: '71 km po hřebenech z Harrachova do Žacléře', url: 'https://www.krkonose.eu/bezkarske-trasy' },
    ],
  },
  tours: {
    name: 'Trasy', view: { x: 300, z: -300, lift: 0, dist: 11200, az: 165, pitch: 40 },
    // popisy podle krnap.cz (Zimní aktivity, Skialpy, Popis tras); délky a čáry jsou ve skialp.json
    items: [
      { id: 'skialp:1', name: 'Svatý Petr a Výrovka', via: 'Svatý Petr, úbočí Stohu, Klínové boudy, Výrovka, Dlouhý důl', warn: 'Lavinový terén: úbočí Stohu, Klínová cesta a Dlouhý důl. Úbočí Stohu označuje KRNAP za velmi zákeřné. V jeho popisu se stoupá po sjezdovce Stoh, tam ale areál skialp zakazuje, čára na mapě proto vede po cestě vedle.', url: 'https://www.krnap.cz/media/dxanklzu/trasa_1_w_2021.pdf', gpx: 'https://www.krkonose.eu/ze-svateho-petra-k-vyrovce' },
      { id: 'skialp:2', name: 'Labská bouda a Labský důl', via: 'Martinova bouda, Labská bouda, Labský důl, Dvorský potok, Patejdlova bouda', warn: 'Lavinový terén: sestup od Labské boudy a celý Labský důl. Pěšina k Patejdlově boudě je úzká, hodí se spíš nahoru.', url: 'https://www.krnap.cz/media/2jydbjou/trasa_2_w_2021.pdf', gpx: 'https://www.krnap.cz/media/2y1h2axs/krnap-skiapl-2.zip' },
      { id: 'skialp:3', name: 'Údolím Bílého Labe k Luční boudě', via: 'Špindlerův Mlýn, Dřevařská cesta, Bouda u Bílého Labe, Luční bouda, Stará Bucharova cesta, Svatý Petr', warn: 'Lavinový terén: údolí Bílého Labe, podle KRNAP velmi nebezpečné, a Stará Bucharova cesta. Sjezd Hrazeným dolem ze starších map je zrušený.', url: 'https://www.krnap.cz/media/kzuhplyv/trasa_3_2022_w.pdf' },
      { id: 'skialp:4', name: 'Medvědí koleno a Moravská bouda', via: 'Medvědí koleno, Medvědí bouda, Brádlerovy boudy, pod Moravskou boudu, Davidova bouda', warn: 'U Medvědího potoka může sjet sníh nebo lavina. Pod Moravskou boudou se špatně hledá cesta.', url: 'https://www.krnap.cz/media/gfkbcs00/trasa_4_w_2021.pdf', gpx: 'https://www.krnap.cz/media/5leh1sgw/skialp_4_gps_2021.zip' },
      { id: 'skialp:19', name: 'Vodovodní cesta', via: 'sjezdovka 19 mezi Medvědínem a Horními Mísečkami', warn: 'Jediná sjezdovka, na které areál skialp povoluje. Stoupejte po okraji, po 16:30 je vstup zakázaný.', url: 'https://www.skiareal.cz/resort/zima/pravidla-a-bezpecnost/skialpinismus' },
    ],
    rules: [
      { text: 'Trasy 1 až 4 vyhradila Správa KRNAP. Nejsou zabezpečené, z velké části ani vyznačené, a do klidových zón parku se z nich odbočovat nesmí.', url: 'https://www.krnap.cz/navstevnici/zimni-aktivity/skialpy/', label: 'Pravidla KRNAP' },
      { text: 'Na ostatních sjezdovkách areálu je skialp zakázaný.', url: 'https://www.skiareal.cz/resort/zima/pravidla-a-bezpecnost/skialpinismus', label: 'Pravidla skiareálu' },
    ],
  },
  sourceNote: 'otevřené sjezdovky a lanovky, sníh na tratích, provozní doba',
};
