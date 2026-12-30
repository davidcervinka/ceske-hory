// Sestaví web pro Vercel (Build Output API v3): statické soubory z Vite a jednu funkci pro celé /api.
// Jedna funkce = společná mezipaměť pro všechny dotazy a méně studených startů. Spouští `pnpm build:vercel`.
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'vite';

const OUT = '.vercel/output', FN = `${OUT}/functions/api.func`;
await rm(OUT, { recursive: true, force: true });

// veřejná adresa pro náhledy odkazů; po připojení vlastní domény se změní sama
if (!process.env.VITE_SITE_URL && process.env.VERCEL_PROJECT_PRODUCTION_URL) process.env.VITE_SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
// návštěvy počítá jen ostrý web, ne náhledy ani cizí kopie
if (process.env.VERCEL_ENV === 'production') process.env.VITE_NAVSTEVY = '1';
await build({ build: { outDir: `${OUT}/static`, emptyOutDir: true } });

// api/*.ts v jednom souboru; resvg je nativní modul, ten se přikládá vedle
await build({
  configFile: false, publicDir: false, logLevel: 'warn', ssr: { noExternal: true, external: ['@resvg/resvg-js'] },
  build: { ssr: 'lib/vercel.ts', outDir: `${FN}/lib`, emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'index.mjs' } } },
});
await cp('lib/fonts', `${FN}/lib/fonts`, { recursive: true });
await cp('public/og', `${FN}/public/og`, { recursive: true });
const req = createRequire(import.meta.url), resvg = dirname(req.resolve('@resvg/resvg-js/package.json')), scope = dirname(createRequire(join(resvg, 'package.json')).resolve(`@resvg/resvg-js-${process.platform}-${process.arch}${process.platform === 'linux' ? '-gnu' : ''}`));
await mkdir(`${FN}/node_modules/@resvg`, { recursive: true });
await cp(resvg, `${FN}/node_modules/@resvg/resvg-js`, { recursive: true, dereference: true });
await cp(scope, `${FN}/node_modules/@resvg/${scope.split('/').pop()}`, { recursive: true, dereference: true });

await writeFile(`${FN}/package.json`, '{"type":"module"}\n');
await writeFile(`${FN}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs24.x', handler: 'lib/index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 30, memory: 1024, regions: ['fra1'] }, null, 2));
// každé středisko má v kořeni svou složku s index.html
const places = (await readdir(`${OUT}/static`, { withFileTypes: true })).filter(d => d.isDirectory() && existsSync(`${OUT}/static/${d.name}/index.html`)).map(d => d.name);
const cache = v => ({ 'cache-control': v });
await writeFile(`${OUT}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '/(.*)', headers: { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' }, continue: true },
    { src: '/assets/(.*)', headers: cache('public, max-age=31536000, immutable'), continue: true },
    { src: '/data/(.*)', headers: cache('public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400'), continue: true },
    // s otiskem obsahu v adrese (src/data-url.ts) se soubor nikdy nezmění
    { src: '/data/(.*)', has: [{ type: 'query', key: 'v' }], headers: cache('public, max-age=31536000, immutable'), continue: true },
    { src: '^/api/([a-z]+)$', dest: '/api?jmeno=$1' },
    { src: '^/destne/?$', status: 308, headers: { location: '/' } },
    ...places.map(p => ({ src: `^/${p}/?$`, dest: `/${p}/index.html` })),
    { handle: 'filesystem' },
    { src: '/(.*)', status: 404, dest: '/404.html' },
  ],
}, null, 2));
console.log('Vercel:', (await readdir(`${OUT}/static`)).length, 'položek v kořeni webu, další střediska:', places.join(', ') || 'žádná', '| funkce:', (await readdir(`${FN}/node_modules/@resvg`)).join(', '));
