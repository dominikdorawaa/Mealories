import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextField } from './TextField';

afterEach(cleanup);

describe('TextField', () => {
  it('is a search field so Chrome on Android does not offer passwords, cards and addresses', () => {
    render(<TextField aria-label="name" />);
    const field = screen.getByLabelText('name');

    expect(field.getAttribute('type')).toBe('search');
    expect(field.getAttribute('autocomplete')).toBe('off');
  });

  it('shows a done key unless the field asks for another one', () => {
    render(<><TextField aria-label="name" /><TextField aria-label="query" enterKeyHint="search" /></>);

    expect(screen.getByLabelText('name').getAttribute('enterkeyhint')).toBe('done');
    expect(screen.getByLabelText('query').getAttribute('enterkeyhint')).toBe('search');
  });

  it('keeps the typed text on Escape and still passes every key on', () => {
    const onKeyDown = vi.fn();
    render(<TextField aria-label="name" onKeyDown={onKeyDown} />);
    const field = screen.getByLabelText('name');
    const escape = createEvent.keyDown(field, { key: 'Escape' });
    const enter = createEvent.keyDown(field, { key: 'Enter' });

    fireEvent(field, escape);
    fireEvent(field, enter);

    expect(escape.defaultPrevented).toBe(true);
    expect(enter.defaultPrevented).toBe(false);
    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });
});
