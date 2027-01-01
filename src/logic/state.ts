/** Stav areálu a počasí v libovolném čase: co se měří, co předpovídá model a co z toho kreslí scéna. */
import type { DayPlan, Forecast, HourPoint, LevelId, SceneState, StationId, Status } from '../shared/types.ts';
import { HOUR, addDays, dayKey, hourOf, parseHour, pragueTime } from './format.ts';

export const FRESH = 3 * HOUR;
export const LEVELS: LevelId[] = ['vrchol', 'nahore', 'dole'];
const STATION: Record<LevelId, StationId> = { vrchol: 'vrchol', nahore: 'stred', dole: 'dole' };

export type Phase = 'pred' | 'den' | 'pauza' | 'vecer' | 'po' | 'zavreno';
export interface Operation {
  phase: Phase;
  open: Record<string, boolean>;
  running: boolean;
  /** víme to z plánu, z dnešního hlášení, jen odhadujeme podle dneška, nebo nevíme vůbec */
  known: 'hlaseni' | 'plan' | 'odhad' | 'ne';
  hoursDay: { from: number; to: number } | null;
  hoursEvening: { from: number; to: number } | null;
}
export interface LevelView {
  temp: number | null; snowCm: number | null; wind: number | null; gust: number | null; dir: number | null;
  source: 'mereno' | 'predpoved' | null;
  /** čas měření, jinak zobrazený čas */
  at: number | null;
  place: string; elevation: number | null;
}
export interface View {
  t: number; live: boolean;
  scene: SceneState; levels: Record<LevelId, LevelView>; op: Operation;
  hour: { nahore: HourPoint | null; dole: HourPoint | null };
}

/** guess = areál plán dopředu nezveřejňuje, počítáme s tím, co jezdí dnes */
export type Plan = DayPlan & { guess?: boolean };
export function planFor(status: Status | null, date: string): Plan | null {
  if (!status) return null;
  const { plan, pistes, lifts, seasonEnd } = status.resort, known = plan.find(p => p.date === date); if (known) return known;
  if (plan.length > 1 || date <= dayKey(status.generatedAt) || (seasonEnd && date > seasonEnd)) return null;
  const day = [...pistes, ...lifts].filter(x => x.open).map(x => x.id);
  return day.some(isLift) ? { date, day, evening: litNow(status, date), guess: true } : null;
}
/** Areál dnes hlásí provoz, jen neříká, co přesně jede. */
export const runs = (s: Status | null, date: string): boolean => !!s?.resort.unknown?.running && date === dayKey(s.generatedAt);
/** bez plánu: večer svítí osvětlené sjezdovky a k nim určené vleky, které jedou přes den; když areál večery vypsal nebo některý vyloučil, řídíme se tím */
const litNow = (s: Status, date: string) => (s.resort.hoursEvening && (s.resort.eveningDays?.includes(date) ?? true) && !s.resort.eveningOff?.includes(date) ? [...s.resort.pistes, ...s.resort.lifts].filter(x => x.lit && (x.open || (x.open === null && runs(s, date) && isPiste(x.id))) && x.hours?.evening !== null).map(x => x.id) : []);
/** co jede na večerní lyžování; dnešek bez plánu odhadujeme stejně jako další dny */
export function eveningFor(status: Status | null, date: string): string[] {
  const plan = planFor(status, date); if (plan) return plan.evening;
  return status && !status.resort.plan.length && date === dayKey(status.generatedAt) ? litNow(status, date) : [];
}
const isPiste = (id: string) => id.startsWith('sjezdovka:');
const isLift = (id: string) => id.startsWith('vlek:');
/** Dětské hřiště KIDDO (svah i pás) zvlášť: samo o sobě neznamená, že se jezdí. Do vypisovaných počtů ale patří, areál na destne.cz ho počítá taky. */
export function split(r: Status['resort']) {
  const kid = new Set(r.pistes.filter(p => p.difficulty === 'detska').map(p => p.name));
  return { pistes: r.pistes.filter(p => p.difficulty !== 'detska'), lifts: r.lifts.filter(l => !kid.has(l.name)), kidPistes: r.pistes.filter(p => p.difficulty === 'detska'), kidLifts: r.lifts.filter(l => kid.has(l.name)) };
}
/** Sjezdovky jsou otevřené, ale o žádném vleku nevíme, jestli jede (areál je vypisuje jen větou). To není „nejezdí se“. */
export const liftsUnknown = (r: Status['resort']) => r.pistes.some(p => p.open) && r.lifts.some(l => l.open === null) && !r.lifts.some(l => l.open);
/** Areál stav nezveřejnil a sezona běží: nevíme, co jede, a nesmíme tvrdit, že se nejezdí. */
export const blind = (s: Status | null, date: string): boolean => !!s?.resort.unknown && (!s.resort.seasonEnd || date <= s.resort.seasonEnd);
export const allIds = (s: Status) => [...s.resort.pistes, ...s.resort.lifts].map(x => x.id);

