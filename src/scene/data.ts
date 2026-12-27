import * as THREE from 'three';
import type { Network, TerrainMeta } from '../shared/types.ts';

/** Převýšení terénu; vodorovně je scéna v metrech. */
export const EXAG = 1.6;

export class Ground {
  readonly n: number; readonly size: number; readonly step: number; readonly half: number;
  readonly hMin: number; readonly hMax: number;
  /** výška ve světě scény (0 = nejnižší bod desky), už s převýšením */
  readonly y: Float32Array;
  constructor(meta: TerrainMeta, raw: Uint16Array) {
    this.n = meta.n; this.size = meta.size; this.half = meta.size / 2; this.step = meta.size / (meta.n - 1);
    this.hMin = meta.hMin; this.hMax = meta.hMax;
    const k = ((meta.hMax - meta.hMin) / 65535) * EXAG;
    this.y = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) this.y[i] = raw[i]! * k;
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
  meta: TerrainMeta; ground: Ground; trees: Uint8Array; houses: House[]; net: Network;
  mask1: THREE.Texture; mask2: THREE.Texture;
}

function maskTexture(src: TexImageSource | HTMLImageElement): THREE.Texture {
  const t = new THREE.Texture(src as HTMLImageElement);
  t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
async function image(url: string): Promise<THREE.Texture> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return maskTexture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as unknown as HTMLImageElement);
}

export async function loadData(base: string, onProgress: (p: number) => void): Promise<SceneData> {
  let done = 0; const total = 7;
  const tick = <T>(p: Promise<T>) => p.then(v => { onProgress(++done / total); return v; });
  const get = async (f: string) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const [meta, raw, trees, houses, net, mask1, mask2] = await Promise.all([
    tick(get('teren.json').then(r => r.json() as Promise<TerrainMeta>)),
    tick(get('vyska.bin').then(r => r.arrayBuffer()).then(b => new Uint16Array(b))),
    tick(get('stromy.bin').then(r => r.arrayBuffer()).then(b => new Uint8Array(b))),
    tick(get('budovy.json').then(r => r.json() as Promise<House[]>)),
    tick(get('sit.json').then(r => r.json() as Promise<Network>)),
    tick(image(base + 'maska1.webp')), tick(image(base + 'maska2.webp')),
  ]);
  return { meta, ground: new Ground(meta, raw), trees, houses, net, mask1, mask2 };
}
