import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { RESEND_SECONDS } from '../../pages/Login';
import { CODE_LENGTH, CodeField, SubmitButton } from '../auth/AuthControls';
import { FormAlert, TextButton } from './AccountFormUi';
import type { AccountFormErrors } from './useAccountAttempt';

type EmailCodeFormProps = {
  email: string;
  instruction: string;
  busy: boolean;
  errors: AccountFormErrors;
  onEdit: () => void;
  onConfirm: (code: string) => void;
  onResend: () => Promise<boolean>;
  other?: { label: string; onClick: () => void };
};

export function EmailCodeForm({ email, instruction, busy, errors, onEdit, onConfirm, onResend, other }: EmailCodeFormProps) {
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const form = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    form.current?.querySelector('input')?.focus();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft(seconds => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const updateCode = (next: string) => {
    setCode(next);
    if (errors.code) onEdit();
    if (next.length === CODE_LENGTH && !busy) onConfirm(next);
  };

  const resend = async () => {
    if (await onResend()) setSecondsLeft(RESEND_SECONDS);
  };

  return (
    <form
      ref={form}
      noValidate
      onSubmit={event => {
        event.preventDefault();
        onConfirm(code);
      }}
      className="mt-2"
    >
      <p className="px-1 text-[15px] leading-relaxed text-on-surface-variant">
        {t('auth.code.sentBefore')}
        <strong className="block font-semibold text-on-surface wrap-anywhere">{email}</strong>
        {instruction}
      </p>
      <div className="mt-5">
        <CodeField value={code} onValueChange={updateCode} error={errors.code} />
      </div>
      <p className="mt-3 px-1 text-sm text-on-surface-variant">
        {secondsLeft > 0 ? (
          t('auth.code.resendIn', { seconds: secondsLeft })
        ) : (
          <>
            {t('auth.code.notArrived')}{' '}
            <button
              type="button"
              onClick={() => void resend()}
              disabled={busy}
              className="min-h-11 font-semibold text-primary disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-primary rounded-lg"
            >
              {t('auth.code.resend')}
            </button>
          </>
        )}
      </p>
      <FormAlert errors={errors} shownFields={['code']} />
      <div className="mt-5">
        <SubmitButton busy={busy} disabled={code.length < CODE_LENGTH}>{t('auth.code.submit')}</SubmitButton>
        {other && <TextButton onClick={other.onClick} disabled={busy}>{other.label}</TextButton>}
      </div>
    </form>
  );
}