export function operationAt(t: number, now: number, status: Status | null): Operation {
  const none: Operation = { phase: 'zavreno', open: {}, running: false, known: 'ne', hoursDay: null, hoursEvening: null };
  if (!status) return none;
  const date = dayKey(t), h = hourOf(t), today = date === dayKey(now);
  const plan = planFor(status, date), evening = eveningFor(status, date);
  const day = { from: parseHour(status.resort.hoursDay.from), to: parseHour(status.resort.hoursDay.to) };
  const night = (!today && status.resort.eveningUsual) || status.resort.hoursEvening, ev = night && { from: parseHour(night.from), to: parseHour(night.to) };
  const hasDay = plan ? plan.day.some(isLift) : blind(status, date) || today && (status.resort.lifts.some(l => l.open) || liftsUnknown(status.resort));
  const hasEv = !!ev && (evening.some(isLift) || (evening.length > 0 && runs(status, date)));   // vleky u areálu, který hlásí jen provoz jako celek, neznáme

  let phase: Phase;
  if (!hasDay && !hasEv) phase = 'zavreno';
  else if (hasDay && h < day.from) phase = 'pred';
  else if (hasDay && h < day.to) phase = 'den';
  else if (hasEv && h < ev!.from) phase = 'pauza';
  else if (hasEv && h < ev!.to) phase = 'vecer';
  else phase = 'po';

  const open: Record<string, boolean> = {};
  const list = phase === 'pred' || phase === 'den' ? plan?.day : phase === 'pauza' || phase === 'vecer' ? evening : [];
  for (const id of allIds(status)) open[id] = !!list?.includes(id);
  let known: Operation['known'] = plan ? (plan.guess ? 'odhad' : 'plan') : evening.length && (phase === 'pauza' || phase === 'vecer') ? 'odhad' : 'ne';
  // během denního provozu má dnešní hlášení areálu přednost před plánem (ráno a večer hlásí stav „teď“, ne plán)
  if (today && (phase === 'den' || (phase === 'pred' && !plan))) {
    for (const x of [...status.resort.pistes, ...status.resort.lifts]) if (x.open != null) { open[x.id] = x.open; known = 'hlaseni'; }
  }
  // o čem areál mlčí, to není „zavřeno“: bez plánu zůstane stav neznámý, večer jen u toho, co má osvětlení (Amálka v Harrachově)
  if ((!plan || plan.guess) && phase !== 'po' && phase !== 'zavreno') for (const x of [...status.resort.pistes, ...status.resort.lifts]) if (x.open == null && !list?.includes(x.id) && (x.lit || phase === 'pred' || phase === 'den')) delete open[x.id];
  // části střediska s vlastní provozní dobou (Severák otevírá později než Špičák)
  for (const x of [...status.resort.pistes, ...status.resort.lifts]) {
    const own = x.hours && (phase === 'den' ? x.hours.day : phase === 'vecer' ? x.hours.evening : null);
    if (own && (h < parseHour(own.from) || h >= parseHour(own.to))) open[x.id] = false;
  }
  if (today && status.serlich?.open != null) {
    const sh = status.serlich.hours;
    const on = status.serlich.open && (!sh || (h < parseHour(sh.to)));
    open['serlich:sjezdovka'] = on; open['serlich:vlek'] = on;
  }
  const running = (phase === 'den' || phase === 'vecer') && Object.entries(open).some(([k, v]) => v && isLift(k));
  return { phase, open, running, known, hoursDay: hasDay ? day : null, hoursEvening: hasEv ? ev : null };
}

/** hodinový bod, do kterého čas spadá */
export function hourPoint(f: Forecast | null, level: LevelId, t: number): HourPoint | null {
  const hs = f?.levels[level].hours;
  if (!hs?.length || t < hs[0].t || t >= hs[hs.length - 1].t + HOUR) return null;
  let lo = 0, hi = hs.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (hs[m].t <= t) lo = m; else hi = m - 1; }
  return hs[lo];
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** plynulé hodnoty mezi hodinami; srážky zůstávají po hodinách */
export function smooth(f: Forecast | null, level: LevelId, t: number): HourPoint | null {
  const a = hourPoint(f, level, t); if (!a) return null;
  const b = hourPoint(f, level, a.t + HOUR); if (!b) return a;
  const k = (t - a.t) / HOUR;
  const turn = ((b.dir - a.dir + 540) % 360) - 180;
  return { ...a, temp: mix(a.temp, b.temp, k), wind: mix(a.wind, b.wind, k), gust: mix(a.gust, b.gust, k), dir: (a.dir + turn * k + 360) % 360,
    humidity: mix(a.humidity, b.humidity, k), cloud: mix(a.cloud, b.cloud, k), cloudLow: mix(a.cloudLow, b.cloudLow, k),
    visibility: a.visibility != null && b.visibility != null ? mix(a.visibility, b.visibility, k) : a.visibility };
}

