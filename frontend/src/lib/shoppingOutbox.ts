import { ApiError, api } from './apiClient';
import type { ApiShoppingItem } from './apiTypes';
import { normalizeProductName } from './shoppingCategories';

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
}

interface PendingAdd {
  id: string;
  name: string;
}

export interface PendingShopping {
  adds: PendingAdd[];
  checks: Record<string, boolean>;
}

export interface ShoppingOutboxState {
  pending: PendingShopping;
  stalled: boolean;
}

export interface ShoppingOutboxEvents {
  onListChange: (update: (items: ShoppingItem[]) => ShoppingItem[]) => void;
  onSaved: () => void;
}

export const NOTHING_PENDING: PendingShopping = { adds: [], checks: {} };
export const FIRST_RETRY_MS = 5000;
const LAST_RETRY_MS = 60000;
const MAX_NAMES_PER_REQUEST = 128;
const UNSAVED_ID_PREFIX = 'unsaved-';
const RETRYABLE_STATUSES = new Set([401, 408, 429]);

const storageKey = (userId: string) => `mp_shopping_outbox_${userId}`;

export const isUnsavedId = (id: string) => id.startsWith(UNSAVED_ID_PREFIX);

function readPending(userId: string | null): PendingShopping {
  if (!userId) return NOTHING_PENDING;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null');
    return Array.isArray(stored?.adds) && stored.checks ? { adds: stored.adds, checks: stored.checks } : NOTHING_PENDING;
  } catch {
    return NOTHING_PENDING;
  }
}

function writePending(userId: string | null, pending: PendingShopping) {
  if (!userId) return;
  try {
    if (pending.adds.length === 0 && Object.keys(pending.checks).length === 0) localStorage.removeItem(storageKey(userId));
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

export function withPendingShopping(items: ShoppingItem[], { adds, checks }: PendingShopping): ShownShoppingItem[] {
  const added = adds.reduce<ShownShoppingItem[]>((current, { id, name }) => {
    const known = findShoppingItem(current, name);
    return withItem(current, known
      ? { ...known, is_checked: false, unsaved: true }
      : { id, ingredient_name: name, quantity: null, unit: null, is_checked: false, unsaved: true });
  }, items);
  return added.map(item => (item.id in checks ? { ...item, is_checked: checks[item.id], unsaved: true } : item));
}

const canRetry = (error: unknown) =>
  !(error instanceof ApiError) || error.status >= 500 || RETRYABLE_STATUSES.has(error.status);

export function createShoppingOutbox(userId: string | null) {
  let state: ShoppingOutboxState = { pending: readPending(userId), stalled: false };
  let sending = false;
  let events: ShoppingOutboxEvents | null = null;
  let retryTimer: number | undefined;
  let retryDelay = FIRST_RETRY_MS;
  let lastAdd = 0;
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

  const dropAdds = (adds: PendingAdd[]) => {
    const ids = new Set(adds.map(add => add.id));
    return {
      adds: state.pending.adds.filter(add => !ids.has(add.id)),
      checks: withoutKeys(state.pending.checks, ids),
    };
  };

  const sendAdds = async (batch: PendingAdd[]) => {
    let saved: ApiShoppingItem[];
    try {
      saved = await api.shoppingList.addNames(batch.map(add => add.name));
    } catch (error) {
      if (canRetry(error)) throw error;
      console.error('Error adding shopping items:', error);
      update({ pending: dropAdds(batch) });
      reject();
      return;
    }
    const wanted = new Set(state.pending.adds.map(add => add.id));
    const checks: Record<string, boolean> = {};
    batch.forEach((add, index) => {
      savedIds.set(add.id, saved[index].id);
      if (add.id in state.pending.checks) checks[saved[index].id] = state.pending.checks[add.id];
    });
    const kept = saved.filter((_item, index) => wanted.has(batch[index].id));
    const removed = saved.filter(item => !kept.some(other => other.id === item.id));
    const rest = dropAdds(batch);
    events?.onListChange(items => kept.reduce<ShoppingItem[]>(withItem, items));
    update({ pending: { adds: rest.adds, checks: { ...rest.checks, ...checks } } });
    if (removed.length > 0) await api.shoppingList.removeItems([...new Set(removed.map(item => item.id))]);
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
      update({ pending: { ...state.pending, checks: withoutKeys(state.pending.checks, new Set([id])) } });
    }
  };

  const sendNext = async (): Promise<boolean> => {
    const { adds, checks } = state.pending;
    const [check] = Object.entries(checks);
    if (adds.length > 0) await sendAdds(adds.slice(0, MAX_NAMES_PER_REQUEST));
    else if (check) await sendCheck(...check);
    else return false;
    return true;
  };

  const send = async () => {
    if (sending || !events) return;
    window.clearTimeout(retryTimer);
    sending = true;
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
      if (state.pending.adds.length > 0 || Object.keys(state.pending.checks).length > 0) void send();
    },
    stop() {
      events = null;
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', sendWhenVisible);
    },
    add(names: string[], shown: ShoppingItem[]) {
      const reused = new Set(names.map(name => findShoppingItem(shown, name)?.id).filter(id => id !== undefined));
      const adds = names.map(name => ({ id: `${UNSAVED_ID_PREFIX}${Date.now()}-${++lastAdd}`, name }));
      update({ pending: { adds: [...state.pending.adds, ...adds], checks: withoutKeys(state.pending.checks, reused) } });
      void send();
    },
    check(id: string, checked: boolean) {
      update({ pending: { ...state.pending, checks: { ...state.pending.checks, [resolveId(id)]: checked } } });
      void send();
    },
    discard(items: ShoppingItem[]): PendingShopping {
      const previous = state.pending;
      const ids = new Set(items.map(item => resolveId(item.id)));
      const names = new Set(items.map(item => normalizeProductName(item.ingredient_name)));
      update({
        pending: {
          adds: state.pending.adds.filter(add => !names.has(normalizeProductName(add.name))),
          checks: withoutKeys(state.pending.checks, ids),
        },
      });
      return {
        adds: previous.adds.filter(add => !state.pending.adds.includes(add)),
        checks: withoutKeys(previous.checks, new Set(Object.keys(state.pending.checks))),
      };
    },
    clear(): PendingShopping {
      const previous = state.pending;
      update({ pending: NOTHING_PENDING });
      return previous;
    },
    restore({ adds, checks }: PendingShopping) {
      update({ pending: { adds: [...adds, ...state.pending.adds], checks: { ...checks, ...state.pending.checks } } });
      void send();
    },
    resolveId,
  };
}

export type ShoppingOutbox = ReturnType<typeof createShoppingOutbox>;
