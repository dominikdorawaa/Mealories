import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { OnboardingImport } from './OnboardingImport';
import { t } from '../i18n';

const mocks = vi.hoisted(() => ({ quota: vi.fn(), start: vi.fn(), list: vi.fn(), dismiss: vi.fn() }));

vi.mock('../lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/apiClient')>()),
  api: { auth: { getUser: () => ({ userId: 'user-1' }) }, recipeImports: mocks },
}));

const OMELETTE = { name: 'Omlet', portions: 2, prep_time: 15, image_url: null, steps: [], ingredients: [] };
const job = (id: string, status: string, rest = {}) => ({ id, status, recipes: [], error: null, created_at: '', ...rest });
const ready = (id: string, name: string) => job(id, 'READY', { recipes: [{ index: 0, recipe: { ...OMELETTE, name } }] });

function FormScreen() {
  const { importedRecipe, importReview } = useLocation().state as { importedRecipe: { name: string }; importReview: { total: number } };
  return <p>{`form with ${importedRecipe.name} of ${importReview.total}`}</p>;
}

function renderScreen() {
  render(
    <MemoryRouter initialEntries={['/onboarding/import']}>
      <Routes>
        <Route path="/" element={<p>plan screen</p>} />
        <Route path="/onboarding/import" element={<OnboardingImport />} />
        <Route path="/recipes" element={<p>recipes screen</p>} />
        <Route path="/add-recipe" element={<FormScreen />} />
      </Routes>
    </MemoryRouter>
  );
}

function importLinks() {
  fireEvent.change(screen.getByLabelText(t('recipeImport.field')), { target: { value: 'https://a.pl/1 https://b.pl/2' } });
  fireEvent.click(screen.getByRole('button', { name: t('recipeImport.add') }));
}

beforeEach(() => {
  mocks.quota.mockResolvedValue({ remaining: 15, limit: 15, resets_at: '2099-01-01T00:00:00Z', available: true });
  mocks.list.mockResolvedValue({ imports: [], quota: null });
  mocks.dismiss.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('OnboardingImport', () => {
  it('explains importing and can be skipped', async () => {
    renderScreen();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Masz już swoje przepisy?');
    expect(await screen.findByText('Zostało 15 importów na dziś')).toBeTruthy();
    expect(screen.getByText('Dodajesz zdjęcia lub linki')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pomiń' }));

    expect(screen.getByText('plan screen')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('imports several recipes and opens the finished ones for review', async () => {
    renderScreen();
    await screen.findByText('Zostało 15 importów na dziś');
    importLinks();
    const submit = await screen.findByRole('button', { name: 'Importuj 2 przepisy' });
    mocks.start.mockResolvedValueOnce(job('job-1', 'QUEUED')).mockResolvedValueOnce(job('job-2', 'QUEUED'));
    mocks.list.mockResolvedValue({ imports: [ready('job-1', 'Omlet'), ready('job-2', 'Zupa')], quota: null });
    fireEvent.click(submit);

    expect(await screen.findByText('Czytamy Twoje przepisy')).toBeTruthy();
    expect(await screen.findByText('Zupa')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sprawdź przepisy' }));

    expect(await screen.findByText('form with Omlet of 2')).toBeTruthy();
  });

  it('lets the user enter the app while recipes are being read', async () => {
    mocks.list.mockResolvedValue({ imports: [job('job-1', 'READING')], quota: null });
    renderScreen();

    expect(await screen.findByText(t('recipeImport.stage.READING'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sprawdź przepisy' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Przejdź do aplikacji' }));

    expect(screen.getByText('recipes screen')).toBeTruthy();
  });

  it('goes back to adding recipes when every import failed and was dismissed', async () => {
    mocks.list.mockResolvedValue({ imports: [job('job-1', 'FAILED', { error: 'Strona nie działa.' })], quota: null });
    renderScreen();
    expect(await screen.findByText('Strona nie działa.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImports.dismiss') }));

    expect(await screen.findByText('Masz już swoje przepisy?')).toBeTruthy();
    await waitFor(() => expect(mocks.dismiss).toHaveBeenCalledWith('job-1'));
  });

  it('shows why an import could not start', async () => {
    mocks.start.mockRejectedValue(new Error('offline'));
    renderScreen();
    fireEvent.change(screen.getByLabelText(t('recipeImport.field')), { target: { value: 'https://a.pl/1' } });
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.submit') }));

    expect(await screen.findByText(t('recipeImport.failed'))).toBeTruthy();
  });
});
