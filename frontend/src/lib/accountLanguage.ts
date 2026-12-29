import { getLanguage, isSupportedLanguage, setLanguage, type Language } from '../i18n';
import { api } from './apiClient';

const PICKED_KEY = 'mp_language_picked';
const UNCLAIMED = 'unclaimed';

export function pickLanguage(language: Language) {
  localStorage.setItem(PICKED_KEY, UNCLAIMED);
  setLanguage(language);
}

function forgetPickedLanguage() {
  localStorage.removeItem(PICKED_KEY);
}

export async function syncAccountLanguage(userId: string, saved: unknown) {
  if (isSupportedLanguage(saved)) {
    forgetPickedLanguage();
    if (saved !== getLanguage()) setLanguage(saved);
    return;
  }
  const pickedFor = localStorage.getItem(PICKED_KEY);
  if (pickedFor === null) return;
  if (pickedFor !== UNCLAIMED && pickedFor !== userId) {
    forgetPickedLanguage();
    return;
  }
  localStorage.setItem(PICKED_KEY, userId);
  await api.account.saveLanguage(getLanguage());
  forgetPickedLanguage();
}
