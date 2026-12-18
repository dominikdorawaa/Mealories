import { createContext, useContext } from 'react';
import { NOTHING_PENDING, type PendingShopping, type ShoppingItem, type ShoppingOutboxState, type ShownShoppingItem } from './shoppingOutbox';

export interface ShoppingOutboxActions extends ShoppingOutboxState {
  add: (names: string[], shown: ShoppingItem[]) => void;
  check: (id: string, checked: boolean) => void;
  isUnsaved: (id: string) => boolean;
  rename: (id: string, name: string) => void;
  discard: (items: ShownShoppingItem[]) => PendingShopping;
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
  isUnsaved: () => false,
  rename: () => {},
  discard: () => NOTHING_PENDING,
  clear: () => NOTHING_PENDING,
  restore: () => {},
  resolveId: id => id,
  onRejected: () => () => {},
});

export const useShoppingOutbox = () => useContext(ShoppingOutboxContext);
