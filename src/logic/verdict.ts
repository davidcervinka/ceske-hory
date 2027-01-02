/** Verdikt dne: průhledná pravidla nad plánem areálu, měřením a předpovědí. Nic neslibuje, co v datech není. */
import type { Forecast, HourPoint, Status, WindSector, WindWarning } from '../shared/types.ts';
import { HOUR, addDays, atHour, capital, clock, cm, dayKey, degrees, kmh, mm, num1, onDay, outOf, plural, pragueTime, temp, time } from './format.ts';
import { blind, eveningFor, fogNow, liftsUnknown, nextSkiDay, operationAt, planFor, runs, snowSum, split, stateAt } from './state.ts';

export type VerdictLevel = 'skvele' | 'dobre' | 'jdeto' | 'spisne' | 'zavreno' | 'neznamo';
export interface Verdict {
  date: string; level: VerdictLevel; title: string; reasons: string[];
  /** nejlepší souvislé hodiny, null = celý den podobný nebo se nejezdí */
  window: { from: number; to: number } | null;
  /** jemné pořadí dnů mezi sebou, vyšší je lepší; chybí, když se nejezdí nebo není předpověď */
  rank?: number;
  /** počasí dne ve třech slovech: „−3° až 0°, 4 cm nového sněhu, slabý vítr“ */
  brief?: string;
  /** v provozní době čekáme nárazy, při kterých lanovky stávají, nebo na ně upozorňuje ČHMÚ */
  windy?: boolean;
}
export const LEVEL_LABEL: Record<VerdictLevel, string> = { skvele: 'skvělé', dobre: 'dobré', jdeto: 'jde to', spisne: 'náročnější', zavreno: 'nejezdí se', neznamo: 'bez dat' };

const FOG = 'Nahoře je nejspíš mlha.';
const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const isP = (id: string) => id.startsWith('sjezdovka:'), isL = (id: string) => id.startsWith('vlek:');

interface DayFacts {
  hours: { h: number; top: HourPoint; low: HourPoint; warned: boolean }[];
  rain: number; tempAvg: number; tempMin: number; gust: number; fresh: number; snowing: number; fog: boolean; sun: boolean; refrozen: boolean;
}
function facts(date: string, from: number, to: number, f: Forecast, warned: (from: number, to: number) => boolean): DayFacts | null {
  const start = pragueTime(date, from), end = pragueTime(date, to);
  const low = new Map(f.levels.dole.hours.map(h => [h.t, h]));
  const hours = f.levels.nahore.hours.filter(h => h.t + HOUR > start && h.t < end && low.has(h.t)).map(top => ({ h: (top.t - pragueTime(date, 0)) / HOUR, top, low: low.get(top.t)!, warned: warned(top.t, top.t + HOUR) }));
  if (hours.length < 2) return null;
  const mid = hours.map(x => (x.top.temp + x.low.temp) / 2);
  const before = f.levels.dole.hours.filter(h => h.t >= start - 24 * HOUR && h.t < start);
  const night = before.filter(h => h.t >= start - 10 * HOUR);
  const first = hours.slice(0, 3);
  return {
    hours, rain: hours.reduce((s, x) => s + (x.top.rainMm + x.low.rainMm) / 2, 0),
    tempAvg: avg(mid), tempMin: Math.min(...hours.map(x => x.top.temp)),
    gust: Math.max(...hours.map(x => x.top.gust)),
    fresh: snowSum(f, 'nahore', start - 24 * HOUR, start), snowing: hours.reduce((s, x) => s + x.top.snowCm, 0),
    fog: hours.filter(x => (x.top.visibility != null && x.top.visibility < 1000) || (x.top.humidity >= 98 && x.top.cloudLow >= 90)).length >= hours.length / 2,
    sun: avg(hours.map(x => x.top.cloud)) < 35,
    refrozen: before.length > 12 && Math.max(...before.map(h => h.temp)) > 2 && Math.min(...night.map(h => h.temp)) < -1 && avg(first.map(x => x.low.temp)) < 1,
  };
}

