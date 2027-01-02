/** Úvodní stránka: kam dnes vyrazit. Seznam i mapa jsou hotové v HTML (src/uvod/html.ts), tady se jen plní živými údaji, řadí a filtrují. Žádné 3D: to si každý stáhne až na stránce střediska. */
import type { DayBrief, Overview, PlaceBrief } from '../shared/prehled.ts';
import { HOUR, addDays, capital, dayKey, dayMonth, degrees1, nb, num, onDay, outOf, plural, time, weekday, weekdayShort } from '../logic/format.ts';
import { answer, compare, dayOf, firstDay, listOf, totals, within, type Sort } from '../logic/prehled.ts';
import { LEVEL_LABEL } from '../logic/verdict.ts';
import { keepOffline } from '../ui/bez-signalu.ts';
import { $, fill, h, icon, rate, svg } from '../ui/dom.ts';
import { countVisit } from '../ui/navstevy.ts';

const MIN = 60_000, URL_ALL = '/api/prehled', SHELF = 'data-1', KEEP = 48 * HOUR;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const list = $('seznam'), map = $('map'), plane = map.querySelector<HTMLElement>('.plane')!, card = $<HTMLAnchorElement>('card'), mountains = [...$<HTMLSelectElement>('hory').options].slice(1).map(o => o.text), ALL = Number(list.dataset.ski);
const rows = [...list.children].map((x, order) => {
  const li = x as HTMLLIElement, a = li.querySelector('a')!, slug = li.dataset.slug!, name = li.querySelector('b')!.textContent!, part = (c: string) => li.querySelector(`.${c}`)!, dot = plane.querySelector<HTMLElement>(`i[data-slug="${slug}"]`)!;
  return { li, a, slug, name, order, dot, path: a.getAttribute('href')!, hory: Number(li.dataset.hory), ski: !('jenBezky' in li.dataset), nordic: 'bezky' in li.dataset, known: 'stopy' in li.dataset, words: plain(`${name} ${li.querySelector('small')!.textContent} ${mountains[Number(li.dataset.hory)]}`), ic: part('ic'), st: part('st'), fx: part('fx'), op: part('op'), wk: part('wk') };
});
type Row = (typeof rows)[number];

/* ---------- stav ---------- */
type Mode = 'sjezdovky' | 'bezky';
const V = { day: null as string | null, mode: 'sjezdovky' as Mode, sort: 'podminky' as Sort | 'hory', run: false, eve: false, hory: '', q: '' };
Object.assign(V, (history.state as { uvod?: Partial<typeof V> } | null)?.uvod);
let data: Overview | null = null, full = false, failed = false, auto: string | null = null, asked = Date.now(), places = new Map<string, PlaceBrief>();
/** uložený stav z jiného dne ukazujeme tak, jak platil tehdy: „dnes“ v něm je den, kdy vznikl */
const old = () => !!data && full && dayKey(data.generatedAt) !== dayKey(Date.now()), now = () => (old() ? data!.generatedAt : Date.now());
const today = () => dayKey(now()), day = () => (V.mode === 'bezky' ? today() : V.day && V.day >= today() ? V.day : auto ?? today());
const of = (r: Row) => places.get(r.slug), on = (r: Row) => dayOf(of(r), day());
const skiPlaces = () => rows.flatMap(r => (r.ski ? of(r) ?? [] : []));
function set(x: Partial<typeof V>) { Object.assign(V, x); history.replaceState({ ...history.state, uvod: V }, ''); render(); }

