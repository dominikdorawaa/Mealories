import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { SharedArray } from 'k6/data';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8081';
const SEARCHES = ['mleko', 'jajka', 'chleb', 'ser', 'kurczak', 'ryż', 'jogurt', 'pomidor', 'ma', 'o'];

const tokens = new SharedArray('tokens', () => JSON.parse(open('./.generated/tokens.json')));

export const options = {
  scenarios: {
    daily_use: {
      executor: 'ramping-vus',
      stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: Number(__ENV.MAX_USERS || 50) },
        { duration: '2m', target: Number(__ENV.MAX_USERS || 50) },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    'http_req_duration{name:product search}': ['p(95)<800'],
  },
};

function isoDate(daysFromToday) {
  const date = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function get(path, name, token) {
  const response = http.get(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'Accept-Language': 'pl' },
    tags: { name },
  });
  check(response, { [`${name} returns 200`]: r => r.status === 200 });
  return response;
}

export default function () {
  const token = tokens[(__VU - 1) % tokens.length];

  group('open the app', () => {
    get('/api/auth/me', 'current user', token);
    get('/api/profile', 'profile', token);
    get(`/api/meals?from=${isoDate(-7)}&to=${isoDate(7)}`, 'meal plan range', token);
  });
  sleep(1);

  group('add food to the plan', () => {
    const query = SEARCHES[Math.floor(Math.random() * SEARCHES.length)];
    get(`/api/products/search?q=${encodeURIComponent(query)}&page=0&size=20`, 'product search', token);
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