export const NO_FORECAST = 'Předpověď počasí teď není k dispozici.';
const penalty = (x: DayFacts['hours'][number]) => {
  const t = (x.top.temp + x.low.temp) / 2, r = (x.top.rainMm + x.low.rainMm) / 2;
  return Math.min(4, r * 3) + Math.max(0, Math.min(3, (t - 1) * 0.5)) + (x.top.gust >= 60 || x.warned ? 1.5 : 0) + (x.top.gust >= 80 ? 1.5 : 0);
};
/** Výstraha platí v daném čase; bez uvedeného konce s ní počítáme ještě den. */
const covers = (w: WindWarning, from: number, to: number, now: number) => w.from < to && (w.to ?? Math.max(w.from, now) + 24 * HOUR) > from;
const within = (dir: number, s: WindSector) => dir >= s.from && dir <= s.to;
/** nejdelší souvislý kus, kde je znatelně líp než ve zbytku dne */
export function bestWindow(hours: DayFacts['hours'], from: number, to: number): Verdict['window'] {
  const p = hours.map(penalty), lim = Math.min(...p) + 0.6;
  if (p.every(x => x <= lim)) return null;
  let best: [number, number] | null = null, s = -1;
  for (let i = 0; i <= p.length; i++) {
    if (i < p.length && p[i] <= lim) { if (s < 0) s = i; continue; }
    if (s >= 0 && (!best || i - s > best[1] - best[0])) best = [s, i];
    s = -1;
  }
  if (!best || best[1] - best[0] < 2) return null;
  return { from: Math.max(from, hours[best[0]].h), to: Math.min(to, hours[best[1] - 1].h + 1) };
}

