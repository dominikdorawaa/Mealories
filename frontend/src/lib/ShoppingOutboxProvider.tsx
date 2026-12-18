import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';
import { useAppData } from './AppDataContext';
import { createShoppingOutbox, type ShoppingOutboxEvents } from './shoppingOutbox';
import { ShoppingOutboxContext } from './useShoppingOutbox';

export function ShoppingOutboxProvider({ children }: { children: ReactNode }) {
  const { user, setShoppingList, refreshShoppingList } = useAppData();
  const userId = user?.userId ?? null;
  const outbox = useMemo(() => createShoppingOutbox(userId), [userId]);
  const [shown, setShown] = useState(() => ({ outbox, state: outbox.getState() }));
  const { pending, stalled } = shown.outbox === outbox ? shown.state : outbox.getState();

  const onListChange = useEffectEvent<ShoppingOutboxEvents['onListChange']>(update => setShoppingList(update));
  const onSaved = useEffectEvent(() => {
    refreshShoppingList().catch(err => console.error('Error refreshing shopping list:', err));
  });

  useEffect(() => {
    const unsubscribe = outbox.subscribe(() => setShown({ outbox, state: outbox.getState() }));
    outbox.start({ onListChange: update => onListChange(update), onSaved: () => onSaved() });
    return () => {
      outbox.stop();
      unsubscribe();
    };
  }, [outbox]);

  const value = useMemo(() => {
    const { add, check, isUnsaved, rename, discard, clear, restore, resolveId, onRejected } = outbox;
    return { pending, stalled, add, check, isUnsaved, rename, discard, clear, restore, resolveId, onRejected };
  }, [pending, stalled, outbox]);

  return <ShoppingOutboxContext.Provider value={value}>{children}</ShoppingOutboxContext.Provider>;
}
