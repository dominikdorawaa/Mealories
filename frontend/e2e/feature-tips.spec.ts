import { expect, test, type Page } from '@playwright/test';
import { API_URL, mockApi } from './mockApi';

const PHONE = { width: 360, height: 780 };
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const DAY_MS = 24 * 60 * 60 * 1000;

const isoDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

const recipe = (id: string, name: string, own = false) => ({
  id, name, own, saved: false, kcal: 466, protein: 16.8, fat: 19.8, carbs: 48.5, prep_time: 20, portions: 1, status: 'APPROVED', images: [],
});

const meal = (id: string, mealType: string, name: string) => ({
  id, meal_date: isoDate(new Date()), meal_type: mealType, manual_name: name, manual_kcal: 420, manual_protein: 15, manual_fat: 12, manual_carbs: 61,
  recipe: null, product: null, portions_consumed: null, created_at: new Date().toISOString(),
});

const MEALS = [meal('m1', 'breakfast', 'Owsianka'), meal('m2', 'dinner', 'Makaron'), meal('m3', 'supper', 'Kanapki')];
const RECIPES = [recipe('own', 'Curry', true), recipe('other', 'Sałatka z łososiem')];
const RECENT = RECIPES.concat(recipe('third', 'Omlet')).map(({ id }, index) => ({ created_at: new Date(Date.now() - index * 1000).toISOString(), product: null, recipe: id }));
const SHOPPING = [
  { id: 's1', ingredient_name: 'Pomidory', original_name: null, quantity: 500, unit: 'g', is_checked: false, category: null, recipe: null, created_at: null },
  { id: 's2', ingredient_name: 'Mozzarella', original_name: null, quantity: 250, unit: 'g', is_checked: false, category: null, recipe: null, created_at: null },
];
const HISTORY = [{ name: 'Mleko', times_added: 4 }, { name: 'Masło', times_added: 3 }];

interface TipCase {
  id: string;
  route: string;
  title: string;
  seen?: string[];
  isCard?: boolean;
  prepare?: (page: Page) => Promise<void>;
}

const showAllRecipes = (page: Page) => page.getByRole('radio', { name: 'Wszystkie' }).click();

const showAdjustButton = (page: Page) => page.getByRole('button', { name: 'Dopasuj składniki' }).evaluate(button => button.scrollIntoView({ block: 'center' }));

const CASES: TipCase[] = [
  { id: 'plan-copy-day', route: '/', title: 'Zaplanuj dzień raz i skopiuj go dalej' },
  { id: 'plan-day-summary', route: '/', title: 'Zobacz cały dzień w liczbach', seen: ['plan-copy-day'] },
  { id: 'plan-move-meal', route: '/', title: 'Zmiana planów?', seen: ['plan-copy-day', 'plan-day-summary'] },
  { id: 'recipes-save', route: '/recipes', title: 'Zapisuj przepisy serduszkiem', seen: ['import-suggestion', 'recipes-share'], prepare: showAllRecipes },
  { id: 'recipes-share', route: '/recipes', title: 'Następnym razem szybciej', seen: ['import-suggestion'], isCard: true },
  { id: 'add-food-scan', route: `/add-food?selectDate=${isoDate(new Date())}&selectType=dinner`, title: 'Zeskanuj kod z opakowania' },
  { id: 'add-food-several', route: `/add-food?selectDate=${isoDate(new Date())}&selectType=dinner`, title: 'Dodaj kilka rzeczy naraz', seen: ['add-food-scan'] },
  { id: 'shopping-department', route: '/cart', title: 'Produkt trafił do złego działu?' },
  { id: 'shopping-hide-suggestion', route: '/cart', title: 'Nie chcesz tej podpowiedzi?', seen: ['shopping-department'], prepare: page => page.locator('[data-add-bar] input').click() },
  { id: 'recipe-portions', route: '/recipe/toast', title: 'Gotujesz więcej porcji?', prepare: page => page.getByRole('button', { name: 'Więcej porcji' }).evaluate(button => button.scrollIntoView({ block: 'center' })) },
  { id: 'recipe-adjust', route: `/recipe/toast?selectDate=${isoDate(new Date())}&selectType=dinner`, title: 'Gotujesz trochę inaczej niż w przepisie?', seen: ['recipe-portions'], prepare: showAdjustButton },
  { id: 'recipe-adjust-amount', route: `/recipe/toast?selectDate=${isoDate(new Date())}&selectType=dinner`, title: 'Odznacz to, czego nie używasz', seen: ['recipe-portions', 'recipe-adjust'], prepare: async page => { await showAdjustButton(page); await page.getByRole('button', { name: 'Dopasuj składniki' }).click(); } },
  { id: 'profile-daily-goal', route: '/profile', title: 'Skąd się wzięło 1242 kcal?' },
  { id: 'profile-weight', route: '/profile', title: 'Waga się zmieniła?', seen: ['profile-daily-goal'] },
];

