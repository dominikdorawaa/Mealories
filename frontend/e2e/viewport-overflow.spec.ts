import { expect, test, type Page } from '@playwright/test';
import { API_URL, mockApi } from './mockApi';

const VIEWPORT_HEIGHT = 844;
const NARROW_PHONE_WIDTHS = [320, 340, 390];
const PHONE_WIDTHS = [320, 360];
const DESKTOP_WIDTHS = [1280, 1920];
const CONTENT_MAX_WIDTH = 600;

function cutAmountField() {
  const field = document.querySelector('[data-testid="amount-field"]');
  if (!field) throw new Error('amount field not found');
  return [...field.querySelectorAll<HTMLElement>('*')]
    .filter(el => el.children.length === 0 && el.scrollWidth > el.clientWidth)
    .map(el => `cut: ${el.textContent}`);
}

function cutAmountRows() {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-amount-row]')];
  if (rows.length === 0) throw new Error('amount rows not found');
  const select = document.querySelector<HTMLSelectElement>('[data-amount-row] select');
  if (!select) throw new Error('kitchen measure select not found');
  const shownWidth = select.offsetWidth;
  select.style.minWidth = 'max-content';
  const selectCut = select.offsetWidth > shownWidth;
  select.style.minWidth = '';
  return [
    ...rows
      .filter(row => [row, ...row.querySelectorAll<HTMLElement>('*')].some(el => el.scrollWidth > el.clientWidth))
      .map(row => `cut: ${row.textContent}`),
    ...(selectCut ? ['cut: kitchen measure select'] : []),
  ];
}

function cutTitle() {
  const title = document.querySelector('h1');
  if (!title) throw new Error('title not found');
  return title.scrollWidth > title.clientWidth ? [`cut: ${title.textContent}`] : [];
}

function cutPlaceholder(selector: string) {
  const input = document.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`${selector} not found`);
  input.value = input.placeholder;
  const cut = input.scrollWidth > input.clientWidth;
  input.value = '';
  return cut ? [`cut: ${input.placeholder}`] : [];
}

function splitAmounts() {
  const amount = /^\(?\d+(?:[.,]\d+)?\s(?:g|tyg\.)\)?$/;
  const amounts = [...document.querySelectorAll<HTMLElement>('main b, main span')].filter(el => amount.test(el.textContent ?? ''));
  if (amounts.length === 0) throw new Error('no amounts found');
  const lines = (el: HTMLElement) => new Set([...el.getClientRects()].map(rect => Math.round(rect.top))).size;
  return amounts.filter(el => lines(el) > 1).map(el => `split: ${el.textContent}`);
}

function wideTabBar(maxWidth: number) {
  const bar = document.querySelector('[data-testid="tab-bar"]');
  if (!bar) throw new Error('tab bar not found');
  const width = bar.getBoundingClientRect().width;
  return width > maxWidth ? [`tab bar ${Math.round(width)}px wide`] : [];
}

const CASES: { route: string; subject: string; widths: number[]; check: (page: Page) => Promise<string[]> }[] = [
  { route: '/recipe/toast', subject: 'long recipe name', widths: NARROW_PHONE_WIDTHS, check: page => page.evaluate(cutTitle) },
  { route: '/recipe/toast', subject: 'amount field', widths: NARROW_PHONE_WIDTHS, check: page => page.evaluate(cutAmountField) },
  { route: '/product/beans', subject: 'amount rows', widths: NARROW_PHONE_WIDTHS, check: page => page.evaluate(cutAmountRows) },
  { route: '/import-recipe', subject: 'title', widths: [320, 336], check: page => page.evaluate(cutTitle) },
  { route: '/onboarding/import', subject: 'title', widths: PHONE_WIDTHS, check: page => page.evaluate(cutTitle) },
  { route: '/recipes', subject: 'search placeholder', widths: PHONE_WIDTHS, check: page => page.evaluate(cutPlaceholder, 'input[enterkeyhint="search"]') },
  { route: '/cart', subject: 'add field placeholder', widths: PHONE_WIDTHS, check: page => page.evaluate(cutPlaceholder, '[data-add-bar] input') },
  { route: '/profile', subject: 'amounts with units', widths: PHONE_WIDTHS, check: page => page.evaluate(splitAmounts) },
  { route: '/', subject: 'tab bar', widths: DESKTOP_WIDTHS, check: page => page.evaluate(wideTabBar, CONTENT_MAX_WIDTH) },
];

