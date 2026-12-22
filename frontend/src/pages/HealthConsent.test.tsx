import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HealthConsent } from './HealthConsent';

const mocks = vi.hoisted(() => ({
  giveHealthConsent: vi.fn(),
  applyProfile: vi.fn(),
  onLogout: vi.fn(),
  navigate: vi.fn(),
  deleteAccount: vi.fn(),
  onAccountDeleted: vi.fn(),
}));

vi.mock('@clerk/react', () => ({ useUser: () => ({ user: null }), useSession: () => ({ session: null }) }));

vi.mock('../lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/apiClient')>()),
  api: { profile: { giveHealthConsent: mocks.giveHealthConsent }, account: { delete: mocks.deleteAccount } },
}));

vi.mock('../lib/AppDataContext', () => ({
  useAppData: () => ({
    user: { userId: 'user-1', email: 'ola@example.com' },
    applyProfile: mocks.applyProfile,
    onLogout: mocks.onLogout,
    onAccountDeleted: mocks.onAccountDeleted,
  }),
}));

vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

const renderPage = () => render(<MemoryRouter><HealthConsent /></MemoryRouter>);
const saveButton = () => screen.getByRole('button', { name: /Zapisz zgodę|Zapisywanie/ }) as HTMLButtonElement;
const consentBox = () => screen.getByRole('checkbox', { name: /Zgadzam się/ }) as HTMLInputElement;

beforeEach(() => {
  mocks.giveHealthConsent.mockResolvedValue({ target_kcal: 2000, health_consent_at: '2026-12-09T10:00:00Z' });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('HealthConsent', () => {
  it('explains why consent is needed and that the plan stays the same', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Potrzebujemy Twojej zgody');
    expect(screen.getByText(/Twój plan i cele zostają bez zmian/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Polityka prywatności' }).getAttribute('href')).toBe('/privacy');
    expect(consentBox().checked).toBe(false);
    expect(saveButton().disabled).toBe(true);
  });

  it('saves the consent and goes back to the plan without changing the profile', async () => {
    renderPage();

    fireEvent.click(consentBox());
    await act(async () => {
      fireEvent.click(saveButton());
    });

    expect(mocks.giveHealthConsent).toHaveBeenCalledOnce();
    expect(mocks.applyProfile).toHaveBeenCalledWith({ target_kcal: 2000, health_consent_at: '2026-12-09T10:00:00Z' });
    expect(mocks.navigate).toHaveBeenCalledWith('/');
  });

  it('blocks the button while saving', async () => {
    let resolveSave: (value: unknown) => void = () => {};
    mocks.giveHealthConsent.mockReturnValue(new Promise(resolve => {
      resolveSave = resolve;
    }));
    renderPage();

    fireEvent.click(consentBox());
    fireEvent.click(saveButton());

    expect(saveButton().disabled).toBe(true);
    expect(saveButton().textContent).toContain('Zapisywanie');
    await act(async () => {
      resolveSave({});
    });
    expect(mocks.navigate).toHaveBeenCalledWith('/');
  });

  it('tells the user when the consent cannot be saved', async () => {
    mocks.giveHealthConsent.mockRejectedValue(new Error('Server error (500)'));
    renderPage();

    fireEvent.click(consentBox());
    await act(async () => {
      fireEvent.click(saveButton());
    });

    expect(screen.getByRole('alert').textContent).toBe('Nie udało się zapisać zgody. Spróbuj ponownie.');
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(saveButton().disabled).toBe(false);
  });

  it('lets the user sign out instead', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Wyloguj się' }));

    expect(mocks.onLogout).toHaveBeenCalledOnce();
  });

  it('lets the user delete the account without giving consent', async () => {
    mocks.deleteAccount.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Konto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Usuń konto' }));
    const sheet = within(screen.getByRole('alertdialog'));
    fireEvent.click(sheet.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(sheet.getByRole('button', { name: 'Usuń konto' }));
    });

    expect(mocks.deleteAccount).toHaveBeenCalledOnce();
    expect(mocks.onAccountDeleted).toHaveBeenCalledOnce();
    expect(mocks.giveHealthConsent).not.toHaveBeenCalled();
  });

  it('goes back from the account to the consent', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Konto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));

    expect(screen.queryByRole('region', { name: 'Konto' })).toBeNull();
    expect(consentBox()).toBeTruthy();
  });
});
