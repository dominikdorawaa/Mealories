import { useId, useState, type FormEvent } from 'react';
import { useReverification } from '@clerk/react';
import { t } from '../../i18n';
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
import type { ClerkSession } from '../../lib/identityCheck';
import { SubmitButton } from '../auth/AuthControls';
import { TextField } from '../TextField';
import { FormAlert } from './AccountFormUi';
import { EmailCodeForm } from './EmailCodeForm';
import { IdentityPage } from './IdentityPage';
import { SettingsPage } from './SettingsUi';
import { useAccountAttempt } from './useAccountAttempt';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type NewEmailPageProps = {
  clerkUser: ClerkUser;
  currentEmail: ClerkEmail;
  depth: number;
  onBack: () => void;
  onChanged: (notice: string) => void;
};

type EmailChangePageProps = NewEmailPageProps & { session: ClerkSession };

function emailProblem(email: string, currentEmail: string): string | null {
  if (!email) return t('auth.error.emailRequired');
  if (!EMAIL_PATTERN.test(email)) return t('auth.error.emailInvalid');
  return isSameEmail(email, currentEmail) ? t('account.error.sameEmail') : null;
}

function changeNotice(change: EmailChange): string {
  if (change.outcome === 'oldEmailKept') return t('account.emailChangedOldKept', { email: change.oldEmail });
  return t(change.outcome === 'notRefreshed' ? 'account.emailChangedLater' : 'account.emailChanged');
}

export function EmailChangePage({ session, ...page }: EmailChangePageProps) {
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  if (identityConfirmed) return <NewEmailPage {...page} />;
  return (
    <IdentityPage
      session={session}
      email={page.currentEmail}
      hasPassword={page.clerkUser.passwordEnabled}
      depth={page.depth}
      onBack={page.onBack}
      onConfirmed={() => setIdentityConfirmed(true)}
    />
  );
}

function NewEmailPage({ clerkUser, currentEmail, depth, onBack, onChanged }: NewEmailPageProps) {
  const { refreshUser } = useAppData();
  const run = useReverification((action: () => Promise<unknown>) => action()) as RunVerified;
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState<ClerkEmail | null>(null);
  const { attempt, busy, errors, setErrors } = useAccountAttempt();
  const fieldId = useId();

  const sendCode = async (address: ClerkEmail) => {
    await run(() => address.prepareVerification({ strategy: 'email_code' }));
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
    const problem = emailProblem(trimmed, currentEmail.emailAddress);
    if (problem) {
      setErrors({ email: problem });
      return;
    }
    void attempt(async () => {
      const address = await findOrAddEmail(clerkUser, trimmed, run);
      if (isConfirmed(address)) return finish(address);
      await sendCode(address);
      setPending(address);
    });
  };

  const confirm = (address: ClerkEmail, code: string) =>
    attempt(async () => {
      if (!isConfirmed(address)) await run(() => address.attemptVerification({ code }));
      await finish(address);
    });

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

  return (
    <SettingsPage title={t('account.emailTitle')} onBack={goBack} depth={depth}>
      {pending ? (
        <EmailCodeForm
          email={pending.emailAddress}
          instruction={t('auth.code.sentAfter')}
          busy={busy}
          errors={errors}
          onEdit={() => setErrors({})}
          onConfirm={code => void confirm(pending, code)}
          onResend={() => attempt(() => sendCode(pending))}
          other={{ label: t('account.otherEmail'), onClick: goBack }}
        />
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
          <FormAlert errors={errors} shownFields={['email']} />
          <div className="mt-5">
            <SubmitButton busy={busy}>{t('account.sendCode')}</SubmitButton>
          </div>
        </form>
      )}
    </SettingsPage>
  );
}
