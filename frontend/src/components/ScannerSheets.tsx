import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { t } from '../i18n';
import { normalizeBarCode } from '../lib/barcodeLookup';
import { isValidBarCode } from '../lib/nutritionCheck';
import { TextField } from './TextField';

export const GLASS = 'bg-black/55 backdrop-blur-md text-white';
export const GLASS_BUBBLE = `px-3.5 py-2 rounded-2xl text-center text-[13px] font-medium ${GLASS}`;
export const ROUND_BUTTON_SHAPE = 'w-11 h-11 shrink-0 rounded-full flex items-center justify-center active:scale-90';
export const BOTTOM_DOCK = 'bottom-[max(2.5rem,env(safe-area-inset-bottom))]';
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

export function ManualCodeBar({ onSubmit, onCancel }: { onSubmit: (code: string) => void; onCancel: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeBarCode(value);
    if (isValidBarCode(code)) onSubmit(code);
    else setInvalid(true);
  };

  return (
    <>
      <button type="button" tabIndex={-1} aria-label={t('scanner.cancel')} onClick={onCancel} className="absolute inset-0 cursor-default" />
      <form
        onSubmit={submit}
        className={`absolute inset-x-4 ${BOTTOM_DOCK} mx-auto max-w-sm flex flex-col items-center gap-2`}
      >
        {invalid && (
          <p role="alert" className={`m-0 animate-fade-in ${GLASS_BUBBLE}`}>
            {t('nutrition.invalid-bar-code')}
          </p>
        )}
        <div className={`w-full flex items-center gap-1.5 p-1.5 pl-5 rounded-full ring-1 ring-white/15 origin-bottom animate-pill-in ${GLASS}`}>
          <label htmlFor="manual-bar-code" className="sr-only">
            {t('scanner.manualLabel')}
          </label>
          <TextField
            ref={inputRef}
            id="manual-bar-code"
            inputMode="numeric"
            enterKeyHint="search"
            value={value}
            onChange={event => {
              setValue(event.target.value);
              setInvalid(false);
            }}
            aria-invalid={invalid}
            className="min-w-0 flex-1 h-11 bg-transparent outline-hidden text-white font-bold text-base tabular-nums placeholder:text-white/55 placeholder:font-medium"
            placeholder={t('scanner.manualLabel')}
          />
          <button
            type="submit"
            disabled={value.trim() === ''}
            aria-label={t('scanner.search')}
            className={`${ROUND_BUTTON_SHAPE} bg-primary text-on-primary transition-[transform,background-color,color] disabled:bg-white/15 disabled:text-white/45`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
              arrow_forward
            </span>
          </button>
        </div>
      </form>
    </>
  );
}
