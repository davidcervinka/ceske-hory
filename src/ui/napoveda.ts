/** Jednorázová nápověda, jak mapu ovládat prsty. Jen na dotykovém displeji: sedne si do volného místa nad mapou a zmizí s prvním dotykem mapy nebo sama po chvíli. */
import '../styles/napoveda.css';
import { $, h } from './dom.ts';

const KEY = 'napoveda-dotyk', AFTER = 900, LASTS = 6500, GIVE_UP = 60_000;
/** co mapu zakrývá; najde se samo, ať se rozvržení mění jakkoli */
const OVER = '#hero, #band, #tabs, #top > *, #rail, #panel, #zoom, #legend, #best, .viewsel, dialog[open]';

export function initNapoveda() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try { if (localStorage.getItem(KEY)) return; } catch { /* soukromé okno: ukáže se pokaždé */ }
  const map = $('scene'), el = h('p', { id: 'napoveda', 'aria-hidden': 'true' }, 'Jedním prstem otáčíte, dvěma posouváte a přibližujete'); let shown = 0; const since = performance.now(); document.body.append(el);
  /** do nejvyššího volného pruhu, spíš k jeho spodku, ať nestojí uprostřed hory; false = nevejde se */
  const place = () => {
    const w = el.offsetWidth, hh = el.offsetHeight, x = (innerWidth - w) / 2, busy = [...document.querySelectorAll<HTMLElement>(OVER)].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(e => e.getBoundingClientRect()).filter(r => r.height && r.right > x && r.left < x + w).sort((a, b) => a.top - b.top);
    let y = 0, top = 0, gap = 0; for (const r of [...busy, { top: innerHeight, bottom: innerHeight }]) { if (r.top - y > gap) { gap = r.top - y; top = y; } y = Math.max(y, r.bottom); }
    if (gap < hh + 24) return false; el.style.top = `${Math.round(top + (gap - hh) * .8)}px`; return true;
  };
  const end = () => { clearInterval(timer); map.removeEventListener('pointerdown', end); el.classList.remove('on'); setTimeout(() => el.remove(), 400); try { localStorage.setItem(KEY, '1'); } catch { /* nevadí */ } };
  const timer = setInterval(() => {
    const now = performance.now(); if (document.hidden || now - since < AFTER) return;
    const fits = place(); el.classList.toggle('on', fits); if (fits) shown ||= now;
    if (shown && now - shown > LASTS) end(); else if (!shown && now - since > GIVE_UP) { clearInterval(timer); map.removeEventListener('pointerdown', end); el.remove(); }
  }, 250);
  map.addEventListener('pointerdown', end);   // i stisk cedulky, labels.ts ho předává plátnu
}
