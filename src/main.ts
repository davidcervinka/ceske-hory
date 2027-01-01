import './styles/main.css';
import './styles/telefon.css';
import { dataUrl } from './data-url.ts';
import type { SceneOptions } from './scene/index.ts';
import type { SceneApi, ViewId } from './shared/types.ts';
import { trailAge } from './logic/nordic.ts';
import { openAbout } from './ui/about.ts';
import { startCameras } from './ui/camera.ts';
import { keepOffline } from './ui/bez-signalu.ts';
import { $, fill, h, icon, narrow, reduced } from './ui/dom.ts';
import { initHero } from './ui/hero.ts';
import { initKeys, initZoom } from './ui/klavesy.ts';
import { initLabels } from './ui/labels.ts';
import { initNapoveda } from './ui/napoveda.ts';
import { countVisit } from './ui/navstevy.ts';
import { connectPanel, initPanel, legend } from './ui/panel.ts';
import { openShare } from './ui/share.ts';
import { LAYERS, R, S, STUB, emit, linkFor, loadNetwork, loadTrails, on, readUrl, refresh, select, setFold, setLayer, setPanel, startClock, trails, view, type Layer } from './ui/store.ts';
import { initPlaces } from './ui/strediska.ts';
import { initTimeline } from './ui/timeline.ts';
import { initBack } from './ui/zpet.ts';

const root = document.documentElement;
const urlCamera = readUrl();
let scene: SceneApi | null = null, current: ViewId | null = null;

/* ---------- horní lišta ---------- */
const NAMES: Record<Layer, string> = { sjezdovky: 'Sjezdovky', bezky: 'Běžky', skialp: 'Skialp' }, rest = () => R.views.slice(1).map((v): [ViewId, string] => [v.id, v.name]);
const VIEWS: Record<Layer, [ViewId, string][]> = { sjezdovky: R.views.map(v => [v.id, v.name]), bezky: [['hreben', R.nordic?.name ?? ''], ...rest()], skialp: [['trasy', R.tours?.name ?? ''], ...rest()] };
const home = () => VIEWS[S.layer][0][0];
function go(v: ViewId, animate = !reduced.matches) { current = v; scene?.setView(v, animate); if (S.selected) select(null); drawTop(); }
const layers = h('div', { class: `seg layers${LAYERS.length > 2 ? ' tri' : ''}`, role: 'group', 'aria-label': 'Co ukázat' }), views = h('div', { class: 'seg views', role: 'group', 'aria-label': 'Pohled' });
const pickView = h('select', { class: 'viewsel', id: 'pohled', 'aria-label': 'Pohled', onchange: () => go(pickView.value as ViewId) });
$('top').append(layers, views, pickView, h('button', { class: 'act', 'aria-label': 'O datech', onclick: openAbout }, icon('info'), h('span', null, 'O datech')), h('button', { class: 'act main', 'aria-label': 'Sdílet', onclick: () => void openShare(scene) }, icon('share'), h('span', null, 'Sdílet')));
const leg = h('div', { id: 'legend', hidden: true }, h('b', null, R.nordic?.report ? 'Běžecké trasy' : 'Rolba projela')); document.body.append(leg);
on(['nordic', 'layer'], () => { leg.lastElementChild!.tagName === 'UL' && leg.lastElementChild!.remove(); leg.append(legend(new Set(S.nordic?.sections.map(x => trailAge(x, Date.now()))))); });
function drawTop() {
  layers.hidden = LAYERS.length < 2; fill(layers, LAYERS.map(l => h('button', { 'aria-pressed': String(S.layer === l), onclick: () => setLayer(l, !narrow.matches) }, NAMES[l])));
  fill(views, VIEWS[S.layer].map(([v, t]) => h('button', { 'aria-pressed': String(current === v), onclick: () => go(v) }, t)));
  fill(pickView, current ? null : h('option', { value: '', selected: true }, LAYERS.length > 2 ? 'Vlastní' : 'Vlastní pohled'), VIEWS[S.layer].map(([v, t]) => h('option', { value: v, selected: current === v }, t)));
  leg.hidden = S.layer !== 'bezky'; root.dataset.layer = S.layer;
}
on(['layer'], () => { scene?.setLayer(S.layer); go(home()); });

/* ---------- moduly ---------- */
initPlaces(); initHero(); initTimeline(); initPanel(); if (!urlCamera) current = home(); drawTop();
startClock(); startCameras(); countVisit();
if (S.layer !== 'sjezdovky' && S.layer !== LAYERS[0] && !narrow.matches) setPanel(S.layer);
void refresh(true); void loadTrails();

