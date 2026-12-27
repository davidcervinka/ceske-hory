/** Dotaz, který smí selhat: zbytek stránky na něj nečeká. */
import type { Cached } from './cache.ts';
export type Try<T> = { ok: true; r: Cached<T> } | { ok: false; error: string };
export const attempt = <T>(p: Promise<Cached<T>>): Promise<Try<T>> => p.then((r) => ({ ok: true as const, r }), (e: Error) => ({ ok: false as const, error: e.message }));
export const val = <T>(t: Try<T>): T | null => (t.ok ? t.r.value : null);
export const err = (t: Try<unknown>): string | undefined => (t.ok ? t.r.error : t.error);
export const at = (t: Try<unknown>): number | null => (t.ok ? t.r.fetchedAt : null);
