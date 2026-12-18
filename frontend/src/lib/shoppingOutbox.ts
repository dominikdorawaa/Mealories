import { ApiError, api } from './apiClient';
import type { ApiShoppingItem } from './apiTypes';
import { normalizeProductName } from './shoppingCategories';
import type { NewShoppingItem } from './shoppingNames';

export interface ShoppingItem {
  id: string;
  ingredient_name: string;
  original_name?: string | null;
  quantity: number | null;
  unit: string | null;
  is_checked?: boolean;
}

export interface ShownShoppingItem extends ShoppingItem {
  unsaved?: boolean;
  addIds?: string[];
}

export interface PendingShopping {
  adds: NewShoppingItem[];
  checks: Record<string, boolean>;
  removals: string[];
}

export interface ShoppingOutboxState {
  pending: PendingShopping;
  stalled: boolean;
}

export interface ShoppingOutboxEvents {
  onListChange: (update: (items: ShoppingItem[]) => ShoppingItem[]) => void;
  onSaved: () => void;
}

export const NOTHING_PENDING: PendingShopping = { adds: [], checks: {}, removals: [] };
export const FIRST_RETRY_MS = 5000;
export const SLOW_SAVE_MS = 5000;
const LAST_RETRY_MS = 60000;
const MAX_NAMES_PER_REQUEST = 128;
const RETRYABLE_STATUSES = new Set([401, 408, 429]);
const BAD_REQUEST = 400;

const storageKey = (userId: string) => `mp_shopping_outbox_${userId}`;

function newItemId(): string {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const isEmpty = ({ adds, checks, removals }: PendingShopping) =>
  adds.length === 0 && removals.length === 0 && Object.keys(checks).length === 0;

export function pendingOf({ adds, checks }: PendingShopping, ids: Set<string>): PendingShopping {
  return {
    adds: adds.filter(add => ids.has(add.id)),
    checks: Object.fromEntries(Object.entries(checks).filter(([id]) => ids.has(id))),
    removals: [],
  };
}

function readPending(userId: string | null): PendingShopping {
  if (!userId) return NOTHING_PENDING;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null');
    return Array.isArray(stored?.adds) && stored.checks ? { ...NOTHING_PENDING, ...stored } : NOTHING_PENDING;
  } catch {
    return NOTHING_PENDING;
  }
}

function writePending(userId: string | null, pending: PendingShopping) {
  if (!userId) return;
  try {
    if (isEmpty(pending)) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), JSON.stringify(pending));
  } catch {
    return;
  }
}

function withoutKeys(checks: Record<string, boolean>, ids: Set<string>): Record<string, boolean> {
  return Object.fromEntries(Object.entries(checks).filter(([id]) => !ids.has(id)));
}

export function findShoppingItem<T extends ShoppingItem>(items: T[], name: string): T | undefined {
  const key = normalizeProductName(name);
  const sameName = items.filter(item => normalizeProductName(item.ingredient_name) === key);
  return sameName.find(item => !item.is_checked) ?? sameName[0];
}

function withItem<T extends ShoppingItem>(items: T[], item: T): T[] {
  if (items.some(other => other.id === item.id)) return items.map(other => (other.id === item.id ? item : other));
  const next = items.findIndex(other => other.ingredient_name.localeCompare(item.ingredient_name, 'pl') > 0);
  return next < 0 ? [...items, item] : [...items.slice(0, next), item, ...items.slice(next)];
}

export function withPendingShopping(items: ShoppingItem[], { adds, checks, removals }: PendingShopping): ShownShoppingItem[] {
  const kept = removals.length > 0 ? items.filter(item => !removals.includes(item.id)) : items;
  const added = adds.reduce<ShownShoppingItem[]>((current, { id, name }) => {
    const known = findShoppingItem(current, name);
    return withItem(current, known
      ? { ...known, is_checked: false, unsaved: true, addIds: [...(known.addIds ?? []), id] }
      : { id, ingredient_name: name, quantity: null, unit: null, is_checked: false, unsaved: true, addIds: [id] });
  }, kept);
  return added.map(item => (item.id in checks ? { ...item, is_checked: checks[item.id], unsaved: true } : item));
}

const canRetry = (error: unknown) =>
  !(error instanceof ApiError) || error.status >= 500 || RETRYABLE_STATUSES.has(error.status);

const isRefused = (error: unknown) => error instanceof ApiError && error.status === BAD_REQUEST;