/* ---------- mapa ---------- */
/** úprava stop: do 24 hodin, do tří dnů, starší */
const freshness = (at: number) => (now() - at < 24 * HOUR ? 'dobre' : now() - at < 72 * HOUR ? 'jdeto' : 'spisne');
const level = (r: Row): string => { if (V.mode === 'bezky') { const t = of(r)?.trails; return t ? freshness(t.at) : ''; } const d = on(r); return !d || !r.ski || d.runs === 'nevime' || d.runs === 'nejede' || d.level === 'neznamo' ? '' : d.level; };
const LEGEND: Record<Mode, [string, string][]> = { sjezdovky: [['dobre', LEVEL_LABEL.dobre], ['jdeto', LEVEL_LABEL.jdeto], ['spisne', LEVEL_LABEL.spisne], ['', 'nejede, nevíme']], bezky: [['dobre', 'rolba do 24 h'], ['jdeto', 'do 3 dnů'], ['spisne', 'starší'], ['', 'nevíme']] };
let hot: Row | null = null;
function point(r: Row | null, withCard = true) {
  if (hot !== r) { hot?.dot.classList.remove('hot'); r?.dot.classList.add('hot'); hot = r; }
  card.hidden = !r || !withCard; if (!r || !withCard) return;
  const d = on(r), t = of(r)?.trails; card.href = r.a.href; card.style.cssText = `--x:${r.dot.style.left};--y:${r.dot.style.top}`; card.classList.toggle('under', parseFloat(r.dot.style.top) < 40);
  fill(card, h('b', null, r.name), h('small', null, V.mode === 'bezky' || !r.ski ? t?.title ?? 'Běžecké trasy na mapě' : d?.title ?? (full ? 'Stav se teď nepodařilo načíst' : 'Zjišťuju…')));
}
function nearest(e: MouseEvent, reach: number): Row | null {
  const b = plane.getBoundingClientRect(); let best: Row | null = null, m = reach;
  for (const r of rows) { if (r.dot.classList.contains('off')) continue; const d = Math.hypot(e.clientX - b.left - (b.width * parseFloat(r.dot.style.left)) / 100, e.clientY - b.top - (b.height * parseFloat(r.dot.style.top)) / 100); if (d < m) { m = d; best = r; } }
  return best;
}
let mouse = true;
plane.addEventListener('pointerdown', e => { mouse = e.pointerType === 'mouse'; });
plane.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { point(nearest(e, 20)); plane.style.cursor = hot ? 'pointer' : ''; } });
plane.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') point(null); });
// myší se tečka rovnou otevře, prstem se nejdřív ukáže, o které středisko jde
plane.addEventListener('click', e => { const r = nearest(e, mouse ? 20 : 36); if (r && mouse) r.a.click(); else point(r); });
document.addEventListener('pointerdown', e => { if (!card.hidden && !map.contains(e.target as Node)) point(null); });
for (const [a, b] of [['pointerover', 'pointerout'], ['focusin', 'focusout']] as const) {
  list.addEventListener(a, e => { const li = (e.target as Element).closest('li'); if ((e as PointerEvent).pointerType !== 'touch') point(rows.find(r => r.li === li) ?? null, false); }); list.addEventListener(b, () => point(null));
}

