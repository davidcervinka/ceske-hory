/** Snímky kamer: jeden sdílený obrázek na kameru, obnovuje se po minutě, jen když je na co koukat. */
import type { CameraInfo } from '../shared/types.ts';
import { time } from '../logic/format.ts';
import { dialog, fill, h, icon } from './dom.ts';
import { S, STUB, api, now } from './store.ts';

interface Shot { url: string | null; at: number | null; tried: number; busy: boolean; err: boolean }
const shots = new Map<string, Shot>();
const uses = new Set<{ id: string; img: HTMLImageElement; cap?: HTMLElement; box?: HTMLElement }>();
/** klíč snímku: „0“ = náhled 400 px, „0:velky“ = plný snímek (řádově stovky kB), jen pro otevřené okno */
const BIG = ':velky';
const shot = (id: string) => { let s = shots.get(id); if (!s) shots.set(id, (s = { url: null, at: null, tried: 0, busy: false, err: false })); return s; };
function paint(id: string) {
  const s = shot(id);
  for (const u of uses) {
    if (!u.img.isConnected && u.img.dataset.seen) { uses.delete(u); continue; }
    if (u.id !== id) continue;
    if (s.url && u.img.src !== s.url) u.img.src = s.url;
    u.img.style.visibility = s.url ? '' : 'hidden';
    if (u.cap) u.cap.textContent = s.at ? `snímek ${time(s.at)}` : '';
    u.box?.classList.toggle('err', s.err && !s.url);
  }
}
async function load(id: string, force = false) {
  const s = shot(id); if (s.busy || (!force && now() - s.tried < 55_000)) return;
  s.busy = true; s.tried = now();
  try {
    if (STUB) { s.url = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#9db3cc"/><path d="M0 120 90 60l70 50 60-40 100 70v40H0z" fill="#fff"/></svg>')}`; s.at = now(); s.err = false; return; }
    const r = await fetch(api(`kamera?id=${encodeURIComponent(id.replace(BIG, ''))}&w=${id.endsWith(BIG) ? 1920 : 400}`), { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(String(r.status));
    const head = r.headers.get('x-snapshot-at'), t = head ? (/^\d+$/.test(head) ? +head : Date.parse(head)) : NaN, old = s.url;
    s.url = URL.createObjectURL(await r.blob()); s.at = Number.isFinite(t) ? t : null; s.err = false;
    if (old?.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 4000);
  } catch { s.err = true; } finally { s.busy = false; paint(id); }
}
/** obrázek, který se sám plní a obnovuje, dokud je vidět */
export function camImage(id: string, alt: string, cap?: HTMLElement, box?: HTMLElement) {
  const img = h('img', { alt, decoding: 'async' }); uses.add({ id, img, cap, box }); queueMicrotask(() => { img.dataset.seen = '1'; paint(id); });
  return img;
}
const visible = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && (el as HTMLElement).checkVisibility?.({ opacityProperty: true }) !== false; };
export function refreshCameras() { if (document.hidden) return; for (const id of new Set([...uses].filter(u => u.img.isConnected && visible(u.img)).map(u => u.id))) void load(id); }
export const wantCamera = (id: string) => void load(id);
export const startCameras = () => { setInterval(refreshCameras, 5000); document.addEventListener('visibilitychange', refreshCameras); };

const player = (c: CameraInfo) => c.youtube ? `https://www.youtube-nocookie.com/embed/${c.youtube}?autoplay=1&mute=1&playsinline=1` : c.player || null;
/** ukážeme kameru rovnou u nás, nebo na ni zbývá jen odkaz? */
export const inside = (c: CameraInfo) => c.image || !!player(c);
/** stop = pustit něco jiného nebo zavřít okno; přenos by jinak tahal data dál */
function video(c: CameraInfo): { el: HTMLElement; stop: () => void } {
  const src = player(c)!, file = /\.(mp4|m3u8)$/.exec(src)?.[1];
  if (!file) { const el = h('iframe', { src, title: `Živé video: ${c.name}`, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: true }); return { el, stop: () => { el.src = 'about:blank'; } }; }
  const el = h('video', { controls: true, autoplay: true, playsinline: true, loop: file === 'mp4', 'aria-label': `Video: ${c.name}` }); el.muted = true;
  let off = () => {}; const stop = () => { off(); off = () => {}; el.pause(); el.removeAttribute('src'); el.load(); };
  if (file === 'mp4') { el.src = src; return { el, stop }; }
  // .m3u8 umí sám od sebe hlavně iPhone, ostatním ho přehraje knihovna; stáhne se, až když je potřeba
  let gone = false; off = () => { gone = true; };
  void import('hls.js/light').then(({ default: Hls }) => {
    if (gone) return; if (!Hls.isSupported()) { el.src = src; return; }
    const hls = new Hls(); off = () => hls.destroy(); hls.loadSource(src); hls.attachMedia(el);
  }, () => { if (!gone) el.src = src; });
  return { el, stop };
}

export function openCamera(id: string) {
  const link = S.cameras.find(c => c.id === id && !inside(c)); if (link) return void window.open(link.pageUrl, '_blank', 'noopener');
  const list = S.cameras.filter(inside); let i = Math.max(0, list.findIndex(c => c.id === id)); if (!list.length) return;
  const big = h('div', { class: 'big' }), foot = h('div', { class: 'foot' }); let stop = () => {};
  const d = dialog('camview', 'Kamera', big, foot), title = d.querySelector('h2')!;
  const step = (k: number) => { i = (i + k + list.length) % list.length; show(); };
  // na telefonu se mezi kamerami dá i listovat prstem
  let from: number | null = null; big.addEventListener('touchstart', e => { from = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  big.addEventListener('touchend', e => { const dx = from == null ? 0 : e.changedTouches[0].clientX - from; from = null; if (Math.abs(dx) > 50 && list.length > 1) step(dx < 0 ? 1 : -1); });
  const show = (play = false) => {
    const c: CameraInfo = list[i], cap = h('span', { class: 'note' }), src = player(c), host = src ? (c.youtube ? 'YouTube' : new URL(src).host.replace(/^www\./, '')) : '';
    stop(); stop = () => {}; title.textContent = c.name; d.setAttribute('aria-label', c.name);
    // cizí přehrávač se načte až na klepnutí; u kamery otevřené z mapy nebo ze seznamu už klepnutí proběhlo
    const run = () => { const v = video(c); stop = v.stop; fill(big, v.el); btn?.remove(); cap.textContent = /\.mp4$/.test(src!) ? `Krátký záznam ze serveru ${host}` : `Video běží ze serveru ${host}`; };
    const btn = src && c.image ? h('button', { class: 'act', onclick: run }, icon('play'), 'Živé video') : null;
    if (!c.image) { if (play) run(); else fill(big, h('button', { class: 'novid', onclick: run }, icon('play'), h('b', null, 'Pustit video'), h('small', null, `ze serveru ${host}`))); }
    else { const img = camImage(c.id + BIG, `Aktuální pohled: ${c.name}`, cap), small = shot(c.id);
    if (small.url && !shot(c.id + BIG).url) queueMicrotask(() => { img.src = small.url!; img.style.visibility = ''; });   // než dorazí velký, ukážeme náhled
    fill(big, img); void load(c.id + BIG); }
    const go = (k: number) => h('button', { class: 'icon', style: 'margin:0', 'aria-label': k < 0 ? 'Předchozí kamera' : 'Další kamera', onclick: () => step(k) }, icon(k < 0 ? 'prev' : 'next'));
    fill(foot, list.length > 1 && go(-1), list.length > 1 && go(1), btn, cap, h('a', { href: c.pageUrl, target: '_blank', rel: 'noopener' }, `Zdroj: ${new URL(c.pageUrl).host.replace(/^www\./, '')}`));
  };
  d.addEventListener('keydown', e => { const k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (k) step(k); });
  d.addEventListener('close', () => stop());
  show(true);
}
