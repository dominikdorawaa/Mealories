import { useId } from 'react';
import { t } from '../i18n';
import { macroTextClass, type MacroKey } from '../lib/macroColors';
import { NumberField, type NumberFieldProps } from './NumberField';

const NUMBER_INPUT_CLASS =
  'flex-1 min-w-0 w-full bg-transparent outline-hidden text-on-surface tabular-nums caret-primary';

interface UnitInputProps extends Omit<NumberFieldProps, 'size'> {
  unit: string;
  size?: 'regular' | 'large' | 'compact';
  tone?: 'default' | 'raised';
}

const UNIT_INPUT_SIZE = { regular: 'h-12 px-4', large: 'h-14 px-4', compact: 'h-12 px-3' };

export function UnitInput({ unit, size = 'regular', tone = 'default', className = '', ...input }: UnitInputProps) {
  const large = size === 'large';
  return (
    <div className={`flex items-center gap-2 rounded-2xl border-[1.5px] border-transparent focus-within:border-primary transition-colors ${tone === 'raised' ? 'bg-surface-container-high' : 'bg-surface-container'} ${UNIT_INPUT_SIZE[size]} ${className}`}>
      <NumberField
        {...input}
        className={`${NUMBER_INPUT_CLASS} ${large ? 'font-headline font-extrabold text-xl' : 'font-semibold text-base'}`}
      />
      <span aria-hidden="true" className="shrink-0 text-[13px] font-semibold text-on-surface-variant">{unit}</span>
    </div>
  );
}

export type MacroValues = Record<MacroKey, string>;

const MACRO_ORDER: MacroKey[] = ['protein', 'fat', 'carbs'];

const MACRO_LABELS = {
  protein: 'productForm.protein',
  fat: 'productForm.fat',
  carbs: 'productForm.carbs',
} as const;

interface MacroInputsProps {
  values: MacroValues;
  max: (macro: MacroKey) => number;
  decimals?: number;
  required?: boolean;
  onChange: (macro: MacroKey, value: string) => void;
}

export function MacroInputs({ values, max, decimals, required = false, onChange }: MacroInputsProps) {
  const id = useId();
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {MACRO_ORDER.map(macro => (
        <div key={macro} className="min-w-0">
          <label htmlFor={`${id}-${macro}`} className={`mb-1.5 px-1 flex items-center gap-1.5 text-[13px] font-semibold ${macroTextClass[macro]}`}>
            <span aria-hidden="true" className="w-2 h-2 shrink-0 rounded-full bg-current" />
            <span className="truncate">{t(MACRO_LABELS[macro])}</span>
          </label>
          <UnitInput
            id={`${id}-${macro}`}
            unit="g"
            value={values[macro]}
            max={max(macro)}
            decimals={decimals}
            placeholder="0"
            aria-required={required || undefined}
            size="compact"
            onValueChange={value => onChange(macro, value)}
          />
        </div>
      ))}
    </div>
  );
}