/* ---------- řádky ---------- */
const star = () => svg('<path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.500L12 17.500 6.100 20.600l1.200-6.500L2.500 9.500l6.600-.9z"/>', 'star');
const span = ([a, b]: [number, number]) => (a === b ? num(a) : `${num(a)}–${num(b)}`);
function facts(p: PlaceBrief, d: DayBrief) {
  const { pistes, nature } = p.snow, wind = d.brief?.split(', ').at(-1);
  return [
    h('span', { class: pistes || nature ? 'sn' : 'sn dt' }, pistes ? [h('b', null, nb(`${span(pistes)} cm`)), ' ', h('small', null, 'na sjezdovkách')] : nature ? [h('b', null, nb(`${num(nature.cm)} cm`)), ' ', h('small', null, 'v přírodě', h('i', { class: 'dt' }, `, ${nature.elevation} m`))] : h('small', null, 'neznáme')),
    h('span', { class: p.temp ? 'tp' : 'tp dt' }, p.temp ? [h(p.temp.at ? 'b' : 'span', null, degrees1(p.temp.value)), ' ', h('small', { class: 'dt' }, p.temp.at ? `naměřeno ${time(p.temp.at)}` : 'předpověď')] : h('small', null, 'neznáme')),
    wind && h('span', { class: 'wi' }, nb(wind)), d.evening && h('span', { class: 'ev' }, `večer ${d.evening}`),
  ];
}
function open(p: PlaceBrief, d: DayBrief) {
  const isToday = d.date === today(); if (d.runs === 'nevime') return h('small', null, isToday ? 'stav neznáme' : 'plán neznáme'); if (d.runs === 'nejede') return h('small', null, 'mimo provoz');
  const under = d.evening ? `i večer ${d.evening}` : isToday ? p.hours : d.runs === 'asi' ? 'nejspíš' : 'má jet';
  return [...(d.pistes === null || !p.pistes ? [h('b', { class: 'word' }, 'jezdí se')] : [h('b', null, outOf(d.pistes, p.pistes)), h('small', { class: 'ph' }, plural(p.pistes, ' sjezdovky', ' sjezdovek', ' sjezdovek'))]), h('small', { class: 'dt' }, under)];
}
function week(p: PlaceBrief) {
  const best = p.best?.dates ?? [], say = best.map(d => (d === today() ? 'dnes' : weekdayShort(d))).join(', ');
  return [
    best.length > 0 && h('span', { class: 'ph' }, star(), h('span', { class: 'sr' }, `${p.best!.short}: `), say),
    h('span', { class: 'strip dt', 'aria-hidden': 'true' }, p.days.map(d => h('i', { class: `${d.runs === 'nevime' || d.runs === 'nejede' ? '' : `l-${d.level}`}${d.date === day() ? ' now' : ''}`, title: `${capital(onDay(d.date, now()))}: ${d.title}` }, weekdayShort(d.date), best.includes(d.date) && star()))),
  ];
}
function paint(r: Row) {
  const p = of(r), d = on(r), den = V.mode === 'sjezdovky' && day() !== today() && !old() ? `?den=${day()}` : V.mode === 'bezky' && r.ski ? '?vrstva=bezky' : ''; r.a.setAttribute('href', r.path + den);
  const nordic = V.mode === 'bezky' || !r.ski; r.li.classList.toggle('nordic', nordic); r.li.classList.toggle('wait', !p && !full && (!nordic || r.known)); r.li.classList.toggle('shut', !nordic && d?.runs === 'nejede');
  if (nordic) {
    const t = p?.trails; fill(r.ic, icon('rolba')); r.ic.className = `ic g-${t ? freshness(t.at) : ''}`;
    fill(r.st, r.known ? (t ? [h('span', null, nb(t.title)), t.note && h('small', null, nb(t.note))] : h('span', null, p || full ? 'O úpravě teď nic nevíme' : '')) : h('span', null, 'Trasy na mapě, úpravu tu nikdo nehlásí')); fill(r.fx, p && d && facts(p, d).slice(0, 2)); fill(r.op); fill(r.wk); return;
  }
  fill(r.ic, d ? rate(d.runs === 'nevime' ? 'neznamo' : d.level) : full ? rate('neznamo') : null); r.ic.className = 'ic';
  fill(r.st, d ? [h('span', null, nb(d.title)), d.brief && h('small', null, nb(d.brief))] : h('span', null, full ? 'Stav se teď nepodařilo načíst' : ''));
  fill(r.fx, ...(p && d ? facts(p, d) : [])); fill(r.op, p && d ? open(p, d) : full ? h('small', null, 'stav neznáme') : null); fill(r.wk, p ? week(p) : null);
}

