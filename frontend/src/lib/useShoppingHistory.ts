import { useCallback, useEffect, useState } from 'react';
import { api } from './apiClient';
import { normalizeProductName } from './shoppingCategories';
import type { ShoppingHistoryEntry } from './shoppingNames';

const storageKey = (userId: string) => `mp_shopping_history_${userId}`;

function readHistory(userId: string | null): ShoppingHistoryEntry[] {
  if (!userId) return [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function writeHistory(userId: string | null, history: ShoppingHistoryEntry[]) {
  if (!userId) return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(history));
  } catch {
    return;
  }
}

function withName(history: ShoppingHistoryEntry[], name: string): ShoppingHistoryEntry[] {
  const key = normalizeProductName(name);
  const known = history.find(entry => normalizeProductName(entry.name) === key);
  const entry = { name, times_added: (known?.times_added ?? 0) + 1 };
  return [...history.filter(other => other !== known), entry].sort((first, second) => second.times_added - first.times_added);
}

export function useShoppingHistory(userId: string | null, onForgetFailed: () => void) {
  const [history, setHistory] = useState(() => readHistory(userId));

  useEffect(() => {
    let active = true;
    api.shoppingList.getHistory()
      .then(loaded => {
        if (active) setHistory(loaded);
      })
      .catch(err => console.error('Error loading shopping history:', err));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => writeHistory(userId, history), [userId, history]);

  const remember = useCallback((names: string[]) => setHistory(current => names.reduce(withName, current)), []);

  const forget = async (name: string) => {
    const previous = history;
    setHistory(current => current.filter(entry => entry.name !== name));
    try {
      await api.shoppingList.forgetName(name);
    } catch (err) {
      console.error('Error forgetting shopping name:', err);
      setHistory(previous);
      onForgetFailed();
    }
  };

  return { history, remember, forget };
}
