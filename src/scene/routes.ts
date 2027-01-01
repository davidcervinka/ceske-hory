import * as THREE from 'three';
import type { Difficulty, Network, NetLift, XZ } from '../shared/types.ts';
import { damp, hex, Kit, material, propMaterial, type Uniforms } from './common.ts';
import type { Ground } from './data.ts';

export const DIFF: Record<Difficulty, string> = { modra: '#2563d9', cervena: '#de2f2a', cerna: '#15181f', detska: '#1e9e62' };
const GEAR = 2.1; // zvětšení lanovek, aby byly vidět

export function resample(line: XZ[], step: number): XZ[] {
  // Catmull-Rom vyhladí lomené čáry z mapy, pak rovnoměrné body
  const pts = line.length > 2 ? new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal') : new THREE.LineCurve3(new THREE.Vector3(line[0]![0], 0, line[0]![1]), new THREE.Vector3(line[1]![0], 0, line[1]![1]));
  const n = Math.max(2, Math.round(pts.getLength() / step)); return pts.getSpacedPoints(n).map(p => [p.x, p.z] as XZ);
}
const lengths = (l: XZ[]) => { const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1]! + Math.hypot(l[i]![0] - l[i - 1]![0], l[i]![1] - l[i - 1]![1])); return s; };

/* ---------- barevné čáry sjezdovek ---------- */
interface PisteMesh { id: string; uOpen: { value: number }; uHi: { value: number }; target: number; hi: number }
export class Pistes {
  readonly group = new THREE.Group(); readonly items: PisteMesh[] = []; readonly pick: { id: string; pts: XZ[] }[] = [];
  /** 1 = plné čáry, méně = ztlumené pod vrstvou Běžky */
  readonly dim = { value: 1 };
  constructor(U: Uniforms, net: Network, g: Ground) {
    for (const p of net.pistes) {
      const uOpen = { value: 1 }, uHi = { value: 0 }, mat = ribbonMaterial(U, DIFF[p.difficulty], uOpen, uHi, this.dim, p.difficulty === 'detska' ? 5.5 : 7.6);
      for (const raw of p.lines) {
        if (raw.length < 2) continue;
        const l = resample(raw, 7), s = lengths(l), n = l.length, pos = new Float32Array(n * 6), dir = new Float32Array(n * 4), aS = new Float32Array(n * 4), idx: number[] = [];
        l.forEach(([x, z], i) => {
          const a = l[Math.max(i - 1, 0)]!, b = l[Math.min(i + 1, n - 1)]!, dx = b[0] - a[0], dz = b[1] - a[1], k = Math.hypot(dx, dz) || 1, y = g.at(x, z);
          pos.set([x, y, z, x, y, z], i * 6); dir.set([-dz / k, dx / k, -dz / k, dx / k], i * 4); aS.set([s[i]!, 1, s[i]!, -1], i * 4);
          if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
        });
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aD', new THREE.BufferAttribute(dir, 2)); geo.setAttribute('aS', new THREE.BufferAttribute(aS, 2)); geo.setIndex(idx);
        const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; m.frustumCulled = false; this.group.add(m); this.pick.push({ id: p.id, pts: l });
      }
      this.items.push({ id: p.id, uOpen, uHi, target: 1, hi: 0 });
    }
  }
  update(dt: number): void { for (const i of this.items) { i.uOpen.value = damp(i.uOpen.value, i.target, .25, dt); i.uHi.value = damp(i.uHi.value, i.hi, .12, dt); } }
}
function ribbonMaterial(U: Uniforms, color: string, uOpen: { value: number }, uHi: { value: number }, uDim: { value: number }, width: number): THREE.ShaderMaterial {
  return material(U, {
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uOpen, uHi, uDim, uCol: { value: hex(color) }, uW: { value: width } },
    vertex: /* glsl */ `attribute vec2 aD, aS; uniform float uW, uHi, uOpen; varying vec2 vS; varying vec3 vW; varying float vPxW;
      void main(){ float dist = length(position - cameraPosition); float w = max(uW, 3.0 * uPx * dist) * mix(.72, 1.0, uOpen) * (1.0 + uHi * .7); vPxW = w / (uPx * dist);
        vec3 p = position; p.xz += aD * aS.y * w * .5; p.y = max(groundY(p.xz), position.y - 2.0) + 1.6; vW = p; vS = aS;
        p += (cameraPosition - p) / dist * min(3.0 + dist * .004 + uHi * 70.0, dist * .2); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragment: /* glsl */ `uniform vec3 uCol; uniform float uOpen, uHi, uDim; varying vec2 vS; varying vec3 vW; varying float vPxW;
      void main(){ float e = 1.0 - abs(vS.y); float aa = 2.0 / vPxW; float a = smoothstep(0.0, aa, e);
        float dash = fract(vS.x / 30.0); float dw = fwidth(vS.x) / 30.0; float gap = smoothstep(.56 - dw, .56 + dw, dash) * (1.0 - smoothstep(1.0 - dw, 1.0, dash)); a *= 1.0 - gap * (1.0 - uOpen);
        float casing = 1.0 - smoothstep(.22, .22 + aa, e); vec3 c = mix(mix(uCol, vec3(.42, .47, .55), .45), uCol, uOpen);
        c *= mix(1.0, .80, uNight); c = mix(c, vec3(1.0), casing * uHi);
        gl_FragColor = vec4(clearly(c, vW), a * mix(.62, .95, uOpen) * max(uDim, uHi)); }`,
  });
}

/* ---------- lana ---------- */
export function cableMesh(U: Uniforms, segs: number[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const b = new THREE.InstancedInterleavedBuffer(new Float32Array(segs), 6); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.instanceCount = segs.length / 6;
  const m = new THREE.Mesh(g, material(U, {
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertex: /* glsl */ `attribute vec3 aA, aB; varying vec3 vW; varying float vA;
      void main(){ vec4 a = projectionMatrix * viewMatrix * vec4(aA, 1.0), b = projectionMatrix * viewMatrix * vec4(aB, 1.0); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uRes + 1e-5); vec4 p = mix(a, b, position.x); vW = mix(aA, aB, position.x);
        float px = max(.55 / (uPx * p.w), 1.15); vA = 1.0; p.xy += vec2(-d.y, d.x) * position.y * px / uRes * p.w; gl_Position = p; if (min(a.w, b.w) < 1.0) gl_Position = vec4(2.0); }`,
    fragment: 'varying vec3 vW; varying float vA; void main(){ gl_FragColor = vec4(clearly(mix(vec3(.16, .20, .28), vec3(.10, .13, .20), uNight), vW), .85); }',
  })); m.frustumCulled = false; m.renderOrder = 3; return m;
}

/* ---------- lanovky a vleky ---------- */
interface Lift { id: string; kind: NetLift['kind']; path: THREE.Vector3[]; s: number[]; L: number; half: number; speed: number; cars: THREE.InstancedMesh; n: number; grey: THREE.InstancedBufferAttribute; offset: number; target: number; k: number; hi: number; hiT: number }
const X = new THREE.Vector3(), Tn = new THREE.Vector3(), M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), Sc = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();

export class Lifts {
  readonly group = new THREE.Group(); readonly items: Lift[] = []; readonly pick: { id: string; pts: XZ[]; lift: number }[] = [];
  constructor(U: Uniforms, net: Network, g: Ground) {
    const mat = propMaterial(U), segs: number[] = [], posts: { x: number; y: number; z: number; a: number; h: number; w: number; id: string }[] = [], ends: { x: number; z: number; a: number; kind: NetLift['kind']; top: boolean }[] = [];
    for (const l of net.lifts) {
      const chair = l.kind.startsWith('sedacka'), belt = l.kind === 'pas', H = (chair ? 10.5 : 6.5) * GEAR, half = (belt ? .5 : chair ? 3.4 : 1.7) * GEAR;
      const line = l.line, first = line[0]!, last = line[line.length - 1]!; let py: XZ[] = l.pylons.length > 1 ? l.pylons : [];
      if (!py.length) { const n = Math.max(2, Math.round(lengths(line).at(-1)! / 85)); py = resample(line, lengths(line).at(-1)! / n); }
      const near = (a: XZ, b: XZ) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 14; py = py.filter(p => !near(p, first) && !near(p, last));
      const nodes: { p: XZ; h: number }[] = [{ p: first, h: chair ? 5.5 * GEAR : 4 * GEAR }, ...py.map(p => ({ p, h: H })), { p: last, h: chair ? 5.5 * GEAR : 4 * GEAR }];
      const path: THREE.Vector3[] = [];
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i]!, b = nodes[i + 1]!, ya = g.at(...a.p) + a.h, yb = g.at(...b.p) + b.h, d = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]), n = Math.max(3, Math.round(d / 16));
        for (let k = 0; k < n; k++) { const t = k / n, x = a.p[0] + (b.p[0] - a.p[0]) * t, z = a.p[1] + (b.p[1] - a.p[1]) * t; path.push(new THREE.Vector3(x, Math.max(ya + (yb - ya) * t - 4 * t * (1 - t) * d * .028, g.at(x, z) + 4.4 * GEAR), z)); }
      }
      path.push(new THREE.Vector3(last[0], g.at(...last) + nodes.at(-1)!.h, last[1]));
      const s = [0]; for (let i = 1; i < path.length; i++) s.push(s[i - 1]! + path[i]!.distanceTo(path[i - 1]!)); const L = s.at(-1)!;
      this.pick.push({ id: l.id, pts: path.map(p => [p.x, p.z] as XZ), lift: H * .8 });
      if (!belt) {
        for (const side of [-1, 1]) for (let i = 0; i < path.length - 1; i++) {
          const a = path[i]!, b = path[i + 1]!, dx = b.x - a.x, dz = b.z - a.z, k = Math.hypot(dx, dz) || 1, ox = -dz / k * half * side, oz = dx / k * half * side; segs.push(a.x + ox, a.y, a.z + oz, b.x + ox, b.y, b.z + oz);
        }
        for (const p of py) { const i = nodes.findIndex(n => n.p === p), a = nodes[i - 1]!.p, b = nodes[i + 1]!.p; posts.push({ x: p[0], y: g.at(...p), z: p[1], a: Math.atan2(b[0] - a[0], b[1] - a[1]), h: H, w: half, id: l.id }); }
      }
      const second = line[1] ?? last, prev = line.at(-2) ?? first;
      ends.push({ x: first[0], z: first[1], a: Math.atan2(second[0] - first[0], second[1] - first[1]), kind: l.kind, top: false }, { x: last[0], z: last[1], a: Math.atan2(prev[0] - last[0], prev[1] - last[1]), kind: l.kind, top: true });
      const loop = 2 * L + 2 * Math.PI * half, n = Math.max(4, Math.round(loop / (belt ? 12 : chair ? (l.kind === 'sedacka6' ? 62 : 48) : 40)));
      const geo = carGeometry(l.kind); const cars = new THREE.InstancedMesh(geo, mat, n); cars.frustumCulled = false; const grey = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); geo.setAttribute('aGrey', grey); cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(cars);
      this.items.push({ id: l.id, kind: l.kind, path, s, L, half, speed: l.kind === 'sedacka6' ? 9 : l.kind === 'sedacka4' ? 6 : belt ? 1.6 : 5.5, cars, n, grey, offset: 0, target: 1, k: 1, hi: 0, hiT: 0 });
    }
    this.group.add(cableMesh(U, segs));
    // sloupy
    const pk = new Kit().box(1.5, 1, 1.5, 0, .5, 0, '#5e6b7e').build(), arm = new Kit().box(1, 1.1, 1.3, 0, 0, 0, '#495668').build();
    const pm = new THREE.InstancedMesh(pk, mat, posts.length), am = new THREE.InstancedMesh(arm, mat, posts.length); for (const m of [pm, am]) { m.frustumCulled = false; m.geometry.setAttribute('aGrey', new THREE.InstancedBufferAttribute(new Float32Array(posts.length), 1)); }
    posts.forEach((p, i) => { Qn.setFromAxisAngle(UP, p.a); pm.setMatrixAt(i, M.compose(X.set(p.x, p.y - 2, p.z), Qn, Sc.set(1.5, p.h + 2.4, 1.5))); am.setMatrixAt(i, M.compose(X.set(p.x, p.y + p.h, p.z), Qn, Sc.set(p.w * 2 + 3, 1.6, 1.6))); }); Sc.set(1, 1, 1);
    this.group.add(pm, am);
    // stanice
    for (const type of ['chair', 'drag'] as const) {
      const list = ends.filter(e => (type === 'chair') === e.kind.startsWith('sedacka') && e.kind !== 'pas'); if (!list.length) continue; const k = new Kit();
      if (type === 'chair') {
        const barrel = new THREE.CylinderGeometry(6.2, 6.2, 19, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 11.5, -1); k.add(barrel, '#ffffff'); k.box(12.6, 2.4, 19.4, 0, 10.6, -1, '#2a3344'); k.box(3, 10, 3, 0, 5, 3, '#6b7789'); k.box(3, 10, 3, 0, 5, -6, '#6b7789'); k.box(5, 5.5, 5, 10, 2.7, -5, '#c9b79a'); k.box(5.8, .9, 5.8, 10, 5.8, -5, '#f4f7fb');
      } else k.box(1.8, 9, 1.8, 0, 4.5, 0, '#5e6b7e').box(6, 1.1, 6, 0, 8.6, 0, '#495668').box(4.6, 5, 4.6, 7, 2.4, -3, '#8a5a3c').box(5.4, .9, 5.4, 7, 5.2, -3, '#f4f7fb');
      const m = new THREE.InstancedMesh(k.build(), mat, list.length); m.frustumCulled = false; m.geometry.setAttribute('aGrey', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1));
      list.forEach((e, i) => { Qn.setFromAxisAngle(UP, e.a); m.setMatrixAt(i, M.compose(X.set(e.x, g.at(e.x, e.z) - .6, e.z), Qn, Sc.set(1, 1, 1).multiplyScalar(type === 'chair' ? 1.25 : 1))); m.setColorAt(i, hex(e.kind === 'sedacka6' ? '#3f8fd0' : '#f2b92e')); }); this.group.add(m);
    }
    Sc.set(1, 1, 1);
  }
  private at(l: Lift, s: number, o: THREE.Vector3, t: THREE.Vector3): number {
    // s po celé smyčce: nahoru, otočka, dolů, otočka; vrací stranu otočky
    const arc = Math.PI * l.half; let side = 1, u = s, turn = 0;
    if (s < l.L) { u = s; } else if (s < l.L + arc) { turn = (s - l.L) / arc; u = l.L; } else if (s < 2 * l.L + arc) { u = 2 * l.L + arc - s; side = -1; } else { turn = 1 + (s - 2 * l.L - arc) / arc; u = 0; side = -1; }
    let lo = 0, hi = l.s.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (l.s[m]! <= u) lo = m; else hi = m - 1; }
    const a = l.path[lo]!, b = l.path[lo + 1]!, f = Math.min((u - l.s[lo]!) / (l.s[lo + 1]! - l.s[lo]!), 1); t.subVectors(b, a).normalize(); o.lerpVectors(a, b, f);
    const k = Math.hypot(t.x, t.z) || 1, nx = -t.z / k, nz = t.x / k; let ang = Math.atan2(t.x, t.z);
    if (turn > 0 && turn <= 1) { const c = Math.cos(turn * Math.PI), sn = Math.sin(turn * Math.PI); o.x += (nx * c + t.x / k * sn) * l.half; o.z += (nz * c + t.z / k * sn) * l.half; ang -= turn * Math.PI; }
    else if (turn > 1) { const q = turn - 1, c = Math.cos(q * Math.PI), sn = Math.sin(q * Math.PI); o.x -= (nx * c + t.x / k * sn) * l.half; o.z -= (nz * c + t.z / k * sn) * l.half; ang += Math.PI - q * Math.PI; }
    else { o.x += nx * l.half * side; o.z += nz * l.half * side; if (side < 0) ang += Math.PI; }
    return ang;
  }
  update(dt: number, time: number, g: Ground, moving: boolean): void {
    for (const l of this.items) {
      l.k = damp(l.k, l.target, .5, dt); l.hi = damp(l.hi, l.hiT, .12, dt); if (moving) l.offset += dt * l.speed * l.k; const loop = 2 * l.L + 2 * Math.PI * l.half, gap = loop / l.n, chair = l.kind.startsWith('sedacka'), grey = 1 - l.k; let gCh = false;
      for (let i = 0; i < l.n; i++) {
        const s = (i * gap + l.offset) % loop, a = this.at(l, s, X, Tn); if (Math.abs(l.grey.array[i]! - grey) > .01) { l.grey.array[i] = grey; gCh = true; }
        const sw = chair ? Math.sin(time * 1.1 + i * 2.3) * .05 * l.k : 0; let sc = (chair ? 1.4 : 1.2) * (1 + l.hi * .35);
        if (l.kind === 'pas') { X.y = g.at(X.x, X.z) + .4; if (s > l.L) sc = 0; }
        else if (!chair) { X.y = g.at(X.x, X.z); if (s > l.L) sc = 0; else if (l.k < .1) sc = 0; }
        Qn.setFromEuler(E.set(sw, a, 0, 'YXZ')); l.cars.setMatrixAt(i, M.compose(X, Qn, Sc.setScalar(sc)));
      }
      l.cars.instanceMatrix.needsUpdate = true; if (gCh) l.grey.needsUpdate = true;
    }
    Sc.setScalar(1);
  }
}
const JACKET = ['#e4312b', '#2f6fed', '#ffc83d', '#1e9e62', '#f2f5f9', '#d43d78', '#17233a', '#f07f2e'];
function person(k: Kit, x: number, y: number, z: number, i: number, sit: boolean, s = 1): void {
  const j = JACKET[i % JACKET.length]!, d = i % 3 ? '#1d2940' : '#4a5568';
  if (sit) k.box(1.05 * s, 1.5 * s, .8 * s, x, y + 1.0 * s, z, j).box(.95 * s, .5 * s, 1.5 * s, x, y + .25 * s, z + .75 * s, d).box(.62 * s, .62 * s, .62 * s, x, y + 2.1 * s, z, i % 2 ? '#17233a' : '#e4312b').box(.8 * s, .16 * s, 3.2 * s, x, y - 1.2 * s, z + 1.7 * s, '#ffc83d').box(.6 * s, 1.3 * s, .4 * s, x, y - .5 * s, z + 1.5 * s, d);
  else k.box(1.0 * s, 1.4 * s, .75 * s, x, y + 2.1 * s, z, j).box(.8 * s, 1.4 * s, .65 * s, x, y + .75 * s, z, d).box(.62 * s, .62 * s, .62 * s, x, y + 3.15 * s, z, i % 2 ? '#17233a' : '#e4312b').box(.24 * s, .12 * s, 3.4 * s, x - .3 * s, y + .06, z + .2, '#ffc83d').box(.24 * s, .12 * s, 3.4 * s, x + .3 * s, y + .06, z + .2, '#ffc83d');
}
function carGeometry(kind: NetLift['kind']): THREE.BufferGeometry {
  const k = new Kit();
  if (kind === 'sedacka6' || kind === 'sedacka4') {
    const six = kind === 'sedacka6', w = six ? 7.6 : 5.6, c = six ? '#3f8fd0' : '#f2b92e', seats = six ? 6 : 4;
    k.box(.36, 6.2, .36, 0, -3.1, 0, '#3c4656').box(w, .34, .34, 0, -6.0, -.5, '#3c4656').box(w, .5, 1.9, 0, -8.6, .2, c).box(w, 2.3, .45, 0, -7.4, -.8, c, -.12); k.box(.3, 2.7, .3, -w / 2, -7.3, -.5, '#3c4656').box(.3, 2.7, .3, w / 2, -7.3, -.5, '#3c4656');
    for (let i = 0; i < seats; i++) if ((i * 7 + (six ? 2 : 1)) % 5 !== 0) person(k, (i - (seats - 1) / 2) * (w / seats), -8.3, .1, i + (six ? 0 : 3), true, .86);
  } else if (kind === 'pas') { person(k, 0, 0, 0, 3, false, .75); }
  else { k.box(.16, 9.5, .16, 0, 7.6, 1.4, '#3c4656', -.28); if (kind === 'kotva') { k.box(3.2, .24, .24, 0, 1.6, -.6, '#3c4656'); person(k, -.95, 0, 0, 0, false, 1.1); person(k, .95, 0, 0, 5, false, 1.1); } else person(k, 0, 0, 0, 2, false, 1.1); }
  return k.build();
}

/* ---------- lyžaři ---------- */
interface Skier { line: number; s: number; v: number; a: number; f: number; p: number; alive: number }
export class Skiers {
  readonly mesh: THREE.InstancedMesh; private lines: { id: string; pts: XZ[]; s: number[]; L: number }[]; private list: Skier[] = []; open: Record<string, boolean> = {}; amount = 1; private k = 1;
  constructor(U: Uniforms, net: Network, n = 130) {
    this.lines = net.pistes.flatMap(p => p.lines.filter(l => l.length > 1).map(l => { const pts = resample(l, 9), s = lengths(pts); return { id: p.id, pts, s, L: s.at(-1)! }; }));
    const k = new Kit(); k.box(1.1, 1.5, .85, 0, 2.2, 0, '#ffffff', .25).box(.9, 1.4, .7, 0, .85, -.1, '#1d2940').box(.66, .66, .66, 0, 3.3, .2, '#1d2940').box(.28, .14, 3.8, -.36, .07, .2, '#17233a').box(.28, .14, 3.8, .36, .07, .2, '#17233a').box(.1, 1.7, .1, -.95, 1.5, .5, '#17233a', .5).box(.1, 1.7, .1, .95, 1.5, .5, '#17233a', .5);
    this.mesh = new THREE.InstancedMesh(k.build(), propMaterial(U), n); this.mesh.frustumCulled = false; this.mesh.geometry.setAttribute('aGrey', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    if (!this.lines.length) this.mesh.count = 0;   // mapa jen pro běžky sjezdovky nemá
    const total = this.lines.reduce((a, l) => a + Math.max(l.L, 120), 0);
    for (let i = 0; i < (this.lines.length ? n : 0); i++) { let r = Math.random() * total, j = 0; while (j < this.lines.length - 1 && (r -= Math.max(this.lines[j]!.L, 120)) > 0) j++; const kid = this.lines[j]!.L < 90; this.list.push({ line: j, s: Math.random() * this.lines[j]!.L, v: kid ? 2 + Math.random() : 9 + Math.random() * 9, a: kid ? 2 : 6 + Math.random() * 9, f: .055 + Math.random() * .05, p: Math.random() * 6.28, alive: 0 }); this.mesh.setColorAt(i, hex(JACKET[i % JACKET.length]!)); }
  }
  update(dt: number, g: Ground, running: boolean): void {
    this.k = damp(this.k, running ? 1 : 0, .6, dt); this.mesh.visible = this.k > .01; if (!this.mesh.visible) return;
    this.list.forEach((o, i) => {
      const l = this.lines[o.line]!, on = this.open[l.id] !== false && i < this.list.length * this.amount; o.alive = damp(o.alive, on ? 1 : 0, .4, dt); o.s += o.v * dt; if (o.s > l.L) { o.s = 0; o.p = Math.random() * 6.28; }
      let j = Math.min(Math.floor(o.s / l.L * (l.pts.length - 1)), l.pts.length - 2); while (j > 0 && l.s[j]! > o.s) j--; while (j < l.pts.length - 2 && l.s[j + 1]! < o.s) j++;
      const a = l.pts[j]!, b = l.pts[j + 1]!, d = l.s[j + 1]! - l.s[j]! || 1, f = (o.s - l.s[j]!) / d, tx = (b[0] - a[0]) / d, tz = (b[1] - a[1]) / d, ph = o.s * o.f + o.p, off = Math.sin(ph) * o.a, lat = Math.cos(ph) * o.a * o.f * 1.4;
      const x = a[0] + (b[0] - a[0]) * f - tz * off, z = a[1] + (b[1] - a[1]) * f + tx * off, edge = Math.min(o.s, l.L - o.s) / 14, sc = 1.75 * o.alive * this.k * Math.min(Math.max(edge, 0), 1), y = g.at(x, z);
      const hx = tx - tz * lat, hz = tz + tx * lat, hl = Math.hypot(hx, hz) || 1, slope = Math.atan2(g.at(x + hx / hl * 6, z + hz / hl * 6) - y, 6);
      Qn.setFromEuler(E.set(-slope, Math.atan2(hx, hz), -Math.cos(ph + 1.57) * -.38, 'YXZ')); this.mesh.setMatrixAt(i, M.compose(X.set(x, y + .6, z), Qn, Sc.setScalar(Math.max(sc, .0001))));
    }); this.mesh.instanceMatrix.needsUpdate = true; Sc.setScalar(1);
  }
}
