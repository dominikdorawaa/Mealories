import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './apiClient';
import { FIRST_RETRY_MS, createShoppingOutbox, withPendingShopping, type ShoppingItem, type ShoppingOutbox } from './shoppingOutbox';

const item = (id: string, name: string, checked = false): ShoppingItem =>
  ({ id, ingredient_name: name, quantity: null, unit: null, is_checked: checked });

let list: ShoppingItem[];
let outbox: ShoppingOutbox;
const onSaved = vi.fn();
const onRejected = vi.fn();
const addNames = vi.spyOn(api.shoppingList, 'addNames');
const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem');
const removeItems = vi.spyOn(api.shoppingList, 'removeItems');

const shown = () => withPendingShopping(list, outbox.getState().pending);
const summary = () => shown().map(({ ingredient_name, is_checked }) => `${ingredient_name}${is_checked ? ' x' : ''}`);
const settle = () => vi.advanceTimersByTimeAsync(0);

function startOutbox(userId: string | null = 'u1') {
  const created = createShoppingOutbox(userId);
  created.onRejected(onRejected);
  created.start({ onListChange: update => { list = update(list); }, onSaved });
  return created;
}

function holdNextAdd() {
  let finish!: (items: ShoppingItem[]) => void;
  addNames.mockImplementationOnce(() => new Promise(resolve => { finish = items => resolve(items as never); }));
  return (items: ShoppingItem[]) => finish(items);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  list = [item('s1', 'Bread'), item('s2', 'Rice', true)];
  onSaved.mockReset();
  onRejected.mockReset();
  addNames.mockReset().mockImplementation(async names => names.map(name => item(`saved-${name}`, name)) as never);
  toggleItem.mockReset().mockResolvedValue(undefined as never);
  removeItems.mockReset().mockResolvedValue(undefined);
  outbox = startOutbox();
});

afterEach(() => {
  outbox.stop();
  localStorage.clear();
  vi.useRealTimers();
});

