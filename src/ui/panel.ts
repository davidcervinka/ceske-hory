/** Pravý panel (na mobilu výsuvný list): provoz, běžky, kamery. */
import type { GroomReport, LiftInfo, NordicNews, PisteInfo } from '../shared/types.ts';
import { HOUR, addDays, atHour, ago, capital, cm, dayKey, dayMonth, hourOf, nb, num, onDay, parseHour, outOf, plural, temp, time, weekdayShort } from '../logic/format.ts';
import { TRAIL, clip, dayText, groomerState, isFresh, moment, nordicLead, passedAt, reportLead, stateLine, trailAge, windLine, wordLead, type TrailAge } from '../logic/nordic.ts';
import { blind, eveningFor, runs, split } from '../logic/state.ts';
import { problemsText, trailsTitle } from '../logic/trasy.ts';
import { camImage, openCamera, refreshCameras, inside } from './camera.ts';
import { $, fill, h, icon, mark, narrow } from './dom.ts';
import { R, S, best, now, on, readsReport, select, setFold, setPanel, view, type PanelId } from './store.ts';
import { atStation } from './hero.ts';

export const DIFF = { modra: 'lehká', cervena: 'střední', cerna: 'těžká', detska: 'dětská' } as const;
export const TITLES: Record<PanelId, string> = { jizda: 'Sjezdovky a lanovky', bezky: 'Běžky', skialp: 'Skialp', kamery: 'Kamery' };
const TABS: Partial<Record<PanelId, string>> = { ...(!R.trailsOnly && { jizda: 'Sjezdovky' }), ...(R.nordic && { bezky: 'Běžky' }), ...(R.tours && { skialp: 'Skialp' }), kamery: 'Kamery' };
const out = (href: string, t: string) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
let hover: (id: string | null) => void = () => {}, focus: (id: string) => void = () => {};
export const connectPanel = (x: { hover: typeof hover; focus: typeof focus }) => { hover = x.hover; focus = x.focus; };

