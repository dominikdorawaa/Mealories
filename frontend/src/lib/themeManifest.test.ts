import { describe, expect, it } from 'vitest';
import { MANIFEST_FILES, THEME_COLORS, manifestColors } from './themeManifest';

describe('theme manifest', () => {
  it('paints the system bars and the splash screen in the chosen theme', () => {
    expect(manifestColors('light')).toEqual({ theme_color: THEME_COLORS.light, background_color: THEME_COLORS.light });
    expect(manifestColors('dark')).toEqual({ theme_color: THEME_COLORS.dark, background_color: THEME_COLORS.dark });
  });

  it('leaves the navigation bar to the phone when the app follows the system theme', () => {
    expect(manifestColors('system')).toEqual({ background_color: THEME_COLORS.dark });
  });

  it('serves every preference from its own file', () => {
    expect(new Set(Object.values(MANIFEST_FILES)).size).toBe(3);
  });
});
