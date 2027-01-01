/** Jediný stav stránky. Data se obnovují sama, všechno ostatní se z něj jen vykresluje. */
import type { CameraInfo, Forecast, Groomer, Layer, Network, Nordic, Status, TourLine, TrackFile } from '../shared/types.ts';
import { HOUR, addDays, dayKey, pragueTime } from '../logic/format.ts';
import { stateAt, type View } from '../logic/state.ts';
import { staticTrails, tourTrails } from '../logic/trasy.ts';
import { bestDays, type Best } from '../logic/nejlepsi.ts';
import { NO_FORECAST, dayVerdict, type Verdict } from '../logic/verdict.ts';
import { dataUrl } from '../data-url.ts';
import { byPath } from '../strediska/index.ts';
import { narrow } from './dom.ts';

export const STUB = new URLSearchParams(location.search).has('stub');
/** středisko téhle stránky, určuje ho adresa */
export const R = byPath(location.pathname);
/** adresa našeho /api; Deštné je výchozí a parametr nepotřebuje */
export const api = (path: string) => `/api/${path}${R.slug === 'destne' ? '' : `${path.includes('?') ? '&' : '?'}misto=${R.slug}`}`;
export type Topic = 'data' | 'time' | 'select' | 'panel' | 'play' | 'layer' | 'nordic' | 'fold';
export type { Layer };
export type PanelId = 'jizda' | 'bezky' | 'skialp' | 'kamery';
/** co tohle středisko umí ukázat */
export const LAYERS: Layer[] = [...(R.trailsOnly ? [] : ['sjezdovky' as const]), ...(R.nordic ? ['bezky' as const] : []), ...(R.tours ? ['skialp' as const] : [])];
/** úprava stop se dá sledovat živě; jinde jsou jen trasy na mapě */
const liveTrails = !!R.nordic && !R.nordic.report;
/** polohu roleb neznáme, ale provozovatel píše zprávy o úpravě a umíme je číst */
export const readsReport = !!R.nordic?.report?.live;
/* předpověď: na telefonu je po otevření stránky vždycky zavřená, na počítači platí poslední volba */
const FOLD = 'predpoved-skryta', folded = () => { try { return narrow.matches || localStorage.getItem(FOLD) === '1'; } catch { return narrow.matches; } };
export const S = {
  status: null as Status | null, forecast: null as Forecast | null, cameras: [] as CameraInfo[], net: null as Network | null, nordic: null as Nordic | null, word: null as Nordic | null, tours: null as TourLine[] | null,
  errors: { stav: null as string | null, predpoved: null as string | null, bezky: null as string | null, uprava: null as string | null },
  t: Date.now(), live: true, playing: false, selected: null as string | null, panel: null as PanelId | null, layer: LAYERS[0], fold: folded(),
};
const subs: { on: Topic[]; f: () => void }[] = [];
export const on = (topics: Topic[], f: () => void) => { subs.push({ on: topics, f }); };
export const emit = (...topics: Topic[]) => { for (const s of subs) if (s.on.some(t => topics.includes(t))) s.f(); };

