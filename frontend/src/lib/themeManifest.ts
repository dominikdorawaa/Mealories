export const THEME_COLORS = { light: '#f8faf7', dark: '#0a0a0a' };

export const MANIFEST_FILES = {
  dark: 'manifest.webmanifest',
  light: 'manifest-light.webmanifest',
  system: 'manifest-system.webmanifest',
};

export type ManifestTheme = keyof typeof MANIFEST_FILES;

export function manifestColors(preference: ManifestTheme) {
  if (preference === 'system') return { background_color: THEME_COLORS.dark };
  return { theme_color: THEME_COLORS[preference], background_color: THEME_COLORS[preference] };
}
