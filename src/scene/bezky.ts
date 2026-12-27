import * as THREE from 'three';
import type { Groomer, Nordic, TrailKind, XZ } from '../shared/types.ts';
import { Kit, damp, material, propMaterial, type Uniforms } from './common.ts';
import { EXAG, type Ground } from './data.ts';

/** Oranžová, protože lyžařské trasy se v Česku značí oranžově. Stejné barvy má legenda v UI. */
const COLORS = { day: '#F26B0F', three: '#F5A04E', old: '#B7A189', none: '#8C96A3', closed: '#E4312B' };
const H = 60;
const OLDEST = 60 * 24 * H; // starší průjezd než 60 dní bereme jako z minulé zimy, tedy neznámý

/** trasy bez živých dat; fialovou nemá na mapě nic jiného */
const KIND: Record<TrailKind, { color: string; dash: boolean }> = { trasa: { color: COLORS.three, dash: false }, volna: { color: COLORS.none, dash: true }, skialp: { color: '#7B3FE4', dash: false }, 'skialp-bok': { color: '#B8A6E3', dash: false } };
export function trackStyle(min: number, nowMin: number, closed: boolean, kind?: TrailKind): { color: string; dash: boolean } {
  if (kind) return KIND[kind];
  if (closed) return { color: COLORS.closed, dash: true };
  const age = nowMin - min;
  if (!min || age > OLDEST) return { color: COLORS.none, dash: true };
  return { color: age <= 24 * H ? COLORS.day : age <= 72 * H ? COLORS.three : COLORS.old, dash: false };
}

const linear = (s: string) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace);

const VERT = /* glsl */ `
  attribute vec2 aDir; attribute vec3 aS; attribute vec3 aCol;
  uniform float uPull, uWide; varying vec3 vCol, vW; varying vec3 vS; varying float vNear;
  void main(){
    vec3 c = vec3(position.x, 0.0, position.z); c.y = groundY(c.xz);
    float d = distance(cameraPosition, c);
    float w = max(6.5, uWide * uPx * d);
    vec2 xz = c.xz + vec2(-aDir.y, aDir.x) * aS.x * w;
    vec3 p = vec3(xz.x, groundY(xz) + 2.0, xz.y);
    vW = p; vCol = aCol; vS = vec3(aS.xy, aS.z); vNear = 1.0 - smoothstep(700.0, 1700.0, d);
    p += normalize(cameraPosition - p) * uPull;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uAlpha; varying vec3 vCol, vW; varying vec3 vS; varying float vNear;
  void main(){
    float s = abs(vS.x), a = 1.0 - smoothstep(.9, 1.0, s);
    if (vS.z > .5) { float f = fract(vS.y / 46.0); a *= smoothstep(0.0, .06, f) * (1.0 - smoothstep(.56, .62, f)); }
    vec3 c = mix(vCol, vec3(1.0), smoothstep(.68, .78, s) * .85);
    // zblízka je vidět dvojice klasických stop
    float rail = smoothstep(.07, .03, abs(s - .30));
    c = mix(c, c * .68, rail * vNear);
    c *= mix(1.0, .74, uNight);
    gl_FragColor = vec4(clearly(c, vW), a * uAlpha);
  }`;

