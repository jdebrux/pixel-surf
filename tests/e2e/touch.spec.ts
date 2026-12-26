import { expect, test } from '@playwright/test';
import { open, stats } from './helpers.ts';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

test('rides by touch and fits a phone', async ({ page }) => {
  const problems = await open(page, '?seed=3');
  await expect(page.locator('#message')).toContainText('Drag on the left');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 250, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: 280, id: 1 }] });
  await expect.poll(async () => (await stats(page)).seconds).toBeGreaterThan(0.4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect(problems).toEqual([]);
});
