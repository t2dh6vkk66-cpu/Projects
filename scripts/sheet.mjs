/**
 * Puts several screenshots side by side in one image, to review them at a glance.
 *   node scripts/sheet.mjs out.png 3 a.png b.png c.png …     (3 = columns)
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [out, cols, ...files] = process.argv.slice(2);
const width = Number(process.env.SHEET_WIDTH ?? 1800);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/local/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width, height: 800 } });
const imgs = files
  .map((f) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${f.split('/').pop().replace('.png', '')}</figcaption></figure>`)
  .join('');
await page.setContent(
  `<body style="margin:0;background:#111;font:600 15px system-ui;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px">${imgs}</div>
   <style>figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:6px;bottom:6px;background:rgba(0,0,0,.65);padding:2px 8px;border-radius:6px}</style></body>`,
);
await page.waitForTimeout(200);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('saved', out);
