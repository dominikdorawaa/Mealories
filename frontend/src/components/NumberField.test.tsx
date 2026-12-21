import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../i18n';
import { NumberField } from './NumberField';

afterEach(() => {
  cleanup();
  setLanguage('pl');
});

function StoredAmount({ initial = 1, decimals, onStored }: { initial?: number | ''; decimals?: number; onStored?: (value: number | '') => void }) {
  const [value, setValue] = useState<number | ''>(initial);
  return (
    <>
      <NumberField
        aria-label="amount"
        max={100}
        decimals={decimals}
        value={value}
        onValueChange={next => {
          const stored = next === '' ? '' : Number(next);
          setValue(stored);
          onStored?.(stored);
        }}
      />
      <button onClick={() => setValue(7.5)}>replace</button>
    </>
  );
}

const field = () => screen.getByLabelText('amount') as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });

describe('NumberField', () => {
  it.each([',', '.'])('keeps a decimal typed with "%s" while the stored value is a number', separator => {
    const onStored = vi.fn();
    render(<StoredAmount onStored={onStored} />);

    for (const typed of ['1', `1${separator}`, `1${separator}0`, `1${separator}05`]) {
      type(typed);
      expect(field().value).toBe(typed);
    }
    expect(onStored).toHaveBeenLastCalledWith(1.05);
  });

  it('starts a fraction with the separator', () => {
    const onStored = vi.fn();
    render(<StoredAmount initial="" onStored={onStored} />);

    type(',');
    expect(field().value).toBe(',');
    type(',5');
    expect(field().value).toBe(',5');
    expect(onStored).toHaveBeenLastCalledWith(0.5);
  });

  it('can be cleared and ignores text, signs, extra decimals and values above the limit', () => {
    const onStored = vi.fn();
    render(<StoredAmount initial={5} onStored={onStored} />);

    for (const rejected of ['abc', '-1', '1e1', '1,234', '101', '1,2,3']) {
      type(rejected);
      expect(field().value).toBe('5');
    }
    expect(onStored).not.toHaveBeenCalled();
    type('');
    expect(field().value).toBe('');
    expect(onStored).toHaveBeenLastCalledWith('');
  });

  it('accepts only whole numbers when it has no decimals', () => {
    render(<StoredAmount decimals={0} />);

    type('1,5');
    expect(field().value).toBe('1');
    expect(field().inputMode).toBe('numeric');
  });

  it('opens the decimal keyboard without the number type that brings the autofill bar back', () => {
    render(<StoredAmount />);

    expect(field().inputMode).toBe('decimal');
    expect(field().type).toBe('search');
  });

  it('shows a value changed from outside and tidies an unfinished one after leaving the field', () => {
    render(<StoredAmount />);

    type('2,');
    fireEvent.blur(field());
    expect(field().value).toBe('2');
    type('3,0');
    fireEvent.click(screen.getByText('replace'));
    expect(field().value).toBe('7,5');
  });

  it('uses a decimal point in English', () => {
    setLanguage('en');
    render(<StoredAmount initial={1.5} />);

    expect(field().value).toBe('1.5');
  });

  it('selects the value and tells the parent when focused', () => {
    const onFocus = vi.fn();
    render(<NumberField aria-label="amount" max={10} value={2} onFocus={onFocus} onValueChange={vi.fn()} />);
    const select = vi.spyOn(field(), 'select');

    field().focus();
    expect(select).toHaveBeenCalled();
    expect(onFocus).toHaveBeenCalledTimes(1);
  });
});
