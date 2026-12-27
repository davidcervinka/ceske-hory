import * as THREE from 'three';
import type { Ground } from './data.ts';

/** Uniformy sdílené všemi materiály; mění se na jednom místě v index.ts. */
export function makeUniforms(ground: Ground, mask1: THREE.Texture, mask2: THREE.Texture) {
  const tHeight = new THREE.DataTexture(ground.y, ground.n, ground.n, THREE.RedFormat, THREE.FloatType);
  tHeight.minFilter = tHeight.magFilter = THREE.NearestFilter; tHeight.needsUpdate = true;
  return {
    uTime: { value: 0 }, uSize: { value: ground.size }, uN: { value: ground.n }, uHMin: { value: ground.hMin },
    tHeight: { value: tHeight as THREE.Texture }, tMask1: { value: mask1 }, tMask2: { value: mask2 },
    tShadow: { value: null as THREE.Texture | null },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
    uAmbSky: { value: new THREE.Color() }, uAmbGnd: { value: new THREE.Color() }, uFill: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() },
    /** x = dolní mez mlhy (y světa), y = síla výškové mlhy, z = síla dálkového oparu, w = vzdálenost, od které opar začíná */
    uFog: { value: new THREE.Vector4(1e5, 0, 0, 2000) },
    uNight: { value: 0 }, uLamps: { value: 0 },
    uTreeSnow: { value: 0 },
    /** dvojice (výška n. m., cm), vzestupně */
    uSnow: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(0, 0)) },
    uPx: { value: 0.001 }, uRes: { value: new THREE.Vector2(1, 1) },
    uWind: { value: new THREE.Vector2(0, 0) },
    /** kam už vítr unesl vzduch od startu (m); sčítá se, aby změna větru nic neposkočila */
    uFlow: { value: new THREE.Vector2(0, 0) }, uRatio: { value: 1 },
  };
}
export type Uniforms = ReturnType<typeof makeUniforms>;

export const GLSL = /* glsl */ `
uniform float uTime, uSize, uN, uHMin, uNight, uLamps, uTreeSnow, uPx, uRatio;
uniform sampler2D tHeight, tMask1, tMask2, tShadow;
uniform vec3 uSunDir, uSunCol, uAmbSky, uAmbGnd, uFill, uFogCol;
uniform vec4 uFog; uniform vec2 uSnow[4]; uniform vec2 uRes, uWind, uFlow;
const float EXAG = 1.6;
vec2 slab(vec2 xz){ return xz / uSize + 0.5; }
float groundY(vec2 xz){
  vec2 g = clamp(slab(xz) * (uN - 1.0), vec2(0.0), vec2(uN - 1.001)); ivec2 i = ivec2(g); vec2 f = g - vec2(i);
  float a = texelFetch(tHeight, i, 0).r, b = texelFetch(tHeight, i + ivec2(1,0), 0).r, c = texelFetch(tHeight, i + ivec2(0,1), 0).r, d = texelFetch(tHeight, i + ivec2(1,1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h12(i), h12(i+vec2(1,0)), f.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return .5*vnoise(p) + .27*vnoise(p*2.13+7.1) + .15*vnoise(p*4.31+3.7) + .08*vnoise(p*8.7); }
/** přirozený sníh v cm podle výšky, z měření stanic */
float snowDepth(float elev){
  float d = uSnow[0].y;
  for (int i = 0; i < 3; i++) d = mix(d, uSnow[i+1].y, clamp((elev - uSnow[i].x) / max(uSnow[i+1].x - uSnow[i].x, 1.0), 0.0, 1.0));
  return d;
}
/** viditelnost slunce: textura drží výšku, od které je bod osvětlený */
float sunVis(vec3 p, float soft){ float s = texture2D(tShadow, slab(p.xz)).r; return smoothstep(s - soft, s + soft, p.y); }
vec3 light(vec3 n, float vis, float ao){
  float up = n.y * .5 + .5;
  vec3 amb = mix(uAmbGnd, uAmbSky, up) * ao;
  float fill = max(dot(n, normalize(vec3(-.42, .5, -.76))), 0.0);
  float d = max(dot(n, uSunDir), 0.0);
  return amb + uFill * fill * ao + uSunCol * vis * (d * .82 + .18 * smoothstep(0.0, .25, d));
}
/* strom vysoký h metrů: 0 = zblízka jednotlivý, 1 = z dálky už jen součást lesa */
float farTree(float h, vec3 p){ return 1.0 - smoothstep(7.0, 19.0, h / (uPx * distance(cameraPosition, p))); }
vec3 forestTone(){ return mix(vec3(.135, .335, .30), vec3(.80, .86, .93), uTreeSnow * .36); }
vec3 fogged(vec3 c, vec3 p){
  vec3 v = p - cameraPosition; float dist = length(v);
  float wob = (vnoise(p.xz * .0021 - uFlow * .0035) - .5) * 150.0 + (vnoise(p.xz * .007 - uFlow * .009) - .5) * 60.0;
  float hf = smoothstep(uFog.x - 90.0, uFog.x + 210.0, p.y + wob) * uFog.y;
  float hz = (1.0 - exp(-max(dist - uFog.w, 0.0) / 2600.0)) * uFog.z;
  return mix(c, uFogCol, clamp(1.0 - (1.0 - hf) * (1.0 - hz), 0.0, .97));
}
/* trasy, rolby a lanovky zůstávají čitelné i v mlze */
vec3 clearly(vec3 c, vec3 p){ return mix(c, fogged(c, p), .16); }
`;

