import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Projected, ViewId, XZ } from '../shared/types.ts';
import { clamp, damp } from './common.ts';
import type { Ground } from './data.ts';
import { BASE_Y } from './terrain.ts';
import type { Shot } from '../strediska/typy.ts';
export type { Shot } from '../strediska/typy.ts';

const RAD = Math.PI / 180, LOW = 6, HIGH = 78;   // náklon ve stupních: nikdy pod desku, nikdy přes hlavu
/* Dotyk: tah přes celou šířku displeje = TURN stupňů, dojezd po puštění přidá nejvýš FLICK · GLIDE */
const TURN = 100, FLICK = 130, GLIDE = .16, SLOP = 8;

export class Rig {
  readonly camera = new THREE.PerspectiveCamera(32, 1, 24, 26000); readonly controls: OrbitControls;
  private g: Ground; private w = 1; private h = 1;
  private pad = { top: 0, right: 0, bottom: 0, left: 0 }; private padT = { ...this.pad };
  private fly: { from: Shot; to: Shot; t: number; dur: number; hop: number } | null = null;
  private push = { x: 0, y: 0, zoom: 0 }; private vel = { x: 0, y: 0, zoom: 0 };
  private v = new THREE.Vector3(); private q = new THREE.Vector3();
  private views: Record<string, Shot>;
  private fingers = new Map<number, { x: number; y: number; x0: number; y0: number }>(); private grip: { x: number; y: number; r: number } | null = null; private live = false; private last = 0; private off = new AbortController();
  private slide = { az: 0, pitch: 0, x: 0, z: 0 };
  /** poslední dotyk už byl tah nebo víc prstů, takže to není klepnutí */
  dragged = false;
  /** kolikrát je deska větší než 8 km; o tolik dál smí kamera */
  readonly k: number;
  constructor(el: HTMLElement, g: Ground, views: Record<string, Shot>) {
    this.g = g; this.views = views; this.k = Math.max(1, g.size / 8000); this.camera.far *= this.k; this.bindTouch(el);
    // OrbitControls dostane jen myš a pero; tenhle posluchač musí být zapsaný dřív než jeho vlastní
    el.addEventListener('pointerdown', e => { c.enabled = e.pointerType !== 'touch'; }, { capture: true, signal: this.off.signal });
    const c = this.controls = new OrbitControls(this.camera, el); el.addEventListener('pointerdown', () => { c.enabled = true; }, { signal: this.off.signal });
    c.enableDamping = true; c.dampingFactor = .07; c.rotateSpeed = .55; c.zoomSpeed = .8; c.panSpeed = .9; c.screenSpacePanning = false; c.zoomToCursor = true;
    c.minDistance = 240; c.maxDistance = 21000 * this.k; c.minPolarAngle = (90 - HIGH) * RAD; c.maxPolarAngle = (90 - LOW) * RAD;
    c.addEventListener('start', () => { this.fly = null; this.halt(); });
  }
  /* ---------- dotyk ----------
     Vlastní, protože OrbitControls si po jediném ztraceném pointerup nechá v seznamu prst, který tam není, a od té chvíle na dotyk nereaguje;
     hýbe jím i cizí prst na tlačítku a tlumení počítá na snímky, takže na pomalém telefonu mapa za prstem zaostává.
     Jeden prst otáčí a naklání, dva a víc posouvají a přibližují. Prst z cedulky sem posílá labels.ts. */
  private bindTouch(el: HTMLElement): void {
    const o = { signal: this.off.signal, passive: true }, hold = () => { for (const id of this.fingers.keys()) try { el.setPointerCapture(id); } catch { /* prst už je pryč */ } };
    const drop = () => { this.fingers.clear(); this.regrip(); this.halt(); };
    el.style.touchAction = 'none'; for (const k of ['-webkit-user-select', 'user-select', '-webkit-touch-callout']) el.style.setProperty(k, 'none');
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return; if (e.isPrimary) drop();   // první prst na displeji: co tu zbylo, se už nikdy nezvedne
      this.follow(e.timeStamp); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: 0, y0: 0 }); this.halt(); this.regrip(); this.dragged = this.fingers.size > 1; if (this.dragged) hold();
    }, o);
    document.addEventListener('pointermove', e => {
      const f = this.fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY;
      // tah začíná až po pár pixelech, do té doby to může být klepnutí; kamerou hýbe follow() jednou za snímek, to už mají novou polohu všechny prsty
      const n = this.fingers.size; if (this.live || Math.hypot(f.x - f.x0, f.y - f.y0) < (n > 1 ? SLOP / 2 : SLOP)) return; this.live = this.dragged = true; this.fly = null; this.last = e.timeStamp; this.grip = n > 1 ? null : this.grasp(); hold();
    }, o);
    const up = (e: PointerEvent) => { if (!this.fingers.has(e.pointerId)) return; this.follow(e.timeStamp); this.fingers.delete(e.pointerId); this.regrip(); if (this.fingers.size) return; if (e.type === 'pointercancel' || matchMedia('(prefers-reduced-motion: reduce)').matches) this.halt(); else this.fade(e.timeStamp); };
    document.addEventListener('pointerup', up, o); document.addEventListener('pointercancel', up, o);
    document.addEventListener('touchend', e => { if (!e.touches.length && this.fingers.size) drop(); }, o); document.addEventListener('visibilitychange', drop, o); addEventListener('blur', drop, o);
    // iOS: druhý prst mimo mapu by jinak roztáhl stránku; a stránku zvětšenou v panelu musí jít na mapě dvěma prsty zase zmenšit
    const vv = window.visualViewport, zoomed = () => !!vv && vv.scale > 1.02; document.addEventListener('gesturestart', e => { if (this.fingers.size && !zoomed()) e.preventDefault(); }, { signal: this.off.signal, passive: false });
    vv?.addEventListener('resize', () => { el.style.touchAction = zoomed() ? 'pinch-zoom' : 'none'; }, o);
  }
  private halt(): void { this.slide = { az: 0, pitch: 0, x: 0, z: 0 }; }
  /** střed prstů a jejich průměrná vzdálenost od něj */
  private grasp(): { x: number; y: number; r: number } { const F = [...this.fingers.values()], n = F.length || 1; let x = 0, y = 0, r = 0; for (const f of F) { x += f.x / n; y += f.y / n; } for (const f of F) r += Math.hypot(f.x - x, f.y - y) / n; return { x, y, r: Math.max(r, 12) }; }
  /** po každé změně počtu prstů začínáme od jejich nové polohy, takže nic neposkočí */
  private regrip(): void { for (const f of this.fingers.values()) { f.x0 = f.x; f.y0 = f.y; } this.grip = null; this.live = false; }
  private fade(t: number): void { const k = Math.exp(-Math.max(t - this.last, 0) / 50), V = this.slide; this.last = t; V.az *= k; V.pitch *= k; V.x *= k; V.z *= k; }
  private follow(t: number): void {
    if (!this.live) return; const a = this.grip, b = this.grip = this.grasp(); if (!a || (a.x === b.x && a.y === b.y && a.r === b.r)) return;
    const dx = b.x - a.x, dy = b.y - a.y, V = this.slide, T = .05; this.fade(t);
    if (this.fingers.size < 2) { const az = dx * TURN / this.w, pitch = dy * TURN / Math.min(this.w, this.h); this.nudge(az, pitch, 0, 0); V.az = clamp(V.az + az / T, -FLICK, FLICK); V.pitch = clamp(V.pitch + pitch / T, -FLICK, FLICK); return; }
    // zem pod prsty jde s nimi; u obzoru by metry na pixel rostly nade všechny meze, proto spodní mez sklonu
    const s = this.shot(), A = s.az * RAD, P = s.pitch * RAD, ca = Math.cos(A), sa = Math.sin(A), px = 2 * Math.tan(this.camera.fov * RAD / 2) / this.h, m = px * s.dist, r = dx * m, f = dy * m / Math.max(Math.sin(P), .3), x = ca * r - sa * f, z = sa * r + ca * f;
    const k = clamp(s.dist * a.r / b.r, this.controls.minDistance, this.controls.maxDistance) / s.dist, u = (b.x - this.w / 2 - (this.pad.left - this.pad.right) / 2) * px, v = (b.y - this.h / 2 - (this.pad.top - this.pad.bottom) / 2) * px;
    // místo na zemi mezi prsty, měřeno od cíle: k němu přibližujeme
    const q = s.dist * Math.sin(P) / Math.max(Math.sin(P) + v * Math.cos(P), Math.sin(P) * .4), R = q * u, F = q * (Math.cos(P) - v * Math.sin(P)) - s.dist * Math.cos(P);
    this.nudge(0, 0, x + (-ca * R - sa * F) * (1 - k), z + (-sa * R + ca * F) * (1 - k), k);
    const cap = s.dist * 1.4; V.x = clamp(V.x + x / T, -cap, cap); V.z = clamp(V.z + z / T, -cap, cap); V.az = V.pitch = 0;
  }
  /** pootočí kameru kolem cíle o stupně, posune ji i s cílem o metry a znásobí odstup */
  private nudge(az: number, pitch: number, x: number, z: number, k = 1): void {
    const t = this.controls.target, o = this.v.subVectors(this.camera.position, t), d = o.length() * k, A = Math.atan2(o.x, -o.z) + az * RAD, P = clamp(Math.asin(clamp(o.y * k / d, -1, 1)) + pitch * RAD, LOW * RAD, HIGH * RAD);
    // čím dál jsme, tím blíž středu desky se posun zastaví, jinak by hora utekla z displeje; kdo už je za mezí, neposkočí
    const L = this.g.half * clamp(1.1 - .19 * d / this.g.half, .3, .95), lim = (v: number, to: number) => clamp(to, Math.min(-L, v), Math.max(L, v)); t.x = lim(t.x, t.x + x); t.z = lim(t.z, t.z + z); this.camera.position.set(t.x + Math.sin(A) * Math.cos(P) * d, t.y + Math.sin(P) * d, t.z - Math.cos(A) * Math.cos(P) * d); this.camera.lookAt(t);
  }
  /** dojezd po puštění prstu */
  private coast(dt: number): void {
    const V = this.slide; if (this.fingers.size || !(V.az || V.pitch || V.x || V.z)) return; this.nudge(V.az * dt, V.pitch * dt, V.x * dt, V.z * dt);
    const k = Math.exp(-dt / GLIDE); V.az *= k; V.pitch *= k; V.x *= k; V.z *= k; if (Math.abs(V.az) + Math.abs(V.pitch) < .5 && Math.abs(V.x) + Math.abs(V.z) < this.distance * .004) this.halt();
  }
  dispose(): void { this.off.abort(); this.controls.dispose(); }
  /** užší displej: odstoupíme, aby se záběr vešel na šířku */
  private fit(d: number): number { const a = this.w / this.h; return d * (a < 1.25 ? Math.pow(1.25 / a, .62) : 1); }
  resize(w: number, h: number): void { this.w = Math.max(w, 1); this.h = Math.max(h, 1); this.camera.aspect = this.w / this.h; this.camera.fov = this.w / this.h < .8 ? 40 : 32; this.applyPad(); }
  padding(p: { top: number; right: number; bottom: number; left: number }, now: boolean): void { this.padT = { ...p }; if (now) { this.pad = { ...p }; this.applyPad(); } }
  private applyPad(): void { const p = this.pad; this.camera.setViewOffset(this.w, this.h, (p.right - p.left) / 2, (p.bottom - p.top) / 2, this.w, this.h); this.camera.updateProjectionMatrix(); }
  shot(): Shot {
    const t = this.controls.target, o = this.v.subVectors(this.camera.position, t), d = o.length();
    return { x: t.x, z: t.z, lift: t.y - this.g.at(t.x, t.z), dist: d, az: Math.atan2(o.x, -o.z) / RAD, pitch: Math.asin(clamp(o.y / d, -1, 1)) / RAD };
  }
  apply(s: Shot): void {
    const x = clamp(s.x, -this.g.half, this.g.half), z = clamp(s.z, -this.g.half, this.g.half), t = this.controls.target.set(x, this.g.at(x, z) + s.lift, z), a = s.az * RAD, p = s.pitch * RAD;
    this.camera.position.set(t.x + Math.sin(a) * Math.cos(p) * s.dist, t.y + Math.sin(p) * s.dist, t.z - Math.cos(a) * Math.cos(p) * s.dist); this.camera.lookAt(t);
  }
  fitted(v: ViewId): Shot { const s = this.views[v] ?? Object.values(this.views)[0]; return v === 'celek' || v === 'trasy' ? this.whole(s) : { ...s, dist: Math.min(this.fit(s.dist), Math.max(12400 * this.k, s.dist)) }; }
  /** celá deska i s hranami do volné plochy displeje */
  private whole(s: Shot): Shot {
    const H = this.g.half, pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const x = (i / 4 - 1) * H, z = (j / 4 - 1) * H; pts.push([x, this.g.at(x, z), z]); if (i % 8 === 0 || j % 8 === 0) pts.push([x, BASE_Y, z]); }
    return this.around(s, pts, 3000);
  }
  /** čára na terénu (třeba celá trasa) do volné plochy displeje */
  line(s: Shot, line: XZ[]): Shot { const n = Math.max(1, Math.floor(line.length / 80)); return this.around(s, line.filter((_, i) => i % n === 0).map(([x, z]) => [x, this.g.at(x, z), z]), 1800, 2.3); }
  /** left: o kolik víc ustoupit textu vlevo než u běžných pohledů */
  private around(s: Shot, pts: [number, number, number][], near: number, left = 1): Shot {
    const keep = this.shot(), pad = this.pad, tall = this.w / this.h < .8, face = Math.round(s.az / 90) * 90, o: Shot = { ...s, az: tall ? face + Math.sign(s.az - face) * 14 : s.az, pitch: tall ? 34 : s.pitch }, v = this.v; this.pad = this.padT; this.applyPad(); const from = this.pad.left * left;
    const aw = this.w - from - this.pad.right - (tall ? 12 : 56), ah = this.h - this.pad.top - this.pad.bottom - 40, px = 2 * Math.tan(this.camera.fov * RAD / 2) / this.h;
    for (let k = 0; k < 9; k++) {
      this.apply(o); this.camera.updateMatrixWorld(); let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
      for (const [x, y, z] of pts) { v.set(x, y, z).project(this.camera); const X = (v.x + 1) / 2 * this.w, Y = (1 - v.y) / 2 * this.h; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y); }
      const cx = (l + r) / 2 - (from + this.w - this.pad.right) / 2, cy = (t + b) / 2 - (this.pad.top + this.h - this.pad.bottom) / 2 - ah * .04, m = px * o.dist, a = o.az * RAD;
      o.x -= Math.cos(a) * cx * m; o.z -= Math.sin(a) * cx * m; o.lift -= cy * m / Math.cos(o.pitch * RAD); o.dist = clamp(o.dist * (1 + (Math.max((r - l) / aw, (b - t) / ah) - 1) * .9), near, 20500 * this.k);
    }
    this.pad = pad; this.applyPad(); this.apply(keep); return o;
  }
  drive(x: number, y: number, zoom: number): void { this.push = { x, y, zoom }; if (x || y || zoom) { this.fly = null; this.halt(); } }
  /** posun z klávesnice: rychlost podle odstupu, rozjezd i dojezd měkký */
  private walk(dt: number): boolean {
    const V = this.vel, P = this.push; for (const k of ['x', 'y', 'zoom'] as const) { V[k] = damp(V[k], P[k], .11, dt); if (!P[k] && Math.abs(V[k]) < .004) V[k] = 0; }
    if (!V.x && !V.y && !V.zoom) return false;
    const tg = this.controls.target, c = this.camera.position, o = this.v.subVectors(c, tg), l = Math.hypot(o.x, o.z) || 1, fx = -o.x / l, fz = -o.z / l, s = this.distance * .7 * dt, dx = (fx * V.y - fz * V.x) * s, dz = (fz * V.y + fx * V.x) * s;
    o.setLength(clamp(this.distance * Math.exp(-V.zoom * 1.5 * dt), this.controls.minDistance, this.controls.maxDistance)); tg.x += dx; tg.z += dz; c.copy(tg).add(o); return true;
  }
  go(to: Shot, animate: boolean, dur = 1.9): void {
    this.halt(); this.vel = { x: 0, y: 0, zoom: 0 };   // ani dojezd tlačítek a šipek nesmí nový záběr posunout
    if (!animate) { this.fly = null; this.apply(to); this.controls.update(); return; }
    const from = this.shot(), d = Math.hypot(to.x - from.x, to.z - from.z); let az = to.az; while (az - from.az > 180) az -= 360; while (az - from.az < -180) az += 360;
    this.fly = { from, to: { ...to, az }, t: 0, dur, hop: Math.max(0, d - Math.min(from.dist, to.dist) * .4) * .35 };
  }
  update(dt: number): boolean {
    let moved = false; const p = this.pad, t = this.padT; this.follow(performance.now());
    for (const k of ['top', 'right', 'bottom', 'left'] as const) if (Math.abs(p[k] - t[k]) > .3) { p[k] = damp(p[k], t[k], .16, dt); moved = true; }
    if (moved) this.applyPad();
    const f = this.fly;
    if (f) {
      f.t = Math.min(f.t + dt / f.dur, 1); const e = f.t < .5 ? 8 * f.t ** 4 : 1 - Math.pow(-2 * f.t + 2, 4) / 2, m = (a: number, b: number) => a + (b - a) * e;
      const dist = Math.exp(m(Math.log(f.from.dist), Math.log(f.to.dist))) + Math.sin(Math.PI * e) * f.hop;
      this.apply({ x: m(f.from.x, f.to.x), z: m(f.from.z, f.to.z), lift: m(f.from.lift, f.to.lift), dist, az: m(f.from.az, f.to.az), pitch: m(f.from.pitch, f.to.pitch) + Math.sin(Math.PI * e) * Math.min(f.hop / 120, 7) });
      if (f.t >= 1) this.fly = null; moved = true;
    } else {
      this.coast(dt); if (this.walk(dt)) moved = true;
      const c = this.controls, tg = c.target, L = this.g.half * .98, cx = clamp(tg.x, -L, L), cz = clamp(tg.z, -L, L), dx = cx - tg.x, dz = cz - tg.z, base = this.g.at(cx, cz);
      // cíl držíme poblízku terénu, jinak by se při posunu kamera vznášela
      const D = this.distance, wy = clamp(tg.y, base - Math.max(100, D * .09), base + Math.max(60, D * .04)), dy = damp(tg.y, wy, .25, dt) - tg.y; tg.set(cx, tg.y + dy, cz); this.camera.position.x += dx; this.camera.position.y += dy; this.camera.position.z += dz;
      moved = c.update(dt) || moved || Math.abs(dy) > .02;
    }
    // nikdy pod terén
    const cp = this.camera.position; if (this.g.inside(cp.x, cp.z, -200)) { const min = this.g.at(cp.x, cp.z) + 45; if (cp.y < min) { cp.y = min; this.camera.lookAt(this.controls.target); } }
    const near = clamp(this.distance * .018, 8, 320); if (Math.abs(near - this.camera.near) > near * .04) { this.camera.near = near; this.camera.far = this.distance * 1.6 + 20000; this.camera.updateProjectionMatrix(); }
    this.camera.updateMatrixWorld(); return moved;
  }
  get distance(): number { return this.camera.position.distanceTo(this.controls.target); }
  project(at: XZ, lift: number): Projected {
    const y = this.g.at(at[0], at[1]) + lift, c = this.camera.position, v = this.q.set(at[0], y, at[1]), distance = v.distanceTo(c); v.project(this.camera);
    let visible = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    if (visible) for (let i = 1; i < 26; i++) { const t = (i / 26) ** 2, x = at[0] + (c.x - at[0]) * t, z = at[1] + (c.z - at[1]) * t; if (!this.g.inside(x, z)) break; if (this.g.at(x, z) > y + (c.y - y) * t + 2) { visible = false; break; } }
    return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, visible, distance };
  }
  /** nejnižší hřeben v záběru: odtud začíná obloha */
  horizon(): number { const a = this.shot().az * RAD + Math.PI, f = Math.atan(Math.tan(this.camera.fov * RAD / 2) * this.w / this.h) * .8; return Math.min(this.ridge(a - f), this.ridge(a), this.ridge(a + f)) - .06; }
  /** směr na obloze → souřadnice obrazovky; kotouč stoupá od hřebene desky */
  /** nejvyšší bod hřebene v daném azimutu, v NDC */
  ridge(az: number): number {
    const dx = Math.sin(az), dz = -Math.cos(az), t = this.controls.target, H = this.g.half, r = Math.min(dx ? (Math.sign(dx) * H - t.x) / dx : 1e9, dz ? (Math.sign(dz) * H - t.z) / dz : 1e9);
    let top = -9; for (let i = 0; i <= 6; i++) { const x = t.x + dx * r * i / 6.05, z = t.z + dz * r * i / 6.05, p = this.q.set(x, this.g.at(x, z) + 20, z).project(this.camera); if (p.z < 1) top = Math.max(top, p.y); }
    return top;
  }
  skyPoint(az: number, alt: number, o: THREE.Vector4): boolean {
    const dx = Math.sin(az), dz = -Math.cos(az), c = this.camera.position, p = this.q.set(c.x + dx * 20000, c.y, c.z + dz * 20000), front = p.clone().sub(c).normalize().dot(this.camera.getWorldDirection(this.v)); p.project(this.camera);
    o.x = p.x; o.y = clamp(Math.max(this.ridge(az), -.2) + .02 + alt * .030, -1.2, .92); return front > .15;
  }
  code(): string { const s = this.shot(); return [s.x, s.z, s.dist, s.az * 10, s.pitch * 10, s.lift].map(v => Math.round(v).toString(36)).join('.'); }
  decode(c: string): Shot | null {
    const p = c.split('.').map(v => parseInt(v, 36)); if (p.length < 5 || p.length > 6 || p.some(v => !Number.isFinite(v))) return null;
    return { x: p[0]!, z: p[1]!, lift: clamp(p[5] ?? 30, -2500, 400), dist: clamp(p[2]!, 240, 20500 * this.k), az: p[3]! / 10, pitch: clamp(p[4]! / 10, 6, 78) };
  }
}