/* ---------- pořadí a výběr ---------- */
function shown(r: Row) {
  if (V.hory !== '' && r.hory !== Number(V.hory)) return false; if (V.q && !plain(V.q).split(/\s+/).every(w => r.words.includes(w))) return false; if (V.mode === 'bezky') return r.nordic;
  const d = on(r); return (!V.run || (r.ski && (d?.runs === 'jede' || d?.runs === 'asi'))) && (!V.eve || !!d?.evening);
}
function groups(): [string | null, Row[]][] {
  const mine = rows.filter(shown), by = (f: (a: Row, b: Row) => number) => [...mine].sort((a, b) => f(a, b) || a.order - b.order);
  if (V.mode === 'bezky') { const s = by((a, b) => (of(b)?.trails?.at ?? 0) - (of(a)?.trails?.at ?? 0)); return [['Kde víme, kdy se upravovalo', s.filter(r => r.known)], ['Další trasy na mapách', s.filter(r => !r.known)]]; }
  // dokud se načítá, řádky nepřeskakují pod rukama: stojí podle pohoří a plní se na místě
  if (V.sort === 'hory' || !full) return mountains.map((m, i) => [m, mine.filter(r => r.hory === i)]);
  const sort = V.sort, s = by((a, b) => compare(of(a), of(b), day(), sort)); return [[null, s.filter(r => r.ski)], ['Jen běžky', s.filter(r => !r.ski)]];
}
function arrange() {
  const next = groups().flatMap(([name, rs]) => (rs.length ? [...(name ? [h('li', { class: 'gh' }, h('h2', null, name))] : []), ...rs.map(r => r.li)] : []));
  const same = next.length === list.children.length && next.every((x, i) => x === list.children[i] || (x.className === 'gh' && x.textContent === list.children[i]!.textContent)); if (!same) { const f = document.activeElement as HTMLElement | null; list.replaceChildren(...next); if (f && list.contains(f)) f.focus({ preventScroll: true }); }
  $('none').hidden = next.length > 0; for (const r of rows) r.dot.className = `${level(r) && `l-${level(r)}`}${shown(r) ? '' : ' off'}${hot === r ? ' hot' : ''}`;
}

