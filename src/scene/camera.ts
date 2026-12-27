import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Projected, ViewId, XZ } from '../shared/types.ts';
import { clamp, damp } from './common.ts';
import type { Ground } from './data.ts';
import { BASE_Y } from './terrain.ts';
import type { Shot } from '../strediska/typy.ts';
export type { Shot } from '../strediska/typy.ts';

const RAD = Math.PI / 180;

export class Rig {
  readonly camera = new THREE.PerspectiveCamera(32, 1, 24, 26000); readonly controls: OrbitControls;
  private g: Ground; private w = 1; private h = 1;
  private pad = { top: 0, right: 0, bottom: 0, left: 0 }; private padT = { ...this.pad };
  private fly: { from: Shot; to: Shot; t: number; dur: number; hop: number } | null = null;
  private push = { x: 0, y: 0, zoom: 0 }; private vel = { x: 0, y: 0, zoom: 0 };
  private v = new THREE.Vector3(); private q = new THREE.Vector3();
  private views: Record<string, Shot>;
  constructor(el: HTMLElement, g: Ground, views: Record<string, Shot>) {
    this.g = g; this.views = views; const c = this.controls = new OrbitControls(this.camera, el);
    c.enableDamping = true; c.dampingFactor = .07; c.rotateSpeed = .55; c.zoomSpeed = .8; c.panSpeed = .9; c.screenSpacePanning = false; c.zoomToCursor = true;
    c.minDistance = 240; c.maxDistance = 21000; c.minPolarAngle = 12 * RAD; c.maxPolarAngle = 84 * RAD;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.addEventListener('start', () => { this.fly = null; });
  }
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
  fitted(v: ViewId): Shot { const s = this.views[v] ?? Object.values(this.views)[0]; return v === 'celek' || v === 'trasy' ? this.whole(s) : { ...s, dist: Math.min(this.fit(s.dist), 12400) }; }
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
      o.x -= Math.cos(a) * cx * m; o.z -= Math.sin(a) * cx * m; o.lift -= cy * m / Math.cos(o.pitch * RAD); o.dist = clamp(o.dist * (1 + (Math.max((r - l) / aw, (b - t) / ah) - 1) * .9), near, 20500);
    }
    this.pad = pad; this.applyPad(); this.apply(keep); return o;
  }
  drive(x: number, y: number, zoom: number): void { this.push = { x, y, zoom }; if (x || y || zoom) this.fly = null; }
  /** posun z klávesnice: rychlost podle odstupu, rozjezd i dojezd měkký */
  private walk(dt: number): boolean {
    const V = this.vel, P = this.push; for (const k of ['x', 'y', 'zoom'] as const) { V[k] = damp(V[k], P[k], .11, dt); if (!P[k] && Math.abs(V[k]) < .004) V[k] = 0; }
    if (!V.x && !V.y && !V.zoom) return false;
    const tg = this.controls.target, c = this.camera.position, o = this.v.subVectors(c, tg), l = Math.hypot(o.x, o.z) || 1, fx = -o.x / l, fz = -o.z / l, s = this.distance * .7 * dt, dx = (fx * V.y - fz * V.x) * s, dz = (fz * V.y + fx * V.x) * s;
    o.setLength(clamp(this.distance * Math.exp(-V.zoom * 1.5 * dt), this.controls.minDistance, this.controls.maxDistance)); tg.x += dx; tg.z += dz; c.copy(tg).add(o); return true;
  }
  go(to: Shot, animate: boolean, dur = 1.9): void {
    if (!animate) { this.fly = null; this.apply(to); this.controls.update(); return; }
    const from = this.shot(), d = Math.hypot(to.x - from.x, to.z - from.z); let az = to.az; while (az - from.az > 180) az -= 360; while (az - from.az < -180) az += 360;
    this.fly = { from, to: { ...to, az }, t: 0, dur, hop: Math.max(0, d - Math.min(from.dist, to.dist) * .4) * .35 };
  }
  update(dt: number): boolean {
    let moved = false; const p = this.pad, t = this.padT;
    for (const k of ['top', 'right', 'bottom', 'left'] as const) if (Math.abs(p[k] - t[k]) > .3) { p[k] = damp(p[k], t[k], .16, dt); moved = true; }
    if (moved) this.applyPad();
    const f = this.fly;
    if (f) {
      f.t = Math.min(f.t + dt / f.dur, 1); const e = f.t < .5 ? 8 * f.t ** 4 : 1 - Math.pow(-2 * f.t + 2, 4) / 2, m = (a: number, b: number) => a + (b - a) * e;
      const dist = Math.exp(m(Math.log(f.from.dist), Math.log(f.to.dist))) + Math.sin(Math.PI * e) * f.hop;
      this.apply({ x: m(f.from.x, f.to.x), z: m(f.from.z, f.to.z), lift: m(f.from.lift, f.to.lift), dist, az: m(f.from.az, f.to.az), pitch: m(f.from.pitch, f.to.pitch) + Math.sin(Math.PI * e) * Math.min(f.hop / 120, 7) });
      if (f.t >= 1) this.fly = null; moved = true;
    } else {
      if (this.walk(dt)) moved = true;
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
    return { x: p[0]!, z: p[1]!, lift: clamp(p[5] ?? 30, -2500, 400), dist: clamp(p[2]!, 240, 20500), az: p[3]! / 10, pitch: clamp(p[4]! / 10, 6, 78) };
  }
}
