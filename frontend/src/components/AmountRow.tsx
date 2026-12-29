import type { ReactNode } from 'react';
import { formatCompactNumber } from '../lib/compactNumber';
import { NumberField } from './NumberField';
import { t } from '../i18n';

interface AmountRowProps {
  label: string;
  max: number;
  unit: ReactNode;
  value: number | '';
  kcal: number;
  active: boolean;
  kcalTestId?: string;
  onActivate: () => void;
  onChange: (value: number | '') => void;
}

export function AmountRow({ label, max, unit, value, kcal, active, kcalTestId, onActivate, onChange }: AmountRowProps) {
  return (
    <div
      data-amount-row
      className={`relative flex items-center rounded-2xl p-1.5 pr-3 min-[360px]:pr-4 border transition-all gap-2 min-[360px]:gap-3 ${active ? 'bg-primary/5 border-primary/30 shadow-xs' : 'bg-surface-container-low border-outline-variant/10'}`}
    >
      <button
        type="button"
        aria-pressed={active}
        aria-label={t('amount.chooseRow', { label })}
        onClick={onActivate}
        className="absolute inset-0 rounded-2xl outline-hidden focus-visible:ring-2 focus-visible:ring-primary/40"
      />
      <div className="relative flex items-center gap-2 pl-0.5 min-w-0 pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_select]:pointer-events-auto">
        <NumberField
          max={max}
          onFocus={onActivate}
          aria-label={label}
          value={value}
          onValueChange={next => {
            onActivate();
            onChange(next === '' ? '' : Number(next));
          }}
          className={`w-[72px] border rounded-xl py-2 px-2 outline-hidden transition-all text-on-surface font-bold text-base text-center shadow-xs ${active ? 'bg-surface border-primary/50' : 'bg-surface-container-lowest border-outline-variant/20'}`}
        />
        {typeof unit === 'string' ? <span className="min-w-0 wrap-break-word font-bold text-on-surface-variant text-sm leading-tight">{unit}</span> : unit}
      </div>
      <div className="relative flex items-baseline gap-1 ml-auto shrink-0 pointer-events-none">
        <span data-testid={kcalTestId} className={`font-black text-lg min-[360px]:text-xl tabular-nums whitespace-nowrap transition-colors ${active ? 'text-primary' : 'text-on-surface'}`}>{formatCompactNumber(kcal)}</span>
        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">kcal</span>
      </div>
    </div>
  );
}
