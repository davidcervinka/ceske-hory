/** Sdílení: odkaz na přesně tenhle pohled a plakát 1080 × 1350 k poslání. */
import type { SceneApi } from '../shared/types.ts';
import { atHour, capital, cm, dayKey, dayMonth, degrees1, nb, time, weekday, weekdayAcc } from '../logic/format.ts';
import { dialog, fill, h, icon, toast } from './dom.ts';
import { countsText } from './panel.ts';
import { headline } from './hero.ts';
import { R, S, day, linkFor, now, view } from './store.ts';

const W = 1080, H = 1350, INK = '#17233a';
const D = (wt: number, px: number) => `${wt} ${px}px "Anybody Variable"`, T = (wt: number, px: number) => `${wt} ${px}px "Instrument Sans Variable"`;
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of nb(text).split(' ')) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  return [...out, line];
}
/** stejný počet řádků, ale co nejvyrovnanější, ať poslední slovo nezůstane samo */
function balance(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  let best = wrap(g, text, max); const n = best.length;
  for (let w = max; n > 1 && w > max * 0.4; w -= 12) { const x = wrap(g, text, w); if (x.length > n || x.some(l => g.measureText(l).width > max)) break; best = x; }
  return best;
}
export async function poster(scene: SceneApi | null, link: string): Promise<Blob> {
  await Promise.all([D(800, 80), T(500, 30), T(650, 30)].map(f => document.fonts.load(f, 'Příliš žluťoučký kůň')));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const dark = document.documentElement.dataset.tone === 'dark', on = dark ? '#fff' : INK;
  try { if (!scene) throw 0; g.drawImage(await scene.capture(W, H), 0, 0, W, H); }
  catch { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, dark ? '#101b38' : '#7fb0de'); s.addColorStop(1, dark ? '#3c5583' : '#fff'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
  // jemný závoj oblohy pod textem, aby se dal číst i přes hřeben
  const veil = g.createLinearGradient(0, 0, 0, 560), rgb = dark ? '14,24,50' : '196,219,240'; veil.addColorStop(0, `rgba(${rgb},.88)`); veil.addColorStop(0.62, `rgba(${rgb},.6)`); veil.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = veil; g.fillRect(0, 0, W, 560);
  const L = 64; g.textBaseline = 'alphabetic'; (g as unknown as { fontStretch: string }).fontStretch = 'expanded';
  g.fillStyle = on; g.font = D(800, 44); g.fillText(R.name, L, 96); const nw = g.measureText(`${R.name} `).width;
  g.font = T(500, 30); g.fillText(`${R.trailsOnly ? '' : { sjezdovky: '', bezky: 'běžky ', skialp: 'skialp ' }[S.layer]}${R.region}`, L + nw + 6, 96);
  const x = headline(), d = day(), v = view();
  g.font = D(820, 78); let lines = balance(g, x.title, W - 2 * L); if (lines.length > 3) { g.font = D(820, 62); lines = balance(g, x.title, W - 2 * L); }
  const lh = lines.length > 2 ? 72 : 82; lines.forEach((l, i) => g.fillText(l, L, 196 + i * lh));
  g.font = T(500, 32); g.fillText(`${capital(weekday(d))} ${dayMonth(d)} ${atHour(time(S.t))}${S.live ? '' : d === dayKey(now()) && S.t < now() ? '' : ', předpověď'}`, L, 196 + lines.length * lh + 2);
  // závěj s čísly
  const y = H - 300; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, y + 14); g.bezierCurveTo(160, y - 22, 330, y - 20, 520, y + 4); g.bezierCurveTo(720, y + 30, 900, y + 8, W, y - 14); g.lineTo(W, H); g.fill();
  g.fillStyle = INK; const ski = S.layer === 'sjezdovky', up = ski ? v.levels.nahore : v.levels.vrchol, lo = v.levels.dole;
  const col = (px: number, name: string, l: typeof up) => { g.fillStyle = INK; g.font = D(820, 86); g.fillText(degrees1(l.temp), px, y + 122); g.font = T(650, 28); g.fillText(name, px, y + 166); g.font = T(500, 26); g.fillStyle = '#52617a'; g.fillText([l.snowCm != null && `${cm(l.snowCm)} sněhu`, l.source === 'mereno' ? `měřeno ${time(l.at!)}` : 'předpověď'].filter(Boolean).join(', '), px, y + 202); };
  col(L, ski ? `Nahoře${up.elevation ? ` (${Math.round(up.elevation)} m)` : ''}` : up.place || R.summit.name, up); col(L + 480, `Dole${lo.elevation ? ` (${Math.round(lo.elevation)} m)` : ''}`, lo);
  g.fillStyle = INK; g.font = T(650, 28); g.fillText(ski ? capital(countsText()) : S.layer === 'skialp' ? 'Trasy nejsou zabezpečené' : R.nordic?.report ? (S.word?.report ? 'Trasy a úprava stop na 3D mapě' : 'Trasy na 3D mapě') : S.nordic ? `Za 3 dny upraveno ${Math.round(S.nordic.summary.km72h)} km stop` : '', L, H - 38);
  g.textAlign = 'right'; g.fillStyle = '#52617a'; g.font = T(500, 26); g.fillText(new URL(link).host, W - L, H - 38);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('toBlob'))), 'image/jpeg', 0.9));
}
export async function openShare(scene: SceneApi | null) {
  const x = headline(), text = `${R.name}: ${x.title}`, cam = scene?.getCamera() ?? null; let withCam = false;
  const link = () => linkFor(withCam ? cam : null);
  const make = poster(scene, link()).catch(() => null);
  // na telefonu je hlavní systémové sdílení; volá se přímo z klepnutí, jinak ho Safari odmítne
  const touch = matchMedia('(pointer: coarse)').matches && !!navigator.share; let file: File | null = null;
  const send = 'share' in navigator && h('button', { class: `act${touch ? ' main' : ''}`, onclick: () => {
    const data = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text}\n${link()}` } : { title: `${R.name} | České hory`, text, url: link() };
    navigator.share(data).catch((e: Error) => { if (e.name !== 'AbortError') toast('Sdílení se nepovedlo, zkopírujte odkaz'); });
  } }, icon('share'), 'Poslat přes…');
  const prev = h('div', { class: 'prev' }), input = h('input', { readonly: true, id: 'share-link', 'aria-label': 'Odkaz ke sdílení', value: link(), onfocus: () => input.select() });
  const save = h('button', { class: 'act', disabled: true }, icon('down'), 'Stáhnout obrázek');
  const copy = h('button', { class: `act${touch ? '' : ' main'}`, onclick: async () => { try { await navigator.clipboard.writeText(link()); toast('Odkaz je zkopírovaný'); } catch { input.focus(); input.select(); toast('Odkaz je označený, zkopírujte ho'); } } }, icon('link'), 'Zkopírovat odkaz');
  dialog('sharedlg', 'Sdílet', h('div', { class: 'share' }, prev, h('div', null,
    h('p', null, S.live ? 'Odkaz otevře vždy aktuální stav.' : `Odkaz otevře předpověď na ${weekdayAcc(day())} ${dayMonth(day())} ${atHour(time(S.t))}.`), input,
    cam && h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'share-cam', onchange: (e: Event) => { withCam = (e.target as HTMLInputElement).checked; input.value = link(); } }), 'Zachovat i pohled kamery'),
    h('div', { class: 'btns' }, touch && send, copy, save, !touch && send))));
  const b = await make; if (!b) { fill(prev, h('p', { class: 'note', style: 'padding:16px' }, 'Obrázek se nepovedlo připravit, odkaz ale funguje.')); return; }
  file = new File([b], `${R.slug}.jpg`, { type: 'image/jpeg' }); const url = URL.createObjectURL(b); fill(prev, h('img', { src: url, alt: `Náhled obrázku: ${text}` })); save.disabled = false;
  save.addEventListener('click', () => { h('a', { href: url, download: `${R.slug}-${dayKey(S.t)}-${time(S.t).replace(':', '')}.jpg` }).click(); toast('Obrázek se stahuje'); });
}
