/** Bílý závěj dole: dny, čas, hodinové srážky nahoře a dole, nárazy větru. */
import type { HourPoint, LevelId } from '../shared/types.ts';
import { HOUR, addDays, capital, clock, cm, dayKey, dayMonth, degrees, degrees1, kmh, mm, nb, num, pragueTime, time, weekday, weekdayShort, windName } from '../logic/format.ts';
import { operationAt, stateAt } from '../logic/state.ts';
import { LEVEL_LABEL } from '../logic/verdict.ts';
import { $, fill, h, icon, narrow, rate, reduced, svg } from './dom.ts';
import { S, best, day, days, emit, goDay, goLive, now, on, setFold, setPlaying, setTime, verdict, waiting } from './store.ts';

const KIND = { snih: 'sníh', dest: 'déšť', smisene: 'sníh s deštěm' } as const;
const amount = (p: HourPoint) => (p.kind === 'snih' ? cm(p.snowCm) : p.kind === 'smisene' ? `${cm(p.snowCm)} + ${mm(p.rainMm)}` : mm(p.rainMm));
const pct = (x: number) => `${(x / 24) * 100}%`;
const round = (x: number) => (x < 2 ? Math.round(x * 10) / 10 : Math.round(x));

const star = () => svg('<path d="M12 2.6l2.9 6 6.600.9-4.800 4.600 1.200 6.500L12 17.500 6.100 20.600l1.200-6.500L2.500 9.500l6.600-.9z"/>', 'star');
function dayChip(d: string) {
  const v = verdict(d), of = (l: LevelId) => S.forecast?.levels[l].hours.filter(x => dayKey(x.t) === d) ?? [], hs = of('nahore'), low = of('dole');
  const snow = hs.reduce((s, x) => s + x.snowCm, 0), rain = hs.reduce((s, x) => s + x.rainMm, 0), today = d === dayKey(now());
  const k = snow >= 0.5 && snow >= rain ? (rain >= 1 ? 'smisene' : 'snih') : rain >= 0.5 ? (snow >= 0.5 ? 'smisene' : 'dest') : null;
  const wet = k === 'snih' ? cm(round(snow)) : k === 'dest' ? mm(round(rain)) : k ? `${cm(round(snow))} + ${mm(round(rain))}` : 'sucho';
  // stejná čísla jako v grafu: co už je naměřené, má přednost před předpovědí
  const seen = (l: LevelId, xs: HourPoint[]) => xs.map(x => stateAt(x.t, now(), S.status, S.forecast).levels[l].temp ?? x.temp);
  const max = Math.max(...seen('dole', low)), min = Math.min(...seen('nahore', hs)), ski = S.layer === 'sjezdovky', top = ski && !!best()?.days.some(x => x.date === d);
  const say = `${today ? 'Dnes' : capital(weekday(d))} ${dayMonth(d)}${ski ? `: ${LEVEL_LABEL[v.level]}${top ? ', nejlepší z týdne' : ''}` : ''}${hs.length ? `, ${k ? `${KIND[k]} ${wet}` : 'sucho'}, nejvýš ${degrees(max)} dole, nejníž ${degrees(min)} nahoře` : ''}`;
  return h('button', { class: `day${ski ? '' : ' plain'}`, 'data-d': d, 'aria-pressed': String(d === day()), 'aria-label': say, title: ski ? v.title : null, onclick: () => goDay(d) },
    ski && rate(v.level), h('b', null, today ? 'Dnes ' : `${capital(weekdayShort(d))} `, h('em', null, dayMonth(d)), top && star()), h('small', null, hs.length ? [k && h('i', { class: `k-${k}` }), wet, h('span', { class: 'tt' }, `, ${degrees(max)} / ${degrees(min)}`)] : ski ? LEVEL_LABEL[v.level] : LEVEL_LABEL.neznamo));
}

