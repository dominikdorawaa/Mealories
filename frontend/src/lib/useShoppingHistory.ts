import { useCallback, useEffect, useRef, useState } from 'react';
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

type HistoryChange = (history: ShoppingHistoryEntry[]) => ShoppingHistoryEntry[];

const withTimesAdded = (name: string, count: (timesAdded: number) => number): HistoryChange => history => {
  const key = normalizeProductName(name);
  const known = history.find(entry => normalizeProductName(entry.name) === key);
  const entry = { name, times_added: count(known?.times_added ?? 0) };
  return [...history.filter(other => other !== known), entry].sort((first, second) => second.times_added - first.times_added);
};

export function useShoppingHistory(userId: string | null, onHideFailed: () => void) {
  const [history, setHistory] = useState(() => readHistory(userId));
  const changes = useRef<HistoryChange[]>([]);

  const change = useCallback((next: HistoryChange) => {
    changes.current.push(next);
    setHistory(next);
  }, []);

  useEffect(() => {
    let active = true;
    api.shoppingList.getHistory()
      .then(loaded => {
        if (active) setHistory(changes.current.reduce((current, next) => next(current), loaded));
      })
      .catch(err => console.error('Error loading shopping history:', err));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => writeHistory(userId, history), [userId, history]);

  const remember = useCallback((names: string[]) => names.forEach(name => change(withTimesAdded(name, count => count + 1))), [change]);

  const stopSuggesting = async (name: string) => {
    const key = normalizeProductName(name);
    const previous = history.find(entry => normalizeProductName(entry.name) === key);
    change(withTimesAdded(name, () => 0));
    try {
      await api.shoppingList.stopSuggesting(name);
    } catch (err) {
      console.error('Error hiding shopping suggestion:', err);
      change(current => [...(previous ? [previous] : []), ...current.filter(entry => normalizeProductName(entry.name) !== key)]);
      onHideFailed();
    }
  };

  return { history, remember, stopSuggesting };
}
