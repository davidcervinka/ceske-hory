import * as THREE from 'three';
import { material, type Uniforms } from './common.ts';
import type { Ground, House, SceneData } from './data.ts';

const TREE = 1.56, CELLS = 10;

/** x, y, z, výška; druh se drží zvlášť */
export function decodeTrees(d: Uint8Array, g: Ground): { conifer: Float32Array; leaf: Float32Array } {
  const n = Math.floor(d.length / 6), v = new DataView(d.buffer, d.byteOffset); const con: number[] = [], lea: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = v.getUint16(i * 6, true) / 65535 * g.size - g.half, z = v.getUint16(i * 6 + 2, true) / 65535 * g.size - g.half;
    if (!g.inside(x, z, 9)) continue;
    // mladý les trochu zvětšíme, jinak by paseky z dálky vypadaly holé
    const h = Math.min(Math.max(7.5 + d[i * 6 + 4]! * .2 * .78, 9), 33) * TREE; (d[i * 6 + 5] ? lea : con).push(x, g.at(x, z) - 1, z, h);
  }
  return { conifer: new Float32Array(con), leaf: new Float32Array(lea) };
}

/** kuželové patro; aV = 0 dole … 1 nahoře, v ose vlastního patra */
function spruce(tiers: [number, number, number][], sides: number): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], v: number[] = [], idx: number[] = [];
  tiers.forEach(([y0, y1, r], t) => {
    const b = p.length / 3;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2 + t * .7, c = Math.cos(a), s = Math.sin(a), rr = r * (i % 2 ? 1 : .86), ny = r / (y1 - y0), l = Math.hypot(1, ny);
      p.push(c * rr, y0 - (i % 2 ? .012 : 0), s * rr, c * r * .05, y1, s * r * .05); n.push(c / l, ny / l, s / l, c / l, ny / l, s / l); v.push(0, 1);
    }
    for (let i = 0; i < sides; i++) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1)); g.setIndex(idx); return g;
}
/** holý listnáč: pár větví a řídká koruna */
function broadleaf(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []; const cone = (x: number, y: number, z: number, r: number, h: number, rx: number, rz: number) => { const c = new THREE.ConeGeometry(r, h, 4, 1, true); c.translate(0, h / 2, 0); c.rotateX(rx); c.rotateZ(rz); c.translate(x, y, z); parts.push(c); };
  cone(0, 0, 0, .035, .95, 0, 0);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, k = .55 + (i % 3) * .14; cone(0, .22 + i * .075, 0, .02, .5 - i * .035, Math.cos(a) * k, Math.sin(a) * k); }
  const p: number[] = [], n: number[] = [], v: number[] = [], idx: number[] = [];
  for (const g of parts) { const b = p.length / 3, P = g.attributes.position!, N = g.attributes.normal!; for (let k = 0; k < P.count; k++) { p.push(P.getX(k), P.getY(k), P.getZ(k)); n.push(N.getX(k), N.getY(k), N.getZ(k)); v.push(P.getY(k)); } for (let k = 0; k < g.index!.count; k++) idx.push(b + g.index!.getX(k)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1)); g.setIndex(idx); return g;
}

