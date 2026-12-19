import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  fireEvent.click(screen.getByRole('button', { name: /W internecie/ }));
  fireEvent.change(screen.getByLabelText('Wklej linki'), { target: { value: 'https://a.pl/1 https://b.pl/2' } });
  fireEvent.click(screen.getByRole('button', { name: t('recipeImport.add') }));
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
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
  it('asks where the recipes are and can be skipped', () => {
    renderScreen();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Gdzie masz swoje przepisy?');
    fireEvent.click(screen.getByRole('button', { name: 'Pomiń' }));

    expect(screen.getByText('plan screen')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it.each([
    [/W galerii telefonu/, 'recipe-import-gallery'],
    [/W pliku PDF/, 'recipe-import-pdf'],
  ])('opens the right picker for %s', (name, input) => {
    renderScreen();
    const click = vi.spyOn(screen.getByTestId(input), 'click');

    fireEvent.click(screen.getByRole('button', { name }));

    expect(click).toHaveBeenCalledOnce();
  });

  it('collects one photo after another before importing', async () => {
    renderScreen();
    const addPhoto = () => fireEvent.change(screen.getByTestId('recipe-import-gallery'), { target: { files: [new File(['photo'], 'page.png', { type: 'image/png' })] } });
    addPhoto();
    fireEvent.click(await screen.findByRole('button', { name: t('recipeImport.addMore') }));
    addPhoto();

    expect(await screen.findByRole('button', { name: 'Importuj 2 przepisy' })).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('goes back from pasting links to the sources', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: /W internecie/ }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Przepisy z internetu');
    fireEvent.click(screen.getByRole('button', { name: t('settings.back') }));

    expect(screen.getByRole('button', { name: /W internecie/ })).toBeTruthy();
  });

  it('imports text pasted from phone notes', async () => {
    renderScreen();
    mocks.start.mockResolvedValue(job('job-1', 'QUEUED'));
    fireEvent.click(screen.getByRole('button', { name: /W notatkach w telefonie/ }));
    expect(screen.getByText('Możesz wkleić kilka przepisów naraz.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Wklej tekst z notatek'), { target: { value: 'Omlet\n3 jajka\n\nZupa\n1 marchew' } });
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.add') }));
    fireEvent.click(await screen.findByRole('button', { name: 'Importuj' }));

    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith({ text: 'Omlet\n3 jajka\n\nZupa\n1 marchew' }));
  });

  it('shortens the name of a long text pasted as one line', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: /W notatkach w telefonie/ }));
    fireEvent.change(screen.getByLabelText('Wklej tekst z notatek'), { target: { value: 'Wymieszaj mąkę z mlekiem. '.repeat(90) } });
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.add') }));

    const name = (await screen.findByRole('checkbox')).getAttribute('aria-label') ?? '';
    expect(name.startsWith('Wymieszaj mąkę z mlekiem.')).toBe(true);
    expect(name.length).toBeLessThanOrEqual(80);
  });

  it('tells the user not to wait and lets them enter the app first', async () => {
    renderScreen();
    importLinks();
    const submit = await screen.findByRole('button', { name: 'Importuj 2 przepisy' });
    mocks.start.mockResolvedValueOnce(job('job-1', 'QUEUED')).mockResolvedValueOnce(job('job-2', 'QUEUED'));
    mocks.list.mockResolvedValue({ imports: [job('job-1', 'READING'), job('job-2', 'QUEUED')], quota: null });
    fireEvent.click(submit);

    expect(await screen.findByText('Nie musisz czekać')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sprawdź/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Przejdź do aplikacji' }));

    expect(screen.getByText('recipes screen')).toBeTruthy();
  });

  it('offers the finished recipes while others are still being read', async () => {
    mocks.list.mockResolvedValue({ imports: [ready('job-1', 'Omlet'), job('job-2', 'READING')], quota: null });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Sprawdź gotowe' }));

    expect(await screen.findByText('form with Omlet of 1')).toBeTruthy();
  });

  it('opens the review when everything is ready or leaves it for later', async () => {
    mocks.list.mockResolvedValue({ imports: [ready('job-1', 'Omlet'), ready('job-2', 'Zupa')], quota: null });
    renderScreen();
    expect(await screen.findByText('Przepisy są gotowe')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sprawdzę później' }));
    expect(screen.getByText('recipes screen')).toBeTruthy();
    cleanup();

    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Sprawdź przepisy' }));
    expect(await screen.findByText('form with Omlet of 2')).toBeTruthy();
  });

  it('goes back to the sources when every import failed and was dismissed', async () => {
    mocks.list.mockResolvedValue({ imports: [job('job-1', 'FAILED', { error: 'Strona nie działa.' })], quota: null });
    renderScreen();
    expect(await screen.findByText('Nie udało się odczytać przepisów')).toBeTruthy();
    expect(screen.getByText('Strona nie działa.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImports.dismiss') }));

    expect(await screen.findByText('Gdzie masz swoje przepisy?')).toBeTruthy();
    await waitFor(() => expect(mocks.dismiss).toHaveBeenCalledWith('job-1'));
  });

  it('hides skipping while text is being pasted and asks before losing it', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: /W notatkach w telefonie/ }));
    expect(screen.queryByRole('button', { name: 'Pomiń' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Wklej tekst z notatek'), { target: { value: 'Omlet' } });
    fireEvent.click(screen.getByRole('button', { name: t('settings.back') }));
    fireEvent.click(screen.getByRole('button', { name: 'Pomiń' }));

    const sheet = within(screen.getByRole('alertdialog', { name: 'Pominąć dodawanie przepisów?' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Wróć' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /W notatkach w telefonie/ }));
    expect((screen.getByLabelText('Wklej tekst z notatek') as HTMLTextAreaElement).value).toBe('Omlet');
  });

  it('asks before skipping recipes that were added but not imported', async () => {
    renderScreen();
    importLinks();
    const addMore = await screen.findByRole('button', { name: t('recipeImport.addMore') });
    expect(screen.queryByRole('button', { name: 'Pomiń' })).toBeNull();
    fireEvent.click(addMore);
    fireEvent.click(screen.getByRole('button', { name: 'Pomiń' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Pomiń' }));

    expect(screen.getByText('plan screen')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('explains too many photos', async () => {
    renderScreen();
    const files = Array.from({ length: 11 }, (_, index) => new File(['photo'], `${index}.png`, { type: 'image/png' }));
    fireEvent.change(screen.getByTestId('recipe-import-gallery'), { target: { files } });

    expect(await screen.findByText('Możesz wybrać maksymalnie 10 zdjęć naraz.')).toBeTruthy();
  });
});
