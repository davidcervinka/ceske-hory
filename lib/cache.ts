/** Paměťová cache: slučuje souběžné dotazy, vrací starší data, když zdroj selže, a neúspěch chvíli neopakuje. */
export interface Cached<T> { value: T; fetchedAt: number; error?: string }
interface Entry { value?: unknown; fetchedAt: number; error?: string; failedAt: number; pending?: Promise<void> }
const store = new Map<string, Entry>();
const RETRY_AFTER = 30_000;

export async function cached<T>(key: string, ttl: number, load: () => Promise<T>, now: () => number = Date.now): Promise<Cached<T>> {
  let e = store.get(key);
  if (!e) store.set(key, (e = { fetchedAt: 0, failedAt: 0 }));
  const entry = e;
  const has = entry.value !== undefined;
  const age = now() - entry.fetchedAt;
  const out = (): Cached<T> => ({ value: entry.value as T, fetchedAt: entry.fetchedAt, ...(entry.error ? { error: entry.error } : {}) });

  if (has && age < ttl) return out();
  if (entry.error && now() - entry.failedAt < RETRY_AFTER) {
    if (has) return out();
    throw new Error(entry.error);
  }
  entry.pending ??= load().then(
    (v) => { entry.value = v; entry.fetchedAt = now(); entry.error = undefined; },
    (err: unknown) => { entry.error = err instanceof Error ? err.message : String(err); entry.failedAt = now(); },
  ).finally(() => { entry.pending = undefined; });
  // mírně prošlá data vrátíme hned a obnovíme na pozadí; hodně prošlá radši počkají na čerstvá.
  // Na Vercelu funkce po odpovědi usne a pozadí by nedoběhlo; tam prošlá data podává CDN (stale-while-revalidate).
  if (has && age < ttl * 2 && !process.env.VERCEL) return out();
  await entry.pending;
  if (entry.value === undefined) throw new Error(entry.error ?? 'bez dat');
  return out();
}
export function clearCache(): void { store.clear(); }

/** Funkce na Vercelu po odpovědi usne a rozdělaná práce se ztratí; tohle ji nechá doběhnout (stejně to dělá waitUntil z @vercel/functions). Jinde proces běží dál a není co řešit. */
export function finishLater(work: Promise<unknown>): void {
  const vercel = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined } | undefined>)[Symbol.for('@vercel/request-context')];
  vercel?.get?.()?.waitUntil?.(work.catch(() => {}));
}

const UA = 'Mozilla/5.0 (compatible; ceske-hory/1.0)';
/** Node sám posílá „br, gzip, deflate“. To žádný prohlížeč nedělá a klinovec.cz pro to drží vlastní kopii stránky, starou i přes den; pro tohle znění vrací čerstvou. */
const ENCODING = 'gzip, deflate';
export async function get(url: string, timeout = 8000): Promise<Response> {
  try { return await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'cs', 'accept-encoding': ENCODING }, signal: AbortSignal.timeout(timeout) }); }
  catch (e) { throw new Error(`${new URL(url).host} neodpovídá (${(e as Error).name})`); }
}
export async function getText(url: string, timeout?: number): Promise<string> {
  const r = await get(url, timeout);
  if (!r.ok) throw new Error(`${new URL(url).host} vrátil ${r.status}`);
  return tidy(await r.text());
}
/**
 * Některé weby posílají stránku zmenšenou a lámou řádky i uvnitř značek (<table⏎class=…>), jiné to začnou dělat ze dne na den.
 * Uvnitř značek proto necháváme jen obyčejné mezery, text mezi značkami zůstává, jak přišel, a JSON se nemění vůbec.
 */
export const tidy = (s: string): string => (/^\s*</.test(s) ? s.replace(/<[a-z][^<>]*>/gi, (t) => t.replace(/\s+/g, ' ')) : s);

export function json(data: unknown, sMaxAge: number, status = 200, stale = sMaxAge * 4): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': status === 200 ? `public, max-age=30, s-maxage=${sMaxAge}, stale-while-revalidate=${stale}` : 'no-store',
    },
  });
}
