import { api } from './apiClient';

function storageKey(): string {
  return `mp_import_suggestion_hidden_${api.auth.getUser()?.userId ?? ''}`;
}

export function importSuggestionHidden(): boolean {
  try {
    return localStorage.getItem(storageKey()) === 'true';
  } catch {
    return false;
  }
}

export function hideImportSuggestion(): void {
  try {
    localStorage.setItem(storageKey(), 'true');
  } catch {
    return;
  }
}
