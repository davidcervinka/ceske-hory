/** Šipky posouvají mapu, + a − přibližují; totéž umí tlačítka vpravo dole. Kdo je klávesnicí na časové ose nebo v poli, tomu šipky zůstanou. */
import type { SceneApi } from '../shared/types.ts';
import { $, h, icon, narrow } from './dom.ts';

const MOVE: Record<string, [number, number, number]> = { ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], '+': [0, 0, 1], '=': [0, 0, 1], '-': [0, 0, -1] };
const busy = () => {
  const el = document.activeElement; if (document.querySelector('dialog[open]')) return true;
  return !!el && (el.matches('input, select, textarea, iframe, [role="tab"], [role="slider"]') || (el.matches(':focus-visible') && !!el.closest('#panel')) || (narrow.matches && !!el.closest('#panel')));
};
/** Klepnutí přiblíží o kus, podržení jede plynule. */
export function initZoom(scene: SceneApi, moved: () => void) {
  const button = (name: string, label: string, dir: number) => {
    let since = 0, timer = 0;
    const start = () => { clearTimeout(timer); since = performance.now(); scene.drive(0, 0, dir); moved(); };
    // krátké klepnutí necháme doběhnout, ať je posun znát
    const end = () => { if (!since) return; const left = 240 - (performance.now() - since); since = 0; timer = window.setTimeout(() => scene.drive(0, 0, 0), Math.max(0, left)); };
    const b = h('button', { 'aria-label': label, title: label, onpointerdown: (e: PointerEvent) => { if (e.button) return; b.setPointerCapture(e.pointerId); start(); }, onpointerup: end, onpointercancel: end, onlostpointercapture: end, oncontextmenu: (e: Event) => e.preventDefault(),
      onclick: (e: MouseEvent) => { if (!e.detail) { start(); end(); } } }, icon(name));   // detail 0 = Enter nebo mezerník
    return b;
  };
  $('zoom').replaceChildren(button('plus', 'Přiblížit', 1), button('minus', 'Oddálit', -1));
  // v nízkém okně sahají karty vpravo až dolů, tlačítka pak stojí vedle nich
  const z = $('zoom'), rail = $('rail'), place = () => z.classList.toggle('aside', rail.offsetHeight > 0 && rail.offsetTop + rail.offsetHeight + 12 > innerHeight - $('band').offsetHeight - 34 - z.offsetHeight);
  const ro = new ResizeObserver(place); ro.observe(rail); ro.observe($('band')); addEventListener('resize', place); place();
}
export function initKeys(scene: SceneApi, moved: () => void) {
  const held = new Map<string, [number, number, number]>();
  const push = () => { const v = [0, 0, 0]; for (const m of held.values()) m.forEach((x, i) => { v[i] += x; }); const l = Math.max(1, Math.hypot(v[0], v[1])); scene.drive(v[0] / l, v[1] / l, Math.sign(v[2])); };
  const stop = () => { if (held.size) { held.clear(); push(); } };
  document.addEventListener('keydown', e => {
    const m = MOVE[e.key]; if (!m || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || busy()) return;
    e.preventDefault(); if (held.has(e.code)) return; held.set(e.code, m); push(); moved();
  });
  document.addEventListener('keyup', e => { if (held.delete(e.code)) push(); else if (e.key === 'Meta') stop(); });   // macOS po ⌘ pustí ostatní klávesy potichu
  addEventListener('blur', stop); document.addEventListener('visibilitychange', stop); document.addEventListener('focusin', () => { if (busy()) stop(); });
}
