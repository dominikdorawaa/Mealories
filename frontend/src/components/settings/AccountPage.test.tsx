import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AccountPage } from './AccountPage';
import { ApiError } from '../../lib/apiClient';

const mocks = vi.hoisted(() => ({
  deleteAccount: vi.fn(),
  onAccountDeleted: vi.fn(),
  refreshUser: vi.fn(),
  reverify: vi.fn(),
  clerkUser: null as unknown,
  session: { startVerification: vi.fn(), prepareFirstFactorVerification: vi.fn(), attemptFirstFactorVerification: vi.fn() },
}));

vi.mock('@clerk/react', () => ({
  useUser: () => ({ user: mocks.clerkUser }),
  useSession: () => ({ session: mocks.session }),
  useReverification: (
    fetcher: (...args: unknown[]) => Promise<unknown>,
    options?: { passReverificationResult?: boolean }
  ) => {
    const call = (result: unknown, args: unknown[]) => (options?.passReverificationResult ? fetcher(result, ...args) : fetcher(...args));
    return async (...args: unknown[]) => {
      try {
        return await call(undefined, args);
      } catch (error) {
        if ((error as { errors?: { code: string }[] }).errors?.[0]?.code !== 'session_reverification_required') throw error;
        return call(await mocks.reverify(), args);
      }
    };
  },
}));

vi.mock('../../lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('../../lib/apiClient')>()),
  api: { account: { delete: mocks.deleteAccount } },
}));

vi.mock('../../lib/AppDataContext', () => ({
  useAppData: () => ({ user: { userId: 'user-1', email: 'ola@example.com' }, onAccountDeleted: mocks.onAccountDeleted, refreshUser: mocks.refreshUser }),
}));

const clerkError = (code: string) => ({ errors: [{ code }] });

type FakeAddress = ReturnType<typeof fakeAddress>;

function fakeAddress(id: string, emailAddress: string, { verified = false, linked = false } = {}) {
  const address = {
    id,
    emailAddress,
    verification: { status: verified ? 'verified' : 'unverified' },
    linkedTo: linked ? [{ id: 'google', type: 'oauth_google' }] : [],
    prepareVerification: vi.fn(async () => address),
    attemptVerification: vi.fn(async () => {
      address.verification.status = 'verified';
      return address;
    }),
    destroy: vi.fn(async () => undefined),
  };
  return address;
}

function fakeClerkUser({ passwordEnabled = true, linked = false } = {}) {
  const oldAddress = fakeAddress('old', 'ola@example.com', { verified: true, linked });
  const newAddress = fakeAddress('new', 'nowa@example.com');
  const user = {
    passwordEnabled,
    primaryEmailAddress: oldAddress as FakeAddress | null,
    emailAddresses: [oldAddress],
    createEmailAddress: vi.fn(async () => newAddress),
    update: vi.fn(async () => user),
    updatePassword: vi.fn(async () => user),
    reload: vi.fn(async () => user),
  };
  mocks.clerkUser = user;
  return { user, oldAddress, newAddress };
}

const openAccount = () => render(<AccountPage depth={1} onBack={vi.fn()} />);

const click = (name: string | RegExp) => act(async () => {
  fireEvent.click(screen.getByRole('button', { name }));
});

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const typeCode = (value: string) => act(async () => {
  fireEvent.change(screen.getByLabelText('Kod z e-maila'), { target: { value } });
});

const openEmailChange = async () => {
  openAccount();
  await click(/^E-mail/);
};

const confirmIdentity = async () => {
  await click('Wyślij kod');
  await typeCode('654321');
};

const sendCodeTo = async (email: string) => {
  await openEmailChange();
  await confirmIdentity();
  type('Nowy e-mail', email);
  await click('Wyślij kod');
};

const submitPassword = async (current: string, next: string) => {
  openAccount();
  await click('Hasło');
  type('Obecne hasło', current);
  type('Nowe hasło', next);
  await click('Zmień hasło');
};

