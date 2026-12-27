/** Šipky posouvají mapu, + a − přibližují. Kdo je klávesnicí na časové ose nebo v poli, tomu šipky zůstanou. */
import type { SceneApi } from '../shared/types.ts';
import { narrow } from './dom.ts';

const MOVE: Record<string, [number, number, number]> = { ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], '+': [0, 0, 1], '=': [0, 0, 1], '-': [0, 0, -1] };
const busy = () => {
  const el = document.activeElement; if (document.querySelector('dialog[open]')) return true;
  return !!el && (el.matches('input, select, textarea, iframe, [role="tab"], [role="slider"]') || (el.matches(':focus-visible') && !!el.closest('#panel')) || (narrow.matches && !!el.closest('#panel')));
};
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
