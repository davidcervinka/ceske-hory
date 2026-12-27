/** České formátování čísel, dat a skloňování. Všechny časy se zobrazují v pražském čase. */
export const TZ = 'Europe/Prague';
export const HOUR = 3_600_000;

const nf0 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nfUpTo1 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
const minus = (s: string) => s.replace(/^-/, '−').replace(/^−0(,0)?$/, (_, d) => (d ? '0,0' : '0'));

export const num = (n: number) => minus(nf0.format(n));
export const num1 = (n: number) => minus(nfUpTo1.format(n));
export const temp = (n: number | null) => (n == null ? 'bez dat' : `${minus(nf1.format(n))} °C`);
export const degrees = (n: number | null) => (n == null ? '–' : `${minus(nf0.format(n))}°`);
export const degrees1 = (n: number | null) => (n == null ? '–' : `${minus(nf1.format(n))}°`);
export const cm = (n: number | null) => (n == null ? 'bez dat' : `${num1(n)} cm`);
export const mm = (n: number) => `${num1(n)} mm`;
export const kmh = (n: number | null) => (n == null ? 'bez dat' : `${num(n)} km/h`);

/** 1 sjezdovka, 2 sjezdovky, 5 sjezdovek */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  return a === 1 ? one : Number.isInteger(a) && a >= 2 && a <= 4 ? few : many;
}

const partsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function parts(t: number) {
  const p: Record<string, string> = {};
  for (const x of partsFmt.formatToParts(t)) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute };
}
export const dayKey = (t: number) => parts(t).date;
/** hodina dne jako desetinné číslo, 8:30 → 8,5 */
export const hourOf = (t: number) => { const p = parts(t); return p.hour + p.minute / 60; };

/** okamžik pro místní datum a hodinu v Praze (včetně letního času) */
export function pragueTime(date: string, hour: number): number {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d) + hour * HOUR;
  const p = parts(guess);
  const seen = Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10), p.hour, p.minute);
  return guess - (seen - Math.floor(guess / 60000) * 60000);
}
export const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
export const parseHour = (s: string) => { const [h, m] = s.split(':').map(Number); return h + (m || 0) / 60; };
/** 8.5 → 8:30 */
export const clock = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const time = (t: number) => { const p = parts(t); return `${p.hour}:${String(p.minute).padStart(2, '0')}`; };
/** předložka před hodinou: „v 8:30“, ale „ve 14:00“ (dvě, tři, čtyři, dvanáct až čtrnáct, dvacet a dál) */
export const atHour = (hhmm: string) => `${[2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(parseInt(hhmm)) ? 've' : 'v'} ${hhmm}`;

const WD = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const WD_ACC = ['v neděli', 'v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu'];
const WDS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const wd = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const weekday = (date: string) => WD[wd(date)];
/** 4. pád bez předložky: „na sobotu“ */
export const weekdayAcc = (date: string) => WD_ACC[wd(date)].replace(/^ve? /, '');
export const weekdayShort = (date: string) => WDS[wd(date)];
export const isWeekend = (date: string) => [0, 6].includes(wd(date));
export const dayMonth = (date: string) => `${+date.slice(8, 10)}. ${+date.slice(5, 7)}.`;
/** dnes / zítra / v úterý */
export function onDay(date: string, now: number): string {
  const today = dayKey(now);
  if (date === today) return 'dnes';
  if (date === addDays(today, 1)) return 'zítra';
  return WD_ACC[wd(date)];
}
export const capital = (s: string) => s.charAt(0).toLocaleUpperCase('cs') + s.slice(1);

/** stáří dat: „před 3 minutami“ */
export function ago(t: number, now: number): string {
  const min = Math.round((now - t) / 60000);
  if (min < 1) return 'právě teď';
  if (min < 60) return `před ${min} ${plural(min, 'minutou', 'minutami', 'minutami')}`;
  const h = Math.round(min / 60);
  if (h < 24) return `před ${h} ${plural(h, 'hodinou', 'hodinami', 'hodinami')}`;
  const d = Math.round(h / 24);
  return `před ${d} ${plural(d, 'dnem', 'dny', 'dny')}`;
}
const WIND = ['severní', 'severovýchodní', 'východní', 'jihovýchodní', 'jižní', 'jihozápadní', 'západní', 'severozápadní'];
export const windName = (dir: number) => WIND[Math.round((((dir % 360) + 360) % 360) / 45) % 8];

/** české sazebné mezery: předložka drží u slova, datum a číslo s jednotkou pohromadě */
export const nb = (t: string) => t.replace(/(^|[\s(\u00a0])([ksvzouaiKSVZOUAI]) /g, '$1$2\u00a0').replace(/(\d\.) (?=\d)/g, '$1\u00a0').replace(/(\d) (?=(?:km|cm|mm|m|°C|km\/h)(?![\p{L}]))/gu, '$1\u00a0');
/** „6 z 9“, ale „3 ze 4“ */
export const outOf = (n: number, all: number) => `${n} ${[2, 3, 4, 6, 7, 14, 16, 17].includes(all) || (all >= 100 && all < 200) ? 'ze' : 'z'} ${all}`;
