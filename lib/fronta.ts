/** Fronta: najednou běží nejvýš `width` prací, další čekají, až se uvolní místo. */
export function pool(width: number): <T>(work: () => Promise<T>) => Promise<T> {
  let busy = 0; const waiting: (() => void)[] = [];
  return async (work) => {
    if (busy >= width) await new Promise<void>((go) => waiting.push(go)); else busy++;
    try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else busy--; }   // místo se rovnou předá dalšímu
  };
}
