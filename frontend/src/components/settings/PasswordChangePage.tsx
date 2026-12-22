import { useState, type FormEvent } from 'react';
import { useReverification } from '@clerk/react';
import { t, type MessageKey } from '../../i18n';
import { accountErrorFor, type AccountErrorField } from '../../lib/accountErrors';
import type { ClerkUser } from '../../lib/emailChange';
import { MIN_PASSWORD_LENGTH } from '../../pages/Login';
import { AuthField, PasswordRule, SubmitButton } from '../auth/AuthControls';
import { SettingsPage } from './SettingsUi';

type Errors = Partial<Record<AccountErrorField | 'form', string>>;
type PasswordParams = Parameters<ClerkUser['updatePassword']>[0];
type Reverification = { passwordReset?: unknown } | undefined;

type PasswordChangePageProps = {
  clerkUser: ClerkUser;
  depth: number;
  onBack: () => void;
  onChanged: (notice: string) => void;
};

function validate(currentPassword: string, newPassword: string): Errors {
  const errors: Errors = {};
  if (!currentPassword) errors.currentPassword = t('account.error.currentPasswordRequired');
  if (newPassword.length < MIN_PASSWORD_LENGTH) errors.newPassword = t('auth.error.passwordShort');
  else if (newPassword === currentPassword) errors.newPassword = t('account.error.samePassword');
  return errors;
}

async function savePassword(reverification: Reverification, user: ClerkUser, params: PasswordParams): Promise<MessageKey> {
  if (reverification?.passwordReset) {
    await user.reload();
    return 'account.passwordReset';
  }
  await user.updatePassword(params);
  return 'account.passwordChanged';
}

export function PasswordChangePage({ clerkUser, depth, onBack, onChanged }: PasswordChangePageProps) {
  const save = useReverification(savePassword, { passReverificationResult: true });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(currentPassword, newPassword);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      onChanged(t(await save(clerkUser, { currentPassword, newPassword, signOutOfOtherSessions: true })));
    } catch (error) {
      const { field, message } = accountErrorFor(error);
      setErrors({ [field ?? 'form']: t(message) });
      setBusy(false);
    }
  };

  return (
    <SettingsPage title={t('account.passwordTitle')} onBack={() => !busy && onBack()} depth={depth}>
      <form noValidate onSubmit={submit} className="mt-2">
        <p className="px-1 mb-4 text-[15px] leading-relaxed text-on-surface-variant">{t('account.passwordHint')}</p>
        <div className="flex flex-col gap-2">
          <AuthField
            label={t('account.currentPassword')}
            type="password"
            value={currentPassword}
            onValueChange={next => {
              setCurrentPassword(next);
              setErrors(current => ({ ...current, currentPassword: undefined }));
            }}
            error={errors.currentPassword}
            autoComplete="current-password"
            enterKeyHint="next"
          />
          <AuthField
            label={t('auth.reset.newPassword')}
            type="password"
            value={newPassword}
            onValueChange={next => {
              setNewPassword(next);
              setErrors(current => ({ ...current, newPassword: undefined }));
            }}
            error={errors.newPassword}
            hint={<PasswordRule met={newPassword.length >= MIN_PASSWORD_LENGTH} />}
            autoComplete="new-password"
            enterKeyHint="done"
          />
        </div>
        {errors.form && <p role="alert" className="mt-3 px-1 text-[13.5px] leading-snug text-error">{errors.form}</p>}
        <div className="mt-5">
          <SubmitButton busy={busy}>{t('account.passwordTitle')}</SubmitButton>
        </div>
      </form>
    </SettingsPage>
  );
}
