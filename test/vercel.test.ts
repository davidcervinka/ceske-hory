import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import handler from '../lib/vercel.ts';

let server: Server, base = '';
beforeAll(async () => {
  server = createServer((q, r) => void handler(q, r));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => { server.close(() => ok()); }));

it('neznámé jméno vrátí 404', async () => {
  expect((await fetch(`${base}/api/neni`)).status).toBe(404);
  expect((await fetch(`${base}/api?jmeno=neni`)).status).toBe(404);
  expect((await fetch(`${base}/api?jmeno=constructor`)).status).toBe(404);
});
it('neznámé středisko vrátí 404', async () => {
  for (const name of ['stav', 'predpoved', 'kamery', 'og']) expect((await fetch(`${base}/api?jmeno=${name}&misto=nikde`)).status).toBe(404);
});
it('přehled zná, neznámou stránku pro obrázek ne', async () => {
  const r = await fetch(`${base}/api?jmeno=prehled&cast=1`); expect(r.status).toBe(200); expect(Object.keys(await r.json() as object)).toEqual(['generatedAt', 'places', 'missing']);
  expect((await fetch(`${base}/api?jmeno=og&stranka=neni`)).status).toBe(404);
});
it('jiná metoda než GET vrátí 405', async () => {
  expect((await fetch(`${base}/api?jmeno=stav`, { method: 'POST' })).status).toBe(405);
});
