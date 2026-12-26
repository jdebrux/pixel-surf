import { expect, test } from '@playwright/test';
import { open, stats } from './helpers.ts';

test('waits for the player, then rides on the keyboard', async ({ page }) => {
  const problems = await open(page, '?seed=3');
  await expect(page.locator('#message')).toContainText('arrow keys');
  expect((await stats(page)).seconds).toBe(0);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await stats(page)).seconds).toBeGreaterThan(0.5);
  await expect(page.locator('#message')).toBeEmpty();
  expect(problems).toEqual([]);
});

test('loses a hands-off ride and starts the next one quickly', async ({ page }) => {
  const problems = await open(page, '?bot=none&seed=4');
  await expect.poll(async () => (await stats(page)).mode, { timeout: 25_000 }).toBe('wipeout');
  await expect(page.locator('#message')).toContainText('seconds');
  await expect.poll(async () => (await stats(page)).rides, { timeout: 2_500 }).toBe(2);
  expect(problems).toEqual([]);
});

test('keeps a tuning change after a reload', async ({ page }) => {
  await open(page);
  await page.getByText('Tune', { exact: true }).click();
  await page.locator('#tune-peelSpeed').fill('9');
  await page.reload();
  await page.getByText('Tune', { exact: true }).click();
  await expect(page.locator('#tune-peelSpeed')).toHaveValue('9');
});