describe('shopping outbox', () => {
  it('shows new names right away and saves them once', async () => {
    outbox.add(['Milk', 'Apples'], shown());

    expect(summary()).toEqual(['Apples', 'Bread', 'Milk', 'Rice x']);
    expect(shown().filter(entry => entry.unsaved)).toHaveLength(2);
    await settle();

    expect(addNames).toHaveBeenCalledExactlyOnceWith(['Milk', 'Apples']);
    expect(summary()).toEqual(['Apples', 'Bread', 'Milk', 'Rice x']);
    expect(shown().some(entry => entry.unsaved)).toBe(false);
    expect(onSaved).toHaveBeenCalledOnce();
    expect(localStorage.length).toBe(0);
  });

  it('shows a bought item as needed again when its name is added, even if it was just checked off', async () => {
    toggleItem.mockRejectedValueOnce(new TypeError('offline'));
    outbox.check('s1', true);
    await settle();
    addNames.mockResolvedValueOnce([item('s1', 'Bread'), item('s2', 'Rice')] as never);

    outbox.add(['bread', 'RICE'], shown());
    expect(summary()).toEqual(['Bread', 'Rice']);
    await settle();

    expect(summary()).toEqual(['Bread', 'Rice']);
    expect(toggleItem).toHaveBeenCalledOnce();
  });

  it('keeps changes without a connection and sends them again by itself', async () => {
    addNames.mockRejectedValueOnce(new TypeError('offline')).mockRejectedValueOnce(new ApiError('Unavailable', 503));
    outbox.add(['Milk'], shown());
    await settle();

    expect(outbox.getState().stalled).toBe(true);
    expect(summary()).toContain('Milk');
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);
    expect(addNames).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);
    expect(addNames).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);

    expect(addNames).toHaveBeenCalledTimes(3);
    expect(outbox.getState().stalled).toBe(false);
    expect(onRejected).not.toHaveBeenCalled();
  });

  it.each([
    ['the connection returns', () => window.dispatchEvent(new Event('online'))],
    ['the app is shown again', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('sends waiting changes as soon as %s', async (_when, happen) => {
    toggleItem.mockRejectedValueOnce(new TypeError('offline'));
    outbox.check('s1', true);
    await settle();

    happen();
    await settle();

    expect(toggleItem).toHaveBeenCalledTimes(2);
    expect(summary()).toEqual(['Bread x', 'Rice x']);
  });

  it('sends changes left from the previous visit of the same user', async () => {
    addNames.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    await settle();
    outbox.stop();

    const other = startOutbox('u2');
    expect(other.getState().pending.adds).toEqual([]);
    other.stop();
    outbox = startOutbox('u1');
    expect(summary()).toContain('Milk');
    await settle();

    expect(addNames).toHaveBeenCalledTimes(2);
    expect(list.map(entry => entry.id)).toContain('saved-Milk');
  });

  it.each(['not json', '{"adds":5}'])('starts empty when stored changes are damaged: %s', stored => {
    outbox.stop();
    localStorage.setItem('mp_shopping_outbox_u1', stored);
    outbox = startOutbox();

    expect(outbox.getState().pending).toEqual({ adds: [], checks: {} });
  });

  it('works without device storage and without a user', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    outbox.check('s1', true);
    await settle();
    setItem.mockRestore();
    expect(toggleItem).toHaveBeenCalledWith('s1', true);

    outbox.stop();
    outbox = startOutbox(null);
    outbox.check('s1', false);
    expect(localStorage.length).toBe(0);
  });

  it('checks off an item that is still being added', async () => {
    const finishAdd = holdNextAdd();
    outbox.add(['Milk'], shown());
    const unsavedId = shown().find(entry => entry.ingredient_name === 'Milk')!.id;
    outbox.check(unsavedId, true);
    expect(summary()).toContain('Milk x');

    finishAdd([item('s9', 'Milk')]);
    await settle();

    expect(toggleItem).toHaveBeenCalledExactlyOnceWith('s9', true);
    expect(outbox.resolveId(unsavedId)).toBe('s9');
    expect(summary()).toContain('Milk x');
  });

  it('sends only the last state when an item is tapped again while saving', async () => {
    let finish!: () => void;
    toggleItem.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(undefined as never); }));
    outbox.check('s1', true);
    outbox.check('s1', false);
    finish();
    await settle();

    expect(toggleItem.mock.calls).toEqual([['s1', true], ['s1', false]]);
    expect(summary()).toEqual(['Bread', 'Rice x']);
  });

  it('removes an item on the server when it was discarded while being added', async () => {
    const finishAdd = holdNextAdd();
    outbox.add(['Milk', 'Tea'], shown());
    outbox.discard(shown().filter(entry => entry.ingredient_name === 'Milk'));
    expect(summary()).toEqual(['Bread', 'Rice x', 'Tea']);

    finishAdd([item('s8', 'Milk'), item('s9', 'Tea')]);
    await settle();

    expect(removeItems).toHaveBeenCalledWith(['s8']);
    expect(summary()).toEqual(['Bread', 'Rice x', 'Tea']);
  });

  it('forgets everything that waits when the list is cleared', async () => {
    addNames.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    await settle();

    outbox.clear();

    expect(summary()).toEqual(['Bread', 'Rice x']);
    expect(localStorage.length).toBe(0);
  });

  it('reports changes the server refuses and drops checks of items removed elsewhere quietly', async () => {
    addNames.mockRejectedValueOnce(new ApiError('Invalid', 400));
    outbox.add(['Milk'], shown());
    await settle();
    expect(onRejected).toHaveBeenCalledTimes(1);
    expect(summary()).toEqual(['Bread', 'Rice x']);

    toggleItem.mockRejectedValueOnce(new ApiError('Missing', 404));
    outbox.check('s1', true);
    await settle();
    expect(onRejected).toHaveBeenCalledTimes(1);

    toggleItem.mockRejectedValueOnce(new ApiError('Invalid', 400));
    outbox.check('s1', true);
    await settle();
    expect(onRejected).toHaveBeenCalledTimes(2);
    expect(outbox.getState().pending.checks).toEqual({});
  });
});