function measured(status: Status | null, level: LevelId, t: number, now: number) {
  const s = status?.stations.find(x => x.id === STATION[level]);
  if (!s) return null;
  // „teď“ i chvíle krátce zpět: poslední měření, dokud není starší než tři hodiny
  if (s.at != null && t >= s.at && t <= now + 5 * 60_000 && t - s.at < FRESH) return { s, at: s.at, temp: s.temp, snow: s.snowCm, wind: s.windKmh, gust: s.gustKmh, dir: s.windDir };
  if (t > now) return null;
  let best: { t: number; temp: number | null; snowCm: number | null } | null = null;
  for (const p of s.history) if (Math.abs(p.t - t) <= HOUR && (!best || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p;
  return best && best.temp != null ? { s, at: best.t, temp: best.temp, snow: best.snowCm, wind: null, gust: null, dir: null } : null;
}

/** hranice sněžení v m n. m. ze tří výšek; bez srážek ji odhadne z teploty (asi +1 °C) */
export function snowLine(pts: { elevation: number; kind: HourPoint['kind']; temp: number }[]): number {
  const p = [...pts].sort((a, b) => a.elevation - b.elevation);
  if (!p.length) return -Infinity;
  if (p.some(x => x.kind)) {
    const wet = p.map(x => ({ ...x, kind: x.kind ?? (x.temp > 1.5 ? 'dest' : x.temp > 0.3 ? 'smisene' : 'snih') }));
    if (wet.every(x => x.kind === 'snih')) return -Infinity;
    if (wet.every(x => x.kind === 'dest')) return Infinity;
    const mid = wet.find(x => x.kind === 'smisene'); if (mid) return mid.elevation;
    for (let i = 1; i < wet.length; i++) if (wet[i - 1].kind === 'dest' && wet[i].kind === 'snih') return (wet[i - 1].elevation + wet[i].elevation) / 2;
    return wet[0].kind === 'snih' ? -Infinity : Infinity;
  }
  if (p.every(x => x.temp <= 1)) return -Infinity;
  if (p.every(x => x.temp > 1)) return Infinity;
  for (let i = 1; i < p.length; i++) if (p[i - 1].temp > 1 && p[i].temp <= 1) return mix(p[i - 1].elevation, p[i].elevation, (p[i - 1].temp - 1) / (p[i - 1].temp - p[i].temp));
  return -Infinity;
}

const ramp = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export interface Fog { base: number; density: number; from: 'kamery' | 'model'; /** kamery vidí mlhu nahoře a pod ní čisto */ clearBelow: boolean }
/** Kde začíná mlha. Teď ji určují kamery, na jindy model z viditelnosti a nízké oblačnosti. */
export function fogAt(t: number, now: number, status: Status | null, f: Forecast | null): Fog {
  const h = smooth(f, 'nahore', t) ?? smooth(f, 'dole', t), vis = h?.visibility ?? 25_000, top = f?.levels.vrchol.elevation ?? 1105;
  const model: Fog = { base: top - 140 - 190 * (1 - ramp(700, 7000, vis)), density: ramp(50, 95, h?.cloudLow ?? 0) * (1 - ramp(2200, 16_000, vis)) * (0.86 + 0.08 * (1 - ramp(600, 2500, vis))), from: 'model', clearBelow: false };
  // model vidí jen „někde nad terénem je mlha“: bez kamer ji kreslíme nahoře a údolí necháme čitelné
  const lo = f?.levels.dole.elevation, hi = f?.levels.nahore.elevation; if (lo != null && hi != null) model.base = Math.max(model.base, lo + (hi - lo) * 0.35);
  const cam = status?.fog; if (!cam || Math.abs(t - now) > 10 * 60_000 || now - cam.at > 30 * 60_000) return model;
  const clear = cam.seen.filter(x => !x.foggy).at(-1)?.elevation ?? null, foggy = cam.seen.find(x => x.foggy && (clear == null || x.elevation > clear))?.elevation;
  // přechod v kreslení má asi 190 výškových metrů: u první kamery v mlze už má být hustá, u poslední čisté skoro žádná
  if (foggy != null) return { base: clear == null ? foggy - 220 : Math.max(foggy - 77, clear + 10), density: 0.95, from: 'kamery', clearBelow: clear != null };
  if (clear == null) return model;
  return { ...model, base: Math.max(model.base, clear + 130) };
}
/** věta o mlze pro právě teď, null = není o čem mluvit */
export function fogNow(now: number, status: Status | null, f: Forecast | null): string | null {
  const x = fogAt(now, now, status, f);
  if (x.from === 'kamery') return x.clearBelow ? 'Podle kamer je nahoře hustá mlha, dole je vidět dobře.' : 'Podle kamer je na celém kopci hustá mlha.';
  return x.density > 0.75 && (hourPoint(f, 'nahore', now)?.visibility ?? Infinity) < 1000 ? 'Nahoře je teď nejspíš mlha.' : null;
}

/** nový sníh podle modelu za okno (from, to] */
export const snowSum = (f: Forecast | null, level: LevelId, from: number, to: number) =>
  (f?.levels[level].hours ?? []).reduce((s, h) => (h.t >= from && h.t < to ? s + h.snowCm : s), 0);

/** usual = běžná zimní pokrývka střediska, když stanice mlčí */
export function stateAt(t: number, now: number, status: Status | null, forecast: Forecast | null, usual: SceneState['snowDepth'] = []): View {
  const live = Math.abs(t - now) < 10 * 60_000;
  const op = operationAt(t, now, status);
  const levels = {} as Record<LevelId, LevelView>;
  const sm = {} as Record<LevelId, HourPoint | null>;
  for (const id of LEVELS) {
    const h = (sm[id] = smooth(forecast, id, t)), m = measured(status, id, t, now), st = status?.stations.find(x => x.id === STATION[id]);
    levels[id] = m
      ? { temp: m.temp ?? h?.temp ?? null, snowCm: m.snow, wind: m.wind ?? h?.wind ?? null, gust: m.gust ?? h?.gust ?? null, dir: m.dir ?? h?.dir ?? null,
          source: m.temp != null ? 'mereno' : h ? 'predpoved' : null, at: m.temp != null ? m.at : t, place: m.s.name, elevation: m.s.elevation }
      : { temp: h?.temp ?? null, snowCm: null, wind: h?.wind ?? null, gust: h?.gust ?? null, dir: h?.dir ?? null,
          source: h ? 'predpoved' : null, at: h ? t : null, place: st?.name ?? '', elevation: forecast?.levels[id].elevation ?? st?.elevation ?? null };
  }
  const hN = hourPoint(forecast, 'nahore', t), hD = hourPoint(forecast, 'dole', t);
  const a = sm.nahore ?? sm.dole;
  const depth = (status?.stations ?? []).flatMap(s => {
    const past = t < now - FRESH ? s.history.filter(p => p.snowCm != null && p.t <= t).at(-1)?.snowCm : null;
    const cm = past ?? s.snowCm;
    return cm == null ? [] : [{ elevation: s.elevation, cm }];
  }).sort((x, y) => x.elevation - y.elevation);
  const change = status?.stations.find(s => s.id === 'stred')?.snowChange24h;
  return {
    t, live, op, levels, hour: { nahore: hN, dole: hD },
    scene: {
      time: t,
      precip: hN && hD ? (hN.precip + hD.precip) / 2 : hN?.precip ?? 0,
      snowLine: snowLine(LEVELS.flatMap(id => { const h = hourPoint(forecast, id, t); return h ? [{ elevation: forecast!.levels[id].elevation, kind: h.kind, temp: levels[id].source === 'mereno' ? levels[id].temp! : h.temp }] : []; })),
      windKmh: a?.wind ?? levels.dole.wind ?? 0, gustKmh: a?.gust ?? levels.dole.gust ?? 0, windDir: a?.dir ?? levels.dole.dir ?? 270,
      cloud: (a?.cloud ?? 50) / 100, cloudLow: (a?.cloudLow ?? 0) / 100, visibility: a?.visibility ?? null,
      fog: fogAt(t, now, status, forecast),
      // stanice mlčí: v zimě kreslíme běžnou pokrývku, zelená louka by tvrdila, že sníh není (v číslech je „bez dat“)
      snowDepth: depth.length || ![12, 1, 2, 3].includes(+dayKey(t).slice(5, 7)) ? depth : usual,
      freshSnowCm: live && change != null ? Math.max(0, change) : snowSum(forecast, 'nahore', t - 24 * HOUR, t),
      open: op.open, running: op.running, evening: op.phase === 'vecer',
    },
  };
}

/** den, který má smysl ukázat jako první: po zavření už zítřek */
export function nextSkiDay(status: Status | null, now: number): string | null {
  const today = dayKey(now);
  for (let i = 1; i <= 7; i++) { const d = addDays(today, i); if (planFor(status, d)?.day.some(isPiste)) return d; }
  return null;
}
export const dayStart = (date: string) => pragueTime(date, 0);
