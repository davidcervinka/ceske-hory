import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { loadEnv } from './lib/env.ts';
import { byPath, STREDISKA, type Stredisko } from './src/strediska/index.ts';
import { landing } from './src/uvod/html.ts';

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
/** Texty do hlavičky podle střediska: v devu podle adresy, v sestavení vznikne index.html pro každé zvlášť. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const page = (html: string, r: Stredisko) => {
  const v: Record<string, string> = { name: r.name, region: r.region, at: r.at, from: r.from, description: r.description, path: r.path, title: r.trailsOnly ? `${r.name} ${r.region}: ${r.nordic?.report ? 'běžecké stopy' : 'kdy jela rolba'}` : `${r.name}: jak se dnes lyžuje`, what: r.trailsOnly ? (r.nordic?.report ? 'Běžecké trasy, hlášená úprava stop, sníh a počasí' : 'Běžecké stopy, průjezdy rolby, sníh a počasí') : 'Sjezdovky, lanovky, sníh, počasí a kamery',  host: r.web.host, query: r.slug === 'destne' ? '' : `?misto=${r.slug}` };
  return html.replace(/\{\{(\w+)\}\}/g, (_, k: string) => { if (!(k in v)) throw new Error(`index.html: neznámé {{${k}}}`); return esc(v[k]); });
};
/** Úvodní stránka je uvod.html na adrese '/', stránka střediska index.html na adrese /<slug>. */
function pages(): Plugin {
  return {
    name: 'strediska', enforce: 'post',
    configureServer(server) { server.middlewares.use((req, _, next) => { req.url = req.url?.replace(/^\/(index\.html)?(?=$|\?)/, '/uvod.html'); next(); }); },
    transformIndexHtml: { order: 'pre', handler: (html, ctx) => (ctx.filename.endsWith('uvod.html') ? landing(html) : ctx.server ? page(html, byPath(new URL(ctx.originalUrl ?? '/', 'http://localhost').pathname)) : html) },
    generateBundle(_, bundle) {
      const f = bundle['index.html'], home = bundle['uvod.html']; if (f?.type !== 'asset' || home?.type !== 'asset') return;
      const html = String(f.source); for (const r of Object.values(STREDISKA)) this.emitFile({ type: 'asset', fileName: `${r.path.slice(1)}/index.html`, source: page(html, r) });
      f.source = home.source; delete bundle['uvod.html'];
    },
  };
}
/** Otisk obsahu public/data/<slug>: jde do adres souborů, ty se pak smí ukládat natrvalo (src/data-url.ts). */
const print = (slug: string) => { const h = createHash('sha256'), dir = `public/data/${slug}`; for (const f of readdirSync(dir).sort()) h.update(f).update(readFileSync(`${dir}/${f}`)); return h.digest('hex').slice(0, 8); };
export default defineConfig({ define: { __DATA__: JSON.stringify(Object.fromEntries(Object.keys(STREDISKA).map(s => [s, print(s)]))) }, plugins: [api(), pages()], build: { target: ['es2022', 'safari15.4'], rollupOptions: { input: { main: 'index.html', uvod: 'uvod.html' } } } });
