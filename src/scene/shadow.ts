import * as THREE from 'three';
import { GLSL, type Uniforms } from './common.ts';

/**
 * Stíny bez stínové mapy: textura nad deskou drží pro každé místo výšku, od které výš svítí slunce.
 * Vzniká pochodem po výškovém poli s otisknutými korunami stromů, takže každý strom vrhá vlastní stín.
 */
export class ShadowField {
  private surf: THREE.WebGLRenderTarget; private full: THREE.WebGLRenderTarget; private quick: THREE.WebGLRenderTarget;
  private march: THREE.ShaderMaterial; private quad: THREE.Mesh; private scene = new THREE.Scene(); private cam = new THREE.Camera();
  private last = new THREE.Vector3(9, 9, 9); private settled = false; private U: Uniforms;
  constructor(r: THREE.WebGLRenderer, U: Uniforms, trees: Float32Array, houses: Float32Array, res: number) {
    this.U = U;
    const rt = (n: number) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.surf = rt(res); this.full = rt(res); this.quick = rt(res / 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const vs = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const base = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: GLSL + 'varying vec2 vUv; void main(){ gl_FragColor = vec4(groundY((vUv - .5) * uSize), 0.0, 0.0, 1.0); }', uniforms: U as never, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(g, base); this.quad.frustumCulled = false; this.scene.add(this.quad);
    r.setRenderTarget(this.surf); r.render(this.scene, this.cam);
    // koruny a domy jako body s kuželem, míchané maximem
    const points = (data: Float32Array, cone: boolean) => {
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.length / 4 * 3), 3)); pg.setAttribute('aT', new THREE.BufferAttribute(data, 4));
      const m = new THREE.ShaderMaterial({
        uniforms: { ...(U as never as Record<string, THREE.IUniform>), uK: { value: res / U.uSize.value } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true,
        vertexShader: `attribute vec4 aT; uniform float uSize, uK; varying vec2 vH; void main(){ vH = vec2(aT.y, aT.w); vec2 p = aT.xz / uSize * 2.0; gl_Position = vec4(p, 0.0, 1.0); gl_PointSize = max(${cone ? 'aT.w * .40' : 'aT.w * 1.5'} * uK, 2.0); }`,
        fragmentShader: `varying vec2 vH; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vH.x + vH.y * ${cone ? '(1.0 - d * .92)' : '.8'}, 0.0, 0.0, 1.0); }`,
      });
      const pts = new THREE.Points(pg, m); pts.frustumCulled = false; const s = new THREE.Scene(); s.add(pts); const ac = r.autoClear; r.autoClear = false; r.render(s, this.cam); r.autoClear = ac; pg.dispose(); m.dispose();
    };
    points(trees, true); points(houses, false);
    this.march = new THREE.ShaderMaterial({
      vertexShader: vs, depthTest: false, depthWrite: false,
      uniforms: { ...(U as never as Record<string, THREE.IUniform>), tSurf: { value: this.surf.texture }, uDir: { value: new THREE.Vector3() } },
      fragmentShader: GLSL + `varying vec2 vUv; uniform sampler2D tSurf; uniform vec3 uDir;
        void main(){
          vec2 p = (vUv - .5) * uSize; float hl = length(uDir.xz); vec2 l = uDir.xz / hl; float k = uDir.y / hl;
          float s = groundY(p) - 40.0; float t = 5.0 + 2.0 * h12(gl_FragCoord.xy); float top = 860.0;
          for (int i = 0; i < 88; i++) {
            vec2 q = vUv + l * t / uSize; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) break;
            s = max(s, texture2D(tSurf, q).r - k * t);
            if (top - k * t < s) break;
            t += max(2.6, t * .052);
          }
          gl_FragColor = vec4(s, 0.0, 0.0, 1.0);
        }`,
    });
    r.setRenderTarget(null); base.dispose(); this.quad.material = this.march;
    U.tShadow.value = this.full.texture;
  }
  /** přepočítá se jen při pohybu slunce; během přehrávání v polovičním rozlišení, po ustálení v plném */
  update(r: THREE.WebGLRenderer, dir: THREE.Vector3): void {
    const moved = this.last.distanceTo(dir) > .0035;
    if (!moved && this.settled) return;
    const target = moved ? this.quick : this.full;
    this.march.uniforms.uDir!.value.copy(dir); this.U.tShadow.value = null;
    const prev = r.getRenderTarget(); r.setRenderTarget(target); r.render(this.scene, this.cam); r.setRenderTarget(prev);
    this.U.tShadow.value = target.texture; this.last.copy(dir); this.settled = !moved;
  }
  dispose(): void { this.surf.dispose(); this.full.dispose(); this.quick.dispose(); this.march.dispose(); }
}
