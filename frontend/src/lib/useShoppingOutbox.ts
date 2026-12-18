import { createContext, useContext } from 'react';
import { NOTHING_PENDING, type PendingShopping, type ShoppingItem, type ShoppingOutboxState } from './shoppingOutbox';

export interface ShoppingOutboxActions extends ShoppingOutboxState {
  add: (names: string[], shown: ShoppingItem[]) => void;
  check: (id: string, checked: boolean) => void;
  discard: (items: ShoppingItem[]) => PendingShopping;
  clear: () => PendingShopping;
  restore: (pending: PendingShopping) => void;
  resolveId: (id: string) => string;
  onRejected: (listener: () => void) => () => void;
}

export const ShoppingOutboxContext = createContext<ShoppingOutboxActions>({
  pending: NOTHING_PENDING,
  stalled: false,
  add: () => {},
  check: () => {},
  discard: () => NOTHING_PENDING,
  clear: () => NOTHING_PENDING,
  restore: () => {},
  resolveId: id => id,
  onRejected: () => () => {},
});

export const useShoppingOutbox = () => useContext(ShoppingOutboxContext);
