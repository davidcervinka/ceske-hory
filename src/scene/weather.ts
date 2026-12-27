import * as THREE from 'three';
import { damp, material, type Uniforms } from './common.ts';

/** Sníh a déšť: objem nad deskou (plné vločky v celé krajině) + blízká vrstva před kamerou. */
export class Precipitation {
  readonly group = new THREE.Group();
  readonly u = { uRate: { value: 0 }, uLine: { value: 0 }, uFar: { value: new THREE.Vector2(0, 0) }, uTarget: { value: new THREE.Vector3() }, uDist: { value: 2000 }, uLean: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() }, uFall: { value: 0 }, uTall: { value: 1250 } };
  private slab: THREE.InstancedBufferGeometry; private near: THREE.InstancedBufferGeometry; private nS: number; private nN: number;
  /** relief = převýšený rozdíl výšek na desce; sloupec vloček musí sahat nad nejvyšší hřeben */
  constructor(U: Uniforms, nSlab: number, nNear: number, relief: number) {
    this.u.uTall.value = Math.max(1250, relief + 380);
    this.nS = nSlab; this.nN = nNear;
    const make = (n: number, near: boolean) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4));
      const m = new THREE.Mesh(g, this.mat(U, near)); m.frustumCulled = false; m.renderOrder = near ? 21 : 20; this.group.add(m); return g;
    };
    this.slab = make(nSlab, false); this.near = make(nNear, true);
  }
  private mat(U: Uniforms, near: boolean): THREE.ShaderMaterial {
    return material(U, {
      transparent: true, depthWrite: false, depthTest: !near, side: THREE.DoubleSide, defines: near ? { NEAR: 1 } : {}, uniforms: this.u,
      vertex: /* glsl */ `attribute vec4 aR; uniform float uRate, uLine, uDist, uFall, uTall; uniform vec3 uTarget; uniform vec2 uLean, uDrift; varying vec2 vQ; varying float vA, vRain; varying vec3 vW;
        void main(){
          vQ = position.xy; float seed = aR.w; float sp = .75 + .5 * fract(seed * 13.7); vec3 L, o; vec3 r = aR.xyz;
          #ifdef NEAR
            float b = uDist * .92; L = vec3(b, b, b); o = cameraPosition;
          #else
            L = vec3(uSize, uTall, uSize); o = vec3(0.0, uTall * .5, 0.0);
          #endif
          // každá částice je napořád vločka, nebo kapka; ukáže se jen tam, kde podle výšky právě padá její druh
          float fallS = uFall * 46.0 * sp, fallR = uFall * 210.0 * sp; vec3 p; float ra = step(.5, fract(seed * 57.31)); float fall = mix(fallS, fallR, ra); vec2 lean = uLean * mix(1.0, .30, ra);
          vec3 q = r * L; q.y -= fall; q.xz += uDrift * sp * mix(46.0, 63.0, ra); q.x += (1.0 - ra) * sin(uFall * 1.1 * sp + seed * 40.0) * 9.0; q.z += (1.0 - ra) * cos(uFall * .9 * sp + seed * 70.0) * 9.0;
          p = mod(q - o + L * .5, L) - L * .5 + o; vec3 vel = vec3(lean.x, -1.0, lean.y);
          vec4 cp = projectionMatrix * viewMatrix * vec4(p, 1.0); float dist = cp.w; vW = p;
          vA = step(fract(seed * 91.7) * .999, uRate); vRain = ra;
          #ifdef NEAR
            float elev = uTarget.y / EXAG + uHMin + cp.y / cp.w * 150.0;
          #else
            float elev = groundY(p.xz) / EXAG + uHMin;
          #endif
          float wet = smoothstep(-28.0, 28.0, uLine - elev); vA *= mix(1.0 - wet, wet, ra);
          #ifdef NEAR
            vA *= smoothstep(uDist * .03, uDist * .10, dist) * (1.0 - smoothstep(uDist * .34, uDist * .46, length(p - cameraPosition)));
            float px = mix(1.4 + 3.4 * seed * seed * seed, 1.0, ra) * clamp(uDist * .22 / max(dist, 1.0), .5, 2.0); float len = 11.0 + 13.0 * seed;
            vA *= mix(.92, .40, ra);
          #else
            float gy = groundY(p.xz); vA *= smoothstep(0.0, 12.0, p.y - gy) * (1.0 - smoothstep(gy + 520.0, gy + 760.0, p.y)); vec2 ed = abs(p.xz) / (uSize * .5); vA *= 1.0 - smoothstep(.94, .995, max(ed.x, ed.y));
            float px = clamp(mix(5.2, 2.0, ra) / (uPx * dist), .55, 3.4) * mix(.7 + .7 * seed, .7, ra); float len = clamp(36.0 / (uPx * dist), 4.0, 24.0); vA *= mix(.95, .50, ra);
          #endif
          vec2 off; if (ra > .5) { vec4 c2 = projectionMatrix * viewMatrix * vec4(p + normalize(vel) * 30.0, 1.0); vec2 d = normalize((c2.xy / c2.w - cp.xy / cp.w) * uRes + vec2(0.0, -1e-5)); off = d * position.y * len * .5 + vec2(-d.y, d.x) * position.x * px; } else off = position.xy * px;
          if (vA < .01 || cp.w < 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          cp.xy += off * 2.0 / uRes * cp.w; gl_Position = cp;
        }`,
      fragment: /* glsl */ `varying vec2 vQ; varying float vA, vRain; varying vec3 vW;
        void main(){ float a; vec3 c; if (vRain > .5) { a = (1.0 - abs(vQ.x)) * smoothstep(1.0, .2, vQ.y) * smoothstep(-1.0, .0, vQ.y); c = mix(vec3(.30, .42, .58), vec3(.55, .68, .88), uNight); } else { a = 1.0 - smoothstep(.62, 1.0, length(vQ)); c = mix(vec3(1.0), vec3(.80, .87, 1.0), uNight); }
          gl_FragColor = vec4(c, a * vA); }`,
    });
  }
  /** mm/h → hustota; odmocnina, aby byl vidět i slabý sníh */
  static density(mm: number): number { return mm < .03 ? 0 : Math.min(.10 + Math.sqrt(mm / 6) * .9, 1); }
  update(dt: number, rate: number, moving: boolean): void {
    const u = this.u; u.uRate.value = damp(u.uRate.value, Precipitation.density(rate), .5, dt); if (moving) { u.uFall.value += dt; u.uDrift.value.addScaledVector(u.uLean.value, dt); } this.group.visible = u.uRate.value > .004;
    this.slab.instanceCount = this.nS; this.near.instanceCount = this.nN;
  }
}

