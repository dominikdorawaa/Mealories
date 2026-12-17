import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './mockApi';

const HEIGHT = 844;

function cutAmountRow() {
  const row = document.querySelector('[data-testid="amount-kcal"]')?.closest('.rounded-2xl');
  if (!row) return ['amount row missing'];
  return [...row.querySelectorAll<HTMLElement>('.truncate')]
    .filter(el => el.scrollWidth > el.clientWidth)
    .map(el => `cut: ${el.textContent}`);
}

function cutTitle() {
  const title = document.querySelector('h1');
  if (!title) return ['title missing'];
  return title.scrollWidth > title.clientWidth ? [`cut: ${title.textContent}`] : [];
}

function cutSearchPlaceholder() {
  const input = document.querySelector<HTMLInputElement>('input[enterkeyhint="search"]');
  if (!input) return ['search missing'];
  input.value = input.placeholder;
  const cut = input.scrollWidth > input.clientWidth;
  input.value = '';
  return cut ? [`cut: ${input.placeholder}`] : [];
}

function splitAmounts() {
  const amounts = [...document.querySelectorAll<HTMLElement>('b, span.whitespace-nowrap')].filter(el => /\d\s?(g|tyg\.\))$/.test(el.textContent ?? ''));
  if (amounts.length === 0) return ['amounts missing'];
  const lines = (el: HTMLElement) => new Set([...el.getClientRects()].map(rect => Math.round(rect.top))).size;
  return amounts.filter(el => lines(el) > 1).map(el => `split: ${el.textContent}`);
}

function wideTabBar() {
  const bar = document.querySelector('.bottom-nav');
  if (!bar) return ['tab bar missing'];
  const width = bar.getBoundingClientRect().width;
  return width > 600 ? [`tab bar ${Math.round(width)}px wide`] : [];
}

const CASES: { route: string; widths: number[]; check: () => string[] }[] = [
  { route: '/recipe/toast', widths: [320, 340, 390], check: cutAmountRow },
  { route: '/product/beans', widths: [320, 340, 390], check: cutAmountRow },
  { route: '/import-recipe', widths: [320, 336], check: cutTitle },
  { route: '/recipes', widths: [320, 360], check: cutSearchPlaceholder },
  { route: '/profile', widths: [320, 360], check: splitAmounts },
  { route: '/', widths: [1280, 1920], check: wideTabBar },
];

async function sidewaysScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page);
});

for (const { route, widths, check } of CASES) {
  for (const width of widths) {
    test(`${route} fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: HEIGHT });
      await page.goto(route);
      await expect(page.locator('main, header').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);

      expect(await sidewaysScroll(page)).toBe(0);
      expect(await page.evaluate(check)).toEqual([]);
    });
  }
}
