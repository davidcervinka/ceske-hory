import type { Stredisko } from './typy.ts';

export const cinovec: Stredisko = {
  slug: 'cinovec', path: '/cinovec', name: 'Cínovec a Fláje', region: 'v Krušných horách', at: 'na Cínovci a Flájích', from: 'z Cínovce a Flájí', mountains: 'Krušné hory', trailsOnly: true,
  description: '3D mapa běžeckých tras ve východních Krušných horách: Cínovec, Nové Město, Dlouhá Louka a Fláje. Kdy se okruhy upravovaly, sníh a předpověď po hodinách.',
  web: { name: 'Krušnohorský klub', host: 'kbstopa.cz', url: 'http://www.kbstopa.cz/', news: 'http://www.kbstopa.cz/' },   // šifrované spojení ten web nemá
  center: { lat: 50.6905, lon: 13.6785 }, size: 16000,
  levels: {
    vrchol: { elevation: 956, lat: 50.6486, lon: 13.6103 },   // Loučná
    nahore: { elevation: 862, lat: 50.7322, lon: 13.7591 },   // Zadní Cínovec
    dole: { elevation: 740, lat: 50.6873, lon: 13.5853 },     // hráz Flájí
  },
  summit: { name: 'Loučná', at: 'na Loučné' },
  usualSnow: [{ elevation: 740, cm: 20 }, { elevation: 956, cm: 45 }],
  // první pohled nahrazuje v běžkách nordic.view (od Loučné, ať jsou na počítači i v telefonu vidět všechna čtyři místa); areal je pozadí sdíleného obrázku
  views: [
    { id: 'areal', name: 'Všechna místa', shot: { x: -1000, z: 700, lift: 500, dist: 11500, az: 345, pitch: 32 } },
    { id: 'cinovec', name: 'Cínovec', shot: { x: 5400, z: -3500, lift: 20, dist: 4600, az: 200, pitch: 30 } },
    { id: 'nove-mesto', name: 'Nové Město', shot: { x: 1900, z: -700, lift: 20, dist: 4200, az: 200, pitch: 30 } },
    { id: 'dlouha-louka', name: 'Dlouhá Louka', shot: { x: -2600, z: 3900, lift: 20, dist: 4600, az: 200, pitch: 30 } },
    { id: 'flaje', name: 'Fláje', shot: { x: -6000, z: 500, lift: 20, dist: 5600, az: 150, pitch: 32 } },
    { id: 'celek', name: 'Celek', shot: { x: 0, z: 0, lift: -90, dist: 31000, az: 180, pitch: 55 } },
  ],
  nordic: {
    name: 'Všechna místa', view: { x: -500, z: -1500, lift: 0, dist: 33000, az: 222, pitch: 50 }, top: 'Loučná',
    report: {
      name: 'Krušnohorský klub', url: 'http://www.kbstopa.cz/', live: true, where: 'u Dlouhé Louky',
      rest: { title: 'Nové Město, Vitiška a Cínovec', text: 'Mezi Novým Městem a Cínovcem upravuje jiný spolek, den úpravy tam neznáme.', name: 'facebook.com/bezeckestopy', url: 'https://www.facebook.com/bezeckestopy/' },
    },
    // parkování: u Dlouhé Louky podle kbstopa.cz, u Nového Města a Cínovce podle wintersport-im-erzgebirge.de a OpenStreetMap
    spots: [
      { name: 'Cínovec', at: 'na Cínovci', x: 6132, z: -3750, note: 'parkoviště u hotelu Pomezí' }, { name: 'Nové Město', at: 'v Novém Městě', x: 1757, z: -228, note: 'parkoviště u trafostanice, další u nádraží' },
      { name: 'Dlouhá Louka', at: 'na Dlouhé Louce', x: -2293, z: 4450, note: 'placené parkoviště pod penzionem Rozcestí' }, { name: 'Fláje', at: 'na Flájích', x: -6590, z: 237, note: 'u hráze přehrady' },
    ],
    netNote: 'Zhruba polovina upravovaných tras je na německé straně.',   // 115 z 226 km podle OpenStreetMap
    tips: [
      { name: 'Okruhy v Novém Městě', note: 'stadion u nádraží, 1,5 až 10 km, Kudy z nudy', url: 'https://www.kudyznudy.cz/aktivity/bezecky-lyzarsky-areal-nove-mesto-v-krusnych-horac' },
      { name: 'Cínovec a Komáří vížka', note: '17 km po magistrále a zpět, Kudy z nudy', url: 'https://www.kudyznudy.cz/aktivity/krusne-hory-na-bezkach-z-komari-hurky-na-cinovec' },
      { name: 'Stopy na německé straně', note: 'Altenberg, Rehefeld a Holzhau, německy', url: 'https://www.wintersport-im-erzgebirge.de/langlauf/osterzgebirge/' },
    ],
  },
  sourceNote: '',
  cameraNote: 'Kamery vlastníci ukazují jen na svých stránkách. U Cínovce a Nového Města žádnou s otevřeným odkazem neznáme:',
  abroad: 'Na německé straně je výškopis hrubší, z volně dostupného modelu Terrain Tiles, a lesy i domy jsou jen podle OpenStreetMap: kde přesně stojí a jak jsou vysoké stromy, je tam odhad.',
};
