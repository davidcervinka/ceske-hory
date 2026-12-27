/** Prohlížeč si nechá stránku i s mapou (public/sw.js), takže se otevře i na sjezdovce bez signálu. Volá se až po načtení, ať nic nezdržuje. */
export async function keepOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js'); const r = await navigator.serviceWorker.ready;
    r.active?.postMessage({ page: location.origin + location.pathname, keep: performance.getEntriesByType('resource').map(e => e.name) });
  } catch { /* soukromé okno nebo plné úložiště: stránka funguje jako dřív */ }
}
