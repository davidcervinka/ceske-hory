/** Náhradní scéna pro `?stub`: plátno s oblohou a kopcem, stejné rozhraní jako skutečná. */
import type { SceneApi, SceneState, ViewId, XZ } from '../shared/types.ts';
import { hourOf } from '../logic/format.ts';
export function createStubScene(canvas: HTMLCanvasElement): SceneApi {
  let s: SceneState | null = null, pad = { top: 0, right: 0, bottom: 0, left: 0 }, tone: 'light' | 'dark' = 'light', toneCb = (_: 'light' | 'dark') => {}, frames: (() => void)[] = [], cam = 0, raf = 0;
  const paint = (c: HTMLCanvasElement, w: number, hh: number) => {
    const g = c.getContext('2d')!; const t = s ? hourOf(s.time) : 12, n = t < 6 || t > 18, d = !n && (t < 8.5 || t > 15.5);
    const sky = g.createLinearGradient(0, 0, 0, hh); (n ? ['#101b38', '#3c5583'] : d ? ['#4a5d8c', '#f0c3a4'] : ['#6fa6da', '#e6f1f9']).forEach((x, i) => sky.addColorStop(i, x));
    g.fillStyle = sky; g.fillRect(0, 0, w, hh);
    for (let k = 0; k < 3; k++) { g.fillStyle = (n ? ['#23345c', '#2d4170', '#3a5084'] : ['#b9cbe0', '#d3e0ee', '#f3f7fb'])[k]; g.beginPath(); g.moveTo(0, hh); for (let x = 0; x <= w; x += 8) g.lineTo(x, hh * (0.36 + k * 0.12) + Math.sin(x / 210 + k * 2 + cam) * hh * 0.07 + Math.sin(x / 71 + k) * hh * 0.012); g.lineTo(w, hh); g.fill(); }
  };
  const loop = () => { raf = requestAnimationFrame(loop); const r = devicePixelRatio, w = innerWidth, hh = innerHeight; if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(hh * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(hh * r); } canvas.getContext('2d')!.setTransform(r, 0, 0, r, 0, 0); paint(canvas, w, hh); frames.forEach(f => f()); };
  const VIEWS: Record<ViewId, number> = { areal: 0, celek: 1, vrchol: 2, udoli: 3, hreben: 4, trasy: 4 };
  return {
    ready: new Promise(r => setTimeout(r, 500)).then(() => loop()), onProgress: cb => { cb(0.4); setTimeout(() => cb(1), 400); },
    setState(x) { s = x; const t = hourOf(x.time), v = t < 8.5 || t > 15.5 ? 'dark' : 'light'; if (v !== tone) { tone = v; toneCb(v); } },
    setView(v) { cam = VIEWS[v]; }, drive() {}, focus() {}, highlight() {}, setPadding(p) { pad = p; }, setNordic() {}, setLayer() {},
    project: ([x, z]: XZ, lift = 0) => { const w = innerWidth - pad.right, X = w * 0.6 + (x * w) / (cam === 0 ? 3600 : 6500), Y = innerHeight * 0.52 + (z - 900) * (cam === 0 ? 0.16 : 0.06) - lift * 0.3; return { x: X, y: Y, visible: X > 0 && X < innerWidth && Y > 0 && Y < innerHeight - pad.bottom, distance: 1000 + z }; },
    onFrame(cb) { frames.push(cb); return () => { frames = frames.filter(f => f !== cb); }; }, onPick() {}, tone: () => tone, onTone(cb) { toneCb = cb; }, getCamera: () => `s${cam}`, setCamera(c) { cam = +c.slice(1) || 0; },
    async capture(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; paint(c, w, hh); return c; }, dispose() { cancelAnimationFrame(raf); },
  };
}