async function mockTips(page: Page, seen: string[]) {
  const saved: string[] = [];
  const respond = (path: string, body: unknown) => page.route(`${API_URL}${path}`, route => route.fulfill({ json: body }));
  await mockApi(page);
  await page.route(`${API_URL}/api/profile`, async route => {
    const response = {
      display_name: 'Test', gender: 'male', age: 30, height: 178, weight: 70, target_weight: 66.5, goal: 'lose', change_speed: 0.5,
      lifestyle_activity: 0, exercise_activity: 0, target_kcal: 1242, target_protein: 120, target_fat: 40, target_carbs: 100, is_manual_macros: false,
      health_consent_at: '2026-12-01T00:00:00Z', seen_tips: seen, weight_changed_at: new Date(Date.now() - 20 * DAY_MS).toISOString(),
    };
    await route.fulfill({ json: response });
  });
  await page.route(`${API_URL}/api/profile/seen-tips/*`, route => {
    saved.push(route.request().url().split('/').at(-1) ?? '');
    return route.fulfill({ json: {} });
  });
  await respond('/api/recipes', [...RECIPES, recipe('third', 'Omlet')]);
  await respond('/api/meals?*', MEALS);
  await respond('/api/meals', MEALS);
  await respond('/api/meals/recent', RECENT);
  await respond('/api/meals/recent?*', RECENT);
  await respond('/api/shopping-list', SHOPPING);
  await respond('/api/shopping-list/history', HISTORY);
  return saved;
}

test.use({ viewport: PHONE, userAgent: ANDROID, hasTouch: true });

for (const { id, route, title, seen = [], isCard = false, prepare } of CASES) {
  test(`the ${id} tip fits on a phone and closes with one button`, async ({ page }) => {
    const saved = await mockTips(page, seen);
    await page.addInitScript(() => {
      localStorage.setItem('mp_recipe_import_saved_u1', 'true');
      const matchMedia = window.matchMedia.bind(window);
      window.matchMedia = query => (query === '(display-mode: standalone)' ? matchMedia('all') : matchMedia(query));
    });
    await page.goto(route);
    await prepare?.(page);

    const tip = page.getByRole('region', { name: title });
    await expect(tip).toBeVisible();
    await tip.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    const box = (await tip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(PHONE.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

    if (!isCard) {
      const button = (await page.locator(`[data-feature-tip="${id}"]`).first().boundingBox())!;
      expect(button.y + button.height <= box.y || button.y >= box.y + box.height).toBe(true);
    }

    await tip.getByRole('button', { name: 'Rozumiem' }).click();
    await expect(tip).toHaveCount(0);
    await expect.poll(() => saved).toContain(id);
  });
}

test('closed tips come back after confirming in settings', async ({ page }) => {
  await mockTips(page, ['plan-copy-day', 'profile-daily-goal', 'profile-weight']);
  await page.route(`${API_URL}/api/profile/seen-tips`, route => route.fulfill({
    json: { target_kcal: 1242, health_consent_at: '2026-12-01T00:00:00Z', seen_tips: [] },
  }));
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Więcej ustawień' }).click();
  await page.getByRole('button', { name: 'Pokaż wskazówki ponownie' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Pokaż' }).click();
  await expect(page.getByText('Wskazówki pojawią się ponownie')).toBeVisible();

  await page.getByRole('button', { name: 'Wróć' }).click();
  await expect(page.getByRole('region', { name: 'Skąd się wzięło 1242 kcal?' })).toBeVisible();
});
