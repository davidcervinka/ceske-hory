/** Malý produkční server: `pnpm build && node server.ts`. Servíruje dist/ a stejné funkce z lib/api/ jako hosting. */
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { loadEnv } from './lib/env.ts';

loadEnv(new URL('./.env', import.meta.url));

const ROOT = fileURLToPath(new URL('./dist', import.meta.url)), PORT = Number(process.env.PORT ?? 3000);
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};
const PACK = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.bin', '.txt']);
const br = promisify(brotliCompress), gz = promisify(gzip);
const packed = new Map<string, Promise<Buffer>>();

function pack(key: string, data: Buffer, accept: string): { encoding: string; body: Promise<Buffer> } | null {
  const encoding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
  if (!encoding || data.length < 1024) return null;
  const k = `${encoding}:${key}`;
  let body = packed.get(k);
  if (!body) packed.set(k, (body = encoding === 'br' ? br(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }) : gz(data)));
  return { encoding, body };
}

async function api(name: string, url: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const mod = (await import(`./lib/api/${name}.ts`)) as { GET: (r: Request) => Promise<Response> };
  const r = await mod.GET(new Request(url));
  let body: Buffer = Buffer.from(await r.arrayBuffer());
  r.headers.forEach((v, k) => res.setHeader(k, v));
  if (body.length > 1024 && r.headers.get('content-type')?.includes('json')) {
    res.setHeader('vary', 'accept-encoding');
    if (/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) { body = await gz(body); res.setHeader('content-encoding', 'gzip'); }
  }
  res.writeHead(r.status, { 'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body);
}

async function file({ pathname, searchParams }: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  let path = normalize(join(ROOT, decodeURIComponent(pathname)));
  if (path !== ROOT && !path.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
  let info = await stat(path).catch(() => null);
  if (info?.isDirectory()) { path = join(path, 'index.html'); info = await stat(path).catch(() => null); }
  if (!info?.isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Tady nic není.'); return; }
  const ext = extname(path), etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  res.setHeader('content-type', TYPES[ext] ?? 'application/octet-stream');
  res.setHeader('etag', etag);
  res.setHeader('cache-control', pathname.startsWith('/assets/') || (pathname.startsWith('/data/') && searchParams.has('v')) ? 'public, max-age=31536000, immutable' : ext === '.html' ? 'no-cache' : 'public, max-age=3600');
  if (PACK.has(ext)) res.setHeader('vary', 'accept-encoding');
  if (req.headers['if-none-match'] === etag) { res.writeHead(304).end(); return; }
  const data = await readFile(path);
  const p = PACK.has(ext) ? pack(`${path}${etag}`, data, String(req.headers['accept-encoding'] ?? '')) : null;
  if (p) res.setHeader('content-encoding', p.encoding);
  const body = p ? await p.body : data;
  res.writeHead(200, { 'content-length': body.length }).end(req.method === 'HEAD' ? undefined : body);
}

createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const url = new URL(req.url ?? '/', 'http://localhost'), name = url.pathname.match(/^\/api\/([a-z]+)$/)?.[1];
    res.setHeader('x-content-type-options', 'nosniff');
    if (name && existsSync(new URL(`./lib/api/${name}.ts`, import.meta.url))) await api(name, url, req, res);
    else await file(url, req, res);
  } catch (e) {
    console.error(req.url, e);
    if (!res.headersSent) res.writeHead(e instanceof URIError ? 400 : 500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Něco se pokazilo.');
  }
}).listen(PORT, () => console.log(`České hory běží na http://localhost:${PORT}`));
