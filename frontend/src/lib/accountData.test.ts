import { afterEach, describe, expect, it } from 'vitest';
import { clearAccountData } from './accountData';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('clearAccountData', () => {
  it('removes the data of the account and keeps the language and theme', () => {
    localStorage.setItem('mp_shopping_history_user-1', '[{"name":"Milk"}]');
    localStorage.setItem('mp_onboarding_draft', '{"profile":{"weight":80}}');
    localStorage.setItem('mp_manual_targets', '{"kcal":2000}');
    localStorage.setItem('mp_language', 'en');
    localStorage.setItem('mp_theme', 'light');
    localStorage.setItem('other_app', 'kept');
    sessionStorage.setItem('mp_finished_plan_selections', '["s1"]');

    clearAccountData();

    expect(Object.keys(localStorage).sort()).toEqual(['mp_language', 'mp_theme', 'other_app']);
    expect(sessionStorage).toHaveLength(0);
  });
});
