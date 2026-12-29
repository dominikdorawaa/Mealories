import { getLanguage, isSupportedLanguage, setLanguage, type Language } from '../i18n';
import { api } from './apiClient';

const PICKED_KEY = 'mp_language_picked';

export function pickLanguage(language: Language) {
  localStorage.setItem(PICKED_KEY, 'true');
  setLanguage(language);
}

export function forgetPickedLanguage() {
  localStorage.removeItem(PICKED_KEY);
}

export async function syncAccountLanguage(saved: unknown) {
  if (isSupportedLanguage(saved)) {
    forgetPickedLanguage();
    if (saved !== getLanguage()) setLanguage(saved);
    return;
  }
  if (!localStorage.getItem(PICKED_KEY)) return;
  await api.account.saveLanguage(getLanguage());
  forgetPickedLanguage();
}