export function createShoppingOutbox(userId: string | null) {
  let state: ShoppingOutboxState = { pending: readPending(userId), stalled: false };
  let sending = false;
  let events: ShoppingOutboxEvents | null = null;
  let retryTimer: number | undefined;
  let retryDelay = FIRST_RETRY_MS;
  const savedIds = new Map<string, string>();
  const listeners = new Set<() => void>();
  const rejectionListeners = new Set<() => void>();

  const resolveId = (id: string) => savedIds.get(id) ?? id;

  const update = (next: Partial<ShoppingOutboxState>) => {
    state = { ...state, ...next };
    if (next.pending) writePending(userId, next.pending);
    listeners.forEach(listener => listener());
  };

  const reject = () => rejectionListeners.forEach(listener => listener());

  const change = (next: Partial<PendingShopping>) => update({ pending: { ...state.pending, ...next } });

  const dropAdds = (ids: Set<string>) => ({
    adds: state.pending.adds.filter(add => !ids.has(add.id)),
    checks: withoutKeys(state.pending.checks, ids),
  });

  const sendAdds = async (batch: NewShoppingItem[]) => {
    const ids = new Set(batch.map(add => add.id));
    let saved: ApiShoppingItem[];
    try {
      saved = await api.shoppingList.addNewItems(batch);
    } catch (error) {
      if (!isRefused(error)) throw error;
      console.error('Error adding shopping items:', error);
      change(dropAdds(ids));
      reject();
      return;
    }
    const wanted = new Set(state.pending.adds.map(add => add.id));
    const checks: Record<string, boolean> = {};
    batch.forEach(({ id }, index) => {
      if (saved[index].id !== id) savedIds.set(id, saved[index].id);
      if (id in state.pending.checks) checks[saved[index].id] = state.pending.checks[id];
    });
    const kept = saved.filter((_item, index) => wanted.has(batch[index].id));
    const rest = dropAdds(ids);
    events?.onListChange(items => kept.reduce<ShoppingItem[]>(withItem, items));
    change({ adds: rest.adds, checks: { ...checks, ...rest.checks } });
  };

  const sendRemovals = async (ids: string[]) => {
    await api.shoppingList.removeItems(ids);
    events?.onListChange(items => items.filter(item => !ids.includes(item.id)));
    change({ removals: state.pending.removals.filter(id => !ids.includes(id)) });
  };

  const sendCheck = async (id: string, checked: boolean) => {
    try {
      await api.shoppingList.toggleItem(id, checked);
      events?.onListChange(items => items.map(item => (item.id === id ? { ...item, is_checked: checked } : item)));
    } catch (error) {
      if (canRetry(error)) throw error;
      console.error('Error toggling item:', error);
      if (!(error instanceof ApiError && error.status === 404)) reject();
    }
    if (state.pending.checks[id] === checked) {
      change({ checks: withoutKeys(state.pending.checks, new Set([id])) });
    }
  };

  const sendNext = async (): Promise<boolean> => {
    const { adds, checks, removals } = state.pending;
    const [check] = Object.entries(checks);
    if (removals.length > 0) await sendRemovals(removals);
    else if (adds.length > 0) await sendAdds(adds.slice(0, MAX_NAMES_PER_REQUEST));
    else if (check) await sendCheck(...check);
    else return false;
    return true;
  };

  const send = async () => {
    if (sending || !events) return;
    window.clearTimeout(retryTimer);
    sending = true;
    const slowTimer = window.setTimeout(() => update({ stalled: true }), SLOW_SAVE_MS);
    try {
      let sentAny = false;
      while (events && await sendNext()) sentAny = true;
      retryDelay = FIRST_RETRY_MS;
      if (state.stalled) update({ stalled: false });
      if (sentAny) events?.onSaved();
    } catch (error) {
      console.error('Shopping list changes wait for a connection:', error);
      update({ stalled: true });
      if (events) retryTimer = window.setTimeout(send, retryDelay);
      retryDelay = Math.min(retryDelay * 2, LAST_RETRY_MS);
    } finally {
      window.clearTimeout(slowTimer);
      sending = false;
    }
  };

  const sendWhenVisible = () => {
    if (document.visibilityState === 'visible') void send();
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onRejected(listener: () => void) {
      rejectionListeners.add(listener);
      return () => {
        rejectionListeners.delete(listener);
      };
    },
    start(nextEvents: ShoppingOutboxEvents) {
      events = nextEvents;
      window.addEventListener('online', send);
      document.addEventListener('visibilitychange', sendWhenVisible);
      if (!isEmpty(state.pending)) void send();
    },
    stop() {
      events = null;
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', sendWhenVisible);
    },
    add(names: string[], shown: ShoppingItem[]) {
      const unique = [...new Map(names.map(name => [normalizeProductName(name), name])).values()];
      const reused = new Set(unique.map(name => findShoppingItem(shown, name)?.id).filter(id => id !== undefined));
      change({
        adds: [...state.pending.adds, ...unique.map(name => ({ id: newItemId(), name }))],
        checks: withoutKeys(state.pending.checks, reused),
      });
      void send();
    },
    check(id: string, checked: boolean) {
      change({ checks: { ...state.pending.checks, [resolveId(id)]: checked } });
      void send();
    },
    isUnsaved: (id: string) => state.pending.adds.some(add => add.id === id),
    rename(id: string, name: string) {
      const renamed = { id: newItemId(), name };
      const { adds, checks, removals } = state.pending;
      change({
        adds: adds.map(add => (add.id === id ? renamed : add)),
        checks: id in checks ? { ...withoutKeys(checks, new Set([id])), [renamed.id]: checks[id] } : checks,
        removals: [...removals, id],
      });
      void send();
    },
    discard(items: ShownShoppingItem[]): PendingShopping {
      const ids = new Set(items.flatMap(item => [item.id, ...(item.addIds ?? [])]));
      const discarded = pendingOf(state.pending, ids);
      const created = items.map(item => item.id).filter(id => discarded.adds.some(add => add.id === id));
      change({ ...dropAdds(ids), removals: [...state.pending.removals, ...created] });
      void send();
      return discarded;
    },
    clear(): PendingShopping {
      const { adds, checks, removals } = state.pending;
      change({ adds: [], checks: {}, removals: [...removals, ...adds.map(add => add.id)] });
      void send();
      return { adds, checks, removals: [] };
    },
    restore({ adds, checks }: PendingShopping) {
      const ids = new Set(adds.map(add => add.id));
      change({
        adds: [...adds, ...state.pending.adds],
        checks: { ...checks, ...state.pending.checks },
        removals: state.pending.removals.filter(id => !ids.has(id)),
      });
      void send();
    },
    resolveId,
  };
}

export type ShoppingOutbox = ReturnType<typeof createShoppingOutbox>;
