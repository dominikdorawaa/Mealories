let leftPage: { entryKey: string; state: unknown } | null = null;

export function rememberPage(entryKey: string, state: unknown) {
  leftPage = { entryKey, state };
}

export function forgetPage() {
  leftPage = null;
}

export function rememberedPage<T>(entryKey: string): T | null {
  return leftPage?.entryKey === entryKey ? (leftPage.state as T) : null;
}