/** kolik toho v zobrazeném čase jede */
export function counts() {
  const s = S.status, op = view().op; if (!s) return null;
  const c = (l: { id: string }[]) => l.filter(x => op.open[x.id]).length;
  const { pistes, lifts } = s.resort;
  return { p: c(pistes), pAll: pistes.length, l: c(lifts), lAll: lifts.length, op, unsure: !lifts.some(l => op.open[l.id]) && lifts.some(l => op.open[l.id] == null) };
}
/** areál dnešní stav nezveřejnil: místo počtů řekneme, že ho neznáme (po zavírací době už je zavřeno tak jako tak) */
const unknown = () => { const p = view().op.phase; return blind(S.status, dayKey(S.t)) && (p === 'pred' || p === 'den'); };
/** dnes se jezdí, jen nevíme, na čem */
const whole = () => unknown() && runs(S.status, dayKey(S.t));
export function countsText(): string {
  const c = counts(); if (!c) return S.status || S.errors.stav ? 'bez dat' : 'načítá se';
  if (unknown()) return whole() ? (c.op.phase === 'pred' ? 'dnes se jezdí' : 'jezdí se') : 'stav neznáme';
  if (c.op.phase === 'po' || c.op.phase === 'zavreno') return 'mimo provoz';
  return `${c.op.phase === 'pauza' ? 'večer ' : c.op.phase === 'pred' ? 'v plánu ' : ''}${outOf(c.p, c.pAll)} sjezdovek${c.unsure ? '' : `, ${outOf(c.l, c.lAll)} vleků`}`;
}
function lead() {
  const c = counts()!, t = time(S.t), d = S.live ? 'Teď' : `${capital(onDay(dayKey(S.t), now()))} ${atHour(t)}`, h8 = S.status!.resort.hoursDay;
  // čas hlášení, jen když ho areál uvádí; jinak přiznáme, že víme leda, kdy jsme si jeho web stáhli
  const from = S.status!.sources.find(x => x.id === 'areal'), said = from?.dataAt && from.dataAt !== from.fetchedAt ? from.dataAt : null;
  const told = said ? `podle hlášení areálu z ${dayKey(said) < dayKey(now()) ? dayMonth(dayKey(said)) : time(said)}` : `podle webu areálu, staženo ${ago(from?.fetchedAt ?? S.status!.generatedAt, now())}`;
  const src = c.op.known === 'hlaseni' ? told : c.op.known === 'plan' ? 'podle plánu areálu' : c.op.known === 'odhad' ? 'areál provoz dopředu neuvádí, počítáme s tím, co jezdí dnes' : '';
  const n = `${c.p}\u00a0${plural(c.p, 'sjezdovka', 'sjezdovky', 'sjezdovek')}${c.unsure ? ', u vleků stav neznáme' : ` a ${c.l}\u00a0${plural(c.l, 'vlek', 'vleky', 'vleků')}`}`;
  if (whole()) return [h('h2', null, nb(c.op.phase === 'pred' ? `Dnes se jezdí od ${h8.from.replace(/^0/, '')}` : `${d} se jezdí`)), h('p', { class: 'note' }, nb(`Provoz ${h8.from.replace(/^0/, '')}–${h8.to} ${told}`))];
  if (unknown()) return [h('h2', null, 'Stav sjezdovek a\u00a0vleků neznáme'), h('p', { class: 'note' }, `Provozní doba podle areálu ${h8.from.replace(/^0/, '')}–${h8.to}`)];
  const x = { den: `${d} ${plural(c.p, 'jezdí', 'jezdí', 'jezdí')} ${n}`, vecer: `${d} večerní provoz: ${n}`, pred: `${S.live ? 'Otevírá se' : 'Otevírají'} ${atHour(h8.from.replace(/^0/, ''))}, v plánu ${n}`, pauza: `Večer od ${S.status!.resort.hoursEvening?.from}: ${n}`, po: `${d} už je zavřeno`, zavreno: `${d} se nejezdí` }[c.op.phase];
  return [h('h2', null, nb(x)), src && h('p', { class: 'note' }, capital(src))];
}
/** Obří areál (Černá hora – Pec má skoro sto tratí a vleků): značky by zabraly celý sloupec, stačí počty po částech. */
function parts(pistes: PisteInfo[], lifts: LiftInfo[], areas: (string | undefined)[]) {
  const op = view().op, runs = op.phase !== 'po' && op.phase !== 'zavreno';
  const n = (all: (PisteInfo | LiftInfo)[], a: string | undefined) => { const l = all.filter(i => i.area === a); return h('b', null, l.length ? (runs ? nb(`${l.filter(i => op.open[i.id]).length} z ${l.length}`) : l.length) : ''); };
  return h('span', { class: 'parts' }, h('i'), h('i', null, 'sjezdovky'), h('i', null, 'vleky'), areas.flatMap(a => [h('span', null, a ?? 'Ostatní'), n(pistes, a), n(lifts, a)]));
}
/** přehled značek; když se kódy v částech střediska opakují (Špičák a Severák mají oba sjezdovku 1), dostane každá část svůj řádek */
function dots(pistes: PisteInfo[], lifts: LiftInfo[], x: (p: { id: string; code: string }, kind: string) => HTMLElement) {
  const areas = [...new Set([...pistes, ...lifts].map(i => i.area))];
  if (areas.length > 1 && pistes.length + lifts.length > 60) return [parts(pistes, lifts, areas)];
  const twice = areas.length > 1 && new Set(pistes.map(p => p.code)).size < pistes.length;
  return (twice ? areas : [null]).flatMap(a => [a && h('em', null, a), h('span', { class: 'dots' }, pistes.filter(p => !twice || p.area === a).map(p => x(p, p.difficulty)), lifts.filter(l => !twice || l.area === a).map(l => x(l, 'lift')))]);
}
function item(x: PisteInfo | LiftInfo, kind: string, sub: string, open: boolean | null | undefined, extra = '') {
  const p = view().op.phase, from = p === 'den' && open === false && x.open ? x.hours?.day.from : undefined, later = from && hourOf(S.t) < parseHour(from);
  const label = later ? `od ${from.replace(/^0/, '').replace(':00', '')}` : open == null ? 'neznámo' : open ? (p === 'den' ? 'jezdí' : p === 'vecer' ? 'svítí' : p === 'pred' ? 'v plánu' : p === 'pauza' ? 'večer' : 'ano') : 'zavřeno';
  return h('button', { class: `item${open ? '' : ' off'}`, 'data-id': x.id, 'aria-current': S.selected === x.id ? 'true' : null, onclick: () => { select(x.id); focus(x.id); if (narrow.matches) setPanel(null); }, onpointerenter: () => hover(x.id), onpointerleave: () => hover(null), onfocus: () => hover(x.id), onblur: () => hover(null) },
    mark({ code: x.code, kind, open: open ?? null }), h('span', null, h('b', null, x.name), h('small', null, (sub + extra).replace(/^, /, ''))), h('span', { class: `st ${open == null ? 'un' : open ? '' : 'no'}` }, kind !== 'lift' || label !== 'svítí' ? label : 'jezdí'));
}
const m = (n: number | null) => (n == null ? '' : `${num(n)} m`);
/** řádek jedné sjezdovky nebo vleku, stejný v seznamu i na kartě u mapy */
function rows() {
  const s = S.status!, op = view().op, ev = new Set(eveningFor(s, dayKey(S.t)));
  const night = (id: string) => (ev.has(id) && op.phase !== 'vecer' && op.phase !== 'pauza' ? ', večer v provozu' : '');
  const piste = (p: PisteInfo) => item(p, p.difficulty, [DIFF[p.difficulty], m(p.lengthM), p.snowCm != null ? `${cm(p.snowCm)} sněhu` : '', p.lit && 'osvětlená'].filter(Boolean).join(', '), op.open[p.id], night(p.id));
  const lift = (l: LiftInfo) => item(l, 'lift', [l.seats && l.seats > 1 ? `${l.seats}místná` : '', m(l.lengthM), l.perHour && `${num(l.perHour)} osob za hodinu`].filter(Boolean).join(', '), op.open[l.id], night(l.id));
  return { piste, lift };
}
/** přepínač „Jen otevřené“; prohlížeč si ho pamatuje pro všechna střediska */
const ONLY = 'jen-otevrene'; let only = false, redraw = () => {}; try { only = localStorage.getItem(ONLY) === '1'; } catch { /* soukromé okno */ }
const setOnly = (x: boolean) => { only = x; try { localStorage.setItem(ONLY, x ? '1' : '0'); } catch { /* nevadí */ } redraw(); };
function ride() {
  const s = S.status; if (!s) return [h('p', { class: 'warn' }, 'Provoz areálu se teď nedaří načíst. Podívejte se přímo na ', out(R.web.url, R.web.host), '.')];
  const { piste, lift } = rows(), op = view().op, src = s.sources.find(x => x.id === 'areal'), ser = s.serlich, sOpen = op.open['serlich:vlek'];
  const running = <T extends { id: string }>(l: T[]) => l.slice().sort((a, b) => +(op.open[b.id] === true) - +(op.open[a.id] === true));   // v dlouhém seznamu nejdřív to, co jede
  const every = [...s.resort.pistes, ...s.resort.lifts, ...(ser ? [{ id: 'serlich:vlek' }] : [])], closed = every.filter(i => op.open[i.id] === false), can = closed.length > 0 && every.some(i => op.open[i.id]), hide = can && only, hidden = hide ? closed.filter(i => i.id !== S.selected).length : 0;
  // vybraná zůstává vidět, i když je zavřená; u neznámého stavu taky nic neskrýváme
  const seen = <T extends { id: string }>(l: T[]) => (hide ? l.filter(i => op.open[i.id] !== false || i.id === S.selected) : l), part = (t: string, items: HTMLElement[]) => (items.length ? [h('h3', null, t), ...items] : []);
  const x = split(s.resort), areas = [...new Set([...x.pistes, ...x.lifts].map(i => i.area ?? ''))];   // velké středisko dělíme po částech
  return [
    ...lead(), s.resort.unknown ? h('p', { class: whole() ? 'note' : 'warn' }, nb(`${s.resort.unknown.why} ${s.resort.unknown.more} `), out(s.resort.unknown.link.url, s.resort.unknown.link.name), '.') : src && !src.ok && h('p', { class: 'warn' }, 'Web areálu neodpovídá. Tohle je poslední známý stav', src.fetchedAt ? ` (${ago(src.fetchedAt, now())}).` : '.'),
    s.resort.message && dayKey(S.t) === dayKey(now()) && h('p', { class: 'say' }, s.resort.summed ? `${s.resort.message} ` : `„${s.resort.message.replace(/["„“”]/g, '')}“ `, out(R.web.news, R.web.host)),
    can && h('label', { class: 'only' }, 'Jen otevřené', h('input', { type: 'checkbox', role: 'switch', 'data-id': ONLY, checked: only, onchange: () => setOnly(!only) })),
    ...(areas.length > 1 ? areas.flatMap(a => part(a || 'Ostatní', [...running(seen(x.lifts.filter(l => (l.area ?? '') === a))).map(lift), ...running(seen(x.pistes.filter(p => (p.area ?? '') === a))).map(piste)]))
      : [...part('Sjezdovky', seen(x.pistes).map(piste)), ...part('Lanovky a vleky', seen(x.lifts).map(lift))]),
    ...part('Dětské hřiště', [...seen(x.kidPistes).map(piste), ...seen(x.kidLifts).map(lift)]),
    ...(ser && seen([{ id: 'serlich:vlek' }]).length ? [h('h3', null, 'Šerlišský mlýn'), h('p', { class: 'note' }, 'Menší areál 3 km severně, samostatný skipas.'),
    item({ id: 'serlich:sjezdovka', code: 'Š', name: 'Šerlišský mlýn', lengthM: null, lit: false, difficulty: 'modra', open: null }, 'modra', [ser.hours && `${ser.hours.from.replace(/^0/, '')}–${ser.hours.to}`, sOpen && ser.liftsText?.split('·').pop()?.trim()].filter(Boolean).join(', ') || 'plán na tento den neznáme', sOpen)] : []),
    hidden > 0 && h('p', { class: 'note hid' }, `Zavřených skryto: ${hidden}. `, h('button', { onclick: () => { setOnly(false); const b = $('pbody'); b.scrollTop = 0; b.querySelector<HTMLElement>(`[data-id="${ONLY}"]`)?.focus({ preventScroll: true }); } }, 'Ukázat všechno')),
  ];
}
/** vysvětlivky; v mapě jen to, co na ní opravdu je */
export const legend = (used?: Set<TrailAge>) => h('ul', { class: 'legend' }, (Object.keys(TRAIL) as TrailAge[]).filter(k => !used?.size || used.has(k)).map(k => h('li', null, h('i', { style: `border-top:4px ${TRAIL[k].dash ? 'dashed' : 'solid'} ${TRAIL[k].color}` }), TRAIL[k].label)), isFresh(S.word?.report, now()) && h('li', null, h('i', { class: 'said' }), 'místo z poslední zprávy'));
const openNews = new Set<string>();
/** zpráva je cizí text: vkládá se jen jako text, nikdy jako HTML */
function news(x: NordicNews) {
  const [short, cut] = clip(x.text), full = openNews.has(x.id), body = h('p', null, full ? x.text.trim() : short);
  const more: HTMLElement | false = cut && !full && h('button', { class: 'whole', onclick: () => { openNews.add(x.id); body.textContent = x.text.trim(); (more as HTMLElement).remove(); } }, 'Číst celé');
  return h('article', { class: `news${now() - x.at > 72 * HOUR ? ' old' : ''}` }, h('header', null, h('b', null, x.source === 'Facebook' ? 'Běžky Deštné, Facebook' : x.source), h('time', { datetime: new Date(x.at).toISOString() }, moment(x.at, now()))), body, h('footer', null, more, h('a', { href: /^https:\/\//.test(x.url) ? x.url : '#', target: '_blank', rel: 'noopener nofollow' }, 'Původní zpráva')));
}
const fact = (v: string, t: string) => h('div', null, h('b', null, v), h('span', null, t));
const summitFacts = () => { const st = S.status?.stations.find(x => x.id === 'vrchol'); return st ? [st.snowCm != null && fact(cm(st.snowCm), `sněhu ${atStation(st)}`), st.temp != null && fact(temp(st.temp), `naměřeno ${st.at ? time(st.at) : ''}`)] : []; };
const km = (n: number) => `${num(Math.round(n))}\u00a0km`;
/** běžky tam, kde úpravu stop živě neznáme: trasy na mapě, odkaz na živá data a tipy */
type Report = NonNullable<NonNullable<typeof R.nordic>['report']>;
/** zpráva provozovatele: kdy vyšla, odkud a kudy je upraveno */
let via = false;   // rozbalený seznam tras přežije překreslení panelu
/** okruhy, u kterých známe jen den úpravy */
function circuits(r: GroomReport, report: Report) {
  const t = now(), state = stateLine(r);
  return [
    h('h2', null, nb(wordLead(r, t, report).title)), state && h('p', { class: 'warn' }, nb(`${state}.`)),
    h('h3', null, 'Kdy se okruhy naposledy upravovaly'),
    h('ul', { class: 'okruhy' }, r.routes.map(x => h('li', { class: x.at != null && t - x.at < 72 * HOUR ? 'new' : null }, h('b', null, nb(x.name)), h('span', null, x.km ? nb(`${x.km.toLocaleString('cs-CZ')} km`) : ''), h('span', null, nb(dayText(x.at!, t)))))),
    h('p', { class: 'note' }, 'Den úpravy uvádí ', out(r.url, report.name), ', hodinu ne. Zafoukat nebo zasněžit mohlo až potom.'),
    r.title && h('h3', null, nb(`Vzkaz klubu${r.said ? ` z ${dayMonth(dayKey(r.said))}` : ''}`)), r.title && h('p', { class: 'vzkaz' }, `„${r.title}“`),
  ];
}
const rest = (x: Report['rest']) => (x ? [h('h3', null, x.title), h('p', { class: 'say' }, nb(x.text), ' O úpravě píše na ', out(x.url, x.name), '.')] : []);
/** odkud se vyráží; klepnutí tam přiletí */
const starts = () => { const s = R.nordic?.spots; return s?.some(x => x.note) ? [h('h3', null, 'Odkud vyrazit'), ...s.map(x => h('button', { class: 'item', 'data-id': `misto:${x.name}`, onclick: () => { focus(`misto:${x.x},${x.z}`); if (narrow.matches) setPanel(null); } }, h('span', { class: 'mark groom', 'aria-hidden': 'true' }, icon('ski')), h('span', null, h('b', null, x.name), h('small', null, nb(x.note ?? ''))), h('span', { class: 'st un' }, 'ukázat')))] : []; };
function groomWord(report: Report) {
  const r = S.word?.report; if (!r) return [h('p', { class: 'say' }, S.errors.uprava || S.word ? 'Zprávu o úpravě stop se teď nedaří načíst, najdete ji na webu ' : 'Načítám zprávu o úpravě stop. Píše ji ', out(report.url, report.name))];
  if (r.byDay) return circuits(r, report);
  return [
    h('h2', null, nb(reportLead(r, now(), report.name).title)), h('p', null, `„${r.title}“`), ...r.notes.map(t => h('p', { class: 'warn' }, nb(t))),
    r.from.length > 0 && h('h3', null, 'Upraveno z těchto míst'), r.from.length > 0 && h('ul', { class: 'mista' }, r.from.map(x => h('li', null, nb(x)))),
    r.routes.length > 0 && h('details', { class: 'kudy', open: via, ontoggle: (e: Event) => { via = (e.target as HTMLDetailsElement).open; } }, h('summary', null, 'Kudy se upravuje'), ...r.routes.map(x => h('p', null, h('b', null, nb(x.name)), h('br'), x.via))),
    h('p', { class: 'note' }, out(r.url, 'Celá zpráva'), ', píše ', out(report.url, report.name), r.older.length > 0 && ' Dřívější: ', r.older.flatMap((x, i) => [i ? ', ' : '', h('a', { href: x.url, target: '_blank', rel: 'noopener', title: x.title }, nb(dayMonth(dayKey(x.at))))])),
  ];
}
const tips = () => (R.nordic?.tips?.length ? [h('h3', null, R.nordic.tips.some(t => t.url.startsWith('/')) ? 'Vedlejší mapy' : 'Kam vyrazit'), ...R.nordic.tips.map(t => h('a', { class: 'item', href: t.url, ...(!t.url.startsWith('/') && { target: '_blank', rel: 'noopener' }) }, h('span', { class: 'mark groom', 'aria-hidden': 'true' }, icon('ski')), h('span', null, h('b', null, t.name), h('small', null, t.note)), h('span', { class: 'st' }, 'otevřít')))] : []);
function mapTrails(report: Report) {
  const n = S.nordic, wild = n?.sections.reduce((s, x) => s + (x.kind === 'volna' ? x.lengthKm : 0), 0) ?? 0;
  if (!n) return [h('h2', null, S.errors.bezky ? 'Trasy se teď nedaří načíst' : 'Načítám trasy…'), h('p', { class: 'note' }, readsReport ? 'O úpravě stop píše ' : report.say ? 'Podrobnosti jsou na ' : 'Živý stav stop ukazují ', out(report.url, report.name), readsReport ? '' : '.')];
  const wind = R.trailsOnly && windLine(S.status?.wind, now());
  return [
    wind && h('p', { class: 'warn' }, nb(wind)), ...(readsReport ? groomWord(report) : []), ...rest(report.rest), ...starts(), readsReport && S.word?.report ? h('h3', null, 'Celá síť tras') : h('h2', null, nb(trailsTitle(n))), h('div', { class: 'facts' }, fact(km(n.summary.totalKm), 'strojově upravovaných'), wild > 0 && fact(km(wild), 'cest bez úpravy'), ...summitFacts()), R.nordic?.netNote && h('p', { class: 'note' }, R.nordic.netNote),
    report.say ? h('p', { class: 'say' }, report.say, ' Jak to tam vypadá, zjistíte na ', out(report.url, report.name), '.') : !readsReport && h('p', { class: 'say' }, 'Jestli dnes rolba opravdu jela, mapa neví. Živě to ukazují ', out(report.url, report.name), '.'),
    h('h3', null, 'Na mapě'), legend(new Set(n.sections.map(x => trailAge(x, now())))),
    ...tips(),
    h('p', { class: 'note' }, 'Trasy jsou z ', out('https://www.openstreetmap.org/copyright', 'OpenStreetMap'), ', v terénu platí tyče a značky.'),
  ];
}
function tourRow(t: { id: string; name: string }, end = 'ukázat') {
  const l = S.tours?.find(x => x.id === t.id);
  return h('button', { class: 'item', 'data-id': t.id, disabled: !l, 'aria-current': S.selected === t.id ? 'true' : null, onclick: () => { select(t.id); if (narrow.matches) setPanel(null); requestAnimationFrame(() => focus(t.id)); } }, mark({ code: t.id.slice(7), kind: 'skialp', open: true }), h('span', null, h('b', null, t.name), h('small', null, l ? nb(`${num(l.lengthKm)} km, stoupání ${num(l.upM)} m, nejvýš ${num(l.topM)} m`) : '')), h('span', { class: 'st un' }, end));
}
/** telefon: karta s tím, co je na mapě vybrané; celý seznam se kvůli tomu neotvírá */
function initPeek() {
  const el = $('peek');
  const draw = () => {
    const id = S.selected, r = S.status?.resort, p = r?.pistes.find(x => x.id === id), l = r?.lifts.find(x => x.id === id), t = R.tours?.items.find(x => x.id === id);
    const row = !narrow.matches || S.panel || !S.fold || !id ? null : p ? rows().piste(p) : l ? rows().lift(l) : t ? tourRow(t, '') : null;
    if (row && t) row.addEventListener('click', e => { e.stopImmediatePropagation(); setPanel('skialp'); }, true);
    el.hidden = !row; document.documentElement.classList.toggle('peeking', !!row); fill(el, row, row && h('button', { class: 'icon', 'aria-label': 'Zavřít', onclick: () => select(null) }, icon('close')));
  };
  on(['select', 'panel', 'fold', 'data', 'layer'], draw); narrow.addEventListener('change', draw);
}
/** skialp: nejdřív laviny a pravidla, pak trasy */
function tours() {
  const T = R.tours!, a = S.status?.avalanche, lines = S.tours;
  return [
    h('h2', null, 'Lavinové nebezpečí'),
    a ? h('div', { class: 'lavina' }, h('span', { class: `lav l${a.level}`, 'aria-hidden': 'true' }, String(a.level)), h('span', null, h('b', null, `${a.level}. stupeň, ${a.name}`), h('small', null, `Horská služba, ${moment(a.issuedAt, now())}`))) : h('p', { class: 'warn' }, 'Předpověď Horské služby teď nemáme.'),
    a && a.problems.length > 0 && h('p', null, nb(problemsText(a))),
    h('p', { class: 'note' }, out(a?.url ?? 'https://www.horskasluzba.cz', 'Celá předpověď Horské služby'), '.'), h('a', { class: 'sos', href: 'tel:1210' }, 'Tísňová linka 1210'),
    h('div', { class: 'facts' }, ...summitFacts()),
    h('h3', null, 'Než vyrazíte'), ...T.rules.map(r => h('p', { class: 'note' }, nb(r.text), ' ', out(r.url, r.label))),
    h('h3', null, 'Trasy'), !lines && h('p', { class: 'note' }, S.errors.bezky ? 'Čáry na mapu se teď nedaří načíst.' : 'Načítám trasy…'),
    ...T.items.map(t => { const l = lines?.find(x => x.id === t.id); return h('article', { class: 'tour' }, tourRow(t),
      h('p', null, nb(t.via)), t.warn && h('p', { class: 'risk' }, nb(t.warn)), l && !l.whole && h('p', { class: 'note' }, 'Část trasy vede mimo mapu.'),
      h('footer', null, out(t.url, t.gpx ? 'Popis a mapa' : 'Podrobnosti'), t.gpx && out(t.gpx, 'Trasa do GPS'))); }),
    h('p', { class: 'note' }, 'Čáry jsou jen pro představu, v terénu se podle nich neorientujte.'),
  ];
}
/** hřeben: nejdřív vítr, pak kdy jela rolba na hlavních rozcestích; klepnutí tam přiletí */
const ridge = (sections: NonNullable<typeof S.nordic>['sections']) => { const spots = R.nordic?.spots, wind = R.trailsOnly && windLine(S.status?.wind, now()); return !spots ? [] : [
  h('p', { class: 'note' }, 'Kilometry jsou za celé Orlické hory.'), wind && h('p', { class: 'warn' }, nb(wind)), h('h3', null, 'Kdy tu naposledy jela rolba'),
  ...spots.map(s => { const t = passedAt(sections, s, now()); return h('button', { class: 'item', 'data-id': `misto:${s.name}`, onclick: () => { focus(`misto:${s.x},${s.z}`); if (narrow.matches) setPanel(null); } }, h('span', { class: `mark groom${t != null && now() - t < 72 * HOUR ? '' : ' idle'}`, 'aria-hidden': 'true' }, icon('rolba')), h('span', null, h('b', null, s.name), h('small', null, t == null ? 'letos zatím nevíme' : capital(moment(t, now())))), h('span', { class: 'st un' }, 'ukázat')); })]; };
function trails() {
  const n = S.nordic, st = S.status?.stations.find(x => x.id === 'vrchol') ?? null;
  if (R.nordic?.report) return mapTrails(R.nordic.report);
  if (!n) return [h('h2', null, S.errors.bezky ? 'Stopy se teď nedaří načíst' : 'Načítám stopy…'), S.errors.bezky && h('p', { class: 'note' }, 'Zkusím to za minutu znovu. Mezitím ', h('a', { href: 'https://bezkyorlickehory.cz', target: '_blank', rel: 'noopener' }, 'bezkyorlickehory.cz'), '.')];
  const l = nordicLead(n, st, now()), s = n.summary, web = n.sources.find(x => x.id === 'bezky'), fb = n.sources.find(x => x.id === 'facebook');
  const posts = n.news.slice().sort((a, b) => b.at - a.at), top = posts.find(x => x.source === 'Facebook') ?? posts[0];
  return [
    h('h2', null, nb(l.title)), web && !web.ok && h('p', { class: 'warn' }, 'Web běžek neodpovídá, tohle je poslední známý stav.'),
    h('div', { class: 'facts' }, fact(`${num(s.km24h)} km`, 'upraveno za 24 hodin'), fact(`${num(s.km72h)} km`, `za 3 dny z ${num(s.totalKm)} km`), ...summitFacts()),
    st?.temp != null && st.temp > 1 && h('p', { class: 'note' }, 'Je nad nulou, stopa bude měkká.'), ...ridge(n.sections),
    top && h('h3', null, 'Nejnovější zpráva'), fb?.error && h('p', { class: 'note' }, `Facebook: ${fb.error.charAt(0).toLocaleLowerCase('cs')}${fb.error.slice(1).replace(/\.$/, '')}.`), top && news(top),
    h('h3', null, 'Kdy projela rolba'), legend(new Set(n.sections.map(x => trailAge(x, now())))),
    h('h3', null, 'Rolby a skútry'), ...(n.groomers.length ? n.groomers.slice().sort((a, b) => +b.active - +a.active || b.seenAt - a.seenAt).slice(0, 8).map(g => h('button', { class: `item${g.active ? '' : ' off'}`, 'data-id': `rolba:${g.id}`, disabled: !g.at, 'aria-current': S.selected === `rolba:${g.id}` ? 'true' : null, onclick: () => { select(`rolba:${g.id}`); focus(`rolba:${g.id}`); if (narrow.matches) setPanel(null); } },
      h('span', { class: `mark groom${g.active ? '' : ' idle'}`, 'aria-hidden': 'true' }, icon('rolba')), h('span', null, h('b', null, g.name), h('small', null, capital(groomerState(g, now())))), h('span', { class: 'st un' }, g.at ? '' : 'mimo mapu'))) : [h('p', { class: 'note' }, 'Polohy rolb teď nejsou k dispozici.')]),
    ...tips(), posts.length > 1 && h('h3', null, 'Další zprávy'), ...posts.filter(x => x !== top).slice(0, 11).map(news),
  ];
}
function cameras() {
  if (!S.cameras.length) return [h('p', { class: 'warn' }, 'Seznam kamer se teď nedaří načíst.')];
  const shown = S.cameras.filter(c => c.image), videos = S.cameras.filter(c => !c.image && inside(c)), links = S.cameras.filter(c => !inside(c));
  const over = (c: { id: string }) => ({ onpointerenter: () => hover(`kamera:${c.id}`), onpointerleave: () => hover(null) });
  const row = (c: { name: string; place: string }, i: string, does: string) => [h('span', { class: 'mark camm', 'aria-hidden': 'true' }, icon(i)), h('span', null, h('b', null, c.name), h('small', null, c.place)), h('span', { class: 'st' }, does)];
  return [R.cameraNote && h('p', { class: 'note' }, R.cameraNote), shown.length > 0 && h('p', { class: 'note' }, `Snímky se samy obnovují každou minutu. Klepnutím zvětšíte${shown.some(c => c.youtube) ? ' a pustíte živé video' : ''}.`), shown.length > 0 && h('div', { class: 'cams' }, shown.map(c => {
    const cap = h('small'), box = h('span', { class: 'pic' }); box.append(camImage(c.id, '', cap, box));
    return h('button', { class: 'camcard', onclick: () => openCamera(c.id), ...over(c) }, box, h('span', { class: 'cap' }, c.name, cap));
  })), videos.length > 0 && h('p', { class: 'note' }, videos.every(c => c.player?.endsWith('.mp4')) ? 'Krátká videa z posledních desítek minut, pustí se tady po klepnutí:' : shown.length ? 'Další kamery vysílají živé video:' : 'Kamery vysílají živé video, pustí se tady po klepnutí:'), ...videos.map(c => h('button', { class: 'item camlink', onclick: () => openCamera(c.id), ...over(c) }, ...row(c, 'play', 'pustit'))),
  links.length > 0 && h('p', { class: 'note' }, R.trailsOnly ? 'Odkaz na další kameru:' : shown.length || videos.length ? 'Další kamery najdete na webu areálu:' : 'Živé záběry najdete přímo na webu areálu:'), ...links.map(c => h('a', { class: 'item camlink', href: c.pageUrl, target: '_blank', rel: 'noopener', ...over(c) }, ...row(c, 'cam', 'otevřít')))];
}
/** druhý řádek v dolní liště telefonu: to hlavní, aniž by se muselo cokoli otevírat */
function tabNote(p: PanelId | null): string {
  if (!p) { const d = S.layer === 'sjezdovky' ? best()?.days[0]?.date : null; return d ? nb(`nejlíp ${d === dayKey(now()) ? 'dnes' : `${weekdayShort(d)} ${dayMonth(d)}`}`) : 'na týden'; }
  if (p === 'kamery') { const n = S.cameras.filter(inside).length, all = S.cameras.length; return n ? nb(`${n} živě`) : all ? nb(`${all} ${plural(all, 'odkaz', 'odkazy', 'odkazů')}`) : ''; }
  if (p === 'skialp') return 'laviny, trasy';
  if (p === 'bezky' && S.word?.report) { const d = dayKey(S.word.report.at), t = dayKey(now()); return nb(`úprava ${d === t ? 'dnes' : d === addDays(t, -1) ? 'včera' : dayMonth(d)}`); }
  if (p === 'bezky') { const s = !R.nordic?.report && S.nordic?.summary; return s ? nb(s.km24h >= 1 ? `24 h ${Math.round(s.km24h)} km` : `3 dny ${Math.round(s.km72h)} km`) : 'trasy a tipy'; }
  const c = counts(); if (!c) return S.status || S.errors.stav ? 'bez dat' : 'načítá se';
  if (unknown()) return whole() ? 'jezdí se' : 'stav neznáme';
  const word = { den: 'jezdí', vecer: 'svítí', pred: 'plán', pauza: 'večer', po: '', zavreno: '' }[c.op.phase];
  return word ? nb(`${word} ${outOf(c.p, c.pAll)}`) : 'zavřeno';
}
export function initPanel() {
  const el = $('panel'), rail = $('rail'), tabs = $('tabs'), week = $('best');
  // doporučení na týden: na počítači v pravém sloupci, na telefonu nad předpovědí
  const placeBest = () => { if (narrow.matches) $('band').querySelector('.bhead')!.before(week); else rail.prepend(week); }; placeBest(); narrow.addEventListener('change', placeBest);
  const body = h('div', { class: 'pbody', id: 'pbody', role: 'tabpanel', tabindex: '-1' });
  const tb = (Object.keys(TABS) as PanelId[]).map(id => h('button', { role: 'tab', 'data-p': id, 'aria-controls': 'pbody', onclick: () => setPanel(id) }, TABS[id]));
  const head = h('div', { class: 'phead' }, h('div', { role: 'tablist', 'aria-label': 'Obsah panelu', class: 'tl' }, tb), h('button', { class: 'icon', 'aria-label': 'Zavřít panel', onclick: () => setPanel(null) }, icon('close')));
  head.addEventListener('keydown', e => { const i = tb.indexOf(document.activeElement as HTMLButtonElement), k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (i >= 0 && k) { const x = tb[(i + k + tb.length) % tb.length]; setPanel(x.dataset.p as PanelId); x.focus(); } });
  el.append(head, body);
  // list se dá stáhnout dolů za hlavičku
  let grab: number | null = null;
  head.addEventListener('pointerdown', e => { if (narrow.matches && innerHeight > innerWidth && !(e.target as Element).closest('button')) { grab = e.clientY; head.setPointerCapture(e.pointerId); el.style.transition = 'none'; } });
  head.addEventListener('pointermove', e => { if (grab != null) el.style.transform = `translateY(${Math.max(0, e.clientY - grab)}px)`; });
  const drop = (e: PointerEvent) => { if (grab == null) return; const far = e.type === 'pointerup' && e.clientY - grab > 70; grab = null; el.style.transition = 'transform .2s'; el.style.transform = ''; if (far) setPanel(null); };
  head.addEventListener('pointerup', drop); head.addEventListener('pointercancel', drop);
  let shown: PanelId | null = null, sig = '', seen = 0; const pos: Partial<Record<PanelId, number>> = {};   // kde člověk v seznamu skončil
  body.addEventListener('scroll', () => { if (shown) pos[shown] = body.scrollTop; if (shown === 'kamery' && performance.now() - seen > 250) { seen = performance.now(); refreshCameras(); } }, { passive: true });
  const draw = (force = false) => {
    const p = S.panel; el.hidden = !p; document.documentElement.classList.toggle('open', !!p);
    for (const b of tb) { b.setAttribute('aria-selected', String(b.dataset.p === p)); b.tabIndex = b.dataset.p === p ? 0 : -1; }
    if (!p) { shown = null; return; }
    head.dataset.title = TITLES[p]; el.setAttribute('aria-label', TITLES[p]);
    const op = view().op, k = p === 'kamery' ? S.cameras.map(c => c.id).join() : p === 'jizda' ? JSON.stringify([op.phase, op.open, S.live, S.live ? Math.floor(now() / 60000) : dayKey(S.t) + Math.floor(S.t / HOUR), S.status?.generatedAt]) : `${S.nordic?.generatedAt}|${S.word?.generatedAt}|${S.errors.uprava}|${S.nordic?.sections.length}|${S.tours?.length}|${JSON.stringify(S.nordic?.groomers)}|${S.errors.bezky}|${S.status?.generatedAt}|${Math.floor(now() / 60000)}`;
    if (!force && shown === p && k === sig) return;
    const y = pos[p] ?? 0, f = shown === p ? (document.activeElement as HTMLElement | null)?.dataset?.id : null;
    shown = null; fill(body, p === 'jizda' ? ride() : p === 'bezky' ? trails() : p === 'skialp' ? tours() : cameras()); body.scrollTop = y; shown = p; sig = k;
    if (f) body.querySelector<HTMLElement>(`[data-id="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
    if (p === 'kamery') setTimeout(refreshCameras, 60);
  };
  redraw = () => draw(true);
  const drawRail = () => {
    const s = S.status, op = view().op, x = (p: { id: string; code: string }, kind: string) => mark({ code: p.code, kind, open: op.open[p.id] ?? null });
    const cards: HTMLElement[] = [];
    const walk = S.layer === 'sjezdovky' ? null : S.layer;
    if (walk) cards.push(h('button', { class: 'railbtn', onclick: () => setPanel(walk) }, h('b', null, TITLES[walk]), h('small', null, walk === 'skialp' ? 'Laviny, pravidla a trasy' : R.nordic?.report ? (readsReport ? 'Úprava stop, trasy a tipy' : 'Trasy a tipy, kam vyrazit') : 'Stopy, rolby a aktuality')));
    else if (s) cards.push(h('button', { class: 'railbtn', onclick: () => setPanel('jizda') }, h('b', null, TITLES.jizda), ...dots(s.resort.pistes, s.resort.lifts, x), h('small', null, capital(countsText()))));
    let cam = rail.querySelector<HTMLElement>('.camrail');
    const live = S.cameras.filter(inside).length;
    if (!cam && S.cameras.length) cam = h('button', { class: 'railbtn camrail', onclick: () => setPanel('kamery') }, h('b', null, 'Kamery'), S.cameras.some(c => c.image) && h('span', { class: 'thumbs3' }, S.cameras.filter(c => c.image).slice(0, 3).map(c => camImage(c.id, ''))), h('small', null, live ? `${live} ${plural(live, 'kamera', 'kamery', 'kamer')} živě` : `${S.cameras.length} ${plural(S.cameras.length, 'kamera', 'kamery', 'kamer')} ${R.trailsOnly ? 'poblíž' : 'na webu areálu'}`));
    rail.replaceChildren(...(narrow.matches ? [] : [week]), ...cards, ...(cam ? [cam] : []));
  };
  const drawTabs = () => fill(tabs, ([[null, 'Předpověď', 'cloud'], [S.layer === 'sjezdovky' ? 'jizda' : S.layer, S.layer === 'sjezdovky' ? 'Sjezdovky' : TITLES[S.layer], 'ski'], ['kamery', 'Kamery', 'cam']] as const).map(([p, t, i]) => h('button', { 'aria-pressed': String(p ? S.panel === p : !S.panel && !S.fold), onclick: () => { if (p) return setPanel(S.panel === p ? null : p); const open = !S.panel && !S.fold; setPanel(null); setFold(open); } }, icon(i), h('span', null, h('b', null, t), h('small', null, tabNote(p))))));
  let tabSig = ''; on(['data', 'time', 'nordic'], () => { const k = ([null, 'jizda', 'bezky', 'kamery'] as const).map(tabNote).join(); if (k !== tabSig) { tabSig = k; drawTabs(); } });
  let railSig = '';
  on(['data', 'time', 'layer'], () => { const k = `${S.layer}|${S.cameras.length}|${JSON.stringify(view().op.open)}|${view().op.phase}`; if (k !== railSig) { railSig = k; drawRail(); setTimeout(refreshCameras, 60); } });
  on(['data', 'time', 'nordic'], () => draw()); on(['panel', 'layer'], () => { draw(true); drawTabs(); }); on(['fold'], drawTabs);
  on(['select'], () => {
    if (only && shown === 'jizda' && S.selected && !body.querySelector(`[data-id="${CSS.escape(S.selected)}"]`)) draw(true);   // zavřená sjezdovka vybraná na mapě
    for (const x of body.querySelectorAll<HTMLElement>('.item')) { const s = x.dataset.id === S.selected; x.toggleAttribute('aria-current', s); if (s) { x.setAttribute('aria-current', 'true'); x.scrollIntoView({ block: 'nearest' }); } }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.panel && !document.querySelector('dialog[open]')) setPanel(null); });
  drawTabs(); initPeek();
}
