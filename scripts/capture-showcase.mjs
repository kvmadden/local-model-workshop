// Captures the showcase view (`/?showcase=1`) at three viewports into docs/media.
// Run `npm ci`, `npx playwright install chromium`, then `npm run capture:showcase`.
// The script starts its own Vite server on a free loopback port and stops it when done.
// SHOWCASE_URL points it at a server you already run instead. `--out <dir>` writes the PNGs
// somewhere else, so a check run (CI, a proof) leaves the versioned captures alone.
// Fails if any viewport scrolls sideways or, at the sizes that must fit on one screen, scrolls down.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { createServer as createNetServer } from 'node:net';
import { join } from 'node:path';
import { createServer } from 'vite';

// Vite reads port 0 as "use the default", so ask the OS for a free loopback port first.
const freePort = () => new Promise((resolve, reject) => {
  const probe = createNetServer().once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

const outFlag = process.argv.indexOf('--out');
const outDir = outFlag === -1 ? 'docs/media' : process.argv[outFlag + 1];
if (!outDir || outDir.startsWith('--')) {
  console.error('Usage: npm run capture:showcase [-- --out <dir>]');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

let server;
let base = process.env.SHOWCASE_URL;
if (!base) {
  server = await createServer({ server: { host: '127.0.0.1', port: await freePort(), strictPort: true }, logLevel: 'error' });
  await server.listen();
  base = `http://127.0.0.1:${server.httpServer.address().port}/?showcase=1`;
}
const shots = [
  { width: 1600, height: 1000, file: join(outDir, 'showcase-1600x1000@2x.png'), fitHeight: true },
  { width: 1440, height: 900, file: join(outDir, 'showcase-1440x900@2x.png'), fitHeight: true },
  { width: 390, height: 844, file: join(outDir, 'showcase-390x844@2x.png'), fitHeight: true },
];

const browser = await chromium.launch();
let failed = false;
try {
  for (const shot of shots) {
    const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByTestId('showcase').waitFor();
    const m = await page.evaluate(() => {
      // Clipped panels count too: an overflow-hidden panel can hide content without page scroll.
      const clipped = [...document.querySelectorAll('[data-testid="showcase"] *')].filter((el) => {
        const s = getComputedStyle(el);
        return s.display !== 'none' && /hidden|auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && !/truncate|line-clamp/.test(el.className);
      }).length;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        clipped,
      };
    });
    const sideways = m.scrollWidth > m.innerWidth;
    const down = shot.fitHeight && (m.scrollHeight > m.innerHeight || m.clipped > 0);
    if (sideways || down) failed = true;
    await page.screenshot({ path: shot.file });
    console.log(`${shot.file}  scrollWidth ${m.scrollWidth} <= ${m.innerWidth}: ${!sideways}  scrollHeight ${m.scrollHeight} <= ${m.innerHeight}: ${m.scrollHeight <= m.innerHeight}  clipped panels ${m.clipped}`);
    await context.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
if (failed) {
  console.error('A viewport scrolls or clips its content.');
  process.exit(1);
}
