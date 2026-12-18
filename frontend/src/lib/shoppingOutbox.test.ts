import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './apiClient';
import { FIRST_RETRY_MS, SLOW_SAVE_MS, createShoppingOutbox, withPendingShopping, type ShoppingItem, type ShoppingOutbox } from './shoppingOutbox';

const item = (id: string, name: string, checked = false): ShoppingItem =>
  ({ id, ingredient_name: name, quantity: null, unit: null, is_checked: checked });

let list: ShoppingItem[];
let outbox: ShoppingOutbox;
const onSaved = vi.fn();
const onRejected = vi.fn();
const addNewItems = vi.spyOn(api.shoppingList, 'addNewItems');
const toggleItem = vi.spyOn(api.shoppingList, 'toggleItem');
const removeItems = vi.spyOn(api.shoppingList, 'removeItems');

const shown = () => withPendingShopping(list, outbox.getState().pending);
const summary = () => shown().map(({ ingredient_name, is_checked }) => `${ingredient_name}${is_checked ? ' x' : ''}`);
const sentNames = () => addNewItems.mock.calls.map(([items]) => items.map(({ name }) => name));
const idOf = (name: string) => shown().find(entry => entry.ingredient_name === name)!.id;
const settle = () => vi.advanceTimersByTimeAsync(0);

function startOutbox(userId: string | null = 'u1') {
  const created = createShoppingOutbox(userId);
  created.onRejected(onRejected);
  created.start({ onListChange: update => { list = update(list); }, onSaved });
  return created;
}