const alertText = () => screen.getByRole('alert').textContent;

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
  fakeClerkUser();
  mocks.deleteAccount.mockResolvedValue(undefined);
  mocks.session.startVerification.mockResolvedValue({ status: 'needs_first_factor' });
  mocks.session.prepareFirstFactorVerification.mockResolvedValue({ status: 'needs_first_factor' });
  mocks.session.attemptFirstFactorVerification.mockResolvedValue({ status: 'complete' });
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

describe('confirming the identity before changing the email', () => {
  it('asks for a code sent to the current email before a new one can be entered', async () => {
    const { user } = fakeClerkUser();
    await openEmailChange();
    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();
    expect(mocks.session.prepareFirstFactorVerification).not.toHaveBeenCalled();

    await click('Wyślij kod');

    expect(mocks.session.startVerification).toHaveBeenCalledWith({ level: 'first_factor' });
    expect(mocks.session.prepareFirstFactorVerification).toHaveBeenCalledWith({ strategy: 'email_code', emailAddressId: 'old' });
    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();

    await typeCode('654321');

    expect(mocks.session.attemptFirstFactorVerification).toHaveBeenCalledWith({ strategy: 'email_code', code: '654321' });
    expect(screen.getByLabelText('Nowy e-mail')).toBeTruthy();
    expect(user.createEmailAddress).not.toHaveBeenCalled();
  });

  it('does not let a wrong code through', async () => {
    mocks.session.attemptFirstFactorVerification.mockRejectedValueOnce(clerkError('form_code_incorrect'));
    await openEmailChange();

    await confirmIdentity();

    expect(screen.getByText(/Ten kod się nie zgadza/)).toBeTruthy();
    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();

    await typeCode('65432');
    expect(screen.queryByText(/Ten kod się nie zgadza/)).toBeNull();
    await typeCode('654321');

    expect(screen.getByLabelText('Nowy e-mail')).toBeTruthy();
  });

  it('does not continue when Clerk has not finished the check', async () => {
    mocks.session.attemptFirstFactorVerification.mockResolvedValue({ status: 'needs_second_factor' });
    await openEmailChange();

    await confirmIdentity();

    expect(alertText()).toBe('Coś poszło nie tak. Spróbuj ponownie za chwilę.');
    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();
  });

  it('stays on the first step when the code could not be sent', async () => {
    mocks.session.prepareFirstFactorVerification.mockRejectedValue(clerkError('too_many_requests'));
    await openEmailChange();

    await click('Wyślij kod');

    expect(alertText()).toBe('Za dużo prób. Odczekaj chwilę i spróbuj ponownie.');
    expect(screen.queryByLabelText('Kod z e-maila')).toBeNull();
  });

  it('sends another code to the current email after a pause', async () => {
    vi.useFakeTimers();
    try {
      await openEmailChange();
      await click('Wyślij kod');
      for (let second = 0; second < 30; second++) await act(async () => vi.advanceTimersByTime(1000));

      await click('Wyślij ponownie');

      expect(mocks.session.prepareFirstFactorVerification).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Nowy kod wyślesz za 30 s')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts the current password when the old inbox is out of reach', async () => {
    await openEmailChange();
    await click('Potwierdź hasłem');
    await click('Potwierdź');
    expect(screen.getByText('Wpisz obecne hasło.')).toBeTruthy();
    expect(mocks.session.attemptFirstFactorVerification).not.toHaveBeenCalled();
    mocks.session.attemptFirstFactorVerification.mockRejectedValueOnce(clerkError('form_password_incorrect'));
    type('Obecne hasło', 'wrong password');
    await click('Potwierdź');
    expect(screen.getByText('To nie jest Twoje obecne hasło. Wpisz je jeszcze raz.')).toBeTruthy();
    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();

    type('Obecne hasło', 'old password');
    await click('Potwierdź');

    expect(mocks.session.attemptFirstFactorVerification).toHaveBeenLastCalledWith({ strategy: 'password', password: 'old password' });
    expect(screen.getByLabelText('Nowy e-mail')).toBeTruthy();
  });

  it('shows an error that belongs to no field on the current step', async () => {
    mocks.session.attemptFirstFactorVerification.mockRejectedValue(clerkError('form_password_pwned'));
    await openEmailChange();
    await click('Potwierdź hasłem');
    type('Obecne hasło', 'leaked password');

    await click('Potwierdź');

    expect(alertText()).toBe('To hasło wyciekło kiedyś z innego serwisu. Wybierz inne.');
  });

  it('offers only the code to an account without a password', async () => {
    fakeClerkUser({ passwordEnabled: false });
    await openEmailChange();
    expect(screen.queryByRole('button', { name: 'Potwierdź hasłem' })).toBeNull();

    await click('Wyślij kod');

    expect(screen.queryByRole('button', { name: 'Potwierdź hasłem' })).toBeNull();
  });

  it('goes back one step at a time and asks again after leaving', async () => {
    const goBack = () => act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Wróć' })[1]);
    });
    await openEmailChange();
    await click('Potwierdź hasłem');
    await click('Potwierdź kodem z e-maila');
    await click('Wyślij kod');
    await goBack();
    expect(screen.getByRole('button', { name: 'Wyślij kod' })).toBeTruthy();
    await confirmIdentity();
    await goBack();
    expect(screen.getAllByRole('button', { name: 'Wróć' })).toHaveLength(1);

    await click(/^E-mail/);

    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();
    expect(screen.getByRole('button', { name: 'Wyślij kod' })).toBeTruthy();
  });
});

