/** Pravý panel (na mobilu výsuvný list): provoz, běžky, kamery. */
import type { LiftInfo, NordicNews, PisteInfo } from '../shared/types.ts';
import { HOUR, atHour, ago, capital, cm, dayKey, nb, num, onDay, outOf, plural, temp, time } from '../logic/format.ts';
import { TRAIL, clip, groomerState, moment, nordicLead, trailAge, type TrailAge } from '../logic/nordic.ts';
import { planFor, split } from '../logic/state.ts';
import { camImage, openCamera, refreshCameras } from './camera.ts';
import { $, fill, h, icon, mark, narrow } from './dom.ts';
import { R, S, now, on, select, setPanel, view, type PanelId } from './store.ts';
import { atStation } from './hero.ts';

export const DIFF = { modra: 'lehká', cervena: 'střední', cerna: 'těžká', detska: 'dětská' } as const;
export const TITLES: Record<PanelId, string> = { jizda: 'Sjezdovky a lanovky', bezky: 'Běžky', kamery: 'Kamery' };
const TABS: Partial<Record<PanelId, string>> = { jizda: 'Sjezdovky', ...(R.nordic && { bezky: 'Běžky' }), kamery: 'Kamery' };
const out = (href: string, t: string) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
let hover: (id: string | null) => void = () => {}, focus: (id: string) => void = () => {};
export const connectPanel = (x: { hover: typeof hover; focus: typeof focus }) => { hover = x.hover; focus = x.focus; };