/* ---------- nadpis a dny ---------- */
const link = (p: PlaceBrief) => { const r = rows.find(x => x.slug === p.slug)!; return h('a', { href: r.a.getAttribute('href') }, r.name); };
function say() {
  const d = day(), bezky = V.mode === 'bezky', $a = $('answer'); $('title').textContent = `Kam ${onDay(d, now())} na ${bezky ? 'běžky' : 'lyže'}?`.replace(/ (v|ve|na) /g, ' $1\u00a0');
  if (!full) { fill($a, failed ? 'Přehled se teď nedaří načíst. Vyberte si středisko, jeho stránka funguje i tak.' : places.size ? `Zjišťuju, kde se jezdí. Zatím ${outOf(skiPlaces().length, ALL)}…` : 'Zjišťuju, kde se jezdí…'); return; }
  if (bezky) {
    const known = rows.filter(r => r.known), t = known.map(of).filter((p): p is PlaceBrief => !!p?.trails).sort((a, b) => b.trails!.at - a.trails!.at), fresh = t.filter(p => freshness(p.trails!.at) === 'dobre');
    return void fill($a, fresh.length ? [nb(`Za posledních 24 hodin se upravovalo na ${outOf(fresh.length, known.length)} míst, odkud máme zprávy. `), 'Nejčerstvější: ', ...listOf(fresh.slice(0, 3).map(link)), '.'] : 'O úpravě stop za posledních 24 hodin zatím nevíme.');
  }
  const x = answer(ALL, skiPlaces(), d, now()); fill($a, `${nb(x.where)} `, ...(x.top.length ? ['Nejlíp vychází ', ...listOf(x.top.map(link)), '. '] : []), x.wind && h('span', { class: 'wind' }, nb(x.wind)));
}
function age() {
  const el = $('fresh'); if (!full || !data) return fill(el);
  const at = data.generatedAt; fill(el, old() || failed ? nb(`${navigator.onLine ? 'Čerstvý stav se nedaří načíst' : 'Jste bez signálu'}. Ukazuju poslední známý stav, ${old() ? `${weekday(dayKey(at))} ${dayMonth(dayKey(at))} ` : ''}${time(at)}.`) : Date.now() - at > 20 * MIN ? `Stav z ${time(at)}, čerstvý se načítá.` : `Aktualizováno ${time(at)}`);
}
function days() {
  const el = $('days'), bezky = V.mode === 'bezky'; if (bezky) return void fill(el, h('p', null, 'Kdy naposledy jela rolba. Kde úpravu nikdo nehlásí, najdete aspoň trasy na mapě.'));
  const ps = skiPlaces(), all = [...Array(7).keys()].map(i => addDays(today(), i)).filter((d, i) => !full || i === 0 || ps.some(p => dayOf(p, d)));
  fill(el, all.map(d => {
    const t = totals(ALL, ps, d), n = (l: string) => ps.filter(p => { const x = dayOf(p, d); return x?.level === l && (x.runs === 'jede' || x.runs === 'asi'); }).length, ok = t.good, mid = n('jdeto'), hard = n('spisne'), name = d === today() ? 'Dnes' : d === addDays(today(), 1) ? 'Zítra' : capital(weekdayShort(d));
    const word = !full ? '' : ok ? `dobře ${within(ok)}` : mid ? `jde to ${within(mid)}` : 'zatím nevíme';
    return h('button', { type: 'button', class: 'day', 'aria-pressed': String(d === day()), 'aria-label': `${capital(onDay(d, now()))} ${dayMonth(d)}${full ? `: dobře ${within(ok)}, jde to ${within(mid)}, náročnější ${within(hard)} z ${ALL} středisek` : ''}`, onclick: () => set({ day: d }) },
      h('b', null, name, ' ', h('em', null, dayMonth(d))), h('span', { class: 'mix' }, ([['dobre', ok], ['jdeto', mid], ['spisne', hard]] as const).map(([l, k]) => k > 0 && h('i', { class: `l-${l}`, style: `flex:${k}` })), h('i', { style: `flex:${Math.max(0, ALL - ok - mid - hard)}` })), h('small', null, nb(word)));
  }));
}
function render() {
  const bezky = V.mode === 'bezky'; document.documentElement.dataset.mode = V.mode; list.classList.toggle('later', !bezky && day() !== today()); list.classList.toggle('eve', V.eve);
  for (const b of document.querySelectorAll<HTMLElement>('[data-mode]:not(html)')) b.setAttribute('aria-pressed', String(b.dataset.mode === V.mode)); for (const b of map.querySelectorAll<HTMLElement>('.names button')) b.setAttribute('aria-pressed', String(b.dataset.hory === V.hory));
  for (const [id, x] of [['run', V.run], ['eve', V.eve]] as const) { $(id).setAttribute('aria-pressed', String(x)); $(id).hidden = bezky; } $('sorts').hidden = bezky; $<HTMLSelectElement>('hory').value = V.hory; $<HTMLSelectElement>('sort').value = V.sort; const q = $<HTMLInputElement>('q'); if (q.value !== V.q) q.value = V.q;
  $('hory').parentElement!.classList.toggle('on', V.hory !== ''); $('hday').textContent = capital(onDay(day(), now())); fill($('legend'), ...LEGEND[V.mode].map(([l, t]) => h('span', null, h('i', { class: l && `l-${l}` }), t)));
  rows.forEach(paint); arrange(); say(); age(); days(); point(null);
}

