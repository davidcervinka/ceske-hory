/** Vstup pro Vercel: jedna funkce obslouží všechna /api/<jméno>, sestavuje ji scripts/vercel.mjs. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as bezky from './api/bezky.ts';
import * as kamera from './api/kamera.ts';
import * as kamery from './api/kamery.ts';
import * as og from './api/og.ts';
import * as predpoved from './api/predpoved.ts';
import * as prehled from './api/prehled.ts';
import * as rolby from './api/rolby.ts';
import * as stav from './api/stav.ts';
import * as vystrahy from './api/vystrahy.ts';

const API: Record<string, { GET: (r: Request) => Promise<Response> }> = { bezky, kamera, kamery, og, predpoved, prehled, rolby, stav, vystrahy };

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // podle nastavení směrování přijde původní adresa, nebo /api?jmeno=…
  const name = url.pathname.match(/^\/api\/([a-z]+)$/)?.[1] ?? url.searchParams.get('jmeno') ?? '';
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    if (!Object.hasOwn(API, name)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Tady nic není.'); return; }
    const r = await API[name].GET(new Request(url)), body = Buffer.from(await r.arrayBuffer());
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.writeHead(r.status, { 'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    console.error(name, e);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('Něco se pokazilo.');
  }
}
