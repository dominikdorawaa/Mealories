import { useState } from 'react';
import { useSession, useUser } from '@clerk/react';
import { t } from '../../i18n';
import { api, ApiError } from '../../lib/apiClient';
import { useAppData } from '../../lib/AppDataContext';
import { ConfirmSheet } from '../ConfirmSheet';
import { EmailChangePage } from './EmailChangePage';
import { PasswordChangePage } from './PasswordChangePage';
import { SettingsGroup, SettingsPage, SettingsRow } from './SettingsUi';

const EXPLAINED_STATUSES = [409, 502, 503];

function failureMessage(error: unknown): string {
  const explained = error instanceof ApiError && error.body !== null && EXPLAINED_STATUSES.includes(error.status);
  return explained ? error.message : t('account.deleteFailed');
}

type AccountPageProps = {
  depth: number;
  onBack: () => void;
};

export function AccountPage({ depth, onBack }: AccountPageProps) {
  const { user, onAccountDeleted } = useAppData();
  const { user: clerkUser } = useUser();
  const { session } = useSession();
  const currentEmail = clerkUser?.primaryEmailAddress;
  const canChangeEmail = !!session && !!currentEmail;
  const [openPage, setOpenPage] = useState<'email' | 'password' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const open = (page: 'email' | 'password') => {
    setNotice(null);
    setOpenPage(page);
  };

  const showChanged = (message: string) => {
    setNotice(message);
    setOpenPage(null);
  };

  const openConfirmation = () => {
    setNotice(null);
    setFailure(null);
    setConfirming(true);
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api.account.delete();
    } catch (error) {
      setFailure(failureMessage(error));
      setDeleting(false);
      setConfirming(false);
      return;
    }
    onAccountDeleted();
  };

  return (
    <>
      <SettingsPage title={t('account.title')} onBack={onBack} depth={depth}>
        <SettingsGroup className="mt-2">
          <SettingsRow
            label={t('account.email')}
            value={user?.email}
            stacked
            onClick={canChangeEmail ? () => open('email') : undefined}
            chevron={canChangeEmail}
          />
          {clerkUser && (
            <SettingsRow
              label={t('account.password')}
              value={clerkUser.passwordEnabled ? undefined : t('account.noPassword')}
              onClick={clerkUser.passwordEnabled ? () => open('password') : undefined}
              chevron={clerkUser.passwordEnabled}
            />
          )}
        </SettingsGroup>
        {notice && <p role="status" className="mt-2 px-1 text-[13px] leading-relaxed text-on-surface-variant break-words">{notice}</p>}
        <button
          type="button"
          onClick={openConfirmation}
          className="mt-24 mx-auto block min-h-11 px-4 rounded-full text-sm font-medium text-error transition-opacity active:opacity-60 focus-visible:outline-2 focus-visible:outline-error"
        >
          {t('account.delete')}
        </button>
        {failure && <p role="alert" className="mt-2 px-1 text-[13px] leading-relaxed text-error">{failure}</p>}
        {confirming && (
          <ConfirmSheet
            title={t('account.deleteTitle')}
            detail={user?.email}
            description={t('account.deleteText')}
            confirmLabel={t('account.delete')}
            acknowledgement={t('account.deleteUnderstood')}
            busy={deleting}
            onConfirm={() => void deleteAccount()}
            onCancel={() => setConfirming(false)}
          />
        )}
      </SettingsPage>
      {session && currentEmail && openPage === 'email' && (
        <EmailChangePage
          session={session}
          clerkUser={clerkUser}
          currentEmail={currentEmail}
          depth={depth + 1}
          onBack={() => setOpenPage(null)}
          onChanged={showChanged}
        />
      )}
      {clerkUser && openPage === 'password' && (
        <PasswordChangePage clerkUser={clerkUser} depth={depth + 1} onBack={() => setOpenPage(null)} onChanged={showChanged} />
      )}
    </>
  );
}
