import { defineConfig, type Plugin } from 'vite';
import { existsSync } from 'node:fs';
import { loadEnv } from './lib/env.ts';

loadEnv('.env');

/** V devu obslouží /api/<jméno> stejnými funkcemi (export GET(request): Response), jaké poběží na hostingu. */
function api(): Plugin {
  return {
    name: 'api', configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const m = url.pathname.match(/^\/api\/([a-z-]+)$/);
        if (!m || !existsSync(`lib/api/${m[1]}.ts`)) return next();
        try {
          const mod = await server.ssrLoadModule(`/lib/api/${m[1]}.ts`);
          const r: Response = await mod.GET(new Request(url, { headers: { 'user-agent': String(req.headers['user-agent'] ?? '') } }));
          res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await r.arrayBuffer()));
        } catch (e) { res.statusCode = 500; res.end(String((e as Error).stack)); }
      });
    },
  };
}
export default defineConfig({ plugins: [api()], build: { target: 'es2022', rollupOptions: { input: { main: 'index.html' } } } });
