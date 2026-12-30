/** Nejlepší den nebo dva v příštích sedmi dnech, podle stejných pravidel jako hodnocení jednotlivých dní. */
import type { Forecast, Status } from '../shared/types.ts';
import { HOUR, addDays, dayKey, pragueTime } from './format.ts';
import { operationAt } from './state.ts';
import { rateDay, type Verdict } from './verdict.ts';

export interface Best {
  /** jeden nebo dva dny za sebou v čase */
  days: (Verdict & { far: boolean })[];
  title: string;
  /** totéž pár slovy pro telefon */
  short: string;
}
/** dny blíž než tohle od nejlepšího bereme jako stejně dobré */
const CLOSE = 0.25;

export function bestDays(dates: string[], now: number, status: Status | null, forecast: Forecast | null): Best | null {
  if (!forecast) return null;
  const today = dayKey(now), op = operationAt(now, now, status);
  // dnešek má smysl doporučit, jen když zbývají aspoň dvě hodiny provozu
  const todayOn = op.phase === 'pred' || (op.phase === 'den' && now < pragueTime(today, op.hoursDay!.to) - 2 * HOUR);
  const list = dates.filter(d => d >= today && d <= addDays(today, 6) && (d !== today || todayOn)).map(d => rateDay(d, now, status, forecast)).filter(v => v.rank != null);
  if (list.length < 2) return null;
  // den, kdy můžou lanovky stát kvůli větru, doporučíme jen tehdy, když klidné dny za nic nestojí
  const calm = list.filter(v => !v.windy), pool = calm.some(v => v.level !== 'spisne') ? calm : list;
  const top = [...pool].sort((a, b) => b.rank! - a.rank!), best = top[0], near = top.filter(v => v.rank! >= best.rank! - CLOSE && v.level === best.level);
  const alike = pool.length === list.length && near.length >= Math.max(4, list.length - 1);
  const days = (alike ? [best] : near.slice(0, 2)).sort((a, b) => (a.date < b.date ? -1 : 1)).map(v => ({ ...v, far: v.date > addDays(today, 3) }));
  const title = best.level === 'spisne' ? 'Příštích 7 dní nic moc, nejlíp asi' : alike ? 'Příštích 7 dní vychází podobně, o kousek líp' : best.level === 'jdeto' ? 'Z příštích 7 dní vychází nejlíp' : `${days.length > 1 ? 'Nejlepší dny' : 'Nejlepší den'} v příštích 7 dnech`;
  const short = best.level === 'spisne' ? 'Týden nic moc, nejlíp' : alike ? 'Dny jsou podobné, líp' : best.level === 'jdeto' ? 'Z týdne nejlíp' : days.length > 1 ? 'Nejlepší dny' : 'Nejlepší den';
  return { days, title, short };
}
