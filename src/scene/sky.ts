import * as THREE from 'three';
import * as SunCalc from 'suncalc';
import { hex, smooth, clamp } from './common.ts';
import { EXAG } from './data.ts';

interface Key { alt: number; top: THREE.Color; mid: THREE.Color; bot: THREE.Color; amb: THREE.Color; gnd: THREE.Color; fill: THREE.Color; sun: THREE.Color; glow: THREE.Color }
const key = (alt: number, top: string, mid: string, bot: string, amb: string, gnd: string, fill: string, sun: string, glow: string): Key =>
  ({ alt, top: hex(top), mid: hex(mid), bot: hex(bot), amb: hex(amb), gnd: hex(gnd), fill: hex(fill), sun: hex(sun), glow: hex(glow) });

/** Paleta podle skutečné výšky slunce nad obzorem (°). Tištěné barvy, ne fyzika. */
const DAY: Key[] = [
  key(-16, '#0a1530', '#152a52', '#2b4b7c', '#4a659a', '#1d2c50', '#1c2b4c', '#000000', '#2b4b7c'),
  key(-9, '#132a54', '#2f5283', '#7f8ea4', '#5878a8', '#2a3e66', '#1e2c4a', '#000000', '#d08d70'),
  key(-4, '#23497f', '#8389b2', '#f2a88a', '#7c97bd', '#46587f', '#26324a', '#000000', '#ff9a63'),
  key(0, '#3f74a8', '#aeb2cb', '#ffc49a', '#94abc9', '#66758f', '#2a3344', '#3d2415', '#ffb070'),
  key(4, '#5595c8', '#b4cbdf', '#fbdcbc', '#adc3de', '#8493aa', '#2a3442', '#6e4d2c', '#ffd9a0'),
  key(10, '#4b9fdc', '#9bcfec', '#e4f3f6', '#abc7ec', '#92a7c4', '#2a3645', '#665840', '#fff0c8'),
  key(26, '#3793dc', '#88c6ee', '#dcf0f9', '#b0ccef', '#9bb0ca', '#262f3c', '#605742', '#fff6d8'),
];
const GREY: Key[] = [
  key(-16, '#121a2b', '#202b41', '#364459', '#47577a', '#1f2a40', '#18202f', '#000000', '#364459'),
  key(-5, '#33415a', '#56657c', '#7f8b9b', '#6c7d98', '#3c485e', '#1e2632', '#000000', '#8d95a0'),
  key(1, '#7f90a3', '#a2afbc', '#c2cad1', '#a4b1c2', '#6f7b8b', '#242a33', '#0c0a08', '#d9d6cf'),
  key(8, '#a3b2c1', '#bfcad4', '#d9e0e5', '#bac7d6', '#8794a5', '#262c35', '#14120e', '#eceae4'),
  key(26, '#a9b8c7', '#c5d0da', '#dfe5ea', '#c0ccda', '#8f9cad', '#262c35', '#181510', '#f2efe8'),
];
const out = (): Key => key(0, '#000', '#000', '#000', '#000', '#000', '#000', '#000', '#000');
const FIELDS = ['top', 'mid', 'bot', 'amb', 'gnd', 'fill', 'sun', 'glow'] as const;
function sample(keys: Key[], alt: number, o: Key): Key {
  let i = 0; while (i < keys.length - 2 && alt > keys[i + 1]!.alt) i++;
  const a = keys[i]!, b = keys[i + 1]!, t = clamp((alt - a.alt) / (b.alt - a.alt), 0, 1);
  for (const f of FIELDS) o[f].copy(a[f]).lerp(b[f], t);
  return o;
}

export interface SkyState { sunAlt: number; sunAz: number; moonAlt: number; moonAz: number; moonPhase: number; moonLit: number; lightDir: THREE.Vector3; night: number; colors: Key }
const A = out(), B = out();
export function computeSky(time: number, lat: number, lon: number, cloud: number, o: SkyState): SkyState {
  const d = new Date(time), s = SunCalc.getPosition(d, lat, lon), m = SunCalc.getMoonPosition(d, lat, lon), il = SunCalc.getMoonIllumination(d);
  // suncalc 2: stupně, azimut od severu po směru hodin
  o.sunAlt = s.altitude; o.sunAz = s.azimuth * Math.PI / 180;
  o.moonAlt = m.altitude; o.moonAz = m.azimuth * Math.PI / 180; o.moonPhase = il.phase; o.moonLit = il.fraction;
  const grey = smooth(.35, .95, cloud);
  sample(DAY, o.sunAlt, A); sample(GREY, o.sunAlt, B);
  for (const f of FIELDS) o.colors[f].copy(A[f]).lerp(B[f], grey);
  o.night = 1 - smooth(-9, 1, o.sunAlt);
  const useMoon = o.sunAlt < -2.5;
  if (useMoon) {
    const k = smooth(-3, -9, o.sunAlt) * smooth(1, 12, o.moonAlt) * (.35 + .65 * o.moonLit) * (1 - grey * .85);
    o.colors.sun.setRGB(.17 * k, .22 * k, .30 * k);
  }
  const alt = Math.max(useMoon ? Math.max(o.moonAlt, 18) : o.sunAlt, 1.2) * Math.PI / 180, az = useMoon ? o.moonAz : o.sunAz;
  o.lightDir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt) * EXAG, -Math.cos(az) * Math.cos(alt)).normalize();
  return o;
}
export const newSky = (): SkyState => ({ sunAlt: 0, sunAz: 0, moonAlt: 0, moonAz: 0, moonPhase: 0, moonLit: 0, lightDir: new THREE.Vector3(), night: 0, colors: out() });

