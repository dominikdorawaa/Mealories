import { normalizeProductName } from './shoppingCategories';

export interface ShoppingHistoryEntry {
  name: string;
  times_added: number;
}

export interface NewShoppingItem {
  id: string;
  name: string;
}

export interface ShoppingSuggestion {
  name: string;
  fromHistory: boolean;
}

const MAX_SUGGESTIONS = 4;
const MIN_TIMES_TO_SUGGEST_UNASKED = 2;

function splitAtCommas(text: string): string[] {
  return text.split(',').reduce<string[]>((parts, part) => {
    const previous = parts.at(-1);
    const insideNumber = previous !== undefined && /\d$/.test(previous) && /^\d/.test(part);
    return insideNumber ? [...parts.slice(0, -1), `${previous},${part}`] : [...parts, part];
  }, []);
}

const tidy = (name: string) => name.replace(/\s+/g, ' ').trim();

export function splitShoppingNames(text: string): string[] {
  return splitAtCommas(text).map(tidy).filter(Boolean);
}

export function withLastNameReplaced(text: string, name: string): string[] {
  return [...splitAtCommas(text).slice(0, -1).map(tidy).filter(Boolean), name];
}

function startsWord(name: string, typed: string): boolean {
  return ` ${normalizeProductName(name)}`.includes(` ${typed}`);
}

interface SuggestionSource {
  text: string;
  history: ShoppingHistoryEntry[];
  products: string[];
  listed: string[];
}

export function shoppingSuggestions({ text, history, products, listed }: SuggestionSource): ShoppingSuggestion[] {
  const parts = splitAtCommas(text).map(normalizeProductName);
  const typed = parts.at(-1) ?? '';
  const known = history.filter(entry => entry.times_added > 0);
  const hidden = history.filter(entry => entry.times_added === 0).map(({ name }) => name);
  const taken = new Set([...[...listed, ...hidden].map(normalizeProductName), ...parts.slice(0, -1)]);
  const candidates = typed
    ? [...known.map(({ name }) => ({ name, fromHistory: true })), ...products.map(name => ({ name, fromHistory: false }))]
        .filter(({ name }) => startsWord(name, typed))
    : known.filter(entry => entry.times_added >= MIN_TIMES_TO_SUGGEST_UNASKED).map(({ name }) => ({ name, fromHistory: true }));

  const suggestions: ShoppingSuggestion[] = [];
  for (const candidate of candidates) {
    const key = normalizeProductName(candidate.name);
    if (taken.has(key)) continue;
    taken.add(key);
    suggestions.push(candidate);
    if (suggestions.length === MAX_SUGGESTIONS) break;
  }
  return suggestions;
}
