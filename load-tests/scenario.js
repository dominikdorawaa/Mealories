import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8081';
const SEARCHES = ['mleko', 'jajka', 'chleb', 'ser', 'kurczak', 'ryż', 'jogurt', 'pomidor', 'ma', 'o'];
const MEAL_TYPES = ['breakfast', 'lunch', 'dinner'];
const PLAN_DAYS = 14;
const SHOPPING_ITEMS = ['mleko', 'jajka', 'chleb', 'masło', 'pomidory', 'ser', 'jabłka', 'ryż', 'kurczak', 'jogurt'];
const READY_TIMEOUT_SECONDS = 300;
const IMPORT_TIMEOUT_SECONDS = 90;
const IMPORT_TEXT = 'Naleśniki z twarogiem: 500 ml mleka, 2 jajka, 250 g mąki, 20 g masła, 250 g twarogu, 2 łyżki cukru.';

const tokens = new SharedArray('tokens', () => JSON.parse(open('./.generated/tokens.json')));
const MAX_USERS = Number(__ENV.MAX_USERS || tokens.length);
const IMPORTS_PER_MINUTE = Number(__ENV.IMPORTS_PER_MINUTE || 0);

const importDuration = new Trend('import_duration', true);
const importSucceeded = new Rate('import_succeeded');

if (MAX_USERS > tokens.length) {
  throw new Error(`MAX_USERS is ${MAX_USERS} but only ${tokens.length} tokens exist. Run: node load-tests/tokens.mjs ${MAX_USERS}`);
}

const importScenario = {
  imports: {
    executor: 'constant-arrival-rate',
    exec: 'importRecipe',
    rate: IMPORTS_PER_MINUTE,
    timeUnit: '1m',
    startTime: '30s',
    duration: '3m',
    preAllocatedVUs: Math.max(1, Math.ceil(IMPORTS_PER_MINUTE / 2)),
    maxVUs: Math.max(1, IMPORTS_PER_MINUTE * 2),
  },
};

const importThresholds = {
  import_succeeded: ['rate>0.99'],
  import_duration: ['p(95)<30000'],
};

