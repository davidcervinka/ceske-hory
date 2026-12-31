import { beforeEach, expect, it, vi } from 'vitest';
import { cached, clearCache, get, tidy } from '../../lib/cache.ts';
beforeEach(clearCache);
let t = 0; const now = () => t;

it('souběžné dotazy stáhnou zdroj jen jednou', async () => {
  const load = vi.fn(async () => 1);
  await Promise.all([cached('a', 100, load, now), cached('a', 100, load, now)]);
  expect(load).toHaveBeenCalledTimes(1);
});
it('mírně prošlé vrátí hned a obnoví na pozadí', async () => {
  t = 1000; let v = 1; const load = async () => v++;
  await cached('b', 100, load, now); t = 1150;
  expect((await cached('b', 100, load, now)).value).toBe(1);
  await new Promise((r) => setTimeout(r, 5));
  expect((await cached('b', 100, load, now)).value).toBe(2);
});
it('když zdroj spadne, drží poslední dobrá data a přizná chybu', async () => {
  t = 1000; let ok = true; const load = vi.fn(async () => { if (!ok) throw new Error('výpadek'); return 'data'; });
  await cached('c', 100, load, now); ok = false; t = 5000;
  expect(await cached('c', 100, load, now)).toEqual({ value: 'data', fetchedAt: 1000, error: 'výpadek' });
  await cached('c', 100, load, now); expect(load).toHaveBeenCalledTimes(2);       // hned neopakuje
  ok = true; t = 5000 + 31_000;
  expect(await cached('c', 100, load, now)).toEqual({ value: 'data', fetchedAt: t });
});
it('bez jediných dobrých dat vyhodí chybu', async () => {
  await expect(cached('d', 100, async () => { throw new Error('nic'); }, now)).rejects.toThrow('nic');
});

it('uvnitř značek nechá jen mezery, text a JSON nemění', () => {
  expect(tidy('<!DOCTYPE html>\n<table\nclass="a\n b"><tr>\n<td\n id="x">první\n řádek</td></tr></table>')).toBe('<!DOCTYPE html>\n<table class="a b"><tr>\n<td id="x">první\n řádek</td></tr></table>');
  expect(tidy('<?xml version="1.0"?>\n<html\nlang="cs">')).toBe('<?xml version="1.0"?>\n<html lang="cs">');
  for (const s of ['{"a": "<b\\nclass=x>",\n "c": 1}', 'a < b\n> c', '']) expect(tidy(s)).toBe(s);
});
it('o stránku žádá jako běžný klient, aby nedostal zapomenutou kopii', async () => {
  const f = vi.fn(async (_: string, __: RequestInit) => new Response('ok')); vi.stubGlobal('fetch', f); await get('https://priklad.cz/'); vi.unstubAllGlobals();
  expect(f.mock.calls[0]![1].headers).toMatchObject({ 'accept-encoding': 'gzip, deflate' });
});