/** Celoobrazovkové pozadí: přechod v souřadnicích obrazovky, plochý kotouč slunce s tištěnými prstenci, měsíc s fází, hvězdy. */
export class SkyDome {
  readonly mesh: THREE.Mesh; readonly mat: THREE.ShaderMaterial;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false,
      uniforms: {
        top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
        uAspect: { value: 1 }, uSun: { value: new THREE.Vector4(0, 0, 0, 0) }, uMoon: { value: new THREE.Vector4(0, 0, 0, 0) },
        uPhase: { value: 0 }, uStars: { value: 0 }, uTime: { value: 0 }, uYaw: { value: 0 }, uSunTint: { value: new THREE.Color() }, uHor: { value: 0 },
      },
      vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 v; uniform vec3 top, mid, bot, glow, uSunTint; uniform float uAspect, uPhase, uStars, uTime, uYaw, uHor; uniform vec4 uSun, uMoon;
        float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main(){
          float y = v.y; vec2 p = vec2(v.x * uAspect, v.y);
          float t = clamp((y - uHor) / max(1.04 - uHor, .25), 0.0, 1.0);
          vec3 c = t < .42 ? mix(bot, mid, smoothstep(0.0, 1.0, t / .42)) : mix(mid, top, smoothstep(0.0, 1.0, (t - .42) / .58));
          c = mix(c, mix(bot, mid, .35), smoothstep(uHor, uHor - 1.1, y) * .5);
          vec2 s = vec2(uSun.x * uAspect, uSun.y); float ds = length(p - s);
          c = mix(c, glow, uSun.z * .72 * exp(-ds * 1.7));
          // tištěné prstence kolem slunce
          float R = .062, w = fwidth(ds) * 1.2;
          for (int i = 1; i <= 3; i++) { float r = R * (1.0 + float(i) * 1.05); c = mix(c, uSunTint, uSun.w * (.15 - float(i) * .035) * (1.0 - smoothstep(r - w, r + w, ds))); }
          c = mix(c, uSunTint, uSun.w * (1.0 - smoothstep(R - w, R + w, ds)));
          // hvězdy se otáčejí s kamerou
          vec2 q = vec2(p.x + uYaw * 1.6, p.y) * 34.0; vec2 id = floor(q); vec2 f = fract(q) - .5; float r = h(id);
          vec2 o = vec2(h(id + 3.1), h(id + 7.7)) * .7 - .35; float m = step(.80, r) * (.35 + .65 * h(id + 1.7));
          float tw = .75 + .25 * sin(uTime * 1.3 + r * 60.0);
          c += vec3(.86, .92, 1.0) * uStars * m * tw * (1.0 - smoothstep(.02, .055, length(f - o))) * smoothstep(-.35, .5, y);
          // měsíc
          vec2 mo = vec2(uMoon.x * uAspect, uMoon.y); vec2 e = (p - mo) / .042; float de = length(e), me = fwidth(de);
          if (de < 1.4 && uMoon.w > .001) {
            float k = cos(uPhase * 6.28318); float side = uPhase < .5 ? 1.0 : -1.0;
            float lim = k * sqrt(max(1.0 - e.y * e.y, 0.0)); float lit = smoothstep(-.04, .04, side * e.x - lim);
            c = mix(c, mix(c * 1.12, vec3(.97, .96, .90), lit), uMoon.w * (1.0 - smoothstep(1.0 - me, 1.0 + me, de)));
          }
          c += vec3(.35, .42, .55) * uMoon.w * uMoon.z * .20 * exp(-length(p - mo) * 4.0);
          c += (h(gl_FragCoord.xy) - .5) * .012;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000;
  }
}
