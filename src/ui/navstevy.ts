/** Počítání návštěv přes Vercel Web Analytics: bez cookies, jedno otevření stránky = jeden záznam. Zapíná ho jen nasazení na ostrý web (scripts/vercel.mjs), jinde se nic neposílá. */
type Va = (...a: unknown[]) => void;
export function countVisit() {
  if (!import.meta.env.VITE_NAVSTEVY) return;
  const w = window as unknown as { va?: Va; vaq?: unknown[][] }, path = location.pathname.replace(/(.)\/+$/, '$1');
  w.va = (...a) => { (w.vaq ??= []).push(a); };
  // den, hodina a pohled z adresy do statistiky nepatří; samy se mění za jízdy, proto ani neposíláme další stránky
  w.va('beforeSend', (e: { url: string }) => ({ ...e, url: e.url.replace(/[?#].*$/, '') }));
  w.va('pageview', { route: path, path });
  const s = document.createElement('script'); s.defer = true; s.src = '/_vercel/insights/script.js'; s.dataset.disableAutoTrack = '1'; document.head.append(s);
}
