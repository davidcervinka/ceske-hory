// node scripts/og-sceny.mjs <středisko> [adresa dev serveru]  — vykreslí pozadí sdílecího obrázku do public/og/ (potřebuje běžící `pnpm dev`)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const slug = process.argv[2] ?? 'destne', base = `${process.argv[3] ?? 'http://localhost:5190'}/${slug === 'destne' ? '' : slug}`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
mkdirSync('public/og', { recursive: true });
for (const [name, time, evening] of [['den', '2027-01-16T11:20:00+01:00', false], ['noc', '2027-01-16T19:00:00+01:00', true]]) {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(base); await p.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 25000 }); await p.waitForTimeout(1500);
  const url = await p.evaluate(async ([time, evening]) => {
    const { S, scene } = window.__app, ids = [...S.status.resort.pistes, ...S.status.resort.lifts].map(x => x.id);
    const state = { time: Date.parse(time), precip: 0, snowLine: -Infinity, windKmh: 6, gustKmh: 10, windDir: 270, cloud: .15, cloudLow: 0, visibility: 40000, fog: { base: 2000, density: 0 }, snowDepth: [{ elevation: 650, cm: 60 }, { elevation: 1105, cm: 110 }], freshSnowCm: 12, open: Object.fromEntries(ids.map(i => [i, true])), running: true, evening };
    const hold = setInterval(() => scene.setState(state), 50);          // stránka mezitím posílá živé počasí
    scene.setPadding({ top: 0, right: 0, bottom: 0, left: 0 }); scene.setView('areal', false);
    await new Promise(r => setTimeout(r, 3500));
    if (S.layer === 'bezky') {                                            // obrázek je stálý, takže žádná stopa nesmí vypadat čerstvě; až po čekání, živá data by to přepsala
      const old = Math.round(Date.now() / 60000) - 10 * 1440;
      scene.setNordic({ ...S.nordic, groomers: [], sections: S.nordic.sections.map(x => ({ ...x, closed: false, groomedAt: old * 60000, line: x.line.map(([a, b]) => [a, b, old]) })) });
      await new Promise(r => setTimeout(r, 500));
    }
    scene.setState(state);
    const c = await scene.capture(1200, 630); clearInterval(hold); return c.toDataURL('image/jpeg', .86);
  }, [time, evening]);
  writeFileSync(`public/og/${slug}-${name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(name); await p.close();
}
await b.close();
