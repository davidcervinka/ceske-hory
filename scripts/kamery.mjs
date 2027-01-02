// Doplní do public/data/<středisko>/sit.json kamery, které skript střediska (scripts/strediska/<slug>_sit.py) neumisťuje.
// Spouští se po bake.py, klidně opakovaně: `node scripts/kamery.mjs`. Ostatní data v souboru nechává být.
// Místo bereme z názvu kamery nebo z toho, co je na jejím obraze. Kde to nejde poznat, kamera zůstává jen v seznamu.
import { readFileSync, writeFileSync } from 'node:fs';
import { heights } from '../src/scene/format.ts';

// [kamera, název, kde]; kde = ['vlek:a', 'dole' | 'nahore' | 0–1 odspodu], ['sjezdovka:1'] = u čísla tratě, ['sjezdovka:1', 'dole' | 'nahore'], ['misto', název] nebo [x, z]; poslední dvojice je posun v metrech
const KAMERY = {
  // souřadnice spočítané ze sítě Deštného, obě kamery stojí i na jeho mapě
  hreben: [['serlich', 'Šerlišský mlýn', [-3034.5, -3445.0]], ['kikirikiii', 'Kikirikiii, horní stanice', [-2936.4, 409.3]]],
  ricky: [['skir3', 'Loučky', ['sjezdovka:loucky']]],
  rokytnice: [['kaprun', 'Kaprun', ['vlek:a6', 'dole'], [12, 10]], ['zalomeny', 'Zalomený', ['vlek:a3', 'nahore'], [12, 10]]],
  klinovec: [['damska', 'Dámská', ['sjezdovka:2'], [30, 20]], ['premostena', 'Přemostěná', ['sjezdovka:8'], [30, 20]]],
  cinovec: [['dlouha-louka', 'Dlouhá Louka', ['misto', 'Dlouhá Louka'], [60, 60]], ['loucna', 'Loučná', ['misto', 'Loučná'], [60, 60]]],
  'dolni-morava': [['sky-bridge', 'Sky Bridge 721', ['misto', 'Sky Bridge 721'], [20, 20]], ['chata-slamenka', 'Chata Slaměnka a vrchol Slamník', ['vlek:e', 'nahore'], [20, 14]], ['sjezdovka-slamnik', 'Sjezdovka Slamník', ['sjezdovka:4'], [30, 20]], ['sneznik-a', 'Sjezdovka Sněžník A a Vyhlídková', ['sjezdovka:2', 'nahore'], [14, 20]], ['sjezdovka-b', 'Sjezdovka B', ['sjezdovka:3', 'nahore'], [-20, 14]], ['sjezdovka-b-stred', 'Sjezdovka B, střed', ['sjezdovka:3'], [30, 20]], ['slon', 'Sjezdovky Velký a Malý Slon', ['vlek:a', 'dole'], [14, 10]]],
  pec: [['cerna-hora', 'Černá hora, Hofmanky a Protěž', ['vlek:a4', 'nahore'], [20, 14]], ['pec', 'Javor, Hnědý vrch a Zahrádky', ['vlek:b1', 'dole'], [20, 14]], ['velka-upa', 'Velká Úpa', ['vlek:d1', 'nahore'], [20, 14]], ['cerny-dul', 'Černý Důl', ['vlek:c1', 'dole'], [20, 14]], ['svoboda', 'Svoboda nad Úpou, Duncan', ['vlek:e1', 'dole'], [20, 14]]],
  kouty: [['pohodova', 'Pohodová', ['sjezdovka:6'], [30, 20]], ['namesti', 'Náměstí Kouty, Balanc park', ['vlek:a', 'dole'], [-70, 40]]],
  lipno: [['areal', 'Areál Lipno', ['vlek:a', 'dole'], [20, 20]], ['kralovstvi-lesa', 'Království lesa', ['misto', 'Stezka korunami stromů'], [70, 50]]],
  plesivec: [['pstruzi', 'Pstruží', ['vlek:a', 'dole'], [14, 12]]],
  'cervenohorske-sedlo': [['severni-svahy', 'Severní svahy', ['sjezdovka:1', 'nahore'], [14, 14]], ['zluta', 'Žlutá sjezdovka', ['sjezdovka:3'], [30, 20]]],
  harrachov: [['alfa-nahore', 'Lanovka Rýžoviště, výstup', ['vlek:b', 'nahore'], [14, 10]], ['cervena-1', 'Sjezdovka Červená 1', ['sjezdovka:1'], [30, 20]]],
  zadov: [['kobyla', 'Kobyla', ['vlek:a', 'dole'], [14, 12]], ['pucalka', 'Sjezdovka Pucalka', ['sjezdovka:1'], [30, 20]], ['skola', 'Lyžařská škola', ['vlek:d', 'dole'], [12, 10]]],
  bila: [['panorama', 'Bílá panorama', ['sjezdovka:1', 'dole'], [20, 14]], ['jizni', 'Jižní sjezdovka a parkoviště', ['sjezdovka:6', 'dole'], [14, 14]]],
  karlov: [['rohac', 'Roháč Express', ['vlek:f', 'dole'], [14, 10]]],
  spicak: [['zalomeny', 'U Zalomeného', ['sjezdovka:2a'], [30, 20]], ['spodni-sance', 'Spodní Šance', ['sjezdovka:5'], [30, 20]], ['spicak-2', 'Špičák 2', ['vlek:b', 'dole'], [14, 12]]],
  paseky: [['paseky', 'LD Paseky', ['vlek:a', 'nahore'], [14, 10]], ['turisticka', 'Sjezdovka Turistická', ['sjezdovka:7'], [30, 20]], ['panorama', 'Panorama areálu', ['vlek:a', .25], [60, 30]]],
  benecko: [['kejnos', 'Lanovka Kejnos', ['vlek:b', 'dole'], [14, 10]], ['kejnos-2', 'Lanovka Kejnos, druhý záběr', ['vlek:b', 'nahore'], [14, 10]], ['family-arena', 'Family aréna', ['vlek:d', 'dole'], [14, 10]], ['havrland', 'Havrland, vleky Béďa a Pepek', ['vlek:f', 'dole'], [14, 10]], ['hsk', 'Vlek HSK', ['vlek:c', 'nahore'], [14, 10]]],
  'mlade-buky': [['nahore', 'Sjezdovka od horní stanice', ['vlek:a', 'nahore'], [14, 10]]],
  kamenec: [['vrch', 'Webkamera na vrchu Kamenec', ['vlek:lv', 'nahore'], [-26, 24]], ['pohled', 'Pohled z Kamence', ['misto', 'Na Kamenci'], [0, 0]]],
  bublava: [['ski-bublava', 'SKI-Bublava', ['misto', 'Dolní stanice Bublava'], [14, 14]], ['nastupni', 'Nástupní stanice', ['vlek:a', 'dole'], [14, 10]], ['vystupni', 'Výstupní stanice', ['vlek:a', 'nahore'], [14, 10]], ['bublava-sitour', 'Bublava-Sitour', ['vlek:a', 'nahore'], [-30, 26]]],
  'bukova-hora': [['cervena-voda', 'Červená Voda', ['vlek:a', 'dole'], [14, 10]], ['cervena-voda-bukova-hora', 'Červená Voda – Buková hora', ['vlek:a', 'nahore'], [14, 10]], ['cenkovice', 'Čenkovice', ['vlek:b', 'dole'], [14, 10]]],
  'knezicky-vrch': [['sjezdovka', 'Sjezdovka Kněžický vrch', ['vlek:a', 'dole'], [14, 10]]],
  olesnice: [['kamera-2', 'Webkamera 2', ['vlek:a', 'dole'], [14, 10]]],
  zieleniec: [['w3-dole', 'W3, dolní stanice', ['vlek:w3', 'dole'], [16, 10]], ['w3-dole-2', 'W3, dolní stanice, druhý záběr', ['vlek:w3', 'dole'], [-22, 22]], ['w3-nahore', 'W3, horní stanice', ['vlek:w3', 'nahore'], [14, 10]], ['pasy', 'Lyžařská škola T&T, pásy', ['vlek:wt2', 'dole'], [12, 10]], ['w5', 'W5, od horní stanice', ['vlek:w5', 'nahore'], [14, 10]], ['w3-w4', 'Svah W3 a W4', ['sjezdovka:30'], [30, 20]], ['g1-nahore', 'G1, pohled shora', ['vlek:g1', 'nahore'], [14, 10]], ['g1-dole', 'G1, dolní stanice', ['vlek:g1', 'dole'], [14, 10]], ['g1-dole-2', 'G1, dolní stanice, druhý záběr', ['vlek:g1', 'dole'], [-24, 24]], ['g5-nahore', 'G5, horní stanice', ['vlek:g5', 'nahore'], [14, 10]], ['g5-dole', 'G5 Grapa a G4, dolní stanice', ['vlek:g5', 'dole'], [14, 10]]],
  kralicak: [['sedlo', 'Sedlo', ['vlek:b', 'dole'], [14, 10]]],
  moninec: [['lanovka', 'Lanovka', ['vlek:lanovka', 'dole'], [14, 10]], ['horni-kotva', 'Horní kotva', ['vlek:kotva', 'dole'], [14, 10]]],
};