export function material(U: Uniforms, o: { vertex: string; fragment: string; uniforms?: Record<string, THREE.IUniform>; [k: string]: unknown }): THREE.ShaderMaterial {
  const { vertex, fragment, uniforms, ...rest } = o;
  return new THREE.ShaderMaterial({
    vertexShader: GLSL + vertex, fragmentShader: GLSL + fragment,
    uniforms: { ...(U as unknown as Record<string, THREE.IUniform>), ...uniforms }, ...(rest as THREE.ShaderMaterialParameters),
  });
}

/** Skládačka jednoduchých těles s barvou vrcholů; vše do jedné geometrie. */
export class Kit {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private i: number[] = [];
  private col = new THREE.Color();
  add(g: THREE.BufferGeometry, color: string | number, m?: THREE.Matrix4): this {
    const q = (m ? g.clone().applyMatrix4(m) : g); if (!q.attributes.normal) q.computeVertexNormals();
    const base = this.p.length / 3, P = q.attributes.position!, N = q.attributes.normal!;
    this.col.setStyle(typeof color === 'string' ? color : '#' + color.toString(16).padStart(6, '0'), THREE.LinearSRGBColorSpace);
    for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.c.push(this.col.r, this.col.g, this.col.b); }
    if (q.index) for (let k = 0; k < q.index.count; k++) this.i.push(base + q.index.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, rx = 0, rz = 0): this {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z);
    return this.add(new THREE.BoxGeometry(w, h, d), color, m);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); return g;
  }
}

/** Materiál drobných předmětů (sloupy, sedačky, lyžaři): barva vrcholu × barva instance, šednutí při zavření. */
export function propMaterial(U: Uniforms): THREE.ShaderMaterial {
  return material(U, {
    vertexColors: true,
    vertex: /* glsl */ `
      attribute float aGrey; varying vec3 vC;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(instanceMatrix) * normal);
        vec3 c = color;
        #ifdef USE_INSTANCING_COLOR
          c = color.r > .995 && color.b > .995 ? instanceColor : color;
        #endif
        c = mix(c, vec3(dot(c, vec3(.35,.5,.15))) * .55 + .33, aGrey);
        vec3 l = light(n, sunVis(w.xyz, 3.0), 1.0);
        vC = c * min(l * 1.06, vec3(1.15)) + c * uNight * .10; vC = mix(vC, fogged(vC, w.xyz), .34);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragment: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0); }',
  });
}

export const hex = (s: string) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace);
export const damp = (a: number, b: number, tau: number, dt: number) => a + (b - a) * (1 - Math.exp(-dt / tau));
export const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
