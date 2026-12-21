import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { COMMA_USED_STORAGE_KEY, ShoppingAddBar } from './ShoppingAddBar';
import { setLanguage, t } from '../i18n';

const onAdd = vi.fn();
const onStopSuggesting = vi.fn();

const field = () => screen.getByRole('searchbox', { name: t('shopping.addField') }) as HTMLInputElement;
const submitButton = () => screen.getByRole('button', { name: t('shopping.addToList') }) as HTMLButtonElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });

function renderBar() {
  return render(
    <ShoppingAddBar history={[{ name: 'Milk', times_added: 3 }]} products={['Muesli']} listed={[]} onAdd={onAdd} onStopSuggesting={onStopSuggesting} />
  );
}

beforeEach(() => {
  setLanguage('en');
  onAdd.mockReset();
  onStopSuggesting.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  setLanguage('pl');
  vi.useRealTimers();
});

describe('ShoppingAddBar', () => {
  it('does not add an empty name', () => {
    renderBar();

    expect(submitButton().disabled).toBe(true);
    type(' , ');
    fireEvent.submit(field());

    expect(onAdd).not.toHaveBeenCalled();
  });

  it('shows how many things will be added', () => {
    renderBar();

    type('milk');
    expect(submitButton().textContent).toBe('add');
    type('milk, bread, eggs');
    expect(submitButton().textContent).toBe('add3');
  });

  it('explains the comma while adding until it was used once', () => {
    const { unmount } = renderBar();
    expect(screen.queryByText(t('shopping.commaHint'))).toBeNull();

    act(() => field().focus());
    expect(screen.getByText(t('shopping.commaHint'))).toBeTruthy();
    type('milk');
    fireEvent.submit(field());
    expect(screen.getByText(t('shopping.commaHint'))).toBeTruthy();
    type('eggs, bread');
    fireEvent.submit(field());
    expect(screen.queryByText(t('shopping.commaHint'))).toBeNull();

    unmount();
    renderBar();
    act(() => field().focus());
    expect(screen.queryByText(t('shopping.commaHint'))).toBeNull();
  });

  it('still works when device storage is blocked', () => {
    const getItem = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === COMMA_USED_STORAGE_KEY) throw new Error('blocked');
      return getItem.call(this, key);
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    renderBar();

    type('eggs, bread');
    fireEvent.submit(field());

    expect(onAdd).toHaveBeenCalledWith(['eggs', 'bread']);
  });

  it('adds the tapped suggestion together with the names typed before it and stays ready for more', () => {
    renderBar();
    act(() => field().focus());
    type('apples, mi');

    fireEvent.click(screen.getByRole('button', { name: 'Milk' }));

    expect(onAdd).toHaveBeenCalledWith(['apples', 'Milk']);
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
  });

  it('keeps suggestions open inside the bar and hides them after leaving it', () => {
    renderBar();
    act(() => field().focus());
    act(() => screen.getByRole('button', { name: 'Milk' }).focus());
    expect(screen.getByRole('button', { name: 'Milk' })).toBeTruthy();

    act(() => (document.activeElement as HTMLElement).blur());
    expect(screen.queryByRole('button', { name: 'Milk' })).toBeNull();
  });

  it('hides suggestions after adding typed names until the next letter or tap', () => {
    renderBar();
    act(() => field().focus());
    type('bread');
    fireEvent.submit(field());
    expect(screen.queryByRole('button', { name: 'Milk' })).toBeNull();

    fireEvent.click(field());
    expect(screen.getByRole('button', { name: 'Milk' })).toBeTruthy();
    fireEvent.submit(field());
    type('m');
    expect(screen.getByRole('button', { name: 'Milk' })).toBeTruthy();
  });

  it('offers to stop suggesting a held name', () => {
    vi.useFakeTimers();
    renderBar();
    act(() => field().focus());
    type('m');

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Milk' }));
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Milk' }));
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText(t('shopping.stopSuggesting'))).toBeNull();
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Muesli' }));
    expect(screen.getByRole('button', { name: t('shopping.stopSuggestingName', { name: 'Muesli' }) })).toBeTruthy();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Milk' }));
    act(() => vi.advanceTimersByTime(500));
    fireEvent.click(screen.getByRole('button', { name: t('shopping.stopSuggestingName', { name: 'Milk' }) }));

    expect(onStopSuggesting).toHaveBeenCalledWith('Milk');
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('makes room for the bottom bar when the keyboard is closed but the field keeps focus', () => {
    const viewport = Object.assign(new EventTarget(), { width: 360, height: 780, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    const resizeTo = (height: number) => act(() => {
      viewport.height = height;
      viewport.dispatchEvent(new Event('resize'));
    });
    const { container } = renderBar();
    const bar = container.querySelector('[data-add-bar]');

    act(() => field().focus());
    resizeTo(480);
    expect(bar?.className).toContain('pb-[calc(0.5rem+');
    resizeTo(780);

    expect(document.activeElement).toBe(field());
    expect(bar?.className).toContain('pb-[calc(4.75rem+');
  });
});
