import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppSettingsPage } from './AppSettingsPage';
import { getLanguage } from '../../i18n';
import { readHeightUnit } from './settingsFormat';

const mocks = vi.hoisted(() => ({
  withdrawHealthConsent: vi.fn(),
  applyProfile: vi.fn(),
  saveProfile: vi.fn(),
  saveLanguage: vi.fn(),
  navigate: vi.fn(),
  profile: null as Record<string, unknown> | null,
}));

vi.mock('../../lib/apiClient', () => ({
  api: {
    profile: { withdrawHealthConsent: mocks.withdrawHealthConsent },
    account: { saveLanguage: mocks.saveLanguage },
  },
}));

vi.mock('../../lib/AppDataContext', () => ({
  useAppData: () => ({ profile: mocks.profile, applyProfile: mocks.applyProfile, saveProfile: mocks.saveProfile }),
}));

vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

const renderPage = () => render(<MemoryRouter><AppSettingsPage depth={1} onBack={vi.fn()} /></MemoryRouter>);

beforeEach(() => {
  mocks.profile = { target_kcal: 2000, health_consent_at: '2026-12-09T10:00:00Z' };
  mocks.withdrawHealthConsent.mockResolvedValue({ target_kcal: null, health_consent_at: null });
  mocks.saveProfile.mockResolvedValue({});
  mocks.saveLanguage.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('AppSettingsPage', () => {
  it('links to the privacy policy', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Polityka prywatności/ }));

    expect(mocks.navigate).toHaveBeenCalledWith('/privacy');
  });

  it('links to the terms of service', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Regulamin/ }));

    expect(mocks.navigate).toHaveBeenCalledWith('/terms');
  });

  it('shows when the health data consent was given', () => {
    renderPage();

    expect(screen.getByText('Zgoda na dane o zdrowiu')).toBeTruthy();
    expect(screen.getByText('Udzielona 9 grudnia 2026')).toBeTruthy();
  });

  it('hides the consent rows when there is no consent', () => {
    mocks.profile = { target_kcal: 2000, health_consent_at: null };
    renderPage();

    expect(screen.queryByText('Zgoda na dane o zdrowiu')).toBeNull();
    expect(screen.queryByRole('button', { name: /Wycofaj zgodę/ })).toBeNull();
  });

  it('withdraws the consent after confirmation and goes back to the setup', async () => {
    localStorage.setItem('mp_onboarding_draft', JSON.stringify({ step: 'result', healthConsent: true }));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Wycofaj zgodę na dane o zdrowiu/ }));
    const sheet = within(screen.getByRole('alertdialog'));
    expect(sheet.getByText('Wycofać zgodę na dane o zdrowiu?')).toBeTruthy();
    await act(async () => {
      fireEvent.click(sheet.getByRole('button', { name: 'Wycofaj zgodę' }));
    });

    expect(mocks.withdrawHealthConsent).toHaveBeenCalledOnce();
    expect(mocks.applyProfile).toHaveBeenCalledWith({ target_kcal: null, health_consent_at: null });
    expect(localStorage.getItem('mp_onboarding_draft')).toBeNull();
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding');
  });

  it('keeps the consent when the confirmation is cancelled', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Wycofaj zgodę na dane o zdrowiu/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Anuluj' }));

    expect(mocks.withdrawHealthConsent).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('tells the user when withdrawing the consent fails', async () => {
    mocks.withdrawHealthConsent.mockRejectedValue(new Error('Server error (500)'));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Wycofaj zgodę na dane o zdrowiu/ }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wycofaj zgodę' }));
    });

    expect(screen.getByRole('alert').textContent).toBe('Nie udało się wycofać zgody. Spróbuj ponownie.');
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.applyProfile).not.toHaveBeenCalled();
  });

  it('shows kitchen measures as fractions unless the account chose decimals', () => {
    renderPage();
    expect(screen.getByRole('radio', { name: 'Ułamki (¼ łyżki)' }).getAttribute('aria-checked')).toBe('true');
    cleanup();

    mocks.profile = { ...mocks.profile, kitchen_fractions: false };
    renderPage();
    expect(screen.getByRole('radio', { name: 'Liczby dziesiętne (0.25 łyżki)' }).getAttribute('aria-checked')).toBe('true');
  });

  it('saves the chosen amount format in the account', async () => {
    renderPage();

    await act(async () => fireEvent.click(screen.getByRole('radio', { name: 'Liczby dziesiętne (0.25 łyżki)' })));

    expect(mocks.saveProfile).toHaveBeenCalledWith({ kitchen_fractions: false });
    expect(screen.getByRole('radio', { name: 'Liczby dziesiętne (0.25 łyżki)' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the previous amount format when saving fails', async () => {
    mocks.saveProfile.mockRejectedValue(new Error('offline'));
    renderPage();

    await act(async () => fireEvent.click(screen.getByRole('radio', { name: 'Liczby dziesiętne (0.25 łyżki)' })));

    expect(screen.getByRole('alert').textContent).toBe('Nie udało się zapisać ustawienia. Spróbuj ponownie.');
    expect(screen.getByRole('radio', { name: 'Ułamki (¼ łyżki)' }).getAttribute('aria-checked')).toBe('true');
  });

  it('remembers the chosen height unit', () => {
    renderPage();

    fireEvent.click(screen.getByRole('radio', { name: 'Stopy i cale (ft, in)' }));

    expect(readHeightUnit()).toBe('ft');
    expect(screen.getByRole('radio', { name: 'Stopy i cale (ft, in)' }).getAttribute('aria-checked')).toBe('true');
  });

  it('shows English as the app language when the device language was English', () => {
    localStorage.setItem('mp_language', 'en');
    renderPage();

    const select = screen.getByRole('combobox', { name: 'App' }) as HTMLSelectElement;

    expect(select.value).toBe('en');
    expect(select.selectedOptions[0].textContent).toBe('English');
  });

  it('does not ask about the product language yet', () => {
    renderPage();

    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('saves the chosen language on the account before switching to it', async () => {
    renderPage();

    await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'Aplikacja' }), { target: { value: 'en' } }));

    expect(mocks.saveLanguage).toHaveBeenCalledWith('en');
    expect(getLanguage()).toBe('en');
  });

  it('does not take another language while the last one is being saved', async () => {
    let finish = () => {};
    mocks.saveLanguage.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    renderPage();
    const select = screen.getByRole('combobox', { name: 'Aplikacja' }) as HTMLSelectElement;

    fireEvent.change(select, { target: { value: 'en' } });
    expect(select.disabled).toBe(true);

    await act(async () => finish());
  });

  it('keeps the previous language when saving it fails', async () => {
    mocks.saveLanguage.mockRejectedValue(new Error('offline'));
    renderPage();

    await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'Aplikacja' }), { target: { value: 'en' } }));

    expect(screen.getByRole('alert').textContent).toBe('Nie udało się zapisać ustawienia. Spróbuj ponownie.');
    expect((screen.getByRole('combobox', { name: 'Aplikacja' }) as HTMLSelectElement).value).toBe('pl');
    expect(getLanguage()).toBe('pl');
  });
});