for (const [slug, list] of Object.entries(KAMERY)) {
  const dir = new URL(`../public/data/${slug}/`, import.meta.url), file = new URL('sit.json', dir), raw = readFileSync(file, 'utf8'), net = JSON.parse(raw), t = JSON.parse(readFileSync(new URL('teren.json', dir), 'utf8'));
  const q = heights(new Uint8Array(readFileSync(new URL('vysky.bin', dir))), t.n), half = t.size / 2;
  const H = ([x, z]) => { const i = v => Math.max(0, Math.min(t.n - 1, Math.round((v + half) / t.size * (t.n - 1)))); return t.hMin + q[i(z) * t.n + i(x)] * .05; };
  const where = ([a, b]) => {
    if (typeof a === 'number') return [a, b];
    if (a === 'misto') return net.places.find(p => p.name === b)?.at;
    const lift = net.lifts.find(l => l.id === a), run = net.pistes.find(p => p.id === a); if (!lift && !run) return;
    if (run && b == null) return run.label;
    const pts = (lift ? lift.line : run.lines.flat()).slice().sort((p, r) => H(p) - H(r));
    if (b === 'dole') return pts[0]; if (b === 'nahore') return pts.at(-1);
    const [p, r] = [pts[0], pts.at(-1)]; return [p[0] + (r[0] - p[0]) * b, p[1] + (r[1] - p[1]) * b];
  };
  const add = list.map(([id, name, w, d = [0, 0]]) => { const p = where(w); if (!p) throw new Error(`${slug}/${id}: ${w.join(' ')} na mapě není`); const at = [p[0] + d[0], p[1] + d[1]].map(v => Math.round(v * 10) / 10); if (at.some(v => Math.abs(v) > half)) throw new Error(`${slug}/${id} je mimo desku`); return { id, name, at }; });
  const cameras = [...net.cameras.filter(c => !list.some(x => x[0] === c.id)), ...add];
  // přepíše se jen seznam kamer, zbytek souboru zůstane bajt po bajtu stejný
  const i = raw.indexOf('"cameras":['), end = net.cameras.length ? raw.indexOf('}]', i) + 2 : raw.indexOf(']', i) + 1;
  writeFileSync(file, `${raw.slice(0, i)}"cameras":${JSON.stringify(cameras)}${raw.slice(end)}`);
  const after = JSON.parse(readFileSync(file, 'utf8')); if (JSON.stringify({ ...after, cameras: 0 }) !== JSON.stringify({ ...net, cameras: 0 })) throw new Error(`${slug}: poškozený soubor`);
  console.log(slug, add.map(c => `${c.id} ${Math.round(H(c.at))} m`).join(', '));
}