/** kolik toho v zobrazeném čase jede */
export function counts() {
  const s = S.status, op = view().op; if (!s) return null;
  const c = (l: { id: string }[]) => l.filter(x => op.open[x.id]).length;
  const { pistes, lifts } = s.resort;
  return { p: c(pistes), pAll: pistes.length, l: c(lifts), lAll: lifts.length, op };
}
export function countsText(): string {
  const c = counts(); if (!c) return 'bez dat';
  if (c.op.phase === 'po' || c.op.phase === 'zavreno') return 'mimo provoz';
  return `${c.op.phase === 'pauza' ? 'večer ' : c.op.phase === 'pred' ? 'v plánu ' : ''}${outOf(c.p, c.pAll)} sjezdovek, ${outOf(c.l, c.lAll)} vleků`;
}
function lead() {
  const c = counts()!, t = time(S.t), d = S.live ? 'Teď' : `${capital(onDay(dayKey(S.t), now()))} ${atHour(t)}`, h8 = S.status!.resort.hoursDay;
  const src = c.op.known === 'hlaseni' ? `podle hlášení areálu, ${ago(S.status!.sources.find(x => x.id === 'areal')?.fetchedAt ?? S.status!.generatedAt, now())}` : c.op.known === 'plan' ? 'podle plánu areálu' : c.op.known === 'odhad' ? 'areál provoz dopředu neuvádí, počítáme s tím, co jezdí dnes' : '';
  const n = `${c.p}\u00a0${plural(c.p, 'sjezdovka', 'sjezdovky', 'sjezdovek')} a ${c.l}\u00a0${plural(c.l, 'vlek', 'vleky', 'vleků')}`;
  const x = { den: `${d} ${plural(c.p, 'jezdí', 'jezdí', 'jezdí')} ${n}`, vecer: `${d} večerní provoz: ${n}`, pred: `${S.live ? 'Otevírá se' : 'Otevírají'} ${atHour(h8.from.replace(/^0/, ''))}, v plánu ${n}`, pauza: `Večer od ${S.status!.resort.hoursEvening?.from}: ${n}`, po: `${d} už je zavřeno`, zavreno: `${d} se nejezdí` }[c.op.phase];
  return [h('h2', null, nb(x)), src && h('p', { class: 'note' }, capital(src))];
}
function item(x: PisteInfo | LiftInfo, kind: string, sub: string, open: boolean | null | undefined, extra = '') {
  const p = view().op.phase, label = open == null ? 'neznámo' : open ? (p === 'den' ? 'jezdí' : p === 'vecer' ? 'svítí' : p === 'pred' ? 'v plánu' : p === 'pauza' ? 'večer' : 'ano') : 'zavřeno';
  return h('button', { class: `item${open ? '' : ' off'}`, 'data-id': x.id, 'aria-current': S.selected === x.id ? 'true' : null, onclick: () => { select(x.id); focus(x.id); if (narrow.matches) setPanel(null); }, onpointerenter: () => hover(x.id), onpointerleave: () => hover(null), onfocus: () => hover(x.id), onblur: () => hover(null) },
    mark({ code: x.code, kind, open: open ?? null }), h('span', null, h('b', null, x.name), h('small', null, sub + extra)), h('span', { class: `st ${open == null ? 'un' : open ? '' : 'no'}` }, kind !== 'lift' || label !== 'svítí' ? label : 'jezdí'));
}
const m = (n: number | null) => (n == null ? '' : `${num(n)} m`);
function ride() {
  const s = S.status; if (!s) return [h('p', { class: 'warn' }, 'Provoz areálu se teď nedaří načíst. Podívejte se přímo na ', out(R.web.url, R.web.host), '.')];
  const op = view().op, ev = new Set(planFor(s, dayKey(S.t))?.evening ?? []), src = s.sources.find(x => x.id === 'areal'), ser = s.serlich, sOpen = op.open['serlich:vlek'];
  const x = split(s.resort), areas = [...new Set([...x.pistes, ...x.lifts].map(i => i.area ?? ''))];   // velké středisko dělíme po částech
  const night = (id: string) => (ev.has(id) && op.phase !== 'vecer' && op.phase !== 'pauza' ? ', večer v provozu' : '');
  const piste = (p: PisteInfo) => item(p, p.difficulty, [DIFF[p.difficulty], m(p.lengthM), p.snowCm != null ? `${cm(p.snowCm)} sněhu` : '', p.lit && 'osvětlená'].filter(Boolean).join(', '), op.open[p.id], night(p.id));
  const lift = (l: LiftInfo) => item(l, 'lift', [l.seats && l.seats > 1 ? `${l.seats}místná` : '', m(l.lengthM), l.perHour && `${num(l.perHour)} osob za hodinu`].filter(Boolean).join(', '), op.open[l.id], night(l.id));
  return [
    ...lead(), src && !src.ok && h('p', { class: 'warn' }, 'Web areálu neodpovídá. Tohle je poslední známý stav', src.fetchedAt ? ` (${ago(src.fetchedAt, now())}).` : '.'),
    s.resort.message && dayKey(S.t) === dayKey(now()) && h('p', { class: 'say' }, `„${s.resort.message.replace(/["„“”]/g, '')}“ `, out(R.web.news, R.web.host)),
    ...(areas.length > 1 ? areas.flatMap(a => [h('h3', null, a || 'Ostatní'), ...x.lifts.filter(l => (l.area ?? '') === a).map(lift), ...x.pistes.filter(p => (p.area ?? '') === a).map(piste)])
      : [h('h3', null, 'Sjezdovky'), ...x.pistes.map(piste), h('h3', null, 'Lanovky a vleky'), ...x.lifts.map(lift)]),
    x.kidPistes.length > 0 && h('h3', null, 'Dětské hřiště'), ...x.kidPistes.map(piste), ...x.kidLifts.map(lift),
    ...(ser ? [h('h3', null, 'Šerlišský mlýn'), h('p', { class: 'note' }, 'Menší areál 3 km severně, samostatný skipas.'),
    item({ id: 'serlich:sjezdovka', code: 'Š', name: 'Šerlišský mlýn', lengthM: null, lit: false, difficulty: 'modra', open: null }, 'modra', [ser.hours && `${ser.hours.from.replace(/^0/, '')}–${ser.hours.to}`, sOpen != null && ser.liftsText?.split('·').pop()?.trim()].filter(Boolean).join(', ') || 'plán na tento den neznáme', sOpen)] : []),
  ];
}
/** vysvětlivky; v mapě jen to, co na ní opravdu je */
export const legend = (used?: Set<TrailAge>) => h('ul', { class: 'legend' }, (Object.keys(TRAIL) as TrailAge[]).filter(k => !used?.size || used.has(k)).map(k => h('li', null, h('i', { style: `border-top:4px ${TRAIL[k].dash ? 'dashed' : 'solid'} ${TRAIL[k].color}` }), TRAIL[k].label)));
const openNews = new Set<string>();
/** zpráva je cizí text: vkládá se jen jako text, nikdy jako HTML */
function news(x: NordicNews) {
  const [short, cut] = clip(x.text), full = openNews.has(x.id), body = h('p', null, full ? x.text.trim() : short);
  const more: HTMLElement | false = cut && !full && h('button', { class: 'more', onclick: () => { openNews.add(x.id); body.textContent = x.text.trim(); (more as HTMLElement).remove(); } }, 'Číst celé');
  return h('article', { class: `news${now() - x.at > 72 * HOUR ? ' old' : ''}` }, h('header', null, h('b', null, x.source === 'Facebook' ? 'Běžky Deštné, Facebook' : x.source), h('time', { datetime: new Date(x.at).toISOString() }, moment(x.at, now()))), body, h('footer', null, more, h('a', { href: /^https:\/\//.test(x.url) ? x.url : '#', target: '_blank', rel: 'noopener nofollow' }, 'Původní zpráva')));
}
function trails() {
  const n = S.nordic, st = S.status?.stations.find(x => x.id === 'vrchol') ?? null;
  if (!n) return [h('h2', null, S.errors.bezky ? 'Stopy se teď nedaří načíst' : 'Načítám stopy…'), S.errors.bezky && h('p', { class: 'note' }, 'Zkusím to za minutu znovu. Mezitím ', h('a', { href: 'https://bezkyorlickehory.cz', target: '_blank', rel: 'noopener' }, 'bezkyorlickehory.cz'), '.')];
  const l = nordicLead(n, st, now()), s = n.summary, web = n.sources.find(x => x.id === 'bezky'), fb = n.sources.find(x => x.id === 'facebook');
  const posts = n.news.slice().sort((a, b) => b.at - a.at), top = posts.find(x => x.source === 'Facebook') ?? posts[0];
  const fact = (v: string, t: string) => h('div', null, h('b', null, v), h('span', null, t));
  return [
    h('h2', null, nb(l.title)), web && !web.ok && h('p', { class: 'warn' }, 'Web běžek neodpovídá, tohle je poslední známý stav.'),
    h('div', { class: 'facts' }, fact(`${num(s.km24h)} km`, 'upraveno za 24 hodin'), fact(`${num(s.km72h)} km`, `za 3 dny z ${num(s.totalKm)} km`), st?.snowCm != null && fact(cm(st.snowCm), `sněhu ${atStation(st)}`), st?.temp != null && fact(temp(st.temp), `naměřeno ${st.at ? time(st.at) : ''}`)),
    st?.temp != null && st.temp > 1 && h('p', { class: 'note' }, 'Je nad nulou, stopa bude měkká.'),
    top && h('h3', null, 'Nejnovější zpráva'), fb?.error && h('p', { class: 'note' }, `Facebook: ${fb.error.charAt(0).toLocaleLowerCase('cs')}${fb.error.slice(1).replace(/\.$/, '')}.`), top && news(top),
    h('h3', null, 'Kdy projela rolba'), legend(new Set(n.sections.map(x => trailAge(x, now())))),
    h('h3', null, 'Rolby a skútry'), ...(n.groomers.length ? n.groomers.slice().sort((a, b) => +b.active - +a.active || b.seenAt - a.seenAt).slice(0, 8).map(g => h('button', { class: `item${g.active ? '' : ' off'}`, 'data-id': `rolba:${g.id}`, disabled: !g.at, 'aria-current': S.selected === `rolba:${g.id}` ? 'true' : null, onclick: () => { select(`rolba:${g.id}`); focus(`rolba:${g.id}`); if (narrow.matches) setPanel(null); } },
      h('span', { class: `mark groom${g.active ? '' : ' idle'}`, 'aria-hidden': 'true' }, icon('rolba')), h('span', null, h('b', null, g.name), h('small', null, capital(groomerState(g, now())))), h('span', { class: 'st un' }, g.at ? '' : 'mimo mapu'))) : [h('p', { class: 'note' }, 'Polohy rolb teď nejsou k dispozici.')]),
    posts.length > 1 && h('h3', null, 'Další zprávy'), ...posts.filter(x => x !== top).slice(0, 11).map(news),
  ];
}
function cameras() {
  if (!S.cameras.length) return [h('p', { class: 'warn' }, 'Seznam kamer se teď nedaří načíst.')];
  const shown = S.cameras.filter(c => c.image), links = S.cameras.filter(c => !c.image);
  return [shown.length > 0 && h('p', { class: 'note' }, 'Snímky se samy obnovují každou minutu. Klepnutím zvětšíte a pustíte živé video.'), shown.length > 0 && h('div', { class: 'cams' }, shown.map(c => {
    const cap = h('small'), box = h('span', { class: 'pic' }); box.append(camImage(c.id, '', cap, box));
    return h('button', { class: 'camcard', onclick: () => openCamera(c.id), onpointerenter: () => hover(`kamera:${c.id}`), onpointerleave: () => hover(null) }, box, h('span', { class: 'cap' }, c.name, cap));
  })), links.length > 0 && h('p', { class: 'note' }, shown.length ? 'Další kamery najdete na webu areálu:' : 'Živé záběry najdete přímo na webu areálu:'), ...links.map(c => h('a', { class: 'item camlink', href: c.pageUrl, target: '_blank', rel: 'noopener', onpointerenter: () => hover(`kamera:${c.id}`), onpointerleave: () => hover(null) }, h('span', { class: 'mark camm', 'aria-hidden': 'true' }, icon('cam')), h('span', null, h('b', null, c.name), h('small', null, c.place)), h('span', { class: 'st' }, 'otevřít')))];
}
export function initPanel() {
  const el = $('panel'), rail = $('rail'), tabs = $('tabs'), best = $('best');
  // doporučení na týden: na šířku v pravém sloupci, na telefonu pod titulkem
  const placeBest = () => { if (narrow.matches) $('reasons').after(best); else rail.prepend(best); }; placeBest(); narrow.addEventListener('change', placeBest);
  const body = h('div', { class: 'pbody', id: 'pbody', role: 'tabpanel', tabindex: '-1' });
  const tb = (Object.keys(TABS) as PanelId[]).map(id => h('button', { role: 'tab', 'data-p': id, 'aria-controls': 'pbody', onclick: () => setPanel(id) }, TABS[id]));
  const head = h('div', { class: 'phead' }, h('div', { role: 'tablist', 'aria-label': 'Obsah panelu', class: 'tl' }, tb), h('button', { class: 'icon', 'aria-label': 'Zavřít panel', onclick: () => setPanel(null) }, icon('close')));
  head.addEventListener('keydown', e => { const i = tb.indexOf(document.activeElement as HTMLButtonElement), k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (i >= 0 && k) { const x = tb[(i + k + tb.length) % tb.length]; setPanel(x.dataset.p as PanelId); x.focus(); } });
  el.append(head, body);
  let shown: PanelId | null = null, sig = '';
  const draw = (force = false) => {
    const p = S.panel; el.hidden = !p; document.documentElement.classList.toggle('open', !!p);
    for (const b of tb) { b.setAttribute('aria-selected', String(b.dataset.p === p)); b.tabIndex = b.dataset.p === p ? 0 : -1; }
    if (!p) { shown = null; return; }
    head.dataset.title = TITLES[p]; el.setAttribute('aria-label', TITLES[p]);
    const op = view().op, k = p === 'kamery' ? S.cameras.map(c => c.id).join() : p === 'jizda' ? JSON.stringify([op.phase, op.open, S.live, S.live ? Math.floor(now() / 60000) : dayKey(S.t) + Math.floor(S.t / HOUR), S.status?.generatedAt]) : `${S.nordic?.generatedAt}|${JSON.stringify(S.nordic?.groomers)}|${S.errors.bezky}|${S.status?.generatedAt}|${Math.floor(now() / 60000)}`;
    if (!force && shown === p && k === sig) return;
    const y = shown === p ? body.scrollTop : 0, f = shown === p ? (document.activeElement as HTMLElement | null)?.dataset?.id : null;
    fill(body, p === 'jizda' ? ride() : p === 'bezky' ? trails() : cameras()); body.scrollTop = y; shown = p; sig = k;
    if (f) body.querySelector<HTMLElement>(`[data-id="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
    if (p === 'kamery') setTimeout(refreshCameras, 60);
  };
  const drawRail = () => {
    const s = S.status, op = view().op, x = (p: { id: string; code: string }, kind: string) => mark({ code: p.code, kind, open: op.open[p.id] ?? null });
    const cards: HTMLElement[] = [];
    if (S.layer === 'bezky') cards.push(h('button', { class: 'railbtn', onclick: () => setPanel('bezky') }, h('b', null, 'Běžky'), h('small', null, 'Stopy, rolby a aktuality')));
    else if (s) cards.push(h('button', { class: 'railbtn', onclick: () => setPanel('jizda') }, h('b', null, TITLES.jizda), h('span', { class: 'dots' }, s.resort.pistes.map(p => x(p, p.difficulty)), s.resort.lifts.map(l => x(l, 'lift'))), h('small', null, capital(countsText()))));
    let cam = rail.querySelector<HTMLElement>('.camrail');
    if (!cam && S.cameras.length) cam = h('button', { class: 'railbtn camrail', onclick: () => setPanel('kamery') }, h('b', null, 'Kamery'), S.cameras.some(c => c.image) && h('span', { class: 'thumbs3' }, S.cameras.filter(c => c.image).slice(0, 3).map(c => camImage(c.id, ''))), h('small', null, S.cameras.some(c => c.image) ? `Živě z ${S.cameras.length} míst` : `${S.cameras.length} ${plural(S.cameras.length, 'kamera', 'kamery', 'kamer')} na webu areálu`));
    rail.replaceChildren(...(narrow.matches ? [] : [best]), ...cards, ...(cam ? [cam] : []));
  };
  const drawTabs = () => fill(tabs, ([[null, 'Počasí', 'cloud'], [S.layer === 'bezky' ? 'bezky' : 'jizda', S.layer === 'bezky' ? 'Běžky' : 'Sjezdovky', 'ski'], ['kamery', 'Kamery', 'cam']] as const).map(([p, t, i]) => h('button', { 'aria-pressed': String(S.panel === p), onclick: () => setPanel(p) }, icon(i), t)));
  let railSig = '';
  on(['data', 'time', 'layer'], () => { const k = `${S.layer}|${S.cameras.length}|${JSON.stringify(view().op.open)}|${view().op.phase}`; if (k !== railSig) { railSig = k; drawRail(); setTimeout(refreshCameras, 60); } });
  on(['data', 'time', 'nordic'], () => draw()); on(['panel', 'layer'], () => { draw(true); drawTabs(); });
  on(['select'], () => {
    for (const x of body.querySelectorAll<HTMLElement>('.item')) { const s = x.dataset.id === S.selected; x.toggleAttribute('aria-current', s); if (s) { x.setAttribute('aria-current', 'true'); x.scrollIntoView({ block: 'nearest' }); } }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.panel && !document.querySelector('dialog[open]')) setPanel(null); });
  drawTabs();
}
