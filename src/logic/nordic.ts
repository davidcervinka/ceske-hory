/** Texty k běžeckým stopám. Jen fakta z rolb a měření, žádné hodnocení „vyplatí se“. */
import type { Groomer, Nordic, StationReading, TrailKind } from '../shared/types.ts';
import { HOUR, atHour, addDays, dayKey, dayMonth, num, plural, temp, time, weekday } from './format.ts';

export type TrailAge = 'den' | 'tri' | 'starsi' | 'nevim' | 'zavreno' | 'trasa' | 'volna';
export const TRAIL: Record<TrailAge, { color: string; dash: boolean; label: string }> = {
  den: { color: '#F26B0F', dash: false, label: 'do 24 hodin' }, tri: { color: '#F5A04E', dash: false, label: 'do 3 dnů' }, starsi: { color: '#B7A189', dash: false, label: 'starší' },
  nevim: { color: '#8C96A3', dash: true, label: 'neznámo' }, zavreno: { color: '#E4312B', dash: true, label: 'uzavřeno' },
  // trasy bez živých dat o úpravě
  trasa: { color: '#F5A04E', dash: false, label: 'upravovaná trasa' }, volna: { color: '#8C96A3', dash: true, label: 'bez úpravy' },
};
const ACC = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'];
/** „dnes v 7:18“, „včera v 19:40“, „v pátek 25. 12. v 19:40“ */
export function moment(t: number, now: number): string {
  const d = dayKey(t), today = dayKey(now), at = atHour(time(t));
  if (d === today) return `dnes ${at}`;
  if (d === addDays(today, -1)) return `včera ${at}`;
  const w = ACC[new Date(`${d}T12:00:00Z`).getUTCDay()];
  return `${w ?? weekday(d)} ${dayMonth(d)} ${at}`;
}
/** poslední souvislá úprava stop na mapě (medián průjezdů po úseku, ne náhodný přejezd rolby) */
export const lastOnMap = (n: Nordic) => n.sections.reduce<number | null>((m, s) => (s.groomedAt != null && !s.closed && (m == null || s.groomedAt > m) ? s.groomedAt : m), null);
export const groomerState = (g: Groomer, now: number) => (g.active ? 'jede právě teď' : `stojí, poslední signál ${moment(g.seenAt, now)}`);

/** poznámka o měkké stopě, jen podle čerstvého měření */
export const softNote = (summit: StationReading | null, now: number, where: string): string | null => (summit?.at != null && now - summit.at < 6 * HOUR && summit.temp != null && summit.temp > 1 ? `${where} je ${temp(summit.temp)}, stopa bude měkká.` : null);
export function nordicLead(n: Nordic | null, summit: StationReading | null, now: number, fog: string | null = null, where = summit ? `Na stanici ${summit.name}` : ''): { title: string; reasons: string[] } {
  const reasons: string[] = [];
  let title = 'Stopy: data teď nejsou';
  if (n) {
    const last = lastOnMap(n) ?? n.summary.lastGroomedAt;
    title = last ? `Stopy upravené ${moment(last, now)}` : 'O úpravě stop teď nejsou data';
    const live = n.groomers.filter(g => g.active);
    if (live.length) reasons.push(`Právě teď jede ${live.map(g => g.name).join(' a ')}.`);
    const { totalKm, km24h, km72h } = n.summary;
    reasons.push(`Za 24 hodin upraveno ${num(km24h)} km, za 3 dny ${num(km72h)} km z celkových ${num(totalKm)} km.`);
    const closed = new Set(n.sections.filter(s => s.closed).map(s => s.id)).size;
    if (closed) reasons.push(`${closed} ${plural(closed, 'úsek je uzavřený', 'úseky jsou uzavřené', 'úseků je uzavřených')}.`);
  }
  const soft = softNote(summit, now, where); if (soft) reasons.push(soft);
  if (fog) reasons.unshift(fog);
  return { title, reasons };
}
export const trailAge = (s: { closed: boolean; groomedAt: number | null; kind?: TrailKind }, now: number): TrailAge => (s.kind === 'trasa' || s.kind === 'volna' ? s.kind : s.closed ? 'zavreno' : s.groomedAt == null ? 'nevim' : now - s.groomedAt <= 24 * HOUR ? 'den' : now - s.groomedAt <= 72 * HOUR ? 'tri' : 'starsi');
/** zkrátí na celé slovo; druhá hodnota říká, jestli se zkracovalo */
export function clip(text: string, max = 280): [string, boolean] {
  const t = text.trim();
  if (t.length <= max + 20) return [t, false];
  const cut = t.slice(0, max), k = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'));
  return [`${cut.slice(0, k > max * 0.6 ? k : max).trimEnd()}…`, true];
}
