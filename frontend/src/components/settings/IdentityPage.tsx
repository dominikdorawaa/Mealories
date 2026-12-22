import { useState, type FormEvent } from 'react';
import { t } from '../../i18n';
import type { ClerkEmail } from '../../lib/emailChange';
import { confirmIdentityWithCode, confirmIdentityWithPassword, sendIdentityCode, type ClerkSession } from '../../lib/identityCheck';
import { AuthField, SubmitButton } from '../auth/AuthControls';
import { FormAlert, TextButton } from './AccountFormUi';
import { EmailCodeForm } from './EmailCodeForm';
import { SettingsPage } from './SettingsUi';
import { useAccountAttempt } from './useAccountAttempt';

type IdentityPageProps = {
  session: ClerkSession;
  email: ClerkEmail;
  hasPassword: boolean;
  depth: number;
  onBack: () => void;
  onConfirmed: () => void;
};

export function IdentityPage({ session, email, hasPassword, depth, onBack, onConfirmed }: IdentityPageProps) {
  const [step, setStep] = useState<'start' | 'code' | 'password'>('start');
  const [password, setPassword] = useState('');
  const { attempt, busy, errors, setErrors } = useAccountAttempt();

  const show = (next: 'start' | 'password') => {
    setErrors({});
    setPassword('');
    setStep(next);
  };

  const goBack = () => {
    if (busy) return;
    if (step === 'start') onBack();
    else show('start');
  };

  const sendCode = () => attempt(() => sendIdentityCode(session, email.id));

  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (await sendCode()) setStep('code');
  };

  const confirm = async (check: () => Promise<void>) => {
    if (await attempt(check)) onConfirmed();
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (!password) {
      setErrors({ currentPassword: t('account.error.currentPasswordRequired') });
      return;
    }
    void confirm(() => confirmIdentityWithPassword(session, password));
  };

  const withPassword = hasPassword ? { label: t('account.confirmWithPassword'), onClick: () => show('password') } : undefined;

  return (
    <SettingsPage title={t('account.emailTitle')} onBack={goBack} depth={depth}>
      {step === 'start' && (
        <form noValidate onSubmit={event => void start(event)} className="mt-2">
          <p className="px-1 text-[15px] leading-relaxed text-on-surface-variant">
            {t('account.identityHint')}
            <strong className="block font-semibold text-on-surface wrap-anywhere">{email.emailAddress}</strong>
          </p>
          <FormAlert errors={errors} />
          <div className="mt-5">
            <SubmitButton busy={busy}>{t('account.sendCode')}</SubmitButton>
            {withPassword && <TextButton onClick={withPassword.onClick} disabled={busy}>{withPassword.label}</TextButton>}
          </div>
        </form>
      )}
      {step === 'code' && (
        <EmailCodeForm
          email={email.emailAddress}
          instruction={t('account.identityCodeSent')}
          busy={busy}
          errors={errors}
          onEdit={() => setErrors({})}
          onConfirm={code => void confirm(() => confirmIdentityWithCode(session, code))}
          onResend={sendCode}
          other={withPassword}
        />
      )}
      {step === 'password' && (
        <form noValidate onSubmit={submitPassword} className="mt-2">
          <p className="px-1 mb-4 text-[15px] leading-relaxed text-on-surface-variant">{t('account.identityPasswordHint')}</p>
          <AuthField
            label={t('account.currentPassword')}
            type="password"
            value={password}
            onValueChange={next => {
              setPassword(next);
              setErrors({});
            }}
            error={errors.currentPassword}
            autoComplete="current-password"
            enterKeyHint="done"
          />
          <FormAlert errors={errors} shownFields={['currentPassword']} />
          <div className="mt-5">
            <SubmitButton busy={busy}>{t('auth.code.submit')}</SubmitButton>
            <TextButton onClick={() => show('start')} disabled={busy}>{t('account.confirmWithCode')}</TextButton>
          </div>
        </form>
      )}
    </SettingsPage>
  );
}
