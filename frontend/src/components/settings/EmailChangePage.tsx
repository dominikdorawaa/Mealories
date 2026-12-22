import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useReverification } from '@clerk/react';
import { t } from '../../i18n';
import { accountErrorFor, type AccountErrorField } from '../../lib/accountErrors';
import { useAppData } from '../../lib/AppDataContext';
import {
  findOrAddEmail,
  isConfirmed,
  isSameEmail,
  makeEmailPrimary,
  type ClerkEmail,
  type ClerkUser,
  type EmailChange,
  type RunVerified,
} from '../../lib/emailChange';
import { FIELD_CLASS, LABEL_CLASS } from '../../lib/formStyles';
import { RESEND_SECONDS } from '../../pages/Login';
import { CODE_LENGTH, CodeField, SubmitButton } from '../auth/AuthControls';
import { TextField } from '../TextField';
import { SettingsPage } from './SettingsUi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EmailChangePageProps = {
  clerkUser: ClerkUser;
  depth: number;
  onBack: () => void;
  onChanged: (notice: string) => void;
};

function emailProblem(email: string, currentEmail: string | undefined): string | null {
  if (!email) return t('auth.error.emailRequired');
  if (!EMAIL_PATTERN.test(email)) return t('auth.error.emailInvalid');
  return isSameEmail(email, currentEmail) ? t('account.error.sameEmail') : null;
}

function changeNotice(change: EmailChange): string {
  if (change.outcome === 'oldEmailKept') return t('account.emailChangedOldKept', { email: change.oldEmail });
  return t(change.outcome === 'notRefreshed' ? 'account.emailChangedLater' : 'account.emailChanged');
}

export function EmailChangePage({ clerkUser, depth, onBack, onChanged }: EmailChangePageProps) {
  const { refreshUser } = useAppData();
  const run = useReverification((action: () => Promise<unknown>) => action()) as RunVerified;
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState<ClerkEmail | null>(null);
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Partial<Record<AccountErrorField | 'form', string>>>({});
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const fieldId = useId();
  const codeForm = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft(seconds => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  useEffect(() => {
    if (pending) codeForm.current?.querySelector('input')?.focus();
  }, [pending]);

  const attempt = async (action: () => Promise<void>) => {
    setErrors({});
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const { field, message } = accountErrorFor(error);
      setErrors({ [field ?? 'form']: t(message) });
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async (address: ClerkEmail) => {
    await run(() => address.prepareVerification({ strategy: 'email_code' }));
    setSecondsLeft(RESEND_SECONDS);
  };

  const finish = async (address: ClerkEmail) => {
    const change = await makeEmailPrimary(clerkUser, address, run, refreshUser);
    if (change.outcome === 'takenInApp') {
      setPending(null);
      setErrors({ email: t('account.error.emailTaken') });
      return;
    }
    onChanged(changeNotice(change));
  };

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = email.trim();
    const problem = emailProblem(trimmed, clerkUser.primaryEmailAddress?.emailAddress);
    if (problem) {
      setErrors({ email: problem });
      return;
    }
    void attempt(async () => {
      const address = await findOrAddEmail(clerkUser, trimmed, run);
      if (isConfirmed(address)) return finish(address);
      await sendCode(address);
      setCode('');
      setPending(address);
    });
  };

  const confirm = (address: ClerkEmail, entered: string) =>
    attempt(async () => {
      if (!isConfirmed(address)) await run(() => address.attemptVerification({ code: entered }));
      await finish(address);
    });

  const updateCode = (address: ClerkEmail, next: string) => {
    setCode(next);
    if (errors.code) setErrors({});
    if (next.length === CODE_LENGTH && !busy) void confirm(address, next);
  };

  const changeAddress = (address: ClerkEmail) => {
    if (!isConfirmed(address)) address.destroy().catch(() => undefined);
    setErrors({});
    setPending(null);
  };

  const goBack = () => {
    if (busy) return;
    if (pending) changeAddress(pending);
    else onBack();
  };

  const formAlert = errors.form && <p role="alert" className="mt-3 px-1 text-[13.5px] leading-snug text-error">{errors.form}</p>;

  return (
    <SettingsPage title={t('account.emailTitle')} onBack={goBack} depth={depth}>
      {pending ? (
        <form
          ref={codeForm}
          noValidate
          onSubmit={event => {
            event.preventDefault();
            void confirm(pending, code);
          }}
          className="mt-2"
        >
          <p className="px-1 text-[15px] leading-relaxed text-on-surface-variant">
            {t('auth.code.sentBefore')}
            <strong className="block font-semibold text-on-surface break-words">{pending.emailAddress}</strong>
            {t('auth.code.sentAfter')}
          </p>
          <div className="mt-5">
            <CodeField value={code} onValueChange={next => updateCode(pending, next)} error={errors.code} />
          </div>
          <p className="mt-3 px-1 text-sm text-on-surface-variant">
            {secondsLeft > 0 ? (
              t('auth.code.resendIn', { seconds: secondsLeft })
            ) : (
              <>
                {t('auth.code.notArrived')}{' '}
                <button
                  type="button"
                  onClick={() => void attempt(() => sendCode(pending))}
                  disabled={busy}
                  className="min-h-11 font-semibold text-primary disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-primary rounded-lg"
                >
                  {t('auth.code.resend')}
                </button>
              </>
            )}
          </p>
          {formAlert}
          <div className="mt-5">
            <SubmitButton busy={busy} disabled={code.length < CODE_LENGTH}>{t('auth.code.submit')}</SubmitButton>
            <button
              type="button"
              onClick={goBack}
              disabled={busy}
              className="mt-2 w-full min-h-11 text-[13.5px] font-semibold text-on-surface-variant hover:text-on-surface disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-primary rounded-lg"
            >
              {t('account.otherEmail')}
            </button>
          </div>
        </form>
      ) : (
        <form noValidate onSubmit={submitEmail} className="mt-2">
          <p className="px-1 mb-4 text-[15px] leading-relaxed text-on-surface-variant">{t('account.emailHint')}</p>
          <label htmlFor={fieldId} className={LABEL_CLASS}>{t('account.newEmail')}</label>
          <TextField
            id={fieldId}
            className={`${FIELD_CLASS} aria-invalid:border-error`}
            value={email}
            onChange={event => {
              setEmail(event.target.value);
              if (errors.email) setErrors({});
            }}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${fieldId}-error` : undefined}
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
          />
          {errors.email && <p id={`${fieldId}-error`} className="mt-1.5 px-1 text-[12.5px] leading-snug text-error">{errors.email}</p>}
          {formAlert}
          <div className="mt-5">
            <SubmitButton busy={busy}>{t('account.sendCode')}</SubmitButton>
          </div>
        </form>
      )}
    </SettingsPage>
  );
}
