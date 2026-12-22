import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AccountPage } from './AccountPage';
import { ApiError } from '../../lib/apiClient';

const mocks = vi.hoisted(() => ({
  deleteAccount: vi.fn(),
  onAccountDeleted: vi.fn(),
}));

vi.mock('../../lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('../../lib/apiClient')>()),
  api: { account: { delete: mocks.deleteAccount } },
}));

vi.mock('../../lib/AppDataContext', () => ({
  useAppData: () => ({ user: { userId: 'user-1', email: 'ola@example.com' }, onAccountDeleted: mocks.onAccountDeleted }),
}));

const openSheet = () => {
  render(<AccountPage depth={1} onBack={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Usuń konto' }));
  return within(screen.getByRole('alertdialog'));
};

const confirmDeletion = async () => {
  const sheet = openSheet();
  fireEvent.click(sheet.getByRole('checkbox'));
  await act(async () => {
    fireEvent.click(sheet.getByRole('button', { name: 'Usuń konto' }));
  });
};

beforeEach(() => {
  mocks.deleteAccount.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AccountPage', () => {
  it('shows the email of the account', () => {
    render(<AccountPage depth={1} onBack={vi.fn()} />);

    expect(screen.getByText('ola@example.com')).toBeTruthy();
  });

  it('says what will be deleted and waits for the confirmation', () => {
    const sheet = openSheet();

    expect(sheet.getByText(/przepisy ze zdjęciami/)).toBeTruthy();
    expect(sheet.getByText('ola@example.com')).toBeTruthy();
    const confirm = sheet.getByRole('button', { name: 'Usuń konto' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();

    fireEvent.click(sheet.getByRole('checkbox', { name: 'Rozumiem, że nie da się tego cofnąć' }));

    expect(confirm.disabled).toBe(false);
  });

  it('deletes the account and leaves the app', async () => {
    await confirmDeletion();

    expect(mocks.deleteAccount).toHaveBeenCalledOnce();
    expect(mocks.onAccountDeleted).toHaveBeenCalledOnce();
  });

  it('keeps the account and asks again after cancelling', () => {
    const sheet = openSheet();
    fireEvent.click(sheet.getByRole('checkbox'));
    fireEvent.click(sheet.getByRole('button', { name: 'Anuluj' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń konto' }));
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('shows the reason given by the server when the deletion fails', async () => {
    const reason = 'Nie udało się usunąć konta automatycznie.';
    mocks.deleteAccount.mockRejectedValue(new ApiError(reason, 409, { error: reason }));

    await confirmDeletion();

    expect(screen.getByRole('alert').textContent).toBe(reason);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(mocks.onAccountDeleted).not.toHaveBeenCalled();
  });

  it.each([new TypeError('Failed to fetch'), new ApiError('Błąd serwera (503)', 503), new ApiError('Wewnętrzny błąd serwera.', 500, { error: 'x' })])(
    'says how to fix a failure without a clear reason',
    async error => {
      mocks.deleteAccount.mockRejectedValue(error);

      await confirmDeletion();

      expect(screen.getByRole('alert').textContent).toBe('Nie udało się usunąć konta. Sprawdź internet i spróbuj ponownie.');
      expect(mocks.onAccountDeleted).not.toHaveBeenCalled();
    }
  );
});