describe('changing the email', () => {
  it('confirms the new email with a code before it replaces the old one', async () => {
    const { user, oldAddress, newAddress } = fakeClerkUser();
    mocks.refreshUser.mockResolvedValue({ email: 'nowa@example.com' });

    await sendCodeTo(' nowa@example.com ');

    expect(user.createEmailAddress).toHaveBeenCalledWith({ email: 'nowa@example.com' });
    expect(newAddress.prepareVerification).toHaveBeenCalledWith({ strategy: 'email_code' });
    expect(screen.getByText('nowa@example.com')).toBeTruthy();
    expect(user.update).not.toHaveBeenCalled();

    await typeCode('123456');

    expect(newAddress.attemptVerification).toHaveBeenCalledWith({ code: '123456' });
    expect(user.update).toHaveBeenCalledWith({ primaryEmailAddressId: 'new' });
    expect(oldAddress.destroy).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toBe('E-mail zmieniony. Od teraz loguj się nowym adresem.');
    expect(screen.queryByLabelText('Kod z e-maila')).toBeNull();
  });

  it('asks for a correct address different from the current one', async () => {
    const { user } = fakeClerkUser();

    await sendCodeTo('');
    expect(screen.getByText('Wpisz adres e-mail.')).toBeTruthy();
    type('Nowy e-mail', 'nowa@');
    await click('Wyślij kod');
    expect(screen.getByText(/To nie wygląda na adres e-mail/)).toBeTruthy();
    type('Nowy e-mail', 'OLA@example.com');
    await click('Wyślij kod');

    expect(screen.getByText('To Twój obecny e-mail. Wpisz inny adres.')).toBeTruthy();
    expect(user.createEmailAddress).not.toHaveBeenCalled();
  });

  it.each([
    ['form_identifier_exists', 'Ten e-mail należy do innego konta. Wpisz inny adres.'],
    ['form_param_format_invalid', 'To nie wygląda na adres e-mail. Sprawdź, czy jest w nim @ i domena.'],
    ['too_many_requests', 'Za dużo prób. Odczekaj chwilę i spróbuj ponownie.'],
  ])('explains the %s error', async (code, message) => {
    const { user } = fakeClerkUser();
    user.createEmailAddress.mockRejectedValue(clerkError(code));

    await sendCodeTo('nowa@example.com');

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByLabelText('Nowy e-mail')).toBeTruthy();
  });

  it('keeps the old email after a wrong code and lets the user correct it', async () => {
    const { user, newAddress } = fakeClerkUser();
    mocks.refreshUser.mockResolvedValue({ email: 'nowa@example.com' });
    newAddress.attemptVerification.mockRejectedValueOnce(clerkError('form_code_incorrect'));
    await sendCodeTo('nowa@example.com');

    await typeCode('111111');

    expect(screen.getByText(/Ten kod się nie zgadza/)).toBeTruthy();
    expect(user.update).not.toHaveBeenCalled();

    await typeCode('123456');

    expect(user.update).toHaveBeenCalledOnce();
  });

  it('says the address was taken while the code was on its way', async () => {
    const { newAddress } = fakeClerkUser();
    newAddress.attemptVerification.mockRejectedValue(clerkError('form_identifier_exists'));
    await sendCodeTo('nowa@example.com');

    await typeCode('123456');

    expect(alertText()).toBe('Ten e-mail należy do innego konta. Wpisz inny adres.');
  });

  it('does not ask for the code again when only the last step failed', async () => {
    const { user, newAddress } = fakeClerkUser();
    mocks.refreshUser.mockResolvedValue({ email: 'nowa@example.com' });
    user.update.mockRejectedValueOnce(clerkError('internal_error'));
    await sendCodeTo('nowa@example.com');
    await typeCode('123456');
    expect(alertText()).toBe('Coś poszło nie tak. Spróbuj ponownie za chwilę.');

    await click('Potwierdź');

    expect(newAddress.attemptVerification).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toMatch(/^E-mail zmieniony/);
  });

  it('sends the code again after a pause', async () => {
    vi.useFakeTimers();
    try {
      const { newAddress } = fakeClerkUser();
      await sendCodeTo('nowa@example.com');
      expect(screen.getByText('Nowy kod wyślesz za 30 s')).toBeTruthy();
      for (let second = 0; second < 30; second++) await act(async () => vi.advanceTimersByTime(1000));

      await click('Wyślij ponownie');

      expect(newAddress.prepareVerification).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Nowy kod wyślesz za 30 s')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the unconfirmed address when the user goes back to change it', async () => {
    const { user, newAddress } = fakeClerkUser();
    await sendCodeTo('nowa@example.com');

    await click('Wpisz inny adres');

    expect((screen.getByLabelText('Nowy e-mail') as HTMLInputElement).value).toBe('nowa@example.com');
    expect(newAddress.destroy).toHaveBeenCalledOnce();
    expect(user.update).not.toHaveBeenCalled();
  });

  it('continues with an address left unconfirmed earlier', async () => {
    const { user } = fakeClerkUser();
    const pending = fakeAddress('pending', 'nowa@example.com');
    user.emailAddresses.push(pending);

    await sendCodeTo('Nowa@example.com');

    expect(user.createEmailAddress).not.toHaveBeenCalled();
    expect(pending.prepareVerification).toHaveBeenCalledOnce();
  });

  it('uses an address already confirmed on the account without a code', async () => {
    const { user } = fakeClerkUser();
    const confirmed = fakeAddress('google', 'google@example.com', { verified: true, linked: true });
    user.emailAddresses.push(confirmed);
    mocks.refreshUser.mockResolvedValue({ email: 'google@example.com' });

    await sendCodeTo('google@example.com');

    expect(confirmed.prepareVerification).not.toHaveBeenCalled();
    expect(user.update).toHaveBeenCalledWith({ primaryEmailAddressId: 'google' });
  });

  it('keeps the address connected to Google and says it still signs in', async () => {
    const { oldAddress } = fakeClerkUser({ linked: true });
    mocks.refreshUser.mockResolvedValue({ email: 'nowa@example.com' });
    await sendCodeTo('nowa@example.com');

    await typeCode('123456');

    expect(oldAddress.destroy).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('E-mail zmieniony. Adresem ola@example.com nadal możesz się logować.');
  });

  it('says the old address still signs in when it could not be removed', async () => {
    const { oldAddress } = fakeClerkUser();
    oldAddress.destroy.mockRejectedValue(clerkError('internal_error'));
    mocks.refreshUser.mockResolvedValue({ email: 'nowa@example.com' });
    await sendCodeTo('nowa@example.com');

    await typeCode('123456');

    expect(screen.getByRole('status').textContent).toMatch(/nadal możesz się logować/);
  });

  it('brings the old email back when another Mealories account uses the new one', async () => {
    const { user, oldAddress, newAddress } = fakeClerkUser();
    mocks.refreshUser.mockResolvedValue({ email: 'ola@example.com' });
    await sendCodeTo('nowa@example.com');

    await typeCode('123456');

    expect(user.update).toHaveBeenLastCalledWith({ primaryEmailAddressId: 'old' });
    expect(newAddress.destroy).toHaveBeenCalledOnce();
    expect(oldAddress.destroy).not.toHaveBeenCalled();
    expect(screen.getByText('Ten e-mail należy do innego konta. Wpisz inny adres.')).toBeTruthy();
    expect(screen.getByLabelText('Nowy e-mail')).toBeTruthy();
  });

  it('says when the new email will show up if the app could not refresh', async () => {
    fakeClerkUser();
    mocks.refreshUser.mockRejectedValue(new TypeError('Failed to fetch'));
    await sendCodeTo('nowa@example.com');

    await typeCode('123456');

    expect(screen.getByRole('status').textContent).toBe('E-mail zmieniony. Nowy adres pokaże się po ponownym otwarciu aplikacji.');
  });

  it('continues after Clerk asks to confirm the identity', async () => {
    const { user, newAddress } = fakeClerkUser();
    user.createEmailAddress.mockRejectedValueOnce(clerkError('session_reverification_required'));
    mocks.reverify.mockResolvedValue(undefined);

    await sendCodeTo('nowa@example.com');

    expect(user.createEmailAddress).toHaveBeenCalledTimes(2);
    expect(newAddress.prepareVerification).toHaveBeenCalledOnce();
  });

  it('says nothing changed when the identity check is closed', async () => {
    const { user } = fakeClerkUser();
    user.createEmailAddress.mockRejectedValue(clerkError('session_reverification_required'));
    mocks.reverify.mockRejectedValue({ code: 'reverification_cancelled' });

    await sendCodeTo('nowa@example.com');

    expect(alertText()).toBe('Nic nie zmieniliśmy. Aby kontynuować, spróbuj ponownie i potwierdź, że to Ty.');
  });

  it('returns to the account without changing anything', async () => {
    const { user } = fakeClerkUser();
    await openEmailChange();
    await confirmIdentity();

    fireEvent.click(screen.getAllByRole('button', { name: 'Wróć' })[1]);

    expect(screen.queryByLabelText('Nowy e-mail')).toBeNull();
    expect(user.createEmailAddress).not.toHaveBeenCalled();
  });

  it('does not bring up the autofill bar above the keyboard', async () => {
    await openEmailChange();
    await confirmIdentity();

    const field = screen.getByLabelText('Nowy e-mail');
    expect(field.getAttribute('type')).toBe('search');
    expect(field.getAttribute('autocomplete')).toBe('off');
    expect(field.getAttribute('inputmode')).toBe('email');
  });
});

describe('changing the password', () => {
  it('changes the password after checking the current one and signs out other devices', async () => {
    const { user } = fakeClerkUser();

    await submitPassword('old password', 'new password');

    expect(user.updatePassword).toHaveBeenCalledWith({
      currentPassword: 'old password',
      newPassword: 'new password',
      signOutOfOtherSessions: true,
    });
    expect(screen.getByRole('status').textContent).toBe('Hasło zmienione. Na innych urządzeniach zaloguj się nim ponownie.');
  });

  it('asks for both passwords and a new one that is long enough and different', async () => {
    const { user } = fakeClerkUser();

    await submitPassword('', 'short');
    expect(screen.getByText('Wpisz obecne hasło.')).toBeTruthy();
    expect(screen.getByText('Hasło musi mieć co najmniej 8 znaków.')).toBeTruthy();
    type('Obecne hasło', 'same password');
    type('Nowe hasło', 'same password');
    await click('Zmień hasło');

    expect(screen.getByText('Nowe hasło jest takie samo jak obecne. Wybierz inne.')).toBeTruthy();
    expect(user.updatePassword).not.toHaveBeenCalled();
  });

  it.each([
    ['form_password_incorrect', 'Obecne hasło', 'To nie jest Twoje obecne hasło. Wpisz je jeszcze raz.'],
    ['form_password_validation_failed', 'Obecne hasło', 'To nie jest Twoje obecne hasło. Wpisz je jeszcze raz.'],
    ['form_password_pwned', 'Nowe hasło', 'To hasło wyciekło kiedyś z innego serwisu. Wybierz inne.'],
    ['form_password_matches_identifier', 'Nowe hasło', 'Hasło nie może być takie samo jak Twój e-mail. Wybierz inne.'],
    ['form_password_size_in_bytes_exceeded', 'Nowe hasło', 'To hasło jest za długie. Wybierz krótsze.'],
  ])('shows the %s error at the right field', async (code, label, message) => {
    const { user } = fakeClerkUser();
    user.updatePassword.mockRejectedValue(clerkError(code));

    await submitPassword('old password', 'new password');

    const field = screen.getByLabelText(label);
    expect(document.getElementById(field.getAttribute('aria-describedby')!.split(' ')[0])?.textContent).toBe(message);
  });

  it('stays open until the change is finished', async () => {
    const { user } = fakeClerkUser();
    let finish = () => {};
    user.updatePassword.mockReturnValue(new Promise(resolve => { finish = () => resolve(user); }));
    await submitPassword('old password', 'new password');
    const back = screen.getAllByRole('button', { name: 'Wróć' })[1];

    fireEvent.click(back);
    expect(screen.getByLabelText('Nowe hasło')).toBeTruthy();
    await act(async () => finish());

    expect(screen.getByRole('status').textContent).toMatch(/^Hasło zmienione/);
  });

  it('returns to the account without changing the password', async () => {
    const { user } = fakeClerkUser();
    openAccount();
    await click('Hasło');

    fireEvent.click(screen.getAllByRole('button', { name: 'Wróć' })[1]);

    expect(screen.queryByLabelText('Nowe hasło')).toBeNull();
    expect(user.updatePassword).not.toHaveBeenCalled();
  });

  it('shows an error that belongs to no field', async () => {
    const { user } = fakeClerkUser();
    user.updatePassword.mockRejectedValue(clerkError('too_many_requests'));

    await submitPassword('old password', 'new password');

    expect(alertText()).toBe('Za dużo prób. Odczekaj chwilę i spróbuj ponownie.');
  });

  it('keeps the password set during the identity check', async () => {
    const { user } = fakeClerkUser();
    user.updatePassword.mockRejectedValue(clerkError('session_reverification_required'));
    mocks.reverify.mockResolvedValue({ passwordReset: { newPassword: 'other password', signOutOfOtherSessions: true } });

    await submitPassword('old password', 'new password');

    expect(user.updatePassword).toHaveBeenCalledOnce();
    expect(user.reload).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toBe('Zapisaliśmy hasło ustawione podczas potwierdzania tożsamości.');
  });

  it('explains why there is no password on an account that uses Google', () => {
    fakeClerkUser({ passwordEnabled: false });

    openAccount();

    expect(screen.getByText('Logujesz się przez Google')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Hasło/ })).toBeNull();
  });
});
