import { useState } from 'react';
import { t } from '../../i18n';
import { api, ApiError } from '../../lib/apiClient';
import { useAppData } from '../../lib/AppDataContext';
import { ConfirmSheet } from '../ConfirmSheet';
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
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const openConfirmation = () => {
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
    <SettingsPage title={t('account.title')} onBack={onBack} depth={depth}>
      <SettingsGroup className="mt-2">
        <SettingsRow
          label={t('account.email')}
          value={<span className="block py-3 whitespace-normal break-all">{user?.email}</span>}
          chevron={false}
        />
      </SettingsGroup>
      <SettingsGroup className="mt-3">
        <SettingsRow label={t('account.delete')} onClick={openConfirmation} danger />
      </SettingsGroup>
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
  );
}
