/** WGS84 → místní metry desky (x = východ, z = jih). Přepis scripts/geo.py. */
const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996, LON0 = (15 * Math.PI) / 180;
const E2 = F * (2 - F), EP2 = E2 / (1 - E2);
export const SLAB = 5120;

export function utm(lat: number, lon: number): [number, number] {
  const p = (lat * Math.PI) / 180, l = (lon * Math.PI) / 180 - LON0;
  const n = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), t = Math.tan(p) ** 2, c = EP2 * Math.cos(p) ** 2, a = l * Math.cos(p);
  const m = A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256) * p
    - ((3 * E2) / 8 + (3 * E2 ** 2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * p)
    + ((15 * E2 ** 2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * p)
    - ((35 * E2 ** 3) / 3072) * Math.sin(6 * p));
  const x = K0 * n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5) / 120) + 500000;
  const y = K0 * (m + n * Math.tan(p) * ((a * a) / 2 + ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24
    + ((61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6) / 720));
  return [x, y];
}
const [CX, CY] = utm(50.308, 16.3715);
export function toLocal(lat: number, lon: number): [number, number] {
  const [x, y] = utm(lat, lon);
  return [x - CX, CY - y];
}
export const inSlab = ([x, z]: readonly [number, number] | number[], margin = 0) =>
  Math.abs(x!) <= SLAB / 2 + margin && Math.abs(z!) <= SLAB / 2 + margin;
