type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;
/** malý pomocník na DOM; texty jdou vždy přes textContent */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') e.className = String(v);
    else if (k === 'style') e.style.cssText = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  add(e, kids);
  return e;
}
export function add(e: Element, kids: (Child | Child[])[]) { for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c)); return e; }
export const fill = (e: Element, ...kids: (Child | Child[])[]) => { e.replaceChildren(); return add(e, kids); };
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ICONS: Record<string, string> = {
  share: 'M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-9.5V16m0-8.2v.1', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fold: 'M5 9l7 7 7-7', unfold: 'M5 15l7-7 7 7',
  play: 'M7 4.5v15l13-7.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', cam: 'M3 8.5A1.5 1.5 0 0 1 4.5 7H7l1.5-2.5h7L17 7h2.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  ski: 'M4 20 20 6m-9 14 9.5-8.5M4 20c-1 .8-1.8.6-2 0M11 20c-1 .8-1.8.6-2 0', cloud: 'M7 17a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8.6 4.2 4.2 0 0 1 16.8 17M9 20.5v.1m4-.1v.1m4-.1v.1', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', link: 'M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12.5 5.8M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.1-1.1', down: 'M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14',
  rolba: 'M2.5 17.5h13M4 20.5h10a3 3 0 0 0 0-6H4a3 3 0 0 0 0 6ZM5 14.5V7h5l3 7.500M17 12l4.500 6v2.500M15 12h2',
};
export function svg(html: string, cls = '', box = '0 0 24 24') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); s.innerHTML = html; return s;
}
export const icon = (n: string) => svg(`<path d="${ICONS[n]}"/>`, 'i');

const RATE: Record<string, [string, string, string]> = {
  skvele: ['#1e9e62', '#fff', 'M6 12.6l2.5 2.5 5-5.700M12.200 15.100l5.600-5.700'], dobre: ['#1e9e62', '#fff', 'M7.5 12.4l3.2 3.2 6-6.8'], jdeto: ['#ffc83d', '#17233a', 'M7 13.2c1.6-2.4 3.4-2.4 5-1s3.4 1.4 5-1'],
  spisne: ['#c9d1dd', '#17233a', 'M7.5 12h9'], zavreno: ['#e4312b', '#fff', 'M8.4 8.4l7.2 7.2m0-7.2-7.2 7.2'], neznamo: ['#eef1f6', '#52617a', 'M12 16.4v.1M9.8 9.6a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 1.8'],
};
export const rate = (level: string) => { const [bg, fg, d] = RATE[level]; return svg(`<circle cx="12" cy="12" r="11" fill="${bg}"/><path d="${d}" stroke="${fg}"/>`, 'rate'); };
/** číslo sjezdovky / písmeno vleku; zavřené je přeškrtnuté */
export const mark = (x: { code: string; kind: string; open: boolean | null }) => h('span', { class: `mark ${x.kind}${x.open === false ? ' off' : x.open === null ? ' un' : ''}${/[A-Z]{2}\d|.{4}/.test(x.code) ? ' wide' : ''}`, 'aria-hidden': 'true' }, x.code);

let toastTimer = 0;
export function toast(msg: string) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('on'), 2600); }
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const narrow = matchMedia('(max-width: 820px), (max-height: 500px)');
/** modální okno; zavírá se křížkem, Esc i klikem mimo */
export function dialog(cls: string, title: string, ...body: (Child | Child[])[]) {
  const d = h('dialog', { class: cls, 'aria-label': title }, h('div', { class: 'dlg' }, h('div', { class: 'bar' }, h('h2', null, title), h('button', { class: 'icon', 'aria-label': 'Zavřít', onclick: () => d.close() }, icon('close'))), ...body));
  d.addEventListener('click', e => e.target === d && d.close());
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}