export const now = () => Date.now();
export const day = () => dayKey(S.t);
let vc: { k: string; v: View } | null = null, version = 0;
export function view(): View {
  const k = `${S.t}|${version}|${Math.floor(now() / 60000)}`;
  if (vc?.k !== k) vc = { k, v: stateAt(S.t, now(), S.status, S.forecast, R.usualSnow) };
  return vc.v;
}
export const waiting = () => !S.forecast && !S.errors.predpoved;
const verdicts = new Map<string, Verdict>();
export function verdict(date: string): Verdict {
  const k = `${date}|${version}|${Math.floor(now() / 60000)}`;
  let v = verdicts.get(k);
  if (!v) { if (verdicts.size > 60) verdicts.clear(); verdicts.set(k, (v = dayVerdict(date, now(), S.status, S.forecast)));
    // předpověď chodí později než provoz: dokud se stahuje, nejde o výpadek
    if (waiting()) v.reasons = v.reasons.map(r => (r === NO_FORECAST ? 'Předpověď počasí se načítá.' : r)); }
  return v;
}
let bc: { k: string; v: Best | null } | null = null;
export function best(): Best | null {
  const k = `${version}|${Math.floor(now() / 60000)}`;
  if (bc?.k !== k) bc = { k, v: bestDays(days(), now(), S.status, S.forecast) };
  return bc.v;
}
/** dny, které se dají ukázat: dnešek a vše, na co je předpověď (bez ní aspoň plán na týden) */
export function days(): string[] {
  const today = dayKey(now());
  const hs = S.forecast?.levels.nahore.hours;
  const src = hs?.length ? S.forecast!.days.map(d => d.date).filter(d => pragueTime(d, 12) <= hs[hs.length - 1].t) : S.status?.resort.plan.map(p => p.date).slice(0, 7) ?? [];
  const out = src.filter(d => d >= today).slice(0, 8);
  return out.length ? out : [today];
}
export const range = () => { const d = days(); return [pragueTime(d[0], 0), pragueTime(addDays(d[d.length - 1], 1), 0) - 15 * 60000] as const; };
export function setTime(t: number) {
  const [a, b] = range();
  S.t = Math.max(a, Math.min(b, t)); S.live = false; emit('time');
}
/** skok na jiný den; drží hodinu, kterou si člověk zvolil, jinak ukáže dopoledne */
export function goDay(d: string) { if (d === dayKey(now())) return goLive(); const hh = Math.floor((S.t - pragueTime(day(), 0)) / HOUR); setTime(pragueTime(d, !S.live && hh >= 8 && hh <= 16 ? hh : 10)); }
export function goLive() { S.live = true; S.t = now(); if (S.playing) { S.playing = false; emit('play'); } emit('time'); }
export function setPlaying(p: boolean) {
  if (p && S.t >= range()[1] - HOUR) S.t = range()[0];
  S.playing = p; if (p) S.live = false; emit('play', 'time');
}
export const select = (id: string | null) => { if (S.selected !== id) { S.selected = id; emit('select'); } };
export function setFold(x: boolean) {
  if (S.fold === x) return; S.fold = x;
  if (!narrow.matches) try { localStorage.setItem(FOLD, x ? '1' : '0'); } catch { /* soukromé okno */ }
  emit('fold');
}
narrow.addEventListener('change', () => { S.fold = folded(); emit('fold'); });
export function setPanel(p: PanelId | null) {
  if (S.panel === p) return; if (p && narrow.matches) setFold(true);
  S.panel = p; emit('panel');
  // obsah panelu a mapa mluví o tomtéž
  if (p === 'bezky' || p === 'skialp') setLayer(p, false); else if (p === 'jizda') setLayer('sjezdovky', false);
}
export function setLayer(l: Layer, openPanel = true) {
  if (S.layer === l || !LAYERS.includes(l)) return;
  S.layer = l; S.selected = null; emit('layer', 'select');
  if (l === 'bezky' && (liveTrails || readsReport)) void refresh();
  if (!liveTrails || l !== 'bezky') void loadTrails();
  if (openPanel) setPanel(l !== 'sjezdovky' ? l : S.panel === 'bezky' || S.panel === 'skialp' ? 'jizda' : S.panel);
}

