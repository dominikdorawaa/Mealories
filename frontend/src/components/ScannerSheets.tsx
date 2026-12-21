import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import { normalizeBarCode } from '../lib/barcodeLookup';
import { isValidBarCode } from '../lib/nutritionCheck';
import { TextField } from './TextField';

export const SHEET_BUTTON = 'h-12 w-full rounded-full font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform';
const PRIMARY_BUTTON = `${SHEET_BUTTON} bg-primary text-on-primary`;
const TONAL_BUTTON = `${SHEET_BUTTON} bg-surface-container-high text-on-surface`;

function Sheet({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="scanner-sheet"
      className="absolute inset-x-0 bottom-0 bg-surface-container-lowest text-on-surface rounded-t-[28px] px-5 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5 animate-slide-up"
    >
      <div aria-hidden="true" className="self-center w-9 h-1 rounded-full bg-surface-container-highest" />
      {children}
    </div>
  );
}

interface ResultSheetProps {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
  onScanAgain: () => void;
}

export function ResultSheet({ title, body, action, onScanAgain }: ResultSheetProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), []);

  return (
    <Sheet>
      <h2 ref={titleRef} tabIndex={-1} className="m-0 font-headline font-bold text-xl text-on-surface outline-hidden">
        {title}
      </h2>
      <p className="m-0 text-sm leading-5 text-on-surface-variant">{body}</p>
      {action && (
        <button type="button" onClick={action.onClick} className={PRIMARY_BUTTON}>
          {action.label}
        </button>
      )}
      <button type="button" onClick={onScanAgain} className={TONAL_BUTTON}>
        {t('scanner.scanAgain')}
      </button>
    </Sheet>
  );
}

export function LookingUpSheet({ code, onCancel }: { code: string; onCancel: () => void }) {
  return (
    <Sheet>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="w-6 h-6 rounded-full border-[3px] border-surface-container-highest border-t-primary animate-spin motion-reduce:animate-none"
        />
        <div>
          <p className="m-0 font-headline font-bold text-[17px]">{t('scanner.lookingUp')}</p>
          <p className="m-0 text-[13px] font-semibold tabular-nums text-on-surface-variant">{code}</p>
        </div>
      </div>
      <button type="button" onClick={onCancel} className={TONAL_BUTTON}>
        {t('scanner.cancel')}
      </button>
    </Sheet>
  );
}

export function ManualCodeSheet({ onSubmit, onCancel }: { onSubmit: (code: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeBarCode(value);
    if (isValidBarCode(code)) onSubmit(code);
    else setInvalid(true);
  };

  return (
    <Sheet>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <label htmlFor="manual-bar-code" className="text-xs font-bold text-on-surface-variant pl-1 uppercase tracking-widest">
          {t('scanner.manualLabel')}
        </label>
        <TextField
          id="manual-bar-code"
          inputMode="numeric"
          autoFocus
          value={value}
          onChange={event => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          aria-invalid={invalid}
          className="w-full h-12 bg-surface-container rounded-2xl px-4 outline-hidden border-[1.5px] border-transparent focus:border-primary text-on-surface font-bold text-base tabular-nums"
          placeholder="5900000000000"
        />
        {invalid && <p className="m-0 text-xs font-medium text-error pl-1">{t('nutrition.invalid-bar-code')}</p>}
        <button type="submit" className={PRIMARY_BUTTON}>
          {t('scanner.search')}
        </button>
        <button type="button" onClick={onCancel} className={TONAL_BUTTON}>
          {t('scanner.cancel')}
        </button>
      </form>
    </Sheet>
  );
}