function holdNextAdd() {
  let finish!: (items: ShoppingItem[]) => void;
  addNewItems.mockImplementationOnce(() => new Promise(resolve => { finish = items => resolve(items as never); }));
  return (items: ShoppingItem[]) => finish(items);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  list = [item('s1', 'Bread'), item('s2', 'Rice', true)];
  onSaved.mockReset();
  onRejected.mockReset();
  addNewItems.mockReset().mockImplementation(async items => items.map(({ id, name }) => item(id, name)) as never);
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

    expect(sentNames()).toEqual([['Milk', 'Apples']]);
    expect(idOf('Milk')).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(summary()).toEqual(['Apples', 'Bread', 'Milk', 'Rice x']);
    expect(shown().some(entry => entry.unsaved)).toBe(false);
    expect(onSaved).toHaveBeenCalledOnce();
    expect(localStorage.length).toBe(0);
  });

  it('shows a bought item as needed again when its name is added, even if it was just checked off', async () => {
    toggleItem.mockRejectedValueOnce(new TypeError('offline'));
    outbox.check('s1', true);
    await settle();
    addNewItems.mockResolvedValueOnce([item('s1', 'Bread'), item('s2', 'Rice')] as never);

    outbox.add(['bread', 'RICE'], shown());
    expect(summary()).toEqual(['Bread', 'Rice']);
    await settle();

    expect(summary()).toEqual(['Bread', 'Rice']);
    expect(toggleItem).toHaveBeenCalledOnce();
  });

  it('keeps changes without a connection and sends them again by itself', async () => {
    addNewItems.mockRejectedValueOnce(new TypeError('offline')).mockRejectedValueOnce(new ApiError('Unavailable', 503));
    outbox.add(['Milk'], shown());
    await settle();

    expect(outbox.getState().stalled).toBe(true);
    expect(summary()).toContain('Milk');
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);
    expect(addNewItems).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);
    expect(addNewItems).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS);

    expect(addNewItems).toHaveBeenCalledTimes(3);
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
    addNewItems.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    await settle();
    outbox.stop();

    const other = startOutbox('u2');
    expect(other.getState().pending.adds).toEqual([]);
    other.stop();
    outbox = startOutbox('u1');
    expect(summary()).toContain('Milk');
    await settle();

    expect(addNewItems).toHaveBeenCalledTimes(2);
    expect(addNewItems.mock.calls[1]).toEqual(addNewItems.mock.calls[0]);
    expect(list.map(entry => entry.ingredient_name)).toContain('Milk');
  });

  it.each(['not json', '{"adds":5}'])('starts empty when stored changes are damaged: %s', stored => {
    outbox.stop();
    localStorage.setItem('mp_shopping_outbox_u1', stored);
    outbox = startOutbox();

    expect(outbox.getState().pending).toEqual({ adds: [], checks: {}, removals: [] });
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
    const unsavedId = idOf('Milk');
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
    const [milk, tea] = [idOf('Milk'), idOf('Tea')];
    outbox.discard(shown().filter(entry => entry.id === milk));
    expect(summary()).toEqual(['Bread', 'Rice x', 'Tea']);

    finishAdd([item(milk, 'Milk'), item(tea, 'Tea')]);
    await settle();

    expect(removeItems).toHaveBeenCalledExactlyOnceWith([milk]);
    expect(summary()).toEqual(['Bread', 'Rice x', 'Tea']);
  });

  it('never removes another item with the same name when one is discarded', async () => {
    list = [item('open', 'Milk'), item('bought', 'Milk', true)];
    const finishAdd = holdNextAdd();
    outbox.add(['milk'], shown());

    outbox.discard(shown().filter(entry => entry.id === 'bought'));
    finishAdd([item('open', 'Milk')]);
    await settle();

    expect(removeItems).not.toHaveBeenCalled();
    expect(list.map(entry => entry.id)).toContain('open');
  });

  it('keeps trying to remove an item whose adding may have reached the server', async () => {
    addNewItems.mockRejectedValueOnce(new TypeError('response lost'));
    removeItems.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    const milk = idOf('Milk');
    await settle();
    list = [...list, item(milk, 'Milk')];

    outbox.discard(shown().filter(entry => entry.id === milk));
    await settle();
    expect(summary()).toEqual(['Bread', 'Rice x']);
    await vi.advanceTimersByTimeAsync(FIRST_RETRY_MS * 2);

    expect(removeItems).toHaveBeenCalledTimes(2);
    expect(summary()).toEqual(['Bread', 'Rice x']);
    expect(localStorage.length).toBe(0);
  });

  it('brings discarded items back with their checks and does not remove them', async () => {
    addNewItems.mockRejectedValue(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    outbox.check(idOf('Milk'), true);
    removeItems.mockRejectedValue(new TypeError('offline'));
    const discarded = outbox.discard(shown().filter(entry => entry.ingredient_name === 'Milk'));
    await settle();

    outbox.restore(discarded);

    expect(summary()).toContain('Milk x');
    expect(outbox.getState().pending.removals).toEqual([]);
  });

  it('renames an unsaved item and keeps it checked', async () => {
    addNewItems.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Mlik'], shown());
    const typo = idOf('Mlik');
    outbox.check(typo, true);
    await settle();

    outbox.rename(typo, 'Milk');
    expect(summary()).toEqual(['Bread', 'Milk x', 'Rice x']);
    await settle();

    expect(removeItems).toHaveBeenCalledWith([typo]);
    expect(sentNames()).toEqual([['Mlik'], ['Milk']]);
    expect(toggleItem).toHaveBeenCalledWith(idOf('Milk'), true);
    expect(summary()).toEqual(['Bread', 'Milk x', 'Rice x']);
  });

  it('adds a name typed twice only once', async () => {
    outbox.add(['milk', 'Milk'], shown());
    await settle();

    expect(sentNames()).toEqual([['Milk']]);
  });

  it('marks changes as waiting when the connection hangs', async () => {
    const finishAdd = holdNextAdd();
    outbox.add(['Milk'], shown());
    const milk = idOf('Milk');
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS);
    expect(outbox.getState().stalled).toBe(true);

    finishAdd([item(milk, 'Milk')]);
    await settle();
    expect(outbox.getState().stalled).toBe(false);
  });

  it('keeps names until the server knows how to add them', async () => {
    addNewItems.mockRejectedValueOnce(new ApiError('Not allowed', 405));
    outbox.add(['Milk'], shown());
    await settle();

    expect(summary()).toContain('Milk');
    expect(onRejected).not.toHaveBeenCalled();
  });

  it('forgets everything that waits when the list is cleared', async () => {
    addNewItems.mockRejectedValueOnce(new TypeError('offline'));
    outbox.add(['Milk'], shown());
    outbox.check('s1', true);
    const milk = idOf('Milk');
    await settle();

    outbox.clear();
    expect(summary()).toEqual(['Bread', 'Rice x']);
    await settle();

    expect(removeItems).toHaveBeenCalledWith([milk]);
    expect(sentNames()).toEqual([['Milk']]);
    expect(localStorage.length).toBe(0);
  });

  it('reports changes the server refuses and drops checks of items removed elsewhere quietly', async () => {
    addNewItems.mockRejectedValueOnce(new ApiError('Invalid', 400));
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
