import { useCallback, useState } from 'react';
import { t } from '../../i18n';
import { useFeatureTips } from '../../lib/featureTips';
import { ConfirmSheet } from '../ConfirmSheet';
import { UndoSnackbar } from '../UndoSnackbar';

const NOTICE_MS = 3000;

export function ShowTipsAgain() {
  const tips = useFeatureTips();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const closeNotice = useCallback(() => setDone(false), []);

  if (!tips) return null;

  const reset = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await tips.reset();
      setDone(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
    setConfirming(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="block mx-auto mt-6 min-h-11 px-3.5 text-sm text-on-surface-variant underline underline-offset-4 decoration-on-surface-variant/40 active:opacity-60 transition-opacity"
      >
        {t('tips.reset')}
      </button>
      {failed && <p role="alert" className="text-center text-[13px] text-error">{t('tips.resetFailed')}</p>}
      {confirming && (
        <ConfirmSheet
          title={t('tips.resetTitle')}
          description={t('tips.resetText')}
          confirmLabel={t('tips.resetConfirm')}
          tone="neutral"
          busy={busy}
          onConfirm={() => void reset()}
          onCancel={() => setConfirming(false)}
        />
      )}
      {done && <UndoSnackbar message={t('tips.resetDone')} onClose={closeNotice} durationMs={NOTICE_MS} />}
    </>
  );
}
