let settingsEntryKey: string | null = null;

export function rememberSettingsEntry(key: string) {
  settingsEntryKey = key;
}

export function forgetSettingsEntry() {
  settingsEntryKey = null;
}

export function isSettingsEntry(key: string): boolean {
  return settingsEntryKey === key;
}