/** hodnocení jednoho provozního dne bez ohledu na to, kolik je hodin */
export function rateDay(date: string, now: number, status: Status | null, forecast: Forecast | null): Verdict {
  const plan = planFor(status, date), today = date === dayKey(now), when = onDay(date, now), When = capital(when);
  const all = status && split(status.resort), pistes = all?.pistes ?? [], lifts = all?.lifts ?? [], counted = new Set([...pistes, ...lifts].map(x => x.id)), kids = all?.kidLifts ?? [], kidP = all?.kidPistes ?? [];
  const phase = today ? operationAt(now, now, status).phase : null;
  const reported = today && pistes.some(p => p.open != null) && (phase === 'den' || phase === 'zavreno' || !plan);
  const openP = reported ? pistes.filter(p => p.open).map(p => p.id) : plan?.day.filter(x => isP(x) && counted.has(x)) ?? [];
  const openL = reported ? lifts.filter(l => l.open).map(l => l.id) : plan?.day.filter(x => isL(x) && counted.has(x)) ?? [];
  const kidOn = (x: { id: string; open: boolean | null }) => !!(reported ? x.open : plan?.day.includes(x.id));
  const kidsOnly = !openL.length && kids.some(kidOn);
  const eveningOnly = !openL.length && !!plan?.evening.some(isL), unsure = reported && liftsUnknown(status!.resort), on = today && runs(status, date);

  if ((plan || reported) && !openL.length && !eveningOnly && !unsure) return { date, level: 'zavreno', title: `${When} se nejezdí`, reasons: [kidsOnly ? `V provozu je jen dětské hřiště ${kids.find(kidOn)!.name}.` : reported ? 'Areál hlásí všechny vleky mimo provoz.' : 'V plánu areálu není žádný vlek v provozu.'], window: null };
  const src = eveningOnly ? (date !== dayKey(now) && status!.resort.eveningUsual) || status!.resort.hoursEvening! : status?.resort.hoursDay ?? { from: '08:30', to: '16:00' };
  const from = +src.from.slice(0, 2) + +src.from.slice(3) / 60, to = +src.to.slice(0, 2) + +src.to.slice(3) / 60;
  const start = pragueTime(date, from), end = pragueTime(date, to), warnings = (status?.wind ?? []).filter(w => covers(w, start, end, now));
  const f = forecast && facts(date, from, to, forecast, (a, b) => warnings.some(w => covers(w, a, b, now)));
  const reasons: string[] = [];
  if (openL.length && pistes.length) {
    const what = `${outOf(openP.length + kidP.filter(kidOn).length, pistes.length + kidP.length)} sjezdovek a ${outOf(openL.length + kids.filter(kidOn).length, lifts.length + kids.length)} vleků`;
    reasons.push(reported ? `Přes den v provozu ${what}.` : plan?.guess ? `Když pojede totéž co dnes: ${what}.` : `V plánu ${what}.`);
    const snow = reported ? pistes.filter(p => p.open && p.snowCm != null).map(p => p.snowCm!) : [];
    if (snow.length) { const a = Math.min(...snow), b = Math.max(...snow); reasons.push(`Na otevřených sjezdovkách leží ${a === b ? cm(a) : `${a} až ${cm(b)}`} sněhu.`); }
  } else if (unsure) reasons.push(`Přes den v provozu ${outOf(openP.length, pistes.length)} sjezdovek, u vleků stav neznáme.`);
  else if (eveningOnly) reasons.push(`Podle plánu jen večerní lyžování ${clock(from)}–${clock(to)}.`);
  else if (status) reasons.push(today && status.resort.unknown ? status.resort.unknown.why : 'Plán provozu na tenhle den areál zatím nezveřejnil.');

  if (!f) return { date, level: 'neznamo', title: openL.length || unsure || on ? `${When} se ${today ? 'jezdí' : plan?.guess ? 'nejspíš jezdí' : 'má jezdit'}` : `${When} zatím bez dat`, reasons: [...reasons, NO_FORECAST], window: null };

  let score = 3;
  const bad: { w: number; key: 'dest' | 'mokro' | 'led' | 'vitr' | 'malo' }[] = [];
  const hit = (w: number, key: (typeof bad)[number]['key']) => { score -= w; bad.push({ w, key }); };
  // kolik toho jede
  if ((openL.length || unsure) && pistes.length && openP.length / pistes.length < 0.4) hit(1, 'malo');
  // déšť
  if (f.rain >= 4) hit(2.2, 'dest'); else if (f.rain >= 1) hit(1.2, 'dest');
  if (f.rain >= 0.3) {
    const wet = f.hours.filter(x => (x.top.rainMm + x.low.rainMm) / 2 >= 0.1);
    // déšť po setinách milimetru nemusí v žádné hodině dosáhnout na desetinu
    const a = wet[0]?.h, all = wet.length >= f.hours.length - 1;
    reasons.push(f.rain < 1 || a === undefined ? `Občas může ${f.tempAvg > 0 ? 'zamrholit' : 'mrznoucně mrholit'}.` : all ? `Déšť po celý den, dohromady kolem ${mm(Math.round(f.rain))}.` : `Déšť hlavně od ${clock(Math.max(from, a))}, dohromady kolem ${mm(Math.round(f.rain))}.`);
  }
  // sníh pod lyžemi
  const live = today && now >= pragueTime(date, from) && now < pragueTime(date, to) ? stateAt(now, now, status, forecast).levels : null;
  const m = live && live.nahore.source === 'mereno' && live.dole.source === 'mereno' && live.nahore.temp != null && live.dole.temp != null ? { a: live.nahore.temp, b: live.dole.temp } : null;
  const warm = m ? (m.a + m.b) / 2 : f.tempAvg;
  if (f.refrozen) { hit(0.8, 'led'); reasons.push('Po oblevě v noci přimrzlo, ráno čekejte tvrdou a ledovatou trať.'); }
  else if (warm > 1.5) {
    hit(warm > 6 ? 1.6 : 1, 'mokro');
    reasons.push(m ? `${m.a > 0 && m.b > 0 ? 'Nahoře i dole je nad nulou' : 'Je kolem nuly'}, sníh je měkký a mokrý.` : `Kolem ${num1(Math.round(f.tempAvg))} °C, sníh bude měkký a mokrý.`);
  } else if (f.tempMin <= -12) reasons.push(`Pořádný mráz, nahoře až ${temp(f.tempMin)}. Oblečte se.`);
  else if (f.tempAvg <= -1 && f.rain < 0.3) { score += 0.4; reasons.push(`Mrzne, kolem ${num1(Math.round(f.tempAvg))} °C. Sníh by měl držet.`); }
  // čerstvý sníh
  if (f.fresh >= 5) { score += 0.8; reasons.push(`Do rána má napadnout kolem ${cm(Math.round(f.fresh))} nového sněhu.`); }
  else if (f.snowing >= 1.5) reasons.push(`Během dne má připadnout kolem ${cm(Math.round(f.snowing))} sněhu.`);
  // vítr a mlha
  // výstraha má přednost: model v exponovaných místech vítr podceňuje
  const warn = [...warnings].sort((a, b) => Number(a.outlook) - Number(b.outlook) || (b.gustKmh ?? 0) - (a.gustKmh ?? 0))[0], windy = !!warn || f.gust >= 60, strong = Math.max(f.gust, warn?.gustKmh ?? 0) >= 80;
  if (windy) hit(strong ? 2 : 1, 'vitr');
  // odkud fouká, když fouká: areál krytý z téhle strany (nebo naopak) zná zkušenost místních; hodnocení dne nemění
  const gusty = f.hours.filter(x => x.top.gust >= 60 || x.warned), local = status?.windLocal, calm = !!local && gusty.length > 0 && gusty.every(x => within(x.top.dir, local.calm));
  const worst = !!local?.worst && gusty.some(x => within(x.top.dir, local.worst!)), side = calm ? ` ${local.calm.say}` : worst ? ` ${local!.worst!.say}` : '', over = f.gust >= 60 && (!warn || f.gust > (warn.gustKmh ?? 0) + 5);
  // vítr patří dopředu, zobrazí se jen první čtyři důvody; u výstrahy jen když předpověď čeká víc než ona
  if (over) reasons.unshift(`Nahoře nárazy až ${kmh(f.gust)}${warn || calm ? '' : ', lanovky můžou stát'}.${side}`);
  if (warn) reasons.unshift(`ČHMÚ ${warn.outlook ? 'předběžně ' : ''}varuje před větrem${warn.from > start ? ` od ${time(warn.from)}` : ''}${warn.to && warn.to < end ? ` do ${time(warn.to)}` : ''}${warn.gustKmh ? `, nárazy kolem ${kmh(warn.gustKmh)}` : ''}.${calm ? '' : ' Lanovky můžou stát.'}${over ? '' : side}`);
  if (f.fog) { score -= 0.4; reasons.push(FOG); }
  else if (f.sun) { score += 0.5; reasons.push('Má být převážně jasno.'); }

  // den s výstrahou nebo silným větrem není zelený, ani když nasněží
  if (windy) score = Math.min(score, 2.5);
  const level: VerdictLevel = score >= 3.7 ? 'skvele' : score >= 2.6 ? 'dobre' : score >= 1.2 ? 'jdeto' : 'spisne';
  const main = bad.sort((a, b) => b.w - a.w)[0]?.key;
  const w = bestWindow(f.hours, from, to);
  const go = today ? 'Jezdí se' : plan?.guess ? `${When} se nejspíš jezdí` : `${When} se má jezdit`;
  const BUT = { dest: 'počítejte s deštěm', mokro: today ? 'sníh je mokrý' : 'sníh bude mokrý', led: 'ráno bude tvrdo', vitr: strong ? 'čekejte silný vítr' : 'může foukat', malo: 'jen část areálu' };
  let title: string;
  if (eveningOnly) title = `${When} jen večer, od ${clock(from)}`;
  else if (!openL.length && !unsure && !on) title = level === 'spisne' ? `${When} to na lyže nevypadá` : level === 'jdeto' ? `${When} nic moc počasí` : `${When} slibné počasí`;
  // řekneme, co čekat; jestli vyrazit, ať si každý rozhodne sám
  else if (level === 'spisne') title = `${When} ${{ dest: today ? 'je to na déšť' : 'má pršet', vitr: today ? 'hodně fouká' : 'bude hodně foukat', mokro: today ? 'je mokrý sníh' : 'bude mokrý sníh', led: 'bude ráno tvrdo', malo: 'pojede jen část areálu' }[main ?? 'mokro']}`;
  else if (level === 'jdeto') title = `${go}, ale ${BUT[main ?? 'mokro']}`;
  else if (level === 'skvele') title = f.fresh >= 5 ? `${When} do čerstvého sněhu` : f.sun ? `${When} to bude krása` : `${When} výborné podmínky`;
  else title = main ? `${go}, ${main === 'malo' ? BUT.malo : `jen ${main === 'vitr' ? 'pozor na vítr' : BUT[main]}`}` : `${When} dobrý den na lyže`;
  // v jedné úrovni bývá víc dnů, pořadí mezi nimi určí drobnosti
  const rank = score - f.rain * 0.12 - Math.max(0, f.tempAvg) * 0.08 - Math.max(0, f.gust - 40) * 0.012 + Math.min(8, f.fresh + f.snowing) * 0.05 + (pistes.length ? openP.length / pistes.length : 0) * 0.3;
  const lo = Math.min(...f.hours.map(x => x.top.temp)), hi = Math.max(...f.hours.map(x => x.low.temp)), snow = f.fresh + f.snowing;
  const brief = [degrees(lo) === degrees(hi) ? `kolem ${degrees(lo)}` : `${degrees(lo)} až ${degrees(hi)}`, f.rain >= 0.5 && f.rain >= snow ? `déšť ${mm(Math.round(f.rain * 10) / 10)}` : snow >= 1 ? `${cm(Math.round(snow))} nového sněhu` : 'sucho', f.gust < 35 ? (f.sun ? 'slunce' : 'slabý vítr') : `nárazy ${kmh(f.gust)}`].join(', ');
  return { date, level, title, reasons: reasons.slice(0, 5), window: w, rank, brief, windy };
}

