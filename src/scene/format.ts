/** Čtení předpočítaných map; protějšek pack_heights a pack_trees ve scripts/common.py. */

/** Výšky nad hMin po 5 cm. V souboru je odchylka od roviny sousedů (vlevo + nahoře − šikmo), nejdřív všechny dolní bajty, pak horní. */
export function heights(b: Uint8Array, n: number): Uint16Array {
  const c = n * n, q = new Uint16Array(c); if (b.length !== c * 2) throw new Error(`výšky: ${b.length} B místo ${c * 2}`);
  for (let i = 0, z = 0; z < n; z++) for (let x = 0; x < n; x++, i++) {
    const v = b[i]! | b[i + c]! << 8; q[i] = (v >>> 1 ^ -(v & 1)) + (x ? q[i - 1]! : 0) + (z ? q[i - n]! : 0) - (x && z ? q[i - n - 1]! : 0);
  }
  return q;
}

/** Jeden díl stromů: x a z v metrech od středu desky, výška v metrech, listnáč 0/1. Pořadí zamíchané, takže začátek je rovnoměrný vzorek celku. */
export function treePart(b: Uint8Array, size: number): { n: number; x: Float32Array; z: Float32Array; h: Float32Array; leaf: Uint8Array } {
  let n = 0; for (let r = 0; r < 128; r++) n += b[r * 2]! | b[r * 2 + 1]! << 8;
  const at = new Uint32Array(n), x = new Float32Array(n), z = new Float32Array(n), h = new Float32Array(n), leaf = new Uint8Array(n), m = (v: number) => (v + .5) / 16384 * size - size / 2;
  for (let i = 0, s = 20260101; i < n; i++) { s = Math.imul(s, 1664525) + 1013904223 >>> 0; const j = Math.floor(s / 4294967296 * (i + 1)); at[i] = at[j]!; at[j] = i; }
  for (let r = 0, i = 0, p = 256 + n * 2; r < 128; r++) for (let k = b[r * 2]! | b[r * 2 + 1]! << 8, u = 0; k > 0; k--, i++) {
    while (b[p] === 255) { u += 255; p++; } u += b[p++]!;
    const j = at[i]!, v = b[256 + n + i]!; x[j] = m(u); z[j] = m(r * 128 + b[256 + i]!); h[j] = (v >> 1) / 2; leaf[j] = v & 1;
  }
  return { n, x, z, h, leaf };
}
