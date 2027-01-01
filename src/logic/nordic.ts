/** Texty k běžeckým stopám. Jen fakta z rolb a měření, žádné hodnocení „vyplatí se“. */
import type { GroomReport, Groomer, Nordic, StationReading, TrailKind, WindWarning } from '../shared/types.ts';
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

/** místo na stopě, u kterého řekneme, kdy tam naposledy jela rolba; at = „pod Homolí“ */
export interface Spot { name: string; at: string; x: number; z: number }
/** kdy rolba naposledy projela tímhle místem: nejčerstvější bod stopy do 120 metrů; starší než 60 dní je z minulé zimy, tedy nevíme */
export function passedAt(sections: Nordic['sections'], spot: { x: number; z: number }, now: number): number | null {
  let min = 0; for (const s of sections) if (!s.closed) for (const [x, z, t] of s.line) if (t > min && Math.hypot(x - spot.x, z - spot.z) <= 120) min = t;
  return min && now - min * 60_000 < 60 * 24 * HOUR ? min * 60_000 : null;
}
/** „dnes v 11:31“, jinak jen datum bez dne v týdnu: „29. 12. v 8:00“ */
export const passedText = (t: number, now: number): string => (dayKey(t) >= addDays(dayKey(now), -1) ? moment(t, now) : `${dayMonth(dayKey(t))} ${atHour(time(t))}`);
/** „Pod Homolí jela rolba naposledy dnes v 11:31, pod Jelenkou 29. 12. v 8:00“ pro první dvě místa */
export function spotsLine(sections: Nordic['sections'], spots: Spot[], now: number): string | null {
  const said = spots.slice(0, 2).flatMap(s => { const t = passedAt(sections, s, now); return t == null ? [] : [{ at: s.at, when: passedText(t, now) }]; });
  return said.length ? `${said[0]!.at.charAt(0).toLocaleUpperCase('cs')}${said[0]!.at.slice(1)} jela rolba naposledy ${said[0]!.when}${said.slice(1).map(s => `, ${s.at} ${s.when}`).join('')}` : null;
}
/** výstraha ČHMÚ před větrem, která platí teď nebo začne do 24 hodin; na hřebeni se před ním není kam schovat */
export function windLine(wind: WindWarning[] | undefined, now: number): string | null {
  const w = (wind ?? []).filter(x => x.from < now + 24 * HOUR && (x.to ?? Infinity) > now).sort((a, b) => Number(a.outlook) - Number(b.outlook) || (b.gustKmh ?? 0) - (a.gustKmh ?? 0))[0]; if (!w) return null;
  const at = (t: number) => `${dayMonth(dayKey(t))} ${time(t)}`, span = [w.from > now && `od ${at(w.from)}`, w.to && `do ${at(w.to)}`].filter(Boolean).join(' ');
  return `ČHMÚ ${w.outlook ? 'předběžně ' : ''}varuje před větrem${w.gustKmh ? `, nárazy kolem ${w.gustKmh} km/h` : ''}${span ? `. Platí ${span}` : ''}.`;
}

/** poznámka o měkké stopě, jen podle čerstvého měření */
export const softNote = (summit: StationReading | null, now: number, where: string): string | null => (summit?.at != null && now - summit.at < 6 * HOUR && summit.temp != null && summit.temp > 1 ? `${where} je ${temp(summit.temp)}, stopa bude měkká.` : null);
export function nordicLead(n: Nordic | null, summit: StationReading | null, now: number, fog: string | null = null, where = summit ? `Na stanici ${summit.name}` : '', spots: Spot[] = []): { title: string; reasons: string[] } {
  const reasons: string[] = [];
  let title = 'Stopy: data teď nejsou';
  if (n) {
    const last = lastOnMap(n) ?? n.summary.lastGroomedAt;
    title = last ? `Stopy upravené ${moment(last, now)}` : 'O úpravě stop teď nejsou data';
    const live = n.groomers.filter(g => g.active);
    if (live.length) reasons.push(`Právě teď jede ${live.map(g => g.name).join(' a ')}.`);
    const { totalKm, km24h, km72h } = n.summary;
    const line = spotsLine(n.sections, spots, now); if (line) reasons.push(`${line}.`);
    reasons.push(`${spots.length ? 'V celých Orlických horách za' : 'Za'} 24 hodin upraveno ${num(km24h)} km, za 3 dny ${num(km72h)} km z celkových ${num(totalKm)} km.`);
    const closed = new Set(n.sections.filter(s => s.closed).map(s => s.id)).size;
    if (closed) reasons.push(`${closed} ${plural(closed, 'úsek je uzavřený', 'úseky jsou uzavřené', 'úseků je uzavřených')}.`);
  }
  const soft = softNote(summit, now, where); if (soft) reasons.push(soft);
  if (fog) reasons.unshift(fog);
  return { title, reasons };
}
/** nástupní místa bez podrobností: „Jizerka, Mořina“ a „Jizerka, Panský dům“ jsou jedna Jizerka */
export const startPoints = (r: GroomReport) => [...new Set(r.from.map((x) => x.split(',')[0]!.trim()))];
/** zpráva stará víc než dva dny už o dnešní stopě nic neříká */
export const isFresh = (r: GroomReport | null | undefined, now: number): boolean => !!r && now - r.at < 48 * HOUR;
/** Zpráva provozovatele. Říká, kdy ji vydal, ne kdy tudy jela rolba. */
export function reportLead(r: GroomReport, now: number, who: string): { title: string; reasons: string[] } {
  const p = startPoints(r), fresh = isFresh(r, now), more = p.length - 5;
  return { title: fresh ? `Úprava stop hlášená ${moment(r.at, now)}` : `Úprava stop naposledy hlášená ${dayMonth(dayKey(r.at))}`,
    reasons: [...(p.length ? [`${who}, hlásí úpravu z těchto míst: ${(more > 1 ? p.slice(0, 5) : p).join(', ')}${more > 1 ? ` a ${more < 5 ? 'další' : 'dalších'}\u00a0${more}` : ''}.`] : r.routes.length ? [`${who}, hlásí úpravu: ${r.routes.slice(0, 3).map((x) => x.name).join(', ')}.`] : []), ...(fresh ? r.notes.slice(0, 1) : [])] };
}
/** Místa ze zprávy pro cedulky na mapě: „Jizerka, Mořina“ platí pro Jizerku i pro Mořinu. Stará zpráva už neplatí pro žádné. */
export function reportedPlaces(r: GroomReport | null | undefined, now: number): (place: string) => boolean {
  const low = (s: string) => s.toLocaleLowerCase('cs').trim(), all = new Set<string>();
  if (r && isFresh(r, now)) for (const x of [...r.from, ...r.routes.flatMap((y) => y.via.split(' – '))]) for (const y of [x, ...x.split(',')]) all.add(low(y));
  return (place) => all.has(low(place));
}
export const trailAge = (s: { closed: boolean; groomedAt: number | null; kind?: TrailKind }, now: number): TrailAge => (s.kind === 'trasa' || s.kind === 'volna' ? s.kind : s.closed ? 'zavreno' : s.groomedAt == null ? 'nevim' : now - s.groomedAt <= 24 * HOUR ? 'den' : now - s.groomedAt <= 72 * HOUR ? 'tri' : 'starsi');
/** zkrátí na celé slovo; druhá hodnota říká, jestli se zkracovalo */
export function clip(text: string, max = 280): [string, boolean] {
  const t = text.trim();
  if (t.length <= max + 20) return [t, false];
  const cut = t.slice(0, max), k = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'));
  return [`${cut.slice(0, k > max * 0.6 ? k : max).trimEnd()}…`, true];
}
