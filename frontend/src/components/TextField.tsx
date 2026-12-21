import type { ComponentProps } from 'react';

export type TextFieldProps = Omit<ComponentProps<'input'>, 'type' | 'autoComplete'>;

export function TextField({ onKeyDown, ...input }: TextFieldProps) {
  return (
    <input
      enterKeyHint="done"
      {...input}
      type="search"
      autoComplete="off"
      onKeyDown={event => {
        onKeyDown?.(event);
        if (event.key === 'Escape') event.preventDefault();
      }}
    />
  );
}