export const options = {
  setupTimeout: '10m',
  scenarios: {
    ...(IMPORTS_PER_MINUTE > 0 ? importScenario : {}),
    daily_use: {
      executor: 'ramping-vus',
      stages: [
        { duration: '30s', target: Math.min(10, MAX_USERS) },
        { duration: '1m', target: MAX_USERS },
        { duration: '2m', target: MAX_USERS },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    'http_req_failed{kind:app}': ['rate<0.01'],
    'http_req_failed{kind:search}': ['rate<0.01'],
    'http_req_duration{kind:app}': ['p(95)<500'],
    'http_req_duration{kind:search}': ['p(95)<800'],
    ...(IMPORTS_PER_MINUTE > 0 ? importThresholds : {}),
  },
};

function isoDate(daysFromToday) {
  const date = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function params(token, tags) {
  return {
    headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'pl', 'Content-Type': 'application/json' },
    tags,
  };
}

function get(path, name, token, kind = 'app') {
  const response = http.get(`${BASE_URL}${path}`, params(token, { name, kind }));
  check(response, { [`${name} returns 200`]: r => r.status === 200 });
  return response;
}

function waitForBackend() {
  const deadline = Date.now() + READY_TIMEOUT_SECONDS * 1000;
  while (Date.now() < deadline) {
    const response = http.get(`${BASE_URL}/health`, { timeout: '2s', tags: { name: 'wait for backend' } });
    if (response.status === 200) return;
    sleep(2);
  }
  throw new Error(`Backend at ${BASE_URL} was not ready after ${READY_TIMEOUT_SECONDS} seconds`);
}

function seedRequest(path, body, token) {
  return { method: 'POST', url: `${BASE_URL}${path}`, body: JSON.stringify(body), params: params(token, { name: 'seed' }) };
}

function requireOk(responses, what) {
  const failed = responses.filter(r => r.status !== 200);
  if (failed.length > 0) {
    throw new Error(`Could not seed ${what}: ${failed[0].status} ${failed[0].body}`);
  }
}

function planFor(day, user, products, recipes) {
  const mealDate = isoDate(day - Math.floor(PLAN_DAYS / 2));
  return MEAL_TYPES.flatMap((mealType, index) => {
    const product = products[((day + user) * 3 + index) % products.length];
    const recipe = recipes[(day + user + index) % recipes.length];
    const meals = [{ product: { id: product.id }, meal_date: mealDate, meal_type: mealType, portions_consumed: 150 }];
    if (recipe) meals.push({ recipe: { id: recipe.id }, meal_date: mealDate, meal_type: mealType, portions_consumed: 1 });
    if (index === 0) meals.push({ meal_date: mealDate, meal_type: mealType, manual_name: 'Kawa z mlekiem', manual_kcal: 60 });
    return meals;
  });
}

export function setup() {
  waitForBackend();

  const seeder = tokens[0];
  const products = JSON.parse(http.get(`${BASE_URL}/api/products/search?q=&page=0&size=50`, params(seeder, { name: 'seed' })).body).items;
  const recipes = JSON.parse(http.get(`${BASE_URL}/api/recipes`, params(seeder, { name: 'seed' })).body);
  if (!products || products.length === 0) throw new Error('No products to put in the meal plans');

  for (let user = 0; user < MAX_USERS; user++) {
    const token = tokens[user];
    const existing = http.get(`${BASE_URL}/api/meals?from=${isoDate(-PLAN_DAYS)}&to=${isoDate(PLAN_DAYS)}`, params(token, { name: 'seed' }));
    if (existing.status === 200 && JSON.parse(existing.body).length > 0) continue;

    const meals = [];
    for (let day = 0; day < PLAN_DAYS; day++) meals.push(...planFor(day, user, products, recipes));
    requireOk(http.batch(meals.map(meal => seedRequest('/api/meals', meal, token))), 'meals');

    const items = SHOPPING_ITEMS.map((name, index) => ({ ingredient_name: name, quantity: index + 1, unit: 'pc', is_checked: index % 3 === 0 }));
    requireOk(http.batch(items.map(item => seedRequest('/api/shopping-list', item, token))), 'shopping items');
  }
}

export default function () {
  const token = tokens[(__VU - 1) % MAX_USERS];

  group('open the app', () => {
    get('/api/auth/me', 'current user', token);
    get('/api/profile', 'profile', token);
    get(`/api/meals?from=${isoDate(-7)}&to=${isoDate(7)}`, 'meal plan range', token);
  });
  sleep(1);

  group('add food to the plan', () => {
    const query = SEARCHES[Math.floor(Math.random() * SEARCHES.length)];
    get(`/api/products/search?q=${encodeURIComponent(query)}&page=0&size=20`, 'product search', token, 'search');
    get('/api/products/search?q=&page=0&size=20', 'product list', token);
    get('/api/meals/recent', 'recent meals', token);
  });
  sleep(1);

  group('browse recipes and shopping', () => {
    get('/api/recipes', 'recipes', token);
    get('/api/shopping-list', 'shopping list', token);
    get('/api/shopping-list/departments', 'shopping departments', token);
  });
  sleep(2);
}

export function importRecipe() {
  const token = tokens[Math.floor(Math.random() * MAX_USERS)];
  const started = Date.now();
  const boundary = 'load-test-boundary';
  const body = `--${boundary}\r\nContent-Disposition: form-data; name="text"\r\n\r\n${IMPORT_TEXT}\r\n--${boundary}--\r\n`;
  const submitted = http.post(`${BASE_URL}/api/recipe-imports/jobs`, body, {
    headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'pl', 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    tags: { name: 'start import', kind: 'import' },
  });
  if (submitted.status !== 202) {
    importSucceeded.add(false);
    return;
  }
  const id = JSON.parse(submitted.body).id;
  let job = { status: 'QUEUED', recipes: [] };
  while (['QUEUED', 'READING', 'MATCHING'].includes(job.status) && Date.now() - started < IMPORT_TIMEOUT_SECONDS * 1000) {
    sleep(1);
    const response = http.get(`${BASE_URL}/api/recipe-imports/jobs/${id}`, params(token, { name: 'import status', kind: 'import' }));
    job = response.status === 200 ? JSON.parse(response.body) : { status: 'FAILED', recipes: [] };
  }
  importSucceeded.add(job.status === 'READY');
  importDuration.add(Date.now() - started);
  for (const item of job.recipes) {
    http.del(`${BASE_URL}/api/recipe-imports/jobs/${id}/recipes/${item.index}`, null, params(token, { name: 'dismiss imported recipe', kind: 'import' }));
  }
}
