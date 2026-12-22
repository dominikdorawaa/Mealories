const APP_PREFIX = 'mp_';
const DEVICE_KEYS = ['mp_language', 'mp_theme'];

export function clearAccountData() {
  try {
    for (const storage of [localStorage, sessionStorage]) {
      Object.keys(storage)
        .filter(key => key.startsWith(APP_PREFIX) && !DEVICE_KEYS.includes(key))
        .forEach(key => storage.removeItem(key));
    }
  } catch {
    return;
  }
}