function ribbon(data: Nordic, ground: Ground, nowMin: number): THREE.BufferGeometry {
  const pos: number[] = [], dir: number[] = [], s: number[] = [], col: number[] = [], idx: number[] = [];
  for (const sec of data.sections) {
    // hustší body, aby stužka kopírovala terén i mezi body z GPS
    const pts: [number, number, number][] = [];
    for (let i = 1; i < sec.line.length; i++) {
      const [ax, az, at] = sec.line[i - 1]!, [bx, bz, bt] = sec.line[i]!;
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 14)), t = Math.min(at, bt);
      for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, t]);
      if (i === sec.line.length - 1) pts.push([bx, bz, t]);
    }
    for (let r = 0; r < 2; r++) for (let i = 1; i < pts.length - 1; i++) {
      pts[i]![0] = pts[i]![0] * 0.5 + (pts[i - 1]![0] + pts[i + 1]![0]) * 0.25;
      pts[i]![1] = pts[i]![1] * 0.5 + (pts[i - 1]![1] + pts[i + 1]![1]) * 0.25;
    }
    let along = 0;
    const base = pos.length / 3;
    pts.forEach(([x, z, t], i) => {
      const p = pts[Math.max(i - 1, 0)]!, q = pts[Math.min(i + 1, pts.length - 1)]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      if (i) along += Math.hypot(x - pts[i - 1]![0], z - pts[i - 1]![1]);
      const st = trackStyle(t, nowMin, sec.closed, sec.kind), c = linear(st.color), y = ground.at(x, z);
      for (const side of [-1, 1]) {
        pos.push(x, y, z); dir.push((q[0] - p[0]) / l, (q[1] - p[1]) / l); s.push(side, along, st.dash ? 1 : 0); col.push(c.r, c.g, c.b);
      }
      if (i) { const k = base + (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Rolba: červená kabina na černých pásech, vpředu radlice, vzadu fréza. Přední strana míří k −z (sever). */
function snowcat(): THREE.BufferGeometry {
  return new Kit()
    .box(1.5, 1.1, 7.4, -1.75, 0.65, 0, '#16181d').box(1.5, 1.1, 7.4, 1.75, 0.65, 0, '#16181d')
    .box(3.0, 1.0, 6.2, 0, 1.5, 0.2, '#D7261E')
    .box(3.2, 1.7, 2.6, 0, 2.7, -1.0, '#D7261E').box(3.3, 0.95, 2.0, 0, 2.95, -1.5, '#22303f')
    .box(3.3, 0.25, 2.9, 0, 3.65, -0.95, '#f4f6f8').box(2.6, 0.7, 2.6, 0, 2.2, 1.9, '#2b2f36')
    .box(5.8, 1.5, 0.35, 0, 0.95, -5.0, '#eceff2', -0.25).box(0.4, 0.4, 1.6, -1.2, 0.9, -4.2, '#2b2f36').box(0.4, 0.4, 1.6, 1.2, 0.9, -4.2, '#2b2f36')
    .box(5.6, 0.55, 1.3, 0, 0.5, 4.7, '#2b2f36').box(0.5, 0.4, 1.4, 0, 0.9, 3.8, '#2b2f36')
    .box(0.5, 0.35, 0.5, 0, 3.95, -0.6, '#F7A21B').build();
}
function sled(): THREE.BufferGeometry {
  return new Kit()
    .box(0.9, 0.9, 3.0, 0, 0.7, 0.6, '#16181d').box(1.3, 0.8, 2.2, 0, 1.3, -0.6, '#D7261E')
    .box(0.25, 0.2, 2.2, -0.9, 0.2, -1.6, '#2b2f36').box(0.25, 0.2, 2.2, 0.9, 0.2, -1.6, '#2b2f36')
    .box(1.1, 0.8, 0.1, 0, 2.0, -1.2, '#22303f', 0.5).build();
}

interface Unit { g: Groomer; from: THREE.Vector2; to: THREE.Vector2; pos: THREE.Vector2; t: number; head: number }
const MAX = 12;
const GLIDE = 16; // s, o kousek víc než interval dotazů, aby rolba jela plynule

export function createNordicLayer(U: Uniforms, ground: Ground) {
  const group = new THREE.Group(); group.name = 'bezky'; group.visible = false;
  const alpha = { value: 0 }, faint = { value: 0 };
  const line = (pull: number, a: THREE.IUniform, order: number) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), material(U, {
      vertex: VERT, fragment: FRAG, uniforms: { uPull: { value: pull }, uWide: { value: 3.4 }, uAlpha: a },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false; m.renderOrder = order; group.add(m); return m;
  };
  // stopy vedou lesem: slabá kopie prosvítá skrz stromy, ale ne skrz kopec
  const ghost = line(95, faint, 20), solid = line(7, alpha, 21);

  const mat = propMaterial(U);
  const fleet = [snowcat(), sled()].map(geo => {
    geo.setAttribute('aGrey', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1));
    const m = new THREE.InstancedMesh(geo, mat, MAX); m.count = 0; m.frustumCulled = false; m.renderOrder = 22; group.add(m); return m;
  });

  // majáček: kroužek s pevnou velikostí v pixelech, u jedoucích strojů pulzuje
  const ringPos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), ringOn = new THREE.BufferAttribute(new Float32Array(MAX), 1);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', ringPos); rg.setAttribute('aOn', ringOn); rg.setDrawRange(0, 0);
  const ring = new THREE.Points(rg, material(U, {
    uniforms: { uAlpha: alpha, uDpr: { value: Math.min(globalThis.devicePixelRatio || 1, 2) } },
    vertex: 'attribute float aOn; uniform float uDpr; varying float vOn; void main(){ vOn = aOn; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = (aOn > .5 ? 54.0 : 30.0) * uDpr; }',
    fragment: /* glsl */ `uniform float uAlpha; varying float vOn; void main(){
      float r = length(gl_PointCoord - .5) * 2.0, p = fract(uTime * .55);
      float live = (1.0 - smoothstep(.05, .12, abs(r - mix(.3, .95, p)))) * (1.0 - p) + (1.0 - smoothstep(.3, .36, r)) * .28;
      float still = 1.0 - smoothstep(.07, .14, abs(r - .8));
      float a = (vOn > .5 ? live : still * .75) * uAlpha; if (a < .01) discard;
      gl_FragColor = vec4(vOn > .5 ? vec3(.95,.42,.06) : vec3(1.0), a); }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  ring.frustumCulled = false; ring.renderOrder = 23; group.add(ring);

  // kužel reflektorů jedoucích roleb
  const coneGeo = new THREE.ConeGeometry(17, 70, 20, 1, true); coneGeo.rotateX(Math.PI / 2); coneGeo.translate(0, 0, -40);
  const cones = new THREE.InstancedMesh(coneGeo, material(U, {
    uniforms: { uAlpha: alpha },
    vertex: 'varying float vF; void main(){ vF = clamp(-position.z / 75.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragment: 'uniform float uAlpha; varying float vF; void main(){ gl_FragColor = vec4(1.0, .86, .55, (1.0 - vF) * (.06 + .34 * uNight) * uAlpha); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), MAX);
  cones.count = 0; cones.frustumCulled = false; cones.renderOrder = 24; group.add(cones);

  const units = new Map<string, Unit>();
  let active = false, level = 0, stamp = '';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), sc = new THREE.Vector3();

  function place() {
    let cat = 0, small = 0, rings = 0, lit = 0;
    for (const u of units.values()) {
      const big = u.g.kind === 'rolba', k = big ? 5 : 6, { x, y: z } = u.pos, y = ground.at(x, z);
      const yaw = THREE.MathUtils.degToRad(-u.head), fx = -Math.sin(yaw), fz = -Math.cos(yaw), step = 14;
      const pitch = Math.atan2(ground.at(x + fx * step, z + fz * step) - ground.at(x - fx * step, z - fz * step), 2 * step);
      const roll = Math.atan2(ground.at(x - fz * step, z + fx * step) - ground.at(x + fz * step, z - fx * step), 2 * step);
      q.setFromEuler(e.set(pitch, yaw, roll)); v.set(x, y + 1, z); sc.setScalar(k); m4.compose(v, q, sc);
      const mesh = fleet[big ? 0 : 1]!, i = big ? cat++ : small++;
      mesh.setMatrixAt(i, m4); (mesh.geometry.getAttribute('aGrey') as THREE.InstancedBufferAttribute).setX(i, u.g.active ? 0 : 0.35);
      ringPos.setXYZ(rings, x, y + 9 * EXAG, z); ringOn.setX(rings++, u.g.active ? 1 : 0);
      if (u.g.active && big) { sc.setScalar(1); v.y = y + 9; m4.compose(v, q, sc); cones.setMatrixAt(lit++, m4); }
    }
    fleet[0]!.count = cat; fleet[1]!.count = small; cones.count = lit; rg.setDrawRange(0, rings);
    for (const f of fleet) { f.instanceMatrix.needsUpdate = true; (f.geometry.getAttribute('aGrey') as THREE.InstancedBufferAttribute).needsUpdate = true; }
    cones.instanceMatrix.needsUpdate = ringPos.needsUpdate = ringOn.needsUpdate = true;
  }

  return {
    group,
    setData(d: Nordic | null) {
      const nowMin = Math.floor(Date.now() / 60000);
      // geometrii stop přestavíme jen při změně dat nebo jednou za 10 minut (stárnutí barev)
      const key = d ? `${d.summary.lastGroomedAt}|${d.sections.length}|${d.sections.filter(x => x.closed).length}|${d.sections.map(x => x.kind ?? '').join()}|${Math.floor(nowMin / 10)}` : '';
      if (key !== stamp) {
        stamp = key; const old = solid.geometry;
        solid.geometry = ghost.geometry = d ? ribbon(d, ground, nowMin) : new THREE.BufferGeometry();
        old.dispose();
      }
      const seen = new Set<string>();
      for (const g of d?.groomers ?? []) {
        // stroje, které se dva dny neozvaly, na mapě neukazujeme
        if (!g.at || Date.now() - g.seenAt > 48 * 36e5) continue;
        seen.add(g.id);
        const to = new THREE.Vector2(g.at[0], g.at[1]), u = units.get(g.id);
        if (!u) units.set(g.id, { g, from: to.clone(), to, pos: to.clone(), t: 1, head: g.heading });
        else {
          u.g = g;
          if (u.to.distanceTo(to) > 1) { const jump = u.pos.distanceTo(to) > 900; u.from.copy(jump ? to : u.pos); u.to.copy(to); u.t = jump ? 1 : 0; if (jump) u.pos.copy(to); }
        }
      }
      for (const id of units.keys()) if (!seen.has(id)) units.delete(id);
      place();
    },
    setActive(on: boolean) { active = on; if (on) group.visible = true; },
    position(id: string): XZ | null { const u = units.get(id); return u ? [u.pos.x, u.pos.y] : null; },
    update(dt: number, _now: number) {
      level = damp(level, active ? 1 : 0, 0.28, dt);
      if (!active && level < 0.01) { group.visible = false; return; }
      alpha.value = level; faint.value = level * 0.42;
      let moved = false;
      for (const u of units.values()) {
        if (u.t < 1) { u.t = Math.min(1, u.t + dt / GLIDE); u.pos.lerpVectors(u.from, u.to, u.t); moved = true; }
        const diff = ((u.g.heading - u.head + 540) % 360) - 180;
        if (Math.abs(diff) > 0.5) { u.head += diff * (1 - Math.exp(-dt / 1.2)); moved = true; }
      }
      if (moved) place();
    },
  };
}
export type NordicLayer = ReturnType<typeof createNordicLayer>;