/** Nízkopolygonové obláčky nad deskou; před kamerou se ztrácejí, aby nezakryly svahy. */
export class Clouds {
  readonly mesh: THREE.Mesh; readonly u = { uCover: { value: 0 }, uShift: { value: new THREE.Vector2() }, uTarget: { value: 2000 }, uRain: { value: 0 } };
  constructor(U: Uniforms, n = 54) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = []; const blobs = [[0, 0, 0, 1], [.95, -.12, .1, .72], [-.98, -.14, -.1, .68], [.35, .28, -.25, .74], [-.42, .2, .28, .66], [1.6, -.28, .05, .42], [-1.6, -.28, 0, .40]];
    for (const [x, y, z, r] of blobs) { const s = new THREE.IcosahedronGeometry(r, 1); s.computeVertexNormals(); const b = pos.length / 3, P = s.attributes.position!, N = s.attributes.normal!; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) + x!, Math.max(P.getY(i) * .66 + y!, -.36), P.getZ(i) * .8 + z!); const ox = P.getX(i) / r!, oy = P.getY(i) / r!, oz = P.getZ(i) / r!; nor.push(N.getX(i) * .55 + ox * .45, N.getY(i) * .55 + oy * .45, N.getZ(i) * .55 + oz * .45); idx.push(b + i); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([(i * .618034 + .13) % 1, (i * .754877 + .37) % 1, Math.random(), i / n], i * 4); g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4));
    this.mesh = new THREE.Mesh(g, material(U, {
      transparent: true, uniforms: this.u,
      vertex: /* glsl */ `attribute vec4 aI; uniform float uCover, uTarget; uniform vec2 uShift; varying vec3 vN, vW; varying float vA, vY;
        void main(){ float S = uSize * 1.5; vec2 c = mod(aI.xy * S + uShift, S) - S * .5; float r = 80.0 + 130.0 * aI.z * aI.z; float grow = smoothstep(aI.w - .02, aI.w + .06, uCover); vec2 e = abs(c) / (S * .5); float edge = 1.0 - smoothstep(.84, 1.0, max(e.x, e.y)); r *= grow * edge;
          float y = max(groundY(c) * .5 + 500.0, groundY(c) + 170.0) + fract(aI.z * 7.7) * 190.0; float a = aI.z * 6.28; vec3 p = position; p.xz = mat2(cos(a * .2), -sin(a * .2), sin(a * .2), cos(a * .2)) * p.xz; vW = vec3(c.x, y, c.y) + p * r; vN = normal; vY = position.y;
          vec3 ctr = vec3(c.x, y, c.y); float d = length(ctr - cameraPosition); float far = smoothstep(uTarget * .98, uTarget * 1.30, d); r *= far; vW = ctr + p * r; vA = step(.02, grow * edge * far); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (vA < .01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragment: /* glsl */ `uniform float uRain; varying vec3 vN, vW; varying float vA, vY;
        void main(){ vec3 n = normalize(vN); float d = dot(n, uSunDir) * .5 + .5; vec3 base = mix(uAmbGnd * 1.12 + .10, uAmbSky * 1.08 + .10, smoothstep(-.5, .8, n.y)); vec3 c = base + uSunCol * d * d * .85; c = mix(c, c * .86, uRain); c = mix(c, uFogCol, .10 + .25 * uFog.z);
          gl_FragColor = vec4(c, 1.0); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
}

/** Šipky větru plynoucí nad terénem skutečným směrem. */
export class WindDarts {
  readonly mesh: THREE.Mesh; readonly u = { uCol: { value: new THREE.Color() }, uDist: { value: 2000 }, uShift: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uK: { value: 0 }, uC: { value: new THREE.Vector2() } };
  constructor(U: Uniforms, n = 150) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1, -.52, 0, -.72, 0, 0, -.36, .52, 0, -.72], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([(i * .618034 + .21) % 1, (i * .754877 + .09) % 1, Math.random(), i / n], i * 4); g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4));
    this.mesh = new THREE.Mesh(g, material(U, {
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertex: /* glsl */ `attribute vec4 aI; uniform float uDist, uK; uniform vec2 uShift, uDir, uC; varying float vA; varying vec3 vP;
        void main(){ float S = min(uDist * 1.5, uSize * .96); vec2 q = aI.xy * S + uShift * (.8 + .4 * aI.z) - uC; vec2 c = mod(q + S * .5, S) - S * .5 + uC; vec2 e = abs(c - uC) / (S * .5); vA = (1.0 - smoothstep(.75, 1.0, max(e.x, e.y))) * step(max(abs(c.x), abs(c.y)), uSize * .485) * uK * step(aI.w, .35 + uK * .65);
          float s = clamp(uDist * .0105, 5.0, 44.0); float h = 30.0 + 22.0 * aI.z + s; float y0 = groundY(c), y1 = groundY(c + uDir * 60.0), y2 = groundY(c - uDir * 60.0); vec3 f = normalize(vec3(uDir.x * 120.0, y1 - y2, uDir.y * 120.0)); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)); vec3 toCam = normalize(cameraPosition - vec3(c.x, y0, c.y)); r = normalize(cross(toCam, f)); 
          vec3 w = vec3(c.x, max(y0, .5 * (y1 + y2)) + h, c.y) + f * position.z * s + r * position.x * s; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); if (vA < .01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragment: 'uniform vec3 uCol; varying float vA; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(uCol, uCol * 1.18, step(0.0, vP.x)), vA * .94); }',
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
}
