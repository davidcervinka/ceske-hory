/** Cedulky ve scéně. Polohu počítá scéna, tady se řeší jen přednost, překryvy a klid (žádné poskakování). */
import type { SceneApi, XZ } from '../shared/types.ts';
import { cm, degrees1, time } from '../logic/format.ts';
import { groomerState, passedAt, passedText, reportedPlaces } from '../logic/nordic.ts';
import { $, fill, h, icon, mark, narrow } from './dom.ts';
import { camImage, openCamera, wantCamera, inside } from './camera.ts';
import { DIFF } from './panel.ts';
import { R, S, now, on, select, setPanel, view } from './store.ts';

interface Label { id: string; at: XZ; lift: number; prio: number; el: HTMLElement; w: number; h: number; x: number; y: number; shown: boolean; sig: string }
const LIFT = { piste: 14, lift: 26, cam: 22, tag: 30, place: 40, groom: 24 };

export function initLabels(scene: SceneApi) {
  const root = $('labels'), items = new Map<string, Label>();
  const put = (id: string, at: XZ, lift: number, prio: number, cls: string, sig: string, make: () => HTMLElement) => {
    let l = items.get(id);
    if (!l) { l = { id, at, lift, prio, el: h('div', { class: `lb ${cls}` }), w: 0, h: 0, x: NaN, y: NaN, shown: false, sig: '' }; items.set(id, l); root.append(l.el); }
    l.at = at; l.lift = lift; l.prio = prio;
    if (l.sig !== sig) { l.sig = sig; fill(l.el, make()); l.w = 0; }
    l.el.classList.toggle('sel', S.selected === id);
    return id;
  };
  const pick = (id: string) => { select(id); scene.focus(id); };
  const build = () => {
    const n = S.net, keep = new Set<string>(); if (!n) return;
    const op = view().op, ski = S.layer === 'sjezdovky';
    if (ski) {
      for (const p of n.pistes) { const o = op.open[p.id] ?? null; keep.add(put(p.id, p.label, LIFT.piste, o ? 72 : o == null ? 40 : 38, '', `${o}`, () => h('button', { 'aria-label': `Sjezdovka ${p.code} ${p.name}, ${DIFF[p.difficulty]}, ${o == null ? 'stav neznámý' : o ? 'v provozu' : 'zavřeno'}`, onclick: () => pick(p.id) }, h('span', { class: 'pin' }, mark({ code: p.code, kind: p.difficulty, open: o })), h('span', { class: 'name' }, `${p.name}${o === false ? ', zavřeno' : ''}`)))); }
      for (const l of n.lifts) { const o = op.open[l.id] ?? null, a = l.line[0], b = l.line[l.line.length - 1], k = 0.5, at: XZ = l.line.length > 2 ? l.line[Math.floor(l.line.length / 2)] : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        if (l.id === 'serlich:vlek') continue;
        keep.add(put(l.id, at, LIFT.lift, o ? 80 : 36, '', `${o}`, () => h('button', { 'aria-label': `Vlek ${l.code} ${l.name}, ${o == null ? 'stav neznámý' : o ? 'v provozu' : 'zavřeno'}`, onclick: () => pick(l.id) }, h('span', { class: 'pin' }, mark({ code: l.code, kind: 'lift', open: o })), h('span', { class: 'name' }, `${l.name}${o === false ? ', zavřeno' : ''}`)))); }
    } else {
      if (S.layer === 'skialp') for (const t of S.tours ?? []) { const name = R.tours?.items.find(x => x.id === t.id)?.name ?? ''; keep.add(put(t.id, t.label, LIFT.piste, 98, '', '1', () => h('button', { 'aria-label': `Skialpová trasa ${t.code}, ${name}`, onclick: () => pick(t.id) }, h('span', { class: 'pin' }, mark({ code: t.code, kind: 'skialp', open: true })), h('span', { class: 'name' }, name)))); }
      if (S.layer === 'bezky') for (const g of S.nordic?.groomers ?? []) if (g.at) keep.add(put(`rolba:${g.id}`, g.at, LIFT.groom, g.active ? 96 : 60, `groomlb${g.active ? ' going' : ''}`, `${g.active}|${g.seenAt}`, () => h('button', { class: 'plate', onclick: () => pick(`rolba:${g.id}`) }, icon('rolba'), h('span', null, h('b', null, g.name), h('small', null, groomerState(g, now()))))));
      const said = reportedPlaces(S.layer === 'bezky' ? S.word?.report : null, now());
      const spots = S.layer === 'bezky' && S.nordic ? R.nordic?.spots ?? [] : [];
      for (const s of spots) { const t = passedAt(S.nordic!.sections, s, now()), name = s.name.split(',')[0], text = t == null ? '' : `rolba ${passedText(t, now())}`; keep.add(put(`rozcesti:${s.name}`, [s.x, s.z], LIFT.place, 94, 'placelb', `${text}${said(s.name)}`, () => h('button', { class: 'plate', onclick: () => scene.focus(`misto:${s.x},${s.z}`) }, said(s.name) ? h('i', { class: 'said', title: 'upraveno podle poslední zprávy' }) : icon(R.nordic?.report ? 'ski' : 'rolba'), h('span', null, h('b', null, name), text && h('small', null, text))))); }
      for (const p of n.places) if (p.kind === 'vrchol' || (p.kind === 'sluzba' && !p.name.startsWith('Rozhledna'))) { if ((p.name === R.summit.name && n.places.some(x => x.station && x.name === p.name)) || spots.some(s => s.name === p.name)) continue; keep.add(put(`misto:${p.name}`, p.at, LIFT.place, said(p.name) ? 55 : 50, 'placelb', `${p.name}${said(p.name)}`, () => h('div', { class: 'plate' }, said(p.name) && h('i', { class: 'said', title: 'upraveno podle poslední zprávy' }), h('b', null, p.name), h('small', null, `${p.elevation} m`)))); }
    }
    for (const c of n.cameras) { const info = S.cameras.find(x => x.id === c.id); if (!info) continue; keep.add(put(`kamera:${c.id}`, c.at, LIFT.cam, ski || R.trailsOnly ? (inside(info) ? 76 : 58) : 20, 'cam', `${inside(info)}${info.image}`, () => !inside(info) ? h('a', { href: info.pageUrl, target: '_blank', rel: 'noopener', 'aria-label': `Kamera ${info.name} na webu areálu` }, h('span', { class: 'pin' }, h('span', { class: 'mark' }, icon('cam'))), h('span', { class: 'name' }, h('span', null, info.name))) : h('button', { 'aria-label': `Kamera ${info.name}`, onclick: () => openCamera(c.id), onpointerenter: () => info.image && wantCamera(c.id), onfocus: () => info.image && wantCamera(c.id) }, h('span', { class: 'pin' }, h('span', { class: 'mark' }, icon('cam'))), h('span', { class: 'name' }, info.image && camImage(c.id, ''), h('span', null, info.name, !info.image && ', živé video'))))); }
    const past = !S.live && S.t > now();
    if (!past) for (const p of n.places) {
      const st = p.station && S.status?.stations.find(x => x.id === p.station); if (!st || st.at == null || (st.temp == null && st.snowCm == null)) continue;
      keep.add(put(`stanice:${p.station}`, p.at, LIFT.tag, 90, 'station', `${st.at}`, () => h('button', { class: 'tag', onclick: () => setPanel(S.layer === 'sjezdovky' ? 'jizda' : S.layer), 'aria-label': `Měření ${st.name}` }, h('b', null, st.name), ` ${Math.round(st.elevation)} m`, h('span', { class: 'v' }, st.temp != null && h('span', null, degrees1(st.temp)), st.snowCm != null && h('span', null, cm(st.snowCm))), `měřeno ${time(st.at!)}`)));
    }
    for (const [id, l] of items) if (!keep.has(id)) { l.el.remove(); items.delete(id); }
  };
  on(['data', 'layer', 'select', 'nordic'], build);
  let sig = ''; on(['time'], () => { const o = view().op, k = `${JSON.stringify(o.open)}|${!S.live && S.t > now()}`; if (k !== sig) { sig = k; build(); } });

  /* prst, který začne na cedulce, vede mapu jako kdekoli jinde: stisk předáme plátnu. Když z něj scéna udělá tah, převezme si ho (gotpointercapture) a cedulka se neotevře. */
  const canvas = $('scene'); let finger = false, taken = false; for (const k of ['touch-action', '-webkit-user-select', 'user-select', '-webkit-touch-callout']) root.style.setProperty(k, 'none');
  root.addEventListener('pointerdown', e => { taken = false; finger = e.pointerType === 'touch'; if (finger) canvas.dispatchEvent(new PointerEvent('pointerdown', e)); });
  canvas.addEventListener('gotpointercapture', () => { taken = true; }); visualViewport?.addEventListener('resize', () => { root.style.touchAction = canvas.style.touchAction; });   // zvětšená stránka, viz scene/camera.ts
  root.addEventListener('click', e => { if (taken && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);   // detail 0 = klávesnice
  for (const t of ['contextmenu', 'dragstart']) root.addEventListener(t, e => { if (finger) e.preventDefault(); });   // podržený odkaz by gesto ukradl nabídkou

  /* překryvy se přepočítají 6× za sekundu; kdo už je vidět, má malou výhodu, takže nic neproblikává */
  let last = 0, blocks: DOMRect[] = [];
  const obstacles = () => { blocks = [...document.querySelectorAll<HTMLElement>('#hero, #rail, #panel, #band, #peek, #legend, #zoom, #top > *, .viewsel')].filter(e => !e.hidden && getComputedStyle(e).opacity !== '0').map(e => e.getBoundingClientRect()).filter(r => r.width > 0); };
  setInterval(obstacles, 700); on(['panel', 'layer'], () => setTimeout(obstacles, 380));
  const solve = () => {
    const m = narrow.matches, list = [...items.values()];
    const score = (l: Label) => (S.selected === l.id ? 1000 : l.prio) + (l.shown ? 15 : 0);
    const placed: [number, number, number, number][] = [];
    for (const l of list.sort((a, b) => score(b) - score(a))) {
      if (!l.w) { const b = l.el.firstElementChild as HTMLElement; l.w = b.offsetWidth; l.h = b.offsetHeight + (b.classList.contains('tag') ? 26 : b.classList.contains('plate') ? 12 : 0); }
      const g = l.shown ? 0 : 5, box: [number, number, number, number] = [l.x - l.w / 2 - g, l.y - l.h - g, l.x + l.w / 2 + g, l.y + g];
      const vis = l.el.dataset.v === '1' && box[0] > 4 && box[2] < innerWidth - 4 && !blocks.some(r => box[0] < r.right && box[2] > r.left && box[1] < r.bottom && l.y - 6 > r.top) && !placed.some(p => box[0] < p[2] + 2 && box[2] > p[0] - 2 && box[1] < p[3] + 2 && box[3] > p[1] - 2) && !(m && l.prio < 40 && S.selected !== l.id);
      if (vis) placed.push(box);
      if (vis !== l.shown) { l.shown = vis; l.el.classList.toggle('on', vis); (l.el.firstElementChild as HTMLElement).tabIndex = vis ? 0 : -1; }
    }
  };
  scene.onFrame(() => {
    for (const l of items.values()) {
      const p = scene.project(l.at, l.lift); l.el.dataset.v = p.visible ? '1' : '';
      if (!p.visible && !l.shown) { l.x = p.x; l.y = p.y; continue; }
      const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
      if (x !== l.x || y !== l.y) { l.x = x; l.y = y; l.el.style.transform = `translate3d(${x}px,${y}px,0)`; }
    }
    const t = performance.now(); if (t - last > 160) { last = t; solve(); }
  });
  build(); obstacles();
}
