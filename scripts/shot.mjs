// node scripts/shot.mjs <url> <out.png> [šířka] [výška] [čekat ms] [dpr]  — snímek přes nainstalovaný Chrome s GPU
import { chromium } from 'playwright-core';
const [url, out, w = 1440, h = 900, wait = 4000, dpr = 1] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 300)));
p.on('pageerror', e => console.log('pageerror', e.message));
await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(+wait);
await p.screenshot({ path: out }); await b.close();
