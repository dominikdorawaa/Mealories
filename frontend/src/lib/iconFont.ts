const ICON_FONT = "24px 'Material Symbols Outlined Variable'";

export async function showIconsOnceLoaded(): Promise<void> {
  try {
    await document.fonts.load(ICON_FONT);
    document.documentElement.classList.add('icons-ready');
  } catch (error) {
    console.error('Icon font failed to load', error);
  }
}