/** verdikt pro zobrazení; u dneška ví, kolik je hodin */
export function dayVerdict(date: string, now: number, status: Status | null, forecast: Forecast | null): Verdict {
  const v = rateDay(date, now, status, forecast);
  if (date !== dayKey(now) || !status || v.level === 'zavreno') return { ...v, reasons: v.reasons.slice(0, 4) };
  const op = operationAt(now, now, status), fog = fogNow(now, status, forecast);
  if (fog && (op.phase === 'pred' || op.phase === 'den')) v.reasons = [fog, ...v.reasons.filter(r => r !== FOG)];
  if (op.phase === 'pred') return { ...v, title: v.title.replace(/^Jezdí se/, 'Dnes se jezdí'), reasons: [`Otevírají ${atHour(clock(op.hoursDay!.from))}.`, ...v.reasons].slice(0, 4) };
  if (op.phase === 'den') {
    const left = op.hoursDay!.to - (now - pragueTime(date, 0)) / HOUR;
    return left <= 1.5 ? { ...v, window: null, reasons: [`Zavírají ${atHour(clock(op.hoursDay!.to))}${op.hoursEvening ? `, večer se jezdí od ${clock(op.hoursEvening.from)}` : ''}.`, ...v.reasons].slice(0, 4) } : { ...v, reasons: v.reasons.slice(0, 4), window: v.window && pragueTime(date, v.window.to) > now + HOUR ? v.window : null };
  }
  const evP = eveningFor(status, date).filter(isP).length;
  const unknown = blind(status, date), next = nextSkiDay(status, now) ?? (blind(status, addDays(date, 1)) ? addDays(date, 1) : null), nv = next ? rateDay(next, now, status, forecast) : null;
  const then = nv ? [`${nv.title}.`, ...nv.reasons.slice(0, 2)] : ['Další provozní den v plánu zatím není.'];
  if (op.phase === 'pauza') return { ...v, level: v.level, title: `Večer se jezdí od ${clock(op.hoursEvening!.from)}`, reasons: [`Denní provoz skončil. Večer ${plural(evP, 'svítí', 'svítí', 'svítí')} ${evP} ${plural(evP, 'sjezdovka', 'sjezdovky', 'sjezdovek')} do ${clock(op.hoursEvening!.to)}.`, ...(fog ? [fog] : []), ...then].slice(0, 4), window: null };
  if (op.phase === 'vecer') return { ...v, title: `Večerní lyžování do ${clock(op.hoursEvening!.to)}`, reasons: [`Pod světly ${plural(evP, 'je', 'jsou', 'je')} ${evP} ${plural(evP, 'sjezdovka', 'sjezdovky', 'sjezdovek')}.`, ...(fog ? [fog] : []), ...then].slice(0, 4), window: null };
  return { ...v, title: unknown ? 'Dnes už je zavřeno' : 'Dnes už je dojeto', reasons: then.slice(0, 4), window: null };
}
