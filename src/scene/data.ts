import * as THREE from 'three';
import type { Network, TerrainMeta } from '../shared/types.ts';
import { heights } from './format.ts';

/** Převýšení terénu; vodorovně je scéna v metrech. */
export const EXAG = 1.6;

export class Ground {
  readonly n: number; readonly size: number; readonly step: number; readonly half: number;
  readonly hMin: number; readonly hMax: number;
  /** výška ve světě scény (0 = nejnižší bod desky), už s převýšením */
  readonly y: Float32Array;
  /** q = výšky nad hMin po 5 cm */
  constructor(meta: TerrainMeta, q: Uint16Array) {
    this.n = meta.n; this.size = meta.size; this.half = meta.size / 2; this.step = meta.size / (meta.n - 1);
    this.hMin = meta.hMin; this.hMax = meta.hMax;
    this.y = Float32Array.from(q, v => v * .05 * EXAG);
  }
  at(x: number, z: number): number {
    const m = this.n - 1.001;
    const u = Math.min(Math.max((x + this.half) / this.step, 0), m), v = Math.min(Math.max((z + this.half) / this.step, 0), m);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * this.n + i, y = this.y;
    return (y[k]! * (1 - fu) + y[k + 1]! * fu) * (1 - fv) + (y[k + this.n]! * (1 - fu) + y[k + this.n + 1]! * fu) * fv;
  }
  toY(elevation: number): number { return (elevation - this.hMin) * EXAG; }
  inside(x: number, z: number, pad = 0): boolean { return Math.abs(x) <= this.half - pad && Math.abs(z) <= this.half - pad; }
}

/** [x, z, šířka, hloubka, úhel, výška okapu, typ] */
export type House = [number, number, number, number, number, number, number];
export interface SceneData {
  meta: TerrainMeta; ground: Ground; trees: Uint8Array[]; houses: House[]; net: Network;
  mask1: THREE.Texture; mask2: THREE.Texture;
}

function maskTexture(src: TexImageSource | HTMLImageElement): THREE.Texture {
  const t = new THREE.Texture(src as HTMLImageElement);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** Stáhne soubor po kouscích. Mobilní síť občas spadne nebo uvázne: po 12 s ticha nebo po chybě to zkusí znovu, celkem třikrát. */
async function grab(url: string, got: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  for (let go = 1; ; go++) {
    const stop = new AbortController(), parts: Uint8Array[] = []; let timer = 0, n = 0; const alive = () => { clearTimeout(timer); timer = window.setTimeout(() => stop.abort(), 12_000); };
    try {
      alive(); const r = await fetch(url, { signal: stop.signal }); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
      for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; alive(); parts.push(value); n += value.length; got(value.length); }
      const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
    } catch (e) { got(-n); if (go === 3) throw e; await new Promise(f => setTimeout(f, go * 1000)); } finally { clearTimeout(timer); }
  }
}
const json = <T>(b: Uint8Array): T => JSON.parse(new TextDecoder().decode(b)) as T;
/** max = strop hrany v bodech: podrobnější masky velkých desek by slabému telefonu vzaly moc paměti */
const image = async (b: Uint8Array<ArrayBuffer>, max: number) => {
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const; let m = await createImageBitmap(new Blob([b], { type: 'image/webp' }), o);
  if (m.width > max) { const big = m; m = await createImageBitmap(big, { ...o, resizeWidth: max, resizeHeight: max, resizeQuality: 'high' }); big.close(); }
  return maskTexture(m as unknown as HTMLImageElement);
};

/** přibližný součet velikostí po rozbalení, jen pro ukazatel; stromy přibudou podle počtu dílů */
const TOTAL = 1.33e6, PART = 9e4;
/** parts = kolik dílů stromů stáhnout (1–3); slabší zařízení jich kreslí míň, tak ať zbytek ani nestahuje */
export async function loadData(url: (file: string) => string, parts: number, onProgress: (p: number) => void): Promise<SceneData> {
  let sum = 0, total = TOTAL + PART * parts; const get = (f: string) => grab(url(f), n => { sum += n; onProgress(Math.min(sum / total, 1)); });
  const small = get('teren.json').then(b => { const kb = json<{ kb?: number[] }>(b).kb; if (kb) total = kb.slice(0, 1 + parts).reduce((a, x) => a + x * 1024, 0); return b; });   // velká deska si součet nese s sebou
  const [meta, high, houses, net, m1, m2, trees] = await Promise.all([small, get('vysky.bin'), get('budovy.json'), get('sit.json'), get('maska1.webp'), get('maska2.webp'), Promise.all([1, 2, 3].slice(0, parts).map(i => get(`stromy-${i}.bin`)))]);
  const [mask1, mask2] = await Promise.all([m1, m2].map(m => image(m, parts > 1 ? 4096 : 2048))), t = json<TerrainMeta>(meta);
  return { meta: t, ground: new Ground(t, heights(high, t.n)), trees, houses: json<House[]>(houses), net: json<Network>(net), mask1, mask2 };
}
