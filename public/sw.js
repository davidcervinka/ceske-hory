/* Stránka bez signálu. Po první návštěvě si prohlížeč nechá stránku, skripty a mapu; poslední živá data si ukládá stránka sama (src/ui/store.ts).
   Stránka jde vždycky nejdřív ze sítě, takže nová verze se ukáže hned. Skripty a mapa mají v adrese otisk obsahu, ty se nemění.
   Kdyby to někdy zlobilo: vydat sw.js, který jen smaže caches a zavolá registration.unregister(). */
const PAGES = 'stranka-1', FILES = 'soubory-1', WAIT = 3000, OLD = 30 * 864e5;
const place = u => u.origin + (u.pathname.replace(/\/+$/, '') || '/');
const fixed = u => u.origin === location.origin && (u.pathname.startsWith('/assets/') || (u.pathname.startsWith('/data/') && u.searchParams.has('v')));

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (/^(stranka|soubory)-/.test(n) && n !== PAGES && n !== FILES) await caches.delete(n);
  await self.registration.navigationPreload?.enable();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e, place(u))); else if (fixed(u)) e.respondWith(file(e));
});
/** ze sítě; když neodpoví do 3 s nebo spadne, tak uložená */
function page(e, key) {
  const net = Promise.resolve(e.preloadResponse).then(r => r || fetch(e.request)), copy = net.then(r => (r.ok && !r.redirected && r.headers.get('content-type')?.includes('text/html') ? r.clone() : null));
  e.waitUntil(copy.then(async r => { if (r) await (await caches.open(PAGES)).put(key, r); }).catch(() => {}));
  return caches.match(key, { cacheName: PAGES, ignoreVary: true }).then(kept => (kept ? Promise.race([net.then(r => (r.status >= 500 ? kept : r), () => kept), new Promise(f => setTimeout(f, WAIT, kept))]) : net));
}
async function file(e) {
  const c = await caches.open(FILES), hit = await c.match(e.request, { ignoreVary: true }); if (hit) return hit;
  const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r;
}
/** první návštěva proběhla ještě bez nás: stránka pošle, co použila (src/ui/bez-signalu.ts), a tady se to uloží. Co je měsíc staré a nepoužité, jde pryč. */
self.addEventListener('message', e => { if (Array.isArray(e.data?.keep)) e.waitUntil(keep(place(new URL(e.data.page)), new Set(e.data.keep.filter(x => fixed(new URL(x)))))); });
async function keep(key, used) {
  const p = await caches.open(PAGES), c = await caches.open(FILES);
  if (!(await p.match(key))) await p.add(key).catch(() => {});
  for (const u of used) if (!(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => {});
  for (const r of await c.keys()) if (!used.has(r.url) && Date.now() - Date.parse((await c.match(r, { ignoreVary: true }))?.headers.get('date') ?? '') > OLD) await c.delete(r);
}
