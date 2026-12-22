import type { ReactNode } from 'react';
import type { AccountErrorField } from '../../lib/accountErrors';
import type { AccountFormErrors } from './useAccountAttempt';

type FormAlertProps = {
  errors: AccountFormErrors;
  shownFields?: AccountErrorField[];
};

export function FormAlert({ errors, shownFields = [] }: FormAlertProps) {
  const { form, ...fieldErrors } = errors;
  const fields = Object.keys(fieldErrors) as AccountErrorField[];
  const message = form ?? fields.filter(field => !shownFields.includes(field)).map(field => fieldErrors[field]).find(Boolean);
  if (!message) return null;
  return <p role="alert" className="mt-3 px-1 text-[13.5px] leading-snug text-error">{message}</p>;
}

type TextButtonProps = {
  children: ReactNode;
  onClick: () => void;
  disabled: boolean;
};

export function TextButton({ children, onClick, disabled }: TextButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mt-2 w-full min-h-11 text-[13.5px] font-semibold text-on-surface-variant hover:text-on-surface disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-primary rounded-lg"
    >
      {children}
    </button>
  );
}
