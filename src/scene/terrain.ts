import * as THREE from 'three';
import { material, type Uniforms } from './common.ts';
import type { Ground } from './data.ts';

export const BASE_Y = -210;

export function buildTerrain(U: Uniforms, g: Ground, stride: number): THREE.Group {
  const group = new THREE.Group();
  const m = Math.floor((g.n - 1) / stride) + 1, step = g.size / (m - 1);
  // dlaždice kvůli ořezu mimo záběr
  const T = 8, q = (m - 1) / T;
  const mat = material(U, { vertex: VERT, fragment: FRAG });
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
    const w = q + 1, pos = new Float32Array(w * w * 3), nor = new Int8Array(w * w * 4), idx = new Uint32Array(q * q * 6);
    let k = 0, a = 0;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const gi = (ti * q + i) * stride, gj = (tj * q + j) * stride, x = gi * g.step - g.half, z = gj * g.step - g.half;
      const Y = (u: number, v: number) => g.y[Math.min(Math.max(v, 0), g.n - 1) * g.n + Math.min(Math.max(u, 0), g.n - 1)]!;
      const nx = Y(gi - 1, gj) - Y(gi + 1, gj), nz = Y(gi, gj - 1) - Y(gi, gj + 1), ny = 2 * g.step, l = Math.hypot(nx, ny, nz);
      pos[k * 3] = x; pos[k * 3 + 1] = Y(gi, gj); pos[k * 3 + 2] = z;
      nor[k * 4] = nx / l * 127; nor[k * 4 + 1] = ny / l * 127; nor[k * 4 + 2] = nz / l * 127; k++;
    }
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
      const p = j * w + i;
      // střídání úhlopříčky, ať svah nemá „rybí kost“
      if ((i + j) & 1) { idx[a++] = p; idx[a++] = p + w; idx[a++] = p + 1; idx[a++] = p + 1; idx[a++] = p + w; idx[a++] = p + w + 1; }
      else { idx[a++] = p; idx[a++] = p + w; idx[a++] = p + w + 1; idx[a++] = p; idx[a++] = p + w + 1; idx[a++] = p + 1; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, mat); geo.computeBoundingSphere(); group.add(mesh);
  }
  void step;
  group.add(buildWalls(U, g), contactShadow(U));
  return group;
}