interface Cell { center: THREE.Vector3; radius: number; count: number; meshes: THREE.Mesh[] }
export class Forest {
  readonly group = new THREE.Group(); private cells: Cell[] = []; private fraction = 1; drawn = 0;
  constructor(U: Uniforms, trees: { conifer: Float32Array; leaf: Float32Array }, g: Ground) {
    const lods = [spruce([[.05, .46, .200], [.27, .70, .158], [.52, 1.0, .108]], 8), spruce([[.05, .60, .19], [.40, 1.0, .128]], 6), spruce([[.03, 1.0, .175]], 5)];
    const con = treeMaterial(U, false), lea = treeMaterial(U, true), leafGeo = broadleaf();
    const split = (data: Float32Array, geos: THREE.BufferGeometry[], mat: THREE.Material) => {
      const bins: number[][] = Array.from({ length: CELLS * CELLS }, () => []);
      for (let i = 0; i < data.length; i += 4) { const a = Math.min(CELLS - 1, ((data[i]! + g.half) / g.size * CELLS) | 0), b = Math.min(CELLS - 1, ((data[i + 2]! + g.half) / g.size * CELLS) | 0); bins[b * CELLS + a]!.push(i); }
      bins.forEach((bin, k) => {
        if (!bin.length) return;
        const arr = new Float32Array(bin.length * 4); let y0 = 1e9, y1 = -1e9; bin.forEach((i, j) => { arr.set(data.subarray(i, i + 4), j * 4); y0 = Math.min(y0, data[i + 1]!); y1 = Math.max(y1, data[i + 1]! + data[i + 3]!); });
        const attr = new THREE.InstancedBufferAttribute(arr, 4), w = g.size / CELLS, center = new THREE.Vector3((k % CELLS + .5) * w - g.half, (y0 + y1) / 2, ((k / CELLS | 0) + .5) * w - g.half), radius = Math.hypot(w * .72, (y1 - y0) / 2) + 20;
        const meshes = geos.map(src => { const ig = new THREE.InstancedBufferGeometry(); ig.index = src.index; for (const a in src.attributes) ig.setAttribute(a, src.attributes[a]!); ig.setAttribute('aT', attr); ig.instanceCount = bin.length; ig.boundingSphere = new THREE.Sphere(center, radius); const m = new THREE.Mesh(ig, mat); m.visible = false; this.group.add(m); return m; });
        this.cells.push({ center, radius, count: bin.length, meshes });
      });
    };
    split(trees.conifer, lods, con); split(trees.leaf, [leafGeo], lea);
  }
  setFraction(f: number): void { this.fraction = f; }
  update(cam: THREE.Vector3): void {
    this.drawn = 0;
    for (const c of this.cells) {
      const d = Math.max(c.center.distanceTo(cam) - c.radius, 0), last = c.meshes.length - 1, l = Math.min(d < 520 ? 0 : d < 1900 ? 1 : 2, last), n = Math.ceil(c.count * this.fraction);
      c.meshes.forEach((m, i) => { m.visible = i === l; (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n; }); this.drawn += n;
    }
  }
}

function treeMaterial(U: Uniforms, leaf: boolean): THREE.ShaderMaterial {
  return material(U, {
    side: leaf ? THREE.DoubleSide : THREE.FrontSide,
    vertex: /* glsl */ `attribute float aV; attribute vec4 aT; varying float vV, vR, vE, vFar; varying vec3 vL, vW, vN; varying vec2 vS;
      void main(){
        vFar = farTree(aT.w, aT.xyz); vR = h12(aT.xz * .37); float a = vR * 6.2832, c = cos(a), s = sin(a); vec3 p = position; p.xz = mat2(c, -s, s, c) * p.xz; vec3 n = normal; n.xz = mat2(c, -s, s, c) * n.xz;
        float girth = .82 + .42 * fract(vR * 7.3); p.xz *= girth;
        vec3 w = aT.xyz + p * aT.w; float sway = (sin(uTime * 1.3 + aT.x * .03 + aT.z * .02) + .5 * sin(uTime * 2.9 + aT.x * .11)) * min(length(uWind), 24.0) * .028; w.xz += uWind / max(length(uWind), .01) * sway * position.y * position.y * aT.w * .03;
        vV = aV; vN = n; vW = w; vE = position.y; vS = p.xz * aT.w;
        float ao = mix(mix(.66, 1.06, smoothstep(0.0, .75, position.y)), .90, vFar * .8) * mix(1.0, .92, texture2D(tMask1, slab(aT.xz)).g);
        vL = light(normalize(n + vec3(0.0, .25 + 1.6 * vFar, 0.0)), sunVis(w, 5.0), ao);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragment: leaf
      ? /* glsl */ `varying float vV, vR, vE, vFar; varying vec3 vL, vW, vN; varying vec2 vS; void main(){ vec3 c = mix(vec3(.36, .30, .27), vec3(.50, .43, .38), vR); c = mix(c, vec3(.94, .96, 1.0), uTreeSnow * .75 * smoothstep(.0, .5, vN.y + .2)); c = mix(c, forestTone() * vec3(1.16, 1.0, .98), vFar * .7); gl_FragColor = vec4(fogged(c * vL * 1.05, vW), 1.0); }`
      : /* glsl */ `varying float vV, vR, vE, vFar; varying vec3 vL, vW, vN; varying vec2 vS;
      void main(){
        vec3 g = mix(vec3(.10, .31, .29), vec3(.20, .42, .33), vR); g = mix(g, vec3(.30, .40, .27), step(.93, vR) * .6); g *= mix(.80, 1.12, vE);
        // jehličí ve svislých pruzích, tmavý spodek pod horním patrem
        float br = vnoise(vec2(atan(vS.y, vS.x) * 4.5 + vR * 40.0, vW.y * .16)); g *= .88 + .26 * br; g *= mix(1.0, .74, smoothstep(.55, 1.0, vV));
        float edge = 1.0 - vV + (br - .5) * .5 + (vnoise(vS * .35 + vR * 9.0) - .5) * .35;
        float s = smoothstep(1.06 - uTreeSnow * .86, 1.22 - uTreeSnow * .80, edge);
        vec3 c = mix(g, vec3(.945, .965, 1.0), s * .97);
        c = mix(c, forestTone() * (.90 + .20 * vR), vFar * .82);
        gl_FragColor = vec4(fogged(c * vL * mix(1.16, 1.03, s), vW), 1.0);
      }`,
  });
}

/* ---------- domy ---------- */
export function decodeHouses(h: House[], g: Ground): Float32Array {
  const o = new Float32Array(h.length * 4); h.forEach(([x, z, w, d, , e], i) => o.set([x, g.at(x, z), z, Math.min(Math.max(w, d) * .9, e * 2.2 + 6)], i * 4)); return o;
}
export class Village {
  readonly group = new THREE.Group();
  constructor(U: Uniforms, d: SceneData) {
    const g = d.ground, S = 1.3; const list = d.houses.filter(h => g.inside(h[0], h[1], 14));
    // jednotkový dům: hřeben podél delší strany (x); aP: 0 stěna, 1 střecha, 2 štít, 3 komín; aK: patra tvaru
    const P: number[] = [], N: number[] = [], K: number[] = [], I: number[] = [], UV: number[] = [];
    const quad = (v: number[][], n: number[], part: number, uv: number[][]) => { const b = P.length / 3; v.forEach((p, i) => { P.push(...p); N.push(...n); K.push(part); UV.push(...uv[i]!); }); I.push(b, b + 1, b + 2); if (v.length === 4) I.push(b, b + 2, b + 3); };
    const U4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
    quad([[-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]], [0, 0, 1], 0, U4); quad([[.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]], [0, 0, -1], 0, U4);
    quad([[.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]], [1, 0, 0], 0, U4); quad([[-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]], [-1, 0, 0], 0, U4);
    quad([[.5, 1, .5], [.5, 1, -.5], [.5, 2, 0]], [1, 0, 0], 2, [[0, 0], [1, 0], [.5, 1]]); quad([[-.5, 1, -.5], [-.5, 1, .5], [-.5, 2, 0]], [-1, 0, 0], 2, [[0, 0], [1, 0], [.5, 1]]);
    const o = .56, e = .93; // přesah
    quad([[-o, e, .58], [o, e, .58], [o, 2.04, 0], [-o, 2.04, 0]], [0, .7, .7], 1, U4); quad([[o, e, -.58], [-o, e, -.58], [-o, 2.04, 0], [o, 2.04, 0]], [0, .7, -.7], 1, U4);
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('aP', new THREE.Float32BufferAttribute(K, 1)); geo.setAttribute('aUv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
    const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4);
    list.forEach(([x, z, w, dd, rot, ev, type], i) => {
      let W = Math.max(w, 5) * S, D = Math.max(dd, 5) * S, a = rot; if (D > W) { [W, D] = [D, W]; a += Math.PI / 2; }
      const H = Math.min(Math.max(ev, 2.8), 14) * S * 1.12, roof = type === 2 ? 1.2 : Math.min(D * .52, 13);
      A.set([x, Math.min(g.at(x, z), g.at(x + W * .3, z), g.at(x - W * .3, z), g.at(x, z + D * .3), g.at(x, z - D * .3)) - .5, z, a], i * 4); B.set([W, H, D, roof], i * 4);
    });
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); geo.instanceCount = list.length;
    const mat = material(U, {
      side: THREE.DoubleSide,
      vertex: /* glsl */ `attribute float aP; attribute vec2 aUv; attribute vec4 aA, aB; varying float vP2, vR, vVis; varying vec2 vUv2, vDim; varying vec3 vW, vN;
        void main(){ vec3 p = position; float r = max(p.y - 1.0, 0.0); float b = min(p.y, 1.0); p = vec3(p.x * aB.x, b * aB.y + r * aB.w, p.z * aB.z);
          vec3 n = normal; if (aP > .5 && aP < 1.5) n = normalize(vec3(0.0, aB.z * .5, sign(normal.z) * aB.w)); float c = cos(aA.w), s = sin(aA.w); mat2 m = mat2(c, -s, s, c); p.xz = m * p.xz; n.xz = m * n.xz;
          vW = aA.xyz + p; vN = n; vP2 = aP; vR = h12(aA.xz * .173); vUv2 = aUv; vDim = vec2(abs(normal.x) > .5 ? aB.z : aB.x, aP > 1.5 ? aB.w : aB.y); vVis = sunVis(vW + vec3(0.0, 3.0, 0.0), 4.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragment: /* glsl */ `varying float vP2, vR, vVis; varying vec2 vUv2, vDim; varying vec3 vW, vN;
        void main(){
          vec3 n = normalize(vN); vec3 l = light(n, vVis, mix(.8, 1.0, vUv2.y)); vec3 c; vec3 em = vec3(0.0);
          if (vP2 > .5 && vP2 < 1.5) { // střecha: sníh podle naměřené výšky, holý okraj
            vec3 tile = vR < .4 ? vec3(.42, .24, .22) : vR < .75 ? vec3(.30, .31, .35) : vec3(.46, .33, .26);
            float s = smoothstep(4.0, 13.0, snowDepth(vW.y / EXAG + uHMin) + uTreeSnow * 14.0 + (vnoise(vW.xz * .35) - .5) * 9.0) * smoothstep(0.02, .12, vUv2.y); c = mix(tile, vec3(.97, .98, 1.0), s);
          } else {
            c = vR < .30 ? vec3(.43, .30, .23) : vR < .52 ? vec3(.93, .88, .78) : vR < .68 ? vec3(.86, .74, .55) : vR < .80 ? vec3(.62, .30, .24) : vR < .9 ? vec3(.78, .82, .82) : vec3(.33, .25, .21);
            if (vP2 > 1.5) c = mix(c, vec3(.38, .27, .21), .75);
            vec2 q = vUv2 * vDim / vec2(4.6, 4.4); vec2 id = floor(q), f = fract(q); float fits = step(1.0, vDim.x / 4.6) ;
            float win = step(.28, f.x) * step(f.x, .72) * step(.30, f.y) * step(f.y, .76) * fits * step(q.x, floor(vDim.x / 4.6)) * (vP2 > 1.5 ? step(.25, vUv2.x) * step(vUv2.x, .75) * step(vUv2.y, .55) : 1.0);
            float on = step(.42, h12(id + vR * 91.0 + floor(n.x * 2.0) * 7.0)); c = mix(c, vec3(.20, .25, .33), win * .9); em = vec3(1.0, .74, .36) * win * on * smoothstep(.25, .75, uNight) * 1.05;
          }
          gl_FragColor = vec4(fogged(c * l * 1.04 + em, vW), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; this.group.add(mesh);
    // teplá záře pod okny
    const gg = new THREE.BufferGeometry(); const gp = new Float32Array(list.length * 3), gs = new Float32Array(list.length); list.forEach((h, i) => { gp.set([A[i * 4]!, A[i * 4 + 1]! + 7, A[i * 4 + 2]!], i * 3); gs[i] = Math.min(B[i * 4]! * 3.0 + 20, 110); });
    gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('aS', new THREE.BufferAttribute(gs, 1));
    const glow = new THREE.Points(gg, glowMaterial(U, 'uNight', .30, '1.0, .60, .26')); glow.frustumCulled = false; glow.renderOrder = 5; this.group.add(glow);
  }
}
export function glowMaterial(U: Uniforms, gate: 'uNight' | 'uLamps', k: number, rgb: string): THREE.ShaderMaterial {
  return material(U, {
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertex: `attribute float aS; varying float vA; void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); mv.xyz *= 1.0 - 14.0 / length(mv.xyz); gl_Position = projectionMatrix * mv; gl_PointSize = aS / (uPx * -mv.z) * uRatio; vec3 v = position - cameraPosition; float hf = smoothstep(uFog.x - 90.0, uFog.x + 210.0, position.y) * uFog.y; vA = smoothstep(.15, .8, ${gate}) * (1.0 - hf * .8); if (vA < .003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragment: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; float a = max(1.0 - d, 0.0); gl_FragColor = vec4(vec3(${rgb}) * a * a * vA * ${k.toFixed(2)}, 1.0); }`,
  });
}
