import { useState } from 'react';
import { getLanguage } from '../i18n';
import { AMOUNT_DECIMALS, acceptsLimitedNumber } from '../lib/inputLimits';
import { selectOnFocusProps, selectValueThen } from '../lib/selectOnFocus';
import { TextField, type TextFieldProps } from './TextField';

export interface NumberFieldProps extends Omit<TextFieldProps, 'value' | 'max' | 'inputMode' | 'onChange' | 'onFocus' | 'onBlur'> {
  value: number | string;
  max: number;
  decimals?: number;
  onFocus?: () => void;
  onValueChange: (value: string) => void;
}

function plainNumber(raw: string): string {
  return raw.replace(',', '.').replace(/\.$/, '');
}

function localNumber(plain: string): string {
  return getLanguage() === 'pl' ? plain.replace('.', ',') : plain;
}

function isSameNumber(left: string, right: string): boolean {
  if (left === '' || right === '') return left === right;
  return Number(left) === Number(right);
}

export function NumberField({ value, max, decimals = AMOUNT_DECIMALS, onFocus, onValueChange, ...input }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const current = plainNumber(String(value));
  const keepsDraft = draft !== null && isSameNumber(plainNumber(draft), current);

  return (
    <TextField
      {...input}
      {...selectOnFocusProps}
      inputMode={decimals > 0 ? 'decimal' : 'numeric'}
      value={keepsDraft ? draft : localNumber(current)}
      onFocus={selectValueThen(onFocus)}
      onBlur={event => {
        selectOnFocusProps.onBlur(event);
        setDraft(null);
      }}
      onChange={event => {
        if (!acceptsLimitedNumber(event.target.value, max, decimals)) return;
        setDraft(event.target.value);
        onValueChange(plainNumber(event.target.value));
      }}
    />
  );
}