/* ---------- ovládání ---------- */
for (const b of document.querySelectorAll<HTMLElement>('.seg button')) b.addEventListener('click', () => set({ mode: b.dataset.mode as Mode }));
for (const b of map.querySelectorAll<HTMLElement>('.names button')) b.addEventListener('click', () => { const off = V.hory === b.dataset.hory; set({ hory: off ? '' : b.dataset.hory! }); if (!off && list.getBoundingClientRect().top > innerHeight - 160) list.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
$('run').addEventListener('click', () => set({ run: !V.run }));
// kdo hledá večerní lyžování po zavření, myslí dnešek, i když jsme otevřeli rovnou zítřek
$('eve').addEventListener('click', () => set({ eve: !V.eve, ...(!V.eve && !V.day ? { day: today() } : {}) }));
$<HTMLSelectElement>('hory').addEventListener('change', e => set({ hory: (e.target as HTMLSelectElement).value })); $<HTMLSelectElement>('sort').addEventListener('change', e => set({ sort: (e.target as HTMLSelectElement).value as Sort }));
$<HTMLInputElement>('q').addEventListener('input', e => set({ q: (e.target as HTMLInputElement).value })); $('reset').addEventListener('click', () => set({ q: '', run: false, eve: false, hory: '' }));

/* ---------- data ---------- */
const shelf = () => ('caches' in window ? caches.open(SHELF) : null);
async function kept(): Promise<Overview | null> { try { const r = await (await shelf())?.match(URL_ALL), o = r ? await r.json() as Overview : null; return o && Date.now() - o.generatedAt < KEEP ? o : null; } catch { return null; } }
const ask = (url: string, ms = 29_000): Promise<Overview | null> => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(ms) }).then(r => (r.ok ? r.json() as Promise<Overview> : null), () => null);
function take(o: Overview, whole: boolean) {
  if (whole || !full) { data = o; places = new Map(o.places.map(p => [p.slug, p])); if (whole) { full = true; auto = firstDay(o, now()); } render(); }
}
/** čerstvá odpověď; z CDN může přijít i den stará, tu z jiného dne nebereme a zeptáme se znovu, než se na pozadí složí nová */
async function load(first: Promise<Overview | null>) {
  asked = Date.now(); let done = false;
  const slow = setTimeout(async () => { if (full) return; const o = await kept(); if (o && !done && !full && dayKey(o.generatedAt) === dayKey(Date.now())) { take(o, true); } }, 2500);
  const part = setInterval(async () => { if (done || full || document.hidden) return; const o = await ask(`${URL_ALL}?cast=1`, 5000); if (o && !done && !full && o.places.length > places.size) { failed = false; take(o, false); } }, 3000);
  let o = await first;
  for (let i = 0; i < 6; i++) {
    if (o && dayKey(o.generatedAt) === dayKey(Date.now())) { failed = false; take(o, true); void shelf()?.then(c => c.put(URL_ALL, new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } }))).catch(() => {}); if (Date.now() - o.generatedAt < 15 * MIN) break; }
    if (!o && !navigator.onLine) break; if (!o && !full && !failed) { failed = true; render(); } await new Promise(ok => setTimeout(ok, o ? 7000 : 4000)); o = await ask(URL_ALL) ?? null;
  }
  done = true; clearTimeout(slow); clearInterval(part);
  if (!o || dayKey(o.generatedAt) !== dayKey(Date.now())) { failed = true; const k = full ? null : o ?? await kept(); if (k) take(k, true); else render(); }
}
const again = () => { if (!document.hidden && Date.now() - asked > (failed ? 1 : 10) * MIN) void load(ask(URL_ALL)); };
setInterval(again, 20_000); document.addEventListener('visibilitychange', again); addEventListener('online', () => { if (failed) void load(ask(URL_ALL)); });
render(); void load((window as unknown as { __prehled?: Promise<Overview | null> }).__prehled ?? ask(URL_ALL));
countVisit(); setTimeout(() => void keepOffline(), 3000);

/* Do ledna 2027 server přesměrovával /destne na tuhle stránku. Přesměrování se posílalo s „max-age=0, must-revalidate“, takže se prohlížeč má pokaždé zeptat znovu; kdyby si ho některý přesto pamatoval,
   tenhle jeden dotaz mimo mezipaměť ho přepíše skutečnou stránkou. Po sezoně se dá smazat. */
try { if (!localStorage.getItem('destne-presunuto')) setTimeout(() => void fetch('/destne', { cache: 'reload' }).then(r => { if (r.ok && !r.redirected) localStorage.setItem('destne-presunuto', '1'); }).catch(() => {}), 1500); } catch { /* soukromé okno */ }
