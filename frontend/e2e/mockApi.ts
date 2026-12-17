import type { Page } from '@playwright/test';

export const API_URL = 'http://api.e2e.test';

const BREAD = {
  id: 'bread',
  name: 'Chleb pszenny',
  brand: null,
  kcal: 266,
  protein: 8.9,
  fat: 3.3,
  carbs: 46.7,
  unit: '100g',
  status: 'VERIFIED',
  source: 'BASIC',
  generic_measures: [],
  measures: [
    { code: 'bread_slice', base_amount: 35, default: true, max_amount: 100, names: { pl: { one: 'kromka', few: 'kromki', many: 'kromek', other: 'kromki' }, en: { one: 'slice of bread', other: 'slices of bread' } } },
    { code: 'g', base_amount: 1, default: false, max_amount: 5000, names: null },
  ],
};

const BEANS = { ...BREAD, id: 'beans', name: 'Fasola czerwona konserwowa', kcal: 124, protein: 8, fat: 1.1, carbs: 16, measures: [{ code: 'g', base_amount: 1, default: true, max_amount: 5000, names: null }] };

const RECIPE = {
  id: 'toast',
  name: 'Sourdough & Avo',
  kcal: 466,
  protein: 16.8,
  fat: 19.8,
  carbs: 48.5,
  prep_time: 20,
  portions: 1,
  own: false,
  saved: false,
  status: 'APPROVED',
  images: [],
  ingredients: [
    { id: 'i1', name: 'Chleb pszenny', amount: 100, unit: 'g', product: BREAD, section: null },
    { id: 'i2', name: 'Fasola czerwona konserwowa', amount: 130, unit: 'g', product: BEANS, section: null },
  ],
  steps: [{ name: null, text: 'Przygotuj składniki' }],
};

const PROFILE = {
  display_name: 'Test',
  gender: 'male',
  age: 30,
  height: 178,
  weight: 70,
  target_weight: 66.5,
  goal: 'lose',
  change_speed: 0.5,
  lifestyle_activity: 0,
  exercise_activity: 0,
  target_kcal: 1242,
  health_consent_at: '2026-12-01T00:00:00Z',
};

const QUOTA = { remaining: 5, limit: 5, resets_at: '2030-01-01T00:00:00Z', available: true };

const ROUTES: [RegExp, unknown][] = [
  [/^\/api\/auth\/me$/, { user_id: 'u1', email: 'test@example.com', name: 'Test', role: 'USER' }],
  [/^\/api\/profile$/, PROFILE],
  [/^\/api\/recipes$/, [RECIPE]],
  [/^\/api\/recipes\/[^/]+$/, RECIPE],
  [/^\/api\/products\/search$/, { items: [BREAD, BEANS], page: 0, size: 20, has_next: false }],
  [/^\/api\/products\/[^/]+$/, BEANS],
  [/^\/api\/shopping-list\/departments$/, { custom: [], assignments: [] }],
  [/^\/api\/recipe-imports\/quota$/, QUOTA],
  [/^\/api\/recipe-imports\/jobs$/, { imports: [], quota: QUOTA }],
  [/^\/api\/push\/key$/, { public_key: null }],
];

export async function mockApi(page: Page) {
  await page.route(`${API_URL}/**`, route => {
    const request = route.request();
    if (request.method() !== 'GET') return route.fulfill({ status: 204 });
    const path = new URL(request.url()).pathname;
    const body = ROUTES.find(([pattern]) => pattern.test(path))?.[1] ?? [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}
