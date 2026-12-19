import { afterEach, expect, it, vi } from 'vitest';
import { hideImportSuggestion, importSuggestionHidden } from './importSuggestion';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('remembers that the suggestion was hidden', () => {
  expect(importSuggestionHidden()).toBe(false);
  hideImportSuggestion();
  expect(importSuggestionHidden()).toBe(true);
});

it('keeps suggesting when the device storage is blocked', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });

  expect(hideImportSuggestion).not.toThrow();
  expect(importSuggestionHidden()).toBe(false);
});