async function get<T>(url: string, cache: RequestCache = 'no-store'): Promise<T> {
  const r = await fetch(url, { cache, signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (url.startsWith('/api/') && !url.startsWith('/api/rolby')) { const copy = r.clone(); void shelf()?.then(c => c.put(url, copy)).catch(() => {}); }
  return r.json() as Promise<T>;
}
/* poslední odpovědi zůstávají v prohlížeči, ať je na sjezdovce bez signálu vidět aspoň poslední známý stav (zbytek dělá public/sw.js) */
const SHELF = 'data-1', KEEP = 48 * HOUR, PATIENCE = 3000, shelf = () => ('caches' in window ? caches.open(SHELF) : null);
async function kept<T>(url: string): Promise<T | null> {
  try { const r = await (await shelf())?.match(url, { ignoreVary: true }), x = r ? ((await r.json()) as T & { generatedAt?: number }) : null; return x && now() - (x.generatedAt ?? now()) < KEEP ? x : null; } catch { return null; }
}
const data = <T>(file: string) => get<T>(dataUrl(R.slug, file), 'default');
const last = { stav: 0, predpoved: 0, bezky: 0, uprava: 0, rolby: 0 };
const MIN = 60_000;
/** stáhne, co už je staré; po chybě zkusí znovu za minutu */
function poll<T>(key: 'stav' | 'predpoved' | 'bezky' | 'uprava', every: number, force: boolean, take: (x: T) => void, topic: Topic): Promise<void> | null {
  const n = now(); if (!force && n - last[key] < every) return null;
  last[key] = n;
  const url = api(key === 'uprava' ? 'bezky' : key), FIELD = { stav: 'status', predpoved: 'forecast', bezky: 'nordic', uprava: 'word' } as const; let done = false;
  // bez odpovědi (slabý signál i chyba) ukážeme aspoň to, co máme uložené; čerstvá data to pak přepíšou
  const old = async (why: string) => { if (S[FIELD[key]]) return; const x = await kept<T>(url); if (!x || done || S[FIELD[key]]) return; take(x); S.errors[key] ??= why; version++; emit(topic); };
  const slow = setTimeout(() => void old('server zatím neodpověděl'), PATIENCE);
  return get<T>(url).then(x => { done = true; take(x); S.errors[key] = null; }, async e => { S.errors[key] = String(e); last[key] = n - every + MIN; await old(String(e)); }).then(() => { clearTimeout(slow); version++; emit(topic); });
}
export async function refresh(force = false) {
  if (STUB) {
    const f = await import('./fixture.ts'), n = now();
    S.status = f.fixtureStatus(n); S.forecast = f.fixtureForecast(n); S.cameras = f.fixtureCameras; S.nordic = f.fixtureNordic(n); version++; emit('data', 'nordic'); return;
  }
  await Promise.all([
    poll<Status>('stav', 5 * MIN, force, s => (S.status = s), 'data'), poll<Forecast>('predpoved', 15 * MIN, force, f => (S.forecast = f), 'data'),
    liveTrails && (S.layer === 'bezky' || !S.nordic) ? poll<Nordic>('bezky', 2 * MIN, force, x => (S.nordic = x), 'nordic') : null,
    readsReport && (S.layer === 'bezky' || !S.word) ? poll<Nordic>('uprava', 10 * MIN, force, x => (S.word = x), 'nordic') : null,
    S.cameras.length ? null : get<CameraInfo[]>(api('kamery')).catch(() => kept<CameraInfo[]>(api('kamery'))).then(c => { if (c) { S.cameras = c; version++; emit('data'); } }),
  ]);
}
async function pollGroomers() {
  if (STUB || document.hidden || S.layer !== 'bezky' || !S.nordic || !liveTrails) return;
  const g = await get<Groomer[] | { error: string }>(api('rolby')).catch(() => null);
  if (Array.isArray(g) && S.nordic) { S.nordic = { ...S.nordic, groomers: g }; emit('nordic'); }
}
/** trasy, které se nemění: stáhnou se jednou, až je někdo chce vidět */
export async function loadTrails() {
  try {
    if (S.layer === 'bezky' && !liveTrails && !S.nordic) S.nordic = staticTrails(await data<TrackFile>('bezky.json'));
    else if (S.layer === 'skialp' && !S.tours) S.tours = (await data<{ tours: TourLine[] }>('skialp.json')).tours;
    else return;
    S.errors.bezky = null;
  } catch (e) { S.errors.bezky = String(e); }
  version++; emit('nordic');
}
/** čáry pro scénu podle zapnuté vrstvy */
export const trails = (): Nordic | null => (S.layer === 'skialp' ? S.tours && tourTrails(S.tours, S.selected) : S.nordic);
export async function loadNetwork() {
  if (STUB) { S.net = (await import('./fixture.ts')).fixtureNetwork; return; }
  S.net = await data<Network>('sit.json').catch(() => null);
}
export function startClock() {
  setInterval(() => { if (document.hidden) return; if (S.live) { S.t = now(); emit('time'); } void refresh(); }, 20_000);
  setInterval(() => void pollGroomers(), 15_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.live) S.t = now(); emit('time'); void refresh(); } });
}

/* odkaz: jen to, co se liší od „teď“ */
export function readUrl() {
  const q = new URLSearchParams(location.search), d = q.get('den'), hh = q.get('h'), okDay = !!d && /^\d{4}-\d\d-\d\d$/.test(d);
  const l = LAYERS.find(x => x === q.get('vrstva')); if (l) S.layer = l;
  if (okDay || hh) {
    const x = hh == null ? 10 : Number(hh.replace(',', '.'));
    const t = pragueTime(okDay ? d! : dayKey(now()), Number.isFinite(x) ? Math.max(0, Math.min(23.75, x)) : 10);
    if (t >= pragueTime(dayKey(now()), 0) && t < now() + 15 * 24 * HOUR) { S.t = t; S.live = false; }
  }
  return q.get('kamera');
}
export function linkFor(camera: string | null, base = (import.meta.env.VITE_SITE_URL as string | undefined) || location.origin): string {
  const q: string[] = [];
  if (S.layer !== LAYERS[0]) q.push(`vrstva=${S.layer}`);
  if (!S.live) {
    const d = day(); if (d !== dayKey(now())) q.push(`den=${d}`);
    q.push(`h=${+((S.t - pragueTime(d, 0)) / HOUR).toFixed(2)}`);
  }
  if (camera) q.push(`kamera=${encodeURIComponent(camera)}`);
  if (STUB) q.push('stub');
  return `${base}${R.path}${q.length ? `?${q.join('&')}` : ''}`;
}