for (const { route, subject, widths, check } of CASES) {
  for (const width of widths) {
    test(`${route} ${subject} fits at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const unmocked = await mockApi(page);
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      await page.goto(route);
      await expect(page.locator('main, header').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      expect(await check(page)).toEqual([]);
      expect(unmocked).toEqual([]);
    });
  }
}

for (const { locale, width, rows } of [
  { locale: 'pl-PL', width: 320, rows: 1 },
  { locale: 'pl-PL', width: 360, rows: 1 },
  { locale: 'en-US', width: 320, rows: 2 },
  { locale: 'en-US', width: 360, rows: 1 },
]) {
  test.describe(`shopping header in ${locale}`, () => {
    test.use({ locale });

    test(`keeps the title clear of the buttons at ${width}px`, async ({ page }) => {
      await mockApi(page);
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      await page.goto('/cart');
      await expect(page.locator('h1')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);

      expect(await page.evaluate(cutTitle)).toEqual([]);
      const title = (await page.locator('h1').boundingBox())!;
      const buttons = (await page.locator('h1 + div').boundingBox())!;
      expect(buttons.y >= title.y + title.height ? 2 : 1).toBe(rows);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    });
  });
}

for (const width of PHONE_WIDTHS) {
  test(`choosing recipes to import fits at ${width}px`, async ({ page }) => {
    await mockApi(page);
    await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
    await page.goto('/import-recipe');
    const buffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
    await page.getByTestId('recipe-import-gallery').setInputFiles(
      ['1.png', '2.png', '3.png'].map(name => ({ name, mimeType: 'image/png', buffer }))
    );
    await page.getByRole('button', { name: /^Popraw zdjęcia: Konst/ }).click();

    await expect(page.getByRole('button', { name: 'Importuj 2 przepisy' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

for (const locale of ['pl-PL', 'en-US']) {
  for (const width of PHONE_WIDTHS) {
    test.describe(`account deletion in ${locale}`, () => {
      test.use({ locale });

      test(`fits at ${width}px`, async ({ page }) => {
        const english = locale === 'en-US';
        await mockApi(page);
        await page.route(`${API_URL}/api/auth/me`, route => route.fulfill({
          json: { user_id: 'u1', email: 'konstantynopolitanczykowianeczka.kowalska@example.com', name: 'Test', role: 'USER' },
        }));
        await page.setViewportSize({ width, height: 640 });
        await page.goto('/profile');
        await page.getByRole('button', { name: english ? /^Account/ : /^Konto/ }).click();
        const deleteName = english ? 'Delete account' : 'Usuń konto';
        await page.getByRole('button', { name: deleteName }).click();
        const sheet = page.getByRole('alertdialog');
        await sheet.getByRole('checkbox').check();

        await expect(sheet.getByRole('button', { name: deleteName })).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('button', { name: deleteName })).toBeEnabled();
        const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button, [role="alertdialog"] h2')]
          .filter(element => element.scrollWidth > element.clientWidth).map(element => element.textContent));
        expect(cut).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      });
    });
  }
}

for (const locale of ['pl-PL', 'en-US']) {
  for (const width of PHONE_WIDTHS) {
    test.describe(`account changes in ${locale}`, () => {
      test.use({ locale });

      const english = locale === 'en-US';
      const longEmail = 'konstantynopolitanczykowianeczka.kowalska@example.com';
      const cutTexts = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[role="region"] button, [role="region"] label, [role="region"] h2, [role="region"] p')]
        .filter(element => element.scrollWidth > element.clientWidth).map(element => element.textContent));
      const pageOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

      const openAccount = async (page: Page, email = longEmail) => {
        await mockApi(page);
        await page.route(`${API_URL}/api/auth/me`, route => route.fulfill({
          json: { user_id: 'u1', email, name: 'Test', role: 'USER' },
        }));
        await page.setViewportSize({ width, height: 640 });
        await page.goto('/profile');
        await page.getByRole('button', { name: english ? /^Account/ : /^Konto/ }).click();
      };

      test(`shows the whole email in one line at ${width}px`, async ({ page }) => {
        test.skip(width < 360, 'long addresses wrap on narrower phones');
        const email = 'anna.kowalska.test@example.com';
        await openAccount(page, email);

        const value = page.getByRole('region').getByText(email, { exact: true });
        await expect(value).toBeVisible();
        const lines = await value.evaluate(element => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return new Set([...range.getClientRects()].map(rect => rect.top)).size;
        });
        expect(lines).toBe(1);
      });

      test(`changing the email fits at ${width}px`, async ({ page }) => {
        await openAccount(page);
        await page.getByRole('button', { name: english ? /^Email/ : /^E-mail/ }).click();
        const send = page.getByRole('button', { name: english ? 'Send code' : 'Wyślij kod' });
        const code = page.getByLabel(english ? 'Code from the email' : 'Kod z e-maila');
        expect(await cutTexts(page)).toEqual([]);
        await send.click();
        await expect(code).toBeFocused();
        expect(await cutTexts(page)).toEqual([]);
        await page.getByRole('button', { name: english ? 'Confirm with password' : 'Potwierdź hasłem' }).click();
        await page.getByLabel(english ? 'Current password' : 'Obecne hasło').fill('wrong password');
        await page.getByRole('button', { name: english ? 'Confirm' : 'Potwierdź', exact: true }).click();
        await expect(page.getByText(english ? /This is not your current password/ : /To nie jest Twoje obecne hasło/)).toBeVisible();
        expect(await cutTexts(page)).toEqual([]);
        await page.getByRole('button', { name: english ? 'Confirm with email code' : 'Potwierdź kodem z e-maila' }).click();
        await send.click();
        await code.fill('654321');
        await page.getByLabel(english ? 'New email' : 'Nowy e-mail').fill(longEmail);
        expect(await cutTexts(page)).toEqual([]);
        await send.click();
        await expect(code).toBeFocused();
        await code.fill('123456');

        await expect(page.getByText(english ? /That code doesn't match/ : /Ten kod się nie zgadza/)).toBeVisible();
        await expect(page.getByRole('button', { name: english ? 'Confirm' : 'Potwierdź' })).toBeInViewport({ ratio: 1 });
        expect(await cutTexts(page)).toEqual([]);
        expect(await pageOverflow(page)).toBe(0);
      });

      test(`changing the password fits at ${width}px`, async ({ page }) => {
        await openAccount(page);
        await page.getByRole('button', { name: english ? 'Password' : 'Hasło', exact: true }).click();
        const submit = page.getByRole('button', { name: english ? 'Change password' : 'Zmień hasło' });
        await page.getByLabel(english ? 'Current password' : 'Obecne hasło').fill('wrong password');
        await page.getByLabel(english ? 'New password' : 'Nowe hasło').fill('new password');
        await submit.click();

        await expect(page.getByText(english ? /This is not your current password/ : /To nie jest Twoje obecne hasło/)).toBeVisible();
        await expect(submit).toBeInViewport({ ratio: 1 });
        expect(await cutTexts(page)).toEqual([]);
        expect(await pageOverflow(page)).toBe(0);
      });
    });
  }
}
