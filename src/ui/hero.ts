import { ago, capital, clock, cm, dayKey, dayMonth, degrees1, nb, onDay, time, weekday, weekdayShort } from '../logic/format.ts';
import { moment, nordicLead, wordLead, softNote, windLine } from '../logic/nordic.ts';
import { tourLead, trailsTitle } from '../logic/trasy.ts';
import { fogNow, type LevelView } from '../logic/state.ts';
import { $, fill, h, icon, rate } from './dom.ts';
import { openAbout } from './about.ts';
import { R, S, best, day, goDay, now, on, readsReport, refresh, verdict, view } from './store.ts';

const when = (v: LevelView) => (v.source === 'mereno' ? ['měřeno', `\u00a0${time(v.at!)}`] : v.source ? ['předpověď', ` na\u00a0${time(v.at!)}`] : ['bez dat', '']);
function level(cls: string, name: string, v: LevelView) {
  const m = v.elevation ? `${Math.round(v.elevation)}\u00a0m` : '', place = v.source === 'mereno' ? [`, ${nb(v.place ?? '')}`, m && h('span', { class: 'el' }, `, ${m}`)] : m && `, ${m}\u00a0n.\u00a0m.`;
  return h('div', { class: `temp ${cls}` }, h('b', null, degrees1(v.temp)), h('span', null, h('strong', null, name), h('span', { class: 'pl' }, place)), h('span', null, v.snowCm != null && h('strong', null, `${nb(cm(v.snowCm))} sněhu`), h('span', { class: v.snowCm != null ? 'wh' : null }, v.snowCm != null && ', ', when(v)[0]), h('span', { class: 'wh' }, when(v)[1])));
}
/** nová data nejdou stáhnout a to, co ukazujeme, už není čerstvé */
export function outdated(): string | null {
  const walk = S.layer === 'bezky' && !R.nordic?.report, x = walk ? S.nordic : S.status ?? S.forecast, e = walk ? S.errors.bezky : S.errors.stav ?? S.errors.predpoved, off = !navigator.onLine;
  if (!x || !e || (!off && now() - x.generatedAt < 15 * 60_000)) return null;
  return nb(`${off ? 'Jste bez signálu' : 'Nová data se nedaří stáhnout'}. Ukazuju poslední známý stav, ${moment(x.generatedAt, now())}.`);
}
/** které zdroje právě vázne a co to znamená */
export function problems(): string[] {
  const s = S.status, old = outdated(), out: string[] = old ? [old] : [];
  if (S.errors.stav && !s) out.push(R.trailsOnly ? 'Měření se teď nedaří načíst.' : 'Provoz areálu a měření se teď nedaří načíst.');
  // proč stav areálu neznáme (resort.unknown), říká už titulek a panel
  for (const x of s?.sources ?? []) if (!x.ok && (x.id !== 'horska' || S.layer === 'skialp') && !(x.id === 'areal' && s!.resort.unknown)) out.push({ areal: 'Web areálu neodpovídá, provoz ukazuju podle posledních známých údajů.', serlich: 'Web Šerlišského mlýna teď neodpovídá.', chmu: 'Stanice ČHMÚ teď neposílají data.', openmeteo: 'Předpověď teď není dostupná.', horska: 'Lavinovou předpověď Horské služby se teď nedaří načíst.', vystrahy: 'Výstrahy ČHMÚ se teď nedaří načíst.' }[x.id]);
  if ((S.errors.predpoved && !S.forecast) || S.forecast?.source.ok === false) out.push(S.forecast ? 'Předpověď je starší, novou se nedaří stáhnout.' : 'Předpověď počasí se teď nedaří načíst.');
  if (S.errors.bezky && ((S.layer === 'skialp' && !S.tours) || (S.layer === 'bezky' && R.nordic?.report && !S.nordic))) out.splice(old ? 1 : 0, 0, 'Trasy se teď nedaří načíst.');
  else if (S.layer === 'bezky' && ((S.errors.bezky && !S.nordic) || S.nordic?.sources.find(x => x.id === 'bezky')?.ok === false)) out.splice(old ? 1 : 0, 0, 'Údaje o stopách teď vázne, web běžek neodpovídá.');
  else if (S.layer === 'bezky' && readsReport && (S.errors.uprava || S.word?.sources.some(x => !x.ok))) out.splice(old ? 1 : 0, 0, `Zprávu o úpravě stop se teď nedaří načíst, najdete ji na webu ${new URL(R.nordic!.report!.url).host.replace('www.', '')}.`);
  return out;
}
/** „na Velké Deštné“, nebo „na stanici Labská bouda“ */
export const atStation = (st: { name: string }) => (st.name === R.summit.name ? R.summit.at : `na stanici ${st.name}`);
/** titulek a řádky pro právě zapnutou vrstvu, používá je i sdílený obrázek */
export function headline(): { title: string; best: string | null; reasons: string[] } {
  if (S.layer === 'skialp') return { ...tourLead(S.status?.avalanche, now(), day(), fogNow(now(), S.status, S.forecast)), best: null };
  if (S.layer === 'bezky') { const st = S.status?.stations.find(s => s.id === 'vrchol') ?? null, fog = fogNow(now(), S.status, S.forecast), where = st ? capital(atStation(st)) : '', report = R.nordic?.report, word = S.word?.report;
    const wind = R.trailsOnly ? windLine(S.status?.wind, now()) : null;   // jinde o větru mluví vrstva Sjezdovky
    if (report && word) { const l = wordLead(word, now(), report); return { title: l.title, reasons: [wind, ...l.reasons, report.rest?.text, fog, softNote(st, now(), where)].filter(x => x != null), best: null }; }
    if (report) return { title: S.nordic ? trailsTitle(S.nordic) : 'Běžecké trasy se teď nedaří načíst', reasons: [wind, fog, report.live ? `Kdy se upravovalo, píše ${report.name}` : report.say ?? `Kdy tudy naposledy jela rolba, ukazují ${report.name}.`, softNote(st, now(), where)].filter(x => x != null), best: null };
    const l = nordicLead(S.nordic, st, now(), fog, where, R.nordic?.spots);
    return { title: l.title, reasons: [...(wind ? [wind] : []), ...l.reasons], best: null }; }
  const d = day(), v = verdict(d);
  const title = d === dayKey(now()) || v.title.toLowerCase().includes(onDay(d, now()).toLowerCase()) ? v.title : `${capital(weekday(d))} ${dayMonth(d)}: ${v.title}`;
  return { title, reasons: v.reasons, best: v.window && `Nejlíp to vychází mezi ${clock(v.window.from)} a ${clock(v.window.to)}.` };
}
/** doporučení na příštích sedm dní; klepnutí den ukáže na mapě */
function drawBest() {
  const el = $('best'), b = S.layer === 'sjezdovky' ? best() : null; el.hidden = !b; if (!b) return el.replaceChildren();
  fill(el, h('h2', null, h('span', { class: 'l' }, nb(b.title)), h('span', { class: 's' }, nb(b.short))), b.days.map(d => h('button', { 'data-d': d.date, 'aria-pressed': String(day() === d.date), onclick: () => goDay(d.date) }, rate(d.level), h('b', null, h('span', { class: 'l' }, capital(d.date === dayKey(now()) ? 'dnes' : weekday(d.date))), h('span', { class: 's' }, capital(d.date === dayKey(now()) ? 'dnes' : b.days.length > 1 ? weekdayShort(d.date) : weekday(d.date))), nb(` ${dayMonth(d.date)}`)), h('small', null, nb(d.brief ?? ''), d.far && h('span', { class: 'far' }, ', zatím nejisté')))));
}
export function initHero() {
  let first = true, key = '', bestKey = '';
  // telefon: krátká zpráva, zbytek až na klepnutí
  const more = h('button', { class: 'more', 'aria-label': 'Podrobnosti', 'aria-expanded': 'false', onclick: () => full(!$('hero').classList.contains('full')) }, icon('fold')); $('temps').after(more);
  const full = (x: boolean) => { $('hero').classList.toggle('full', x); more.setAttribute('aria-expanded', String(x)); };
  on(['panel', 'fold', 'layer'], () => { if (S.panel || !S.fold) full(false); });
  const draw = () => {
    if (!S.status && !S.forecast) { if (S.errors.stav && S.errors.predpoved) { $('title').textContent = 'Data teď nedorazila'; fill($('reasons'), h('li', null, R.trailsOnly ? 'Zkouším to znovu. Stav stop mezitím najdete na ' : 'Zkouším to znovu. Provoz mezitím najdete na ', h('a', { href: R.web.url, target: '_blank', rel: 'noopener' }, R.web.host), '.')); $('hero').classList.add('nodata'); } return; }
    $('hero').classList.remove('nodata');
    const w = view(), ski = S.layer === 'sjezdovky';
    const wait = S.layer === 'bezky' && !S.nordic && !S.errors.bezky ? (R.nordic?.report ? 'Načítám běžecké trasy…' : 'Zjišťuju, kudy jela rolba…') : S.layer === 'skialp' && !S.status && !S.errors.stav ? 'Zjišťuju lavinový stupeň…' : '';
    if (wait) { key = ''; $('title').textContent = wait; fill($('reasons')); }
    else {
      const x = headline(), k = JSON.stringify(x);
      if (k !== key) { key = k; $('title').textContent = nb(x.title); fill($('reasons'), x.best && h('li', { class: 'best' }, nb(x.best)), x.reasons.map(r => h('li', null, nb(r)))); }
    }
    fill($('temps'), ski ? level('', 'Nahoře', w.levels.nahore) : level('', R.nordic?.top ?? 'Hřeben', w.levels.vrchol), level('low', 'Dole', w.levels.dole));
    const bk = `${S.layer}|${day()}|${JSON.stringify(best())}`; if (bk !== bestKey) { bestKey = bk; drawBest(); }
    const p = problems(), at = Math.max(S.status?.generatedAt ?? 0, S.forecast?.generatedAt ?? 0, ski ? 0 : S.nordic?.generatedAt ?? 0);
    $('fresh').classList.toggle('old', !!outdated()); fill($('fresh'), p.length ? h('button', { onclick: openAbout }, p[0]) : `Aktualizováno ${ago(at, now())}`);
    if (first) { first = false; $('hero').classList.add('rise'); }
  };
  on(['data', 'time', 'layer', 'nordic'], () => { if (!S.nordic && S.layer === 'bezky') key = ''; draw(); });
  for (const t of ['online', 'offline']) window.addEventListener(t, () => void refresh(true));
}
