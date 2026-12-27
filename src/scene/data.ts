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
const image = async (b: Uint8Array<ArrayBuffer>) => maskTexture(await createImageBitmap(new Blob([b], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) as unknown as HTMLImageElement);

/** přibližný součet velikostí po rozbalení, jen pro ukazatel */
const TOTAL = 2.3e6;
export async function loadData(base: string, onProgress: (p: number) => void): Promise<SceneData> {
  let sum = 0; const get = (f: string) => grab(base + f, n => { sum += n; onProgress(Math.min(sum / TOTAL, 1)); });
  const [meta, raw, trees, houses, net, m1, m2] = await Promise.all(['teren.json', 'vyska.bin', 'stromy.bin', 'budovy.json', 'sit.json', 'maska1.webp', 'maska2.webp'].map(get)) as [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>];
  const [mask1, mask2] = await Promise.all([image(m1), image(m2)]), t = json<TerrainMeta>(meta);
  return { meta: t, ground: new Ground(t, new Uint16Array(raw.buffer)), trees, houses: json<House[]>(houses), net: json<Network>(net), mask1, mask2 };
}
