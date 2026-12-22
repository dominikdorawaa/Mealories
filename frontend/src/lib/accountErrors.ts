import type { MessageKey } from '../i18n';
import { authErrorFor, clerkErrorCode } from './authErrors';

export type AccountErrorField = 'email' | 'code' | 'currentPassword' | 'newPassword';

export interface AccountError {
  field?: AccountErrorField;
  message: MessageKey;
}

const BY_CODE: Record<string, AccountError> = {
  reverification_cancelled: { message: 'account.error.notConfirmed' },
  form_identifier_exists: { field: 'email', message: 'account.error.emailTaken' },
  form_password_incorrect: { field: 'currentPassword', message: 'account.error.wrongCurrentPassword' },
  form_password_validation_failed: { field: 'currentPassword', message: 'account.error.wrongCurrentPassword' },
  form_new_password_matches_current: { field: 'newPassword', message: 'account.error.samePassword' },
  form_password_matches_identifier: { field: 'newPassword', message: 'account.error.passwordLikeEmail' },
  form_password_size_in_bytes_exceeded: { field: 'newPassword', message: 'account.error.passwordLong' },
};

export function accountErrorFor(error: unknown): AccountError {
  const known = BY_CODE[clerkErrorCode(error) ?? ''];
  if (known) return known;
  const { field, message } = authErrorFor(error);
  return { field: field === 'password' ? 'newPassword' : field, message };
}
