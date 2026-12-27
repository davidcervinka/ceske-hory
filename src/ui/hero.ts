import { ago, capital, clock, cm, dayKey, dayMonth, degrees1, nb, onDay, time, weekday } from '../logic/format.ts';
import { nordicLead } from '../logic/nordic.ts';
import type { LevelView } from '../logic/state.ts';
import { $, fill, h } from './dom.ts';
import { openAbout } from './about.ts';
import { S, day, now, on, refresh, verdict, view } from './store.ts';

const when = (v: LevelView) => (v.source === 'mereno' ? `měřeno ${time(v.at!)}` : v.source ? `předpověď na ${time(v.at!)}` : 'bez dat');
function level(cls: string, name: string, v: LevelView) {
  const m = v.elevation ? `${Math.round(v.elevation)}\u00a0m` : '', place = v.source === 'mereno' ? [`, ${nb(v.place ?? '')}`, m && h('span', { class: 'el' }, `, ${m}`)] : m && `, ${m}\u00a0n.\u00a0m.`;
  return h('div', { class: `temp ${cls}` }, h('b', null, degrees1(v.temp)), h('span', null, h('strong', null, name), place), h('span', null, v.snowCm != null && h('strong', null, `${nb(cm(v.snowCm))} sněhu`), v.snowCm != null && ', ', when(v).replace(/ (?=\d)/, '\u00a0')));
}
/** které zdroje právě vázne a co to znamená */
export function problems(): string[] {
  const out: string[] = [], s = S.status;
  if (S.errors.stav && !s) out.push('Provoz areálu a měření se teď nedaří načíst.');
  for (const x of s?.sources ?? []) if (!x.ok) out.push({ destne: 'Web areálu neodpovídá, provoz ukazuju podle posledních známých údajů.', serlich: 'Web Šerlišského mlýna teď neodpovídá.', chmu: 'Stanice ČHMÚ teď neposílají data.', openmeteo: 'Předpověď teď není dostupná.' }[x.id]);
  if ((S.errors.predpoved && !S.forecast) || S.forecast?.source.ok === false) out.push(S.forecast ? 'Předpověď je starší, novou se nedaří stáhnout.' : 'Předpověď počasí se teď nedaří načíst.');
  if (S.layer === 'bezky' && ((S.errors.bezky && !S.nordic) || S.nordic?.sources.find(x => x.id === 'bezky')?.ok === false)) out.unshift('Údaje o stopách teď vázne, web běžek neodpovídá.');
  return out;
}
/** titulek a řádky pro právě zapnutou vrstvu, používá je i sdílený obrázek */
export function headline(): { title: string; best: string | null; reasons: string[] } {
  if (S.layer === 'bezky') return { ...nordicLead(S.nordic, S.status?.stations.find(s => s.id === 'vrchol') ?? null, now()), best: null };
  const d = day(), v = verdict(d);
  const title = d === dayKey(now()) || v.title.toLowerCase().includes(onDay(d, now()).toLowerCase()) ? v.title : `${capital(weekday(d))} ${dayMonth(d)}: ${v.title}`;
  return { title, reasons: v.reasons, best: v.window && `Nejlíp to vychází mezi ${clock(v.window.from)} a ${clock(v.window.to)}.` };
}
export function initHero() {
  let first = true, key = '';
  const draw = () => {
    if (!S.status && !S.forecast) { if (S.errors.stav && S.errors.predpoved) { $('title').textContent = 'Data teď nedorazila'; fill($('reasons'), h('li', null, 'Zkouším to znovu. Provoz mezitím najdete na ', h('a', { href: 'https://destne.cz', target: '_blank', rel: 'noopener' }, 'destne.cz'), '.')); $('hero').classList.add('nodata'); } return; }
    $('hero').classList.remove('nodata');
    const w = view(), ski = S.layer === 'sjezdovky';
    if (!ski && !S.nordic && !S.errors.bezky) { $('title').textContent = 'Zjišťuju, kudy jela rolba…'; fill($('reasons')); }
    else {
      const x = headline(), k = JSON.stringify(x);
      if (k !== key) { key = k; $('title').textContent = nb(x.title); fill($('reasons'), x.best && h('li', { class: 'best' }, nb(x.best)), x.reasons.map(r => h('li', null, nb(r)))); }
    }
    fill($('temps'), ski ? level('', 'Nahoře', w.levels.nahore) : level('', 'Hřeben', w.levels.vrchol), level('low', 'Dole', w.levels.dole));
    const p = problems(), at = Math.max(S.status?.generatedAt ?? 0, S.forecast?.generatedAt ?? 0, ski ? 0 : S.nordic?.generatedAt ?? 0);
    fill($('fresh'), p.length ? h('button', { onclick: openAbout }, p[0]) : `Aktualizováno ${ago(at, now())}`);
    if (first) { first = false; $('hero').classList.add('rise'); }
  };
  on(['data', 'time', 'layer', 'nordic'], () => { if (!S.nordic && S.layer === 'bezky') key = ''; draw(); });
  window.addEventListener('online', () => void refresh(true));
}
