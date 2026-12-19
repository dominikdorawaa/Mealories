import { useInstallPrompt } from './useInstallPrompt';

const storageKey = (userId: string) => `mp_recipe_import_saved_${userId}`;

export function rememberSavedImport(userId: string): void {
  try {
    localStorage.setItem(storageKey(userId), 'true');
  } catch {
    return;
  }
}

function hasSavedImport(userId: string): boolean {
  try {
    return localStorage.getItem(storageKey(userId)) === 'true';
  } catch {
    return false;
  }
}

export function useCanShareToApp(userId: string | undefined): boolean {
  const { mode } = useInstallPrompt();
  return mode === 'installed' && /Android/.test(window.navigator.userAgent) && userId !== undefined && hasSavedImport(userId);
}
