import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { rememberSavedImport, useCanShareToApp } from './recipeShareTip';

const ANDROID = 'Mozilla/5.0 (Linux; Android 16; SM-S911B)';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)';

function openOn(userAgent: string, installed: boolean) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
}

const canShare = (userId?: string) => renderHook(() => useCanShareToApp(userId)).result.current;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('is possible in the app installed on Android after the first saved import', () => {
  openOn(ANDROID, true);
  expect(canShare('user-1')).toBe(false);
  rememberSavedImport('user-1');
  expect(canShare('user-1')).toBe(true);
  expect(canShare('user-2')).toBe(false);
  expect(canShare()).toBe(false);
});

it('is not possible in a browser or on an iPhone', () => {
  rememberSavedImport('user-1');
  openOn(ANDROID, false);
  expect(canShare('user-1')).toBe(false);
  openOn(IPHONE, true);
  expect(canShare('user-1')).toBe(false);
});

it('works when the device storage is blocked', () => {
  openOn(ANDROID, true);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(() => rememberSavedImport('user-1')).not.toThrow();
  expect(canShare('user-1')).toBe(false);
});