/* ---------- scéna ---------- */
function padding() {
  const m = narrow.matches, band = $('band').offsetHeight, panel = $('panel'), text = $('hero').getBoundingClientRect();
  // telefon: volné místo je mezi textem a tlačítky, na šířku vpravo od textu
  if (m) return scene?.setPadding(innerWidth > innerHeight ? { top: 16, right: panel.hidden ? 0 : panel.offsetWidth, bottom: band, left: Math.round(text.right * 0.8) } : { top: Math.min(text.bottom, innerHeight * 0.4), right: 0, bottom: panel.hidden ? band + (S.fold ? 60 : 0) : panel.offsetHeight + 54, left: 0 });
  // na šířku je vlevo text, takže se střed záběru posune kus doprava
  scene?.setPadding({ top: 70, right: panel.hidden ? Math.round($('rail').offsetWidth * 0.5) : panel.offsetWidth, bottom: band, left: Math.round(text.right * 0.42) });
}
/** hláška místo mapy; tlačítko jen tam, kde nové načtení může pomoct */
const sorry = (text: string, again: boolean) => { root.classList.remove('ready'); root.classList.add('nogl'); $('scene').hidden = true; $('load').after(h('p', { id: 'nomap', role: 'status' }, text, again && h('button', { onclick: () => location.reload() }, 'Zkusit znovu'))); };
const noGl = (why: unknown) => { console.info('3D se nespustilo:', why); sorry(typeof why === 'string' ? 'Tenhle prohlížeč 3D mapu neukáže, všechno ostatní funguje.' : 'Mapu se nepodařilo stáhnout.', typeof why !== 'string'); if (!narrow.matches && !S.panel) setPanel(S.layer === 'sjezdovky' ? 'jizda' : S.layer); };
async function start() {
  const canvas = $<HTMLCanvasElement>('scene');
  if (STUB) scene = (await import('./ui/stub-scene.ts')).createStubScene(canvas);
  else {
    const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) return noGl('WebGL2 není k dispozici');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    const mod = Object.values(import.meta.glob<{ createScene(c: HTMLCanvasElement, o: SceneOptions): SceneApi }>('./scene/index.ts'))[0]; if (!mod) return noGl('scéna chybí');
    scene = (await mod()).createScene(canvas, { onLost: () => sorry('Telefon mapu na pozadí vypnul.', true), url: f => dataUrl(R.slug, f), views: { ...Object.fromEntries(R.views.map(v => [v.id, v.shot])), ...(R.nordic && { hreben: R.nordic.view }), ...(R.tours && { trasy: R.tours.view }) } });
  }
  const s = scene, bar = $('load').firstElementChild as HTMLElement;
  s.onProgress(p => { bar.style.width = `${Math.round(p * 100)}%`; $('load').setAttribute('aria-valuenow', String(Math.round(p * 100))); });
  const tone = (t: 'light' | 'dark') => { root.dataset.tone = t; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#16223f' : '#a9c4e0'); }; s.onTone(tone);
  await Promise.all([s.ready, loadNetwork()]);
  tone(s.tone());
  const push = () => s.setState(view().scene);
  let raf = 0; const soon = () => { raf ||= requestAnimationFrame(() => { raf = 0; push(); }); };
  on(['data', 'time'], soon); 
  // na sjezdovkách zůstane, co bylo: trasy tam jen dohasínají
  const paths = () => { if (S.layer !== 'sjezdovky' || !R.tours) s.setNordic(trails()); };
  on(['nordic', 'layer'], paths); on(['select'], () => { if (S.layer === 'skialp') paths(); });
  push(); s.setNordic(trails()); s.setLayer(S.layer); padding();
  if (urlCamera) { s.setCamera(urlCamera); current = null; } else { current = home(); s.setView(current, false); }
  drawTop();
  connectPanel({ hover: id => s.highlight(id ?? S.selected), focus: id => { current = null; s.focus(id); drawTop(); } });
  s.onPick(id => { if (id?.startsWith('kamera:')) return void import('./ui/camera.ts').then(m => m.openCamera(id.slice(7)));
    // klepnutí vedle zavře, co je na telefonu vysunuté
    if (!id && narrow.matches && (S.panel || !S.fold)) { setPanel(null); setFold(true); return; }
    const c = current; select(id); if (c) { current = c; drawTop(); } });
  // klepnutí na cedulku k ní přiletí, takže zvolený pohled už neplatí a jde znovu vybrat
  on(['select'], () => { s.highlight(S.selected); if (S.selected && current) { current = null; drawTop(); } }); on(['panel'], () => requestAnimationFrame(padding));
  new ResizeObserver(padding).observe($('band')); new ResizeObserver(padding).observe($('hero')); addEventListener('resize', padding);
  canvas.addEventListener('pointerdown', () => { if (current) { const once = () => { current = null; drawTop(); off(); }, off = () => { canvas.removeEventListener('pointermove', mv); removeEventListener('pointerup', off); }; let n = 0; const mv = () => { if (++n > 6) once(); }; canvas.addEventListener('pointermove', mv); addEventListener('pointerup', off); } });
  const free = () => { if (current) { current = null; drawTop(); } }; initKeys(s, free); initZoom(s, free);
  initLabels(s); root.classList.add('ready'); initNapoveda();
}
// až je vše důležité stažené; i když se mapa nespustila
start().catch(noGl).finally(() => setTimeout(() => void keepOffline(), 3000));
/* adresa v řádku odpovídá tomu, co je vidět */
let urlTimer = 0; const sync = () => { clearTimeout(urlTimer); urlTimer = window.setTimeout(() => { if (!S.playing) history.replaceState(history.state, '', linkFor(null, '')); }, 400); };
on(['time', 'layer'], sync); initBack(sync);
if (import.meta.env.DEV) Object.assign(window, { __app: { S, emit, get scene() { return scene; } } });
