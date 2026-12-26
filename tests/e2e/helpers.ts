import { expect, type Page } from '@playwright/test';

export interface Stats {
  frames: number;
  work: number[];
  rides: number;
  seconds: number;
  mode: string;
}

export const stats = (page: Page): Promise<Stats> => page.evaluate(() => (window as unknown as { surf: Stats }).surf);

/** Opens the game and fails the test on any page error or console complaint. */
export const open = async (page: Page, query = ''): Promise<string[]> => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  await page.goto(`/${query}`);
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(5);
  return problems;
};