export function initTimeline() {
  const band = $('band');
  const daysEl = h('div', { class: 'days', role: 'group', 'aria-label': 'Den' });
  const play = h('button', { class: 'play', 'aria-label': 'Přehrát počasí v čase', onclick: () => setPlaying(!S.playing) }, icon('play')), live = h('button', { class: 'live', onclick: goLive }, 'Teď');
  const clockEl = h('div', { class: 'clock' }), dateEl = h('div', { class: 'date' });
  const plot = h('div', { class: 'plot', role: 'slider', tabindex: '0', id: 'osa', 'aria-label': 'Čas', 'aria-valuemin': '0', 'aria-valuemax': '24' }), knob = h('div', { class: 'knob' }), tip = h('div', { class: 'tip', hidden: true });
  const names = h('div', { class: 'names' }), key = h('p', { class: 'key' }), table = h('div', { class: 'sr' });
  const drift = svg('<path d="M0 26V15C150 3 330 1 520 9s330 13 520 5 270-14 400-6V26Z" fill="#fff"/>', 'drift', '0 0 1440 26'); drift.setAttribute('preserveAspectRatio', 'none');
  /* skrytá předpověď: zůstane jen úzký proužek, na telefonu jen lišta (a řádek s časem, když mapa neukazuje teď) */
  const fold = h('button', { class: 'fold', 'aria-controls': 'pocasi', onclick: () => setFold(!S.fold) }), mini = h('button', { class: 'mini', onclick: () => setFold(false) }), miniLive = h('button', { class: 'live', onclick: goLive }, 'Teď');
  const paintFold = () => {
    const folded = S.fold; document.documentElement.classList.toggle('fopen', !folded);
    band.classList.toggle('folded', folded); fold.setAttribute('aria-expanded', String(!folded)); fold.setAttribute('aria-label', folded ? 'Zobrazit předpověď' : 'Skrýt předpověď'); fold.title = folded ? 'Zobrazit předpověď' : 'Skrýt předpověď';
    fill(fold, h('span', null, folded ? 'Zobrazit' : 'Skrýt'), icon(folded ? 'unfold' : 'fold')); drawMini();
  };
  const drawMini = () => { band.classList.toggle('ted', S.live); if (!S.fold) return; fill(mini, h('b', { class: S.live ? null : 'off' }, 'Předpověď počasí'), !S.live && h('span', null, nb(`${narrow.matches ? 'Na mapě' : 'na mapě'} ${weekdayShort(day())} ${dayMonth(day())} ${time(S.t)}`))); miniLive.hidden = S.live; };
  document.querySelector('.skip')?.addEventListener('click', () => { setFold(false); });
  band.append(drift, h('div', { class: 'bhead' }, daysEl, mini, miniLive, fold), h('div', { class: 'time', id: 'pocasi' }, h('div', { class: 'now' }, h('div', null, clockEl, dateEl), h('div', { class: 'row' }, play, live)), h('div', null, h('div', { class: 'chart' }, names, plot), key)), table);

  let grid = '';
  const gridKey = () => `${day()}|${narrow.matches}`;
  const drawDays = () => { const x = daysEl.scrollLeft; fill(daysEl, days().map(dayChip)); daysEl.scrollLeft = x; };
  const drawGrid = () => {
    const d = day(), n = now(), t0 = pragueTime(d, 0), today = d === dayKey(n), hour24 = Array.from({ length: 24 }, (_, i) => i);
    const row = (l: LevelId) => { const m = new Map(S.forecast?.levels[l].hours.map(x => [x.t, x])); return hour24.map(i => m.get(t0 + i * HOUR) ?? null); };
    const rows = { nahore: row('nahore'), dole: row('dole') };
    const top = Math.max(0, ...rows.nahore.map(p => p?.precip ?? 0), ...rows.dole.map(p => p?.precip ?? 0)), max = Math.max(2, top);
    const states = hour24.map(i => stateAt(t0 + i * HOUR, n, S.status, S.forecast).levels);
    const op = operationAt(pragueTime(d, 12), n, S.status), sun = S.forecast?.days.find(x => x.date === d);
    const within = (r: { from: number; to: number } | null, i: number) => !!r && i + 1 > r.from && i < r.to;
    const cell = (l: 'nahore' | 'dole', i: number) => {
      const p = rows[l][i], v = states[i][l], bar = p && p.precip >= 0.05 ? Math.max(3, (p.precip / max) * (narrow.matches ? 19 : 28)) : 0;
      return h('div', { class: 'cell', style: `grid-row:${l === 'nahore' ? 2 : 3};grid-column:${i + 1}` }, bar > 0 && h('i', { class: `k-${p!.kind ?? 'dest'}`, style: `height:${bar}px` }), h('u', { class: `${i % 3 ? '' : 's3'}${v.source === 'mereno' ? ' m' : ''}`, style: `bottom:${bar + 1}px` }, v.temp == null ? '' : degrees(v.temp)));
    };
    const hoursEl = h('div', { class: 'hours', 'aria-hidden': 'true' }, hour24.flatMap(i => {
      const g = rows.nahore[i]?.gust, s3 = i % 3 ? '' : 's3';
      return [h('span', { class: `hh ${s3}${S.layer === 'sjezdovky' && (within(op.hoursDay, i) || within(op.hoursEvening, i)) ? ' in' : ''}`, style: `grid-row:1;grid-column:${i + 1}` }, i), cell('nahore', i), cell('dole', i), h('span', { class: `gu ${s3}${g != null && g >= 60 ? ' hi' : ''}`, style: `grid-row:4;grid-column:${i + 1}` }, g == null ? '' : num(g))];
    }));
    const rise = sun && (sun.sunrise - t0) / HOUR, set = sun && (sun.sunset - t0) / HOUR, ski = S.layer === 'sjezdovky';
    const ops = (r: { from: number; to: number } | null, c: string) => r && ski && h('div', { class: c, style: `left:${pct(r.from)};width:${pct(r.to - r.from)}` });
    fill(plot, rise != null && set != null && [h('div', { class: 'night', style: `left:0;width:${pct(rise)}` }), h('div', { class: 'night', style: `left:${pct(set)};right:0` })], today && h('div', { class: 'nowline', style: `left:${pct((n - t0) / HOUR)}` }), hoursEl, ops(op.hoursDay, 'ops'), ops(op.hoursEvening, 'ops ev'), knob, tip);
    const el = S.forecast?.levels, name = (t: string, sub?: string) => h('div', { class: 'rowname' }, t, sub && h('small', null, sub));
    fill(names, name('hodina'), name('Nahoře', el && `${Math.round(el.nahore.elevation)} m`), name('Dole', el && `${Math.round(el.dole.elevation)} m`), name('Nárazy'));
    const item = (c: string, t: string) => h('span', null, h('i', { class: c }), t);
    const m = narrow.matches, legend = [item('k-snih', 'sníh'), item('k-dest', 'déšť'), item('k-smisene', 'obojí')];
    const opsKey = [ski && op.hoursDay && item('o', m ? 'provoz' : `denní provoz ${clock(op.hoursDay.from)}–${clock(op.hoursDay.to)}`), ski && op.hoursEvening && item('o e', m ? 'večerní' : `večerní ${clock(op.hoursEvening.from)}–${clock(op.hoursEvening.to)}`)];
    fill(key, S.forecast ? legend : waiting() ? 'Předpověď se načítá.' : 'Předpověď teď není k dispozici.', ...opsKey, !m && S.forecast && h('span', null, top >= 0.05 ? `nejvyšší sloupec ${mm(top)} vody za hodinu` : 'beze srážek'), !m && h('span', null, 'nárazy v km/h'), !m && today && h('span', null, h('b', null, 'tučně'), ' naměřené teploty'));
    const wet = (p: HourPoint | null) => h('td', null, p?.kind ? `${KIND[p.kind]} ${amount(p)}` : 'nic');
    fill(table, h('table', null, h('caption', null, `Počasí po hodinách, ${weekday(d)} ${dayMonth(d)}`), h('thead', null, h('tr', null, ['Hodina', 'Nahoře', 'Srážky nahoře', 'Dole', 'Srážky dole', 'Nárazy'].map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', null, hour24.map(i => h('tr', null, h('th', { scope: 'row' }, `${i}:00`), h('td', null, degrees1(states[i].nahore.temp)), wet(rows.nahore[i]), h('td', null, degrees1(states[i].dole.temp)), wet(rows.dole[i]), h('td', null, rows.nahore[i] ? kmh(rows.nahore[i]!.gust) : ''))))));
    grid = gridKey();
  };
  const drawTime = () => {
    if (S.fold) return drawMini();
    const d = day(), x = (S.t - pragueTime(d, 0)) / HOUR;
    if (grid !== gridKey()) drawGrid();
    knob.style.left = pct(narrow.matches ? x : Math.floor(x) + 0.5); /* na šířku se rámuje celá hodina */ plot.classList.toggle('islive', S.live);
    clockEl.textContent = time(S.t); dateEl.textContent = d === dayKey(now()) && narrow.matches ? 'dnes' : nb(`${d === dayKey(now()) ? 'dnes, ' : ''}${weekday(d)} ${dayMonth(d)}`);
    live.setAttribute('aria-pressed', String(S.live));
    plot.setAttribute('aria-valuenow', x.toFixed(2)); plot.setAttribute('aria-valuetext', `${weekday(d)} ${dayMonth(d)} ${time(S.t)}`);
    for (const b of daysEl.children as unknown as HTMLElement[]) {
      const sel = b.dataset.d === d; if (b.getAttribute('aria-pressed') === String(sel)) continue;
      b.setAttribute('aria-pressed', String(sel));
      if (sel) daysEl.scrollTo({ left: b.offsetLeft - daysEl.offsetLeft - daysEl.clientWidth / 2 + b.clientWidth / 2, behavior: reduced.matches ? 'auto' : 'smooth' });
    }
  };
  const all = () => { drawDays(); drawGrid(); drawTime(); };
  let slot = Math.floor(now() / 300_000);
  on(['data', 'layer'], all);
  on(['time'], () => { const m = Math.floor(now() / 300_000); if (m !== slot) { slot = m; all(); } else drawTime(); });
  on(['play'], () => { fill(play, icon(S.playing ? 'pause' : 'play')); play.setAttribute('aria-label', S.playing ? 'Zastavit' : 'Přehrát počasí v čase'); if (S.playing) requestAnimationFrame(tick); });
  on(['fold'], () => { paintFold(); if (!S.fold) all(); }); narrow.addEventListener('change', all);

  /* tažení, klávesnice, bublina */
  const hourAt = (e: PointerEvent) => { const r = plot.getBoundingClientRect(); return Math.max(0, Math.min(23.75, ((e.clientX - r.left) / r.width) * 24)); };
  let drag = false;
  const scrub = (e: PointerEvent) => setTime(pragueTime(day(), 0) + (Math.round(hourAt(e) * 4) * HOUR) / 4);
  plot.addEventListener('pointerdown', e => { if (e.button) return; drag = true; plot.setPointerCapture(e.pointerId); if (S.playing) setPlaying(false); scrub(e); });
  plot.addEventListener('pointermove', e => {
    if (drag) scrub(e);
    if (e.pointerType !== 'mouse') return;
    const i = Math.floor(hourAt(e)), v = stateAt(pragueTime(day(), 0) + i * HOUR, now(), S.status, S.forecast), a = v.hour.nahore;
    if (!a && v.levels.nahore.temp == null) { tip.hidden = true; return; }
    const line = (n: string, l: 'nahore' | 'dole') => { const p = v.hour[l]; return h('div', null, `${n} `, h('b', null, degrees1(v.levels[l].temp)), v.levels[l].source === 'mereno' ? ' naměřeno' : '', p?.kind ? `, ${KIND[p.kind]} ${amount(p)}` : ', beze srážek'); };
    fill(tip, h('div', null, h('b', null, `${i}:00 až ${i + 1}:00`)), line('Nahoře', 'nahore'), line('Dole', 'dole'), a && h('div', null, `Vítr ${windName(a.dir)}, nárazy ${kmh(a.gust)}`));
    tip.hidden = false; const w = tip.offsetWidth, W = plot.clientWidth; tip.style.left = `${Math.max(0, Math.min(W - w, ((i + 0.5) / 24) * W - w / 2))}px`;
  });
  const end = () => { if (drag) plot.blur(); drag = false; };   // po myši patří šipky zase mapě
  plot.addEventListener('pointerup', end); plot.addEventListener('pointercancel', end); plot.addEventListener('pointerleave', () => { tip.hidden = true; });
  plot.addEventListener('keydown', e => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 24, PageDown: -24 }, k = step[e.key];
    if (k) { e.preventDefault(); setTime(Math.abs(k) === 24 ? pragueTime(addDays(day(), k / 24), (S.t - pragueTime(day(), 0)) / HOUR) : (k > 0 ? Math.floor(S.t / HOUR) + 1 : Math.ceil(S.t / HOUR) - 1) * HOUR); }
    else if (e.key === 'Home') { e.preventDefault(); goLive(); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setPlaying(!S.playing); }
  });

  /* přehrávání: hodina za 0,8 s */
  let last = 0, frame = 0;
  function tick(ts: number) {
    if (!S.playing) { last = 0; return; }
    const dt = last ? Math.min(100, ts - last) : 16; last = ts;
    const t = S.t + dt * (HOUR / 800);
    if (t >= pragueTime(addDays(days().at(-1)!, 1), 0) - HOUR / 4) { last = 0; return setPlaying(false); }
    S.t = t; if (++frame % 2 === 0) emit('time');
    requestAnimationFrame(tick);
  }
  new ResizeObserver(() => document.documentElement.style.setProperty('--band', `${band.offsetHeight}px`)).observe(band);
  paintFold(); all();
}