const VERT = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main(){
  vec2 uv = slab(vP.xz); vec3 m1 = texture2D(tMask1, uv).rgb, m2 = texture2D(tMask2, uv).rgb;
  float dist = length(vP - cameraPosition); float near = 1.0 - smoothstep(500.0, 1900.0, dist);
  vec3 n = normalize(vN);
  float elev = vP.y / EXAG + uHMin;
  float slope = 1.0 - n.y;
  float n1 = fbm(vP.xz * .011), n2 = fbm(vP.xz * .055 + 11.0), n3 = vnoise(vP.xz * .21);
  // drobná modelace sněhu, ať plochy nejsou z plastu
  vec2 g2 = vec2(vnoise(vP.xz * .045 + vec2(3.0, 0.0)) - vnoise(vP.xz * .045 - vec2(3.0, 0.0)), vnoise(vP.xz * .045 + vec2(0.0, 3.0)) - vnoise(vP.xz * .045 - vec2(0.0, 3.0)));
  float piste = smoothstep(.38, .62, m1.r + (n3 - .5) * .12);
  n = normalize(n + vec3(g2.x, 0.0, g2.y) * .16 * (1.0 - piste * .8));

  // přirozený sníh: prosvítání trávy podle změřené výšky
  float cm = snowDepth(elev);
  float need = 3.0 + 24.0 * pow(n1 * .62 + n2 * .38, 2.6) + slope * 22.0;
  float cover = smoothstep(need - 5.0, need + 4.0, cm);
  vec3 grass = mix(vec3(.55, .50, .31), vec3(.44, .43, .25), n2); grass = mix(grass, vec3(.48, .38, .27), smoothstep(.55, .8, n1) * .6);
  vec3 snow = vec3(.955, .972, 1.0);
  vec3 c = mix(mix(grass, vec3(.80, .81, .78), .22 * smoothstep(0.0, 4.0, cm)), snow, cover);

  // pole a meze
  float forest = smoothstep(.28, .85, m1.g);
  vec3 floorC = mix(vec3(.33, .39, .34), vec3(.88, .93, .985), clamp(cover * .98 + n2 * .14 - .07, 0.0, 1.0));
  floorC = mix(floorC, forestTone() * (.92 + .12 * n2), farTree(30.0, vP) * .72);
  c = mix(c, floorC, forest * mix(.78, .95, farTree(30.0, vP)) * (1.0 - piste));

  // voda a cesty
  c = mix(c, vec3(.32, .43, .52), smoothstep(.35, .7, m2.g) * .85);
  float road = smoothstep(.32, .68, m2.r) * (1.0 - piste);
  c = mix(c, mix(vec3(.52, .52, .53), vec3(.80, .82, .85), .35 + .4 * n2), road * .82);

  // upravená sjezdovka: technický sníh je bílý vždycky, zblízka manšestr
  float str = dot(vP.xz, vec2(.85, -.52)); // pevný směr: podle normály by se rýhy stáčely
  float cord = sin(str * 1.55) * .5 + .5; float cw = near * (1.0 - smoothstep(260.0, 1100.0, dist));
  vec3 ps = vec3(1.0, 1.0, 1.0) - vec3(.105, .075, .034) * cord * cw - vec3(.03, .022, .008) * n3;
  c = mix(c, ps, piste);
  float edge = smoothstep(.10, .42, m1.r) * (1.0 - smoothstep(.55, .9, m1.r)); c *= 1.0 - edge * .06;

  float ao = mix(1.0, m2.b, .40 * (1.0 - forest * .50)) * (1.0 - forest * .05 * (1.0 - piste));
  float vis = sunVis(vP + vec3(0.0, 1.6, 0.0), 2.6);
  vec3 l = light(n, vis, ao);
  vec3 col = c * l * (1.0 + .07 * piste);
  // lampy večerního lyžování
  float lamp = m1.b * uLamps; col = mix(col, c * vec3(1.0, .86, .62), clamp(lamp * 1.05, 0.0, .92));
  gl_FragColor = vec4(fogged(col, vP), 1.0);
}`;

function buildWalls(U: Uniforms, g: Ground): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], top: number[] = [], idx: number[] = [], n = g.n, h = g.half;
  const wall = (f: (i: number) => [number, number], nx: number, nz: number, flip: boolean) => {
    const b = pos.length / 3;
    for (let i = 0; i < n; i++) { const [x, z] = f(i), y = g.at(x, z); pos.push(x, y, z, x, BASE_Y, z); nor.push(nx, 0, nz, nx, 0, nz); top.push(y, y); }
    for (let i = 0; i < n - 1; i++) { const p = b + i * 2; if (flip) idx.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); else idx.push(p, p + 2, p + 1, p + 2, p + 3, p + 1); }
  };
  const s = (i: number) => -h + i * g.step;
  wall(i => [s(i), -h], 0, -1, false); wall(i => [s(i), h], 0, 1, true); wall(i => [-h, s(i)], -1, 0, true); wall(i => [h, s(i)], 1, 0, false);
  const b = pos.length / 3; pos.push(-h, BASE_Y, -h, h, BASE_Y, -h, h, BASE_Y, h, -h, BASE_Y, h); for (let i = 0; i < 4; i++) { nor.push(0, -1, 0); top.push(9999); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1)); geo.setIndex(idx);
  const mat = material(U, {
    side: THREE.DoubleSide,
    vertex: 'attribute float aTop; varying float vTop; varying vec3 vP, vN; void main(){ vTop = aTop; vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragment: /* glsl */ `varying float vTop; varying vec3 vP, vN;
      void main(){
        float d = vTop - vP.y; float u = vP.x + vP.z; float w = fwidth(d) * .8;
        float a = vnoise(vec2(u * .012, 1.0)), b = vnoise(vec2(u * .045, 4.0)), c2 = vnoise(vec2(u * .16, 9.0));
        float elev = vTop / EXAG + uHMin; float cm = snowDepth(elev);
        // vrstvy: sníh, hlína, svahoviny, svor
        float s0 = (7.0 + min(cm, 60.0) * .16 + 5.0 * b + 2.0 * c2), s1 = s0 + 15.0 + 15.0 * a + 5.0 * b, s2 = s1 + 24.0 + 26.0 * vnoise(vec2(u * .008, 12.0)) + 6.0 * b;
        float y = vP.y + 46.0 * vnoise(vec2(u * .0016, 3.0)) + 10.0 * a; // zvlněné vrstvy skály
        float band = vnoise(vec2(y * .047, 2.0)), fine = vnoise(vec2(y * .16, u * .004));
        vec3 rock = mix(vec3(.45, .47, .52), vec3(.60, .61, .63), step(.42, band)); rock = mix(rock, vec3(.36, .38, .44), step(.72, band)); rock *= .93 + .14 * step(.55, fine);
        rock *= .96 + .08 * step(.5, vnoise(vec2(u * .02 + y * .03, y * .02)));
        float st = step(.86, vnoise(vec2(u * .05, d * .09))) * step(s1, d) * step(d, s2 + 12.0);
        vec3 scree = mix(vec3(.55, .47, .40), vec3(.70, .66, .60), st), soil = vec3(.36, .27, .22);
        vec3 c = mix(rock, scree, 1.0 - smoothstep(s2 - w, s2 + w, d));
        c = mix(c, soil, 1.0 - smoothstep(s1 - w, s1 + w, d));
        c = mix(c, vec3(.96, .975, 1.0), 1.0 - smoothstep(s0 - w, s0 + w, d));
        float shade = mix(1.0, .66, smoothstep(0.0, 620.0, d)) ;
        vec3 n = normalize(vN); float face = max(dot(n, uSunDir), 0.0);
        vec3 l = mix(uAmbGnd, uAmbSky, .62) * 1.04 + uFill * max(dot(n, normalize(vec3(-.42, .5, -.76))), 0.0) * 1.3 + uSunCol * face;
        gl_FragColor = vec4(mix(c * l * shade, uFogCol, uFog.z * .25), 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

function contactShadow(U: Uniforms): THREE.Mesh {
  const s = U.uSize.value * 1.8, geo = new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2);
  const mat = material(U, {
    transparent: true, depthWrite: false, uniforms: { uH: { value: U.uSize.value / 2 - 510 } },
    vertex: 'varying vec2 vQ; void main(){ vQ = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragment: 'uniform float uH; varying vec2 vQ; void main(){ vec2 q = abs(vQ) - vec2(uH); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); float a = 1.0 - smoothstep(-300.0, 2200.0, d); gl_FragColor = vec4(vec3(.05, .10, .20), a * a * mix(.30, .42, uNight)); }',
  });
  const m = new THREE.Mesh(geo, mat); m.position.y = BASE_Y - 230; m.renderOrder = -10; return m;
}
