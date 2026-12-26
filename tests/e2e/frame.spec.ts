import { expect, test } from '@playwright/test';
import { open, stats } from './helpers.ts';

test('keeps frame work small on a processor four times slower', async ({ page }) => {
  await open(page, '?bot=carver&seed=1');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const from = (await stats(page)).frames;
  await page.waitForTimeout(5000);
  const { frames, work } = await stats(page);
  const recent = Array.from({ length: Math.min(500, frames - from) }, (_, i) => work[(frames - i) % 600]).sort((a, b) => a - b);
  const median = recent[recent.length >> 1];
  console.log(
    `median ${median.toFixed(2)} ms, slowest twentieth ${recent[Math.floor(recent.length * 0.95)].toFixed(2)} ms, ${recent.length} frames`,
  );
  expect(recent.length).toBeGreaterThan(100);
  expect(median).toBeLessThan(8);
});

test('draws only colours from the look', async ({ page }) => {
  await open(page, '?bot=carver&seed=1');
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#hud, #panel { display: none }' });
  const shot = (await page.screenshot()).toString('base64');
  const colours = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    if (!context) return 0;
    context.drawImage(image, 0, 0);
    return new Set(new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer)).size;
  }, shot);
  expect(colours).toBeGreaterThan(24);
  expect(colours).toBeLessThan(60);
});
