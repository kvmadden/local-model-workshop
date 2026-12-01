// Captures the showcase view (`/?showcase=1`) at three viewports into docs/media.
// Start the app first (`npm run dev`), then run `node scripts/capture-showcase.mjs`.
// SHOWCASE_URL overrides the address. Fails if any viewport scrolls sideways or, at the sizes
// that must fit on one screen, scrolls down.
import { chromium } from '@playwright/test';

const base = process.env.SHOWCASE_URL ?? 'http://127.0.0.1:5176/?showcase=1';
const shots = [
  { width: 1600, height: 1000, file: 'docs/media/showcase-1600x1000@2x.png', fitHeight: true },
  { width: 1440, height: 900, file: 'docs/media/showcase-1440x900@2x.png', fitHeight: true },
  { width: 390, height: 844, file: 'docs/media/showcase-390x844@2x.png', fitHeight: true },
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
}
if (failed) {
  console.error('A viewport scrolls or clips its content.');
  process.exit(1);
}
