import { describe, expect, it } from 'vitest';
import { encode } from 'jpeg-js';
import { fogFrom, isFoggy, measure } from '../../lib/mlha.ts';

const W = 400, H = 225, now = Date.UTC(2026, 11, 27, 15);
function photo(f: (x: number, y: number) => number): ArrayBuffer {
  const data = Buffer.alloc(W * H * 4, 255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.fill(Math.max(0, Math.min(255, f(x, y))), (y * W + x) * 4, (y * W + x) * 4 + 3);
  return Uint8Array.from(encode({ data, width: W, height: H }, 80).data).buffer;
}
const roof = (x: number, y: number) => x > 300 && y > 170;
const mist = photo((x, y) => (roof(x, y) ? 60 : 150 + y * 0.12));                                       // jen střecha v rohu
const clear = photo((x, y) => (y < 90 ? 140 : (Math.floor(x / 9) + Math.floor(y / 11)) % 3 ? 210 : 50));  // les, lidé, ploty
const dark = photo(() => 18);
const cam = (id: string, elevation: number, body: ArrayBuffer, at = now - 60_000) => ({ id, elevation, load: async () => ({ body, at }) });

describe('mlha podle kamer', () => {
  it('pozná mlhu, čistý obraz a tmu', () => { expect(isFoggy(measure(mist))).toBe(true); expect(isFoggy(measure(clear))).toBe(false); expect(isFoggy(measure(dark))).toBeNull(); });
  it('seřadí kamery podle výšky', async () => {
    const f = await fogFrom([cam('nahore', 872, mist), cam('dole', 650, clear)], 97, now);
    expect(f?.seen).toEqual([{ id: 'dole', elevation: 650, foggy: false }, { id: 'nahore', elevation: 872, foggy: true }]);
  });
  it('starý snímek, chybu a tmu vynechá', async () => {
    expect(await fogFrom([cam('a', 872, mist, now - 40 * 60_000), cam('b', 700, dark), { id: 'c', elevation: 600, load: async () => { throw new Error('kamera mlčí'); } }], 97, now)).toBeNull();
  });
  it('v suchém vzduchu mlha není', async () => expect(await fogFrom([cam('a', 872, mist)], 70, now)).toBeNull());
});
