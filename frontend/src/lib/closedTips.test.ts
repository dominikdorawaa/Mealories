import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const startApp = () => import('./closedTips');

it('keeps unsaved tips after the app is restarted', async () => {
  const before = await startApp();
  before.closeTip('user-1', 'plan-copy-day');
  before.closeTip('user-1', 'plan-copy-day');
  before.closeTip('user-1', 'recipes-save');
  before.markTipSaved('user-1', 'recipes-save');
  expect(before.closedTips('user-1')).toEqual(['plan-copy-day', 'recipes-save']);

  vi.resetModules();
  const after = await startApp();
  expect(after.unsavedTips('user-1')).toEqual(['plan-copy-day']);
  expect(after.unsavedTips('user-2')).toEqual([]);
});

it('takes over the import suggestion hidden by an earlier version of the app', async () => {
  localStorage.setItem('mp_import_suggestion_hidden_user-1', 'true');
  const tips = await startApp();
  expect(tips.unsavedTips('user-1')).toEqual(['import-suggestion']);

  tips.markTipSaved('user-1', 'import-suggestion');
  vi.resetModules();
  expect((await startApp()).unsavedTips('user-1')).toEqual([]);
});

it('works when the device storage is blocked or damaged', async () => {
  localStorage.setItem('mp_unsaved_tips_user-1', 'not json');
  const tips = await startApp();
  expect(tips.closedTips('user-1')).toEqual([]);

  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  tips.closeTip('user-1', 'plan-copy-day');
  expect(tips.unsavedTips('user-1')).toEqual(['plan-copy-day']);
});
