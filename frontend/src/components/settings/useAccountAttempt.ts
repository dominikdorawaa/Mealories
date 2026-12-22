import { useState } from 'react';
import { t } from '../../i18n';
import { accountErrorFor, type AccountErrorField } from '../../lib/accountErrors';

export type AccountFormErrors = Partial<Record<AccountErrorField | 'form', string>>;

export function useAccountAttempt() {
  const [errors, setErrors] = useState<AccountFormErrors>({});
  const [busy, setBusy] = useState(false);

  const attempt = async (action: () => Promise<void>): Promise<boolean> => {
    setErrors({});
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      const { field, message } = accountErrorFor(error);
      setErrors({ [field ?? 'form']: t(message) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { attempt, busy, errors, setErrors };
}
