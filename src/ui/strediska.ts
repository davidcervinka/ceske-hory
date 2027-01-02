/** Název střediska v rohu je zároveň přepínač na ostatní. Obyčejné odkazy, každé středisko má svou stránku. */
import { MOUNTAINS, STREDISKA } from '../strediska/index.ts';
import { $, h, icon, narrow } from './dom.ts';
import { R, setFold, setPanel } from './store.ts';

export function initPlaces() {
  const el = $<HTMLDetailsElement>('places'), all = Object.values(STREDISKA); el.classList.toggle('long', R.name.length > 10 || R.name.length + R.region.length > 27); el.classList.toggle('xlong', R.name.length > 17); if (all.length < 2) return;
  el.querySelector('summary')!.append(icon('fold'));
  const links = all.map(r => h('a', { href: r.path, 'aria-current': r === R ? 'page' : null }, r.trailsOnly ? `${r.name} (běžky)` : r.name));
  // sloupce patří do vnitřního obalu: kdyby je měl sám nav s omezenou výškou, poslední pohoří by na malém telefonu utekla doprava mimo obrazovku
  el.append(h('nav', { 'aria-label': 'Střediska' }, h('a', { class: 'all', href: '/' }, 'Přehled všech středisek'), h('div', null, MOUNTAINS.map(m => { const at = links.filter((_, i) => all[i].mountains === m); return at.length > 0 && h('section', null, h('h2', null, m), at); }))));
  // zvolený den a hodina platí i na vedlejší hoře
  el.addEventListener('toggle', () => { if (el.open) all.forEach((r, i) => { const q = new URLSearchParams(location.search); q.delete('kamera'); if ((q.get('vrstva') === 'bezky' && !r.nordic) || (q.get('vrstva') === 'skialp' && !r.tours)) q.delete('vrstva'); links[i].setAttribute('href', `${r.path}${q.size ? `?${q}` : ''}`); }); });
  // na telefonu by otevřená karta nebo předpověď zakryla spodek seznamu
  el.addEventListener('toggle', () => { if (el.open && narrow.matches) { setPanel(null); setFold(true); } });
  document.addEventListener('pointerdown', e => { if (el.open && !el.contains(e.target as Node)) el.open = false; });
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && el.open) { e.stopPropagation(); el.open = false; el.querySelector('summary')!.focus(); } });
}
