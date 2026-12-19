import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import ImportRecipe from './ImportRecipe';
import { t } from '../i18n';
import { ApiError } from '../lib/apiClient';
import type { ImportedRecipe, ImportQuota, RecipeImportJob } from '../lib/recipeImport';
import { hasNewShare, loadSharedRecipe } from '../lib/sharedRecipe';
import { installShareCache, storeShare } from '../lib/shareFixtures';

const mocks = vi.hoisted(() => ({
  quota: vi.fn(),
  start: vi.fn(),
  get: vi.fn(),
  dismiss: vi.fn(),
  groupPhotos: vi.fn(),
  resizeRecipePhoto: vi.fn(),
  hasSession: vi.fn(() => true),
}));

vi.mock('../lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/apiClient')>()),
  api: { auth: { getUser: () => ({ userId: 'user-1' }) }, recipeImports: { quota: mocks.quota, start: mocks.start, get: mocks.get, dismiss: mocks.dismiss, groupPhotos: mocks.groupPhotos } },
  hasSession: mocks.hasSession,
}));

vi.mock('../lib/recipePhoto', () => ({
  resizeRecipePhoto: mocks.resizeRecipePhoto,
}));

const RESETS_AT = '2026-11-30T00:00:00Z';
const QUOTA: ImportQuota = { remaining: 3, limit: 5, resets_at: RESETS_AT, available: true };
const OMELETTE: ImportedRecipe = {
  name: 'Omlet',
  portions: 2,
  prep_time: 15,
  image_url: null,
  steps: [{ name: null, text: 'Roztrzep jajka.' }],
  ingredients: [{ name: 'Jajka', amount: 3, unit: 'piece', product: null }],
};
const PANCAKES: ImportedRecipe = { ...OMELETTE, name: 'Naleśniki' };
const QUEUED: RecipeImportJob = { id: 'job-1', status: 'QUEUED', recipes: [], error: null, created_at: '2026-11-29T21:30:00Z' };
const READY: RecipeImportJob = { ...QUEUED, status: 'READY', recipes: [{ index: 0, recipe: OMELETTE }] };

function FormScreen() {
  const location = useLocation();
  const state = location.state as { importedRecipe?: ImportedRecipe; importJob?: { id: string; index: number }; importReview?: { position: number; total: number } } | null;
  const review = state?.importReview && state.importReview.total > 1 ? ` (${state.importReview.position}/${state.importReview.total})` : '';
  return <p>{`form with ${state?.importedRecipe?.name} from ${state?.importJob?.id} #${state?.importJob?.index}${review}`}</p>;
}

function renderImport(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={['/recipes', { pathname: '/import-recipe', state }]} initialIndex={1}>
      <Routes>
        <Route path="/recipes" element={<p>recipes screen</p>} />
        <Route path="/import-recipe" element={<ImportRecipe />} />
        <Route path="/add-recipe" element={<FormScreen />} />
      </Routes>
    </MemoryRouter>
  );
}

function enterText(value: string) {
  fireEvent.change(screen.getByLabelText(t('recipeImport.field')), { target: { value } });
}

function currentStep() {
  return document.querySelector('[aria-current="step"]')?.textContent;
}

function pickPhoto(testId = 'recipe-import-gallery') {
  const file = new File(['photo'], 'screenshot.png', { type: 'image/png' });
  fireEvent.change(screen.getByTestId(testId), { target: { files: [file] } });
  return file;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-11-29T21:30:00Z'));
  mocks.quota.mockResolvedValue(QUOTA);
  mocks.resizeRecipePhoto.mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }));
  mocks.start.mockResolvedValue(QUEUED);
  mocks.get.mockResolvedValue(READY);
  mocks.dismiss.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('ImportRecipe', () => {
  it('opens another import requested while the screen is open', async () => {
    mocks.get.mockImplementation(async (id: string) => ({ ...READY, id, status: id === 'job-2' ? 'READY' : 'READING' }));
    function Notification() {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/import-recipe', { state: { importId: 'job-2' } })}>tap notification</button>;
    }
    render(
      <MemoryRouter initialEntries={[{ pathname: '/import-recipe', state: { importId: 'job-1' } }]}>
        <Notification />
        <Routes>
          <Route path="/import-recipe" element={<ImportRecipe />} />
          <Route path="/add-recipe" element={<FormScreen />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('job-1'));

    fireEvent.click(screen.getByText('tap notification'));

    expect(await screen.findByText('form with Omlet from job-2 #0')).toBeTruthy();
  });

  it('goes to the recipe list when the opened import was already reviewed', async () => {
    mocks.get.mockResolvedValue({ ...READY, recipes: [] });

    renderImport({ importId: 'job-1' });

    expect(await screen.findByText('recipes screen')).toBeTruthy();
  });

  it('shows how many imports are left today', async () => {
    renderImport();

    expect(await screen.findByText('Zostały 3 importy na dziś')).toBeTruthy();
    expect(screen.getByText('3 z 5 na dziś')).toBeTruthy();
  });

  it('imports a resized photo and opens the filled form', async () => {
    renderImport();

    const file = pickPhoto();

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.resizeRecipePhoto).toHaveBeenCalledWith(file, 2000, 0.85);
    expect(mocks.start).toHaveBeenCalledWith({ photos: [expect.any(Blob)] });
  });

  it('imports from the camera too', async () => {
    renderImport();

    pickPhoto('recipe-import-camera');

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
  });

  it('ignores an empty file choice', async () => {
    renderImport();
    await screen.findByText('Zostały 3 importy na dziś');

    fireEvent.change(screen.getByTestId('recipe-import-gallery'), { target: { files: [] } });

    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('offers to import only after something is entered and can clear the field', () => {
    renderImport();

    expect(screen.getByText(t('recipeImport.hint'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('recipeImport.submit') })).toBeNull();
    enterText('Omlet z 3 jajek');
    expect(screen.getByRole('button', { name: t('recipeImport.submit') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.clear') }));

    expect((screen.getByLabelText(t('recipeImport.field')) as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByRole('button', { name: t('recipeImport.submit') })).toBeNull();
  });

  it.each([
    ['  Omlet z 3 jajek  ', 'Tekst przepisu', { text: 'Omlet z 3 jajek' }],
    [' www.kwestiasmaku.com/przepis/omlet ', 'kwestiasmaku.com', { url: 'https://www.kwestiasmaku.com/przepis/omlet' }],
    ['Zobacz! https://vm.tiktok.com/abc/', 'Film z TikToka', { url: 'https://vm.tiktok.com/abc/' }],
    ['https://youtu.be/abc', 'Film z YouTube', { url: 'https://youtu.be/abc' }],
    ['https://m.youtube.com/watch?v=abc', 'Film z YouTube', { url: 'https://m.youtube.com/watch?v=abc' }],
  ])('recognizes and imports %s', async (value, label, source) => {
    renderImport();

    enterText(value);
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.submit') }));

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledWith(source);
  });

  it('keeps a short recipe that mentions a link and lets the user pick the link', async () => {
    const recipe = 'Omlet: 3 jajka, masło. Smaż 5 minut. Źródło: https://www.instagram.com/p/abc/';
    renderImport();

    enterText(recipe);
    expect(screen.getByText(t('recipeImport.kind.text'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.useLink') }));
    expect(screen.getByRole('button', { name: t('recipeImport.pickScreenshot') })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.useText') }));
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.submit') }));

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledWith({ text: recipe });
  });

  it('asks for a screenshot instead of an Instagram link', () => {
    renderImport();
    const click = vi.spyOn(screen.getByTestId('recipe-import-gallery'), 'click');

    enterText('https://www.instagram.com/p/abc/');
    expect(screen.getByText(t('recipeImport.kind.instagram'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.pickScreenshot') }));

    expect(click).toHaveBeenCalledOnce();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('imports an image pasted into the field but leaves pasted text alone', async () => {
    renderImport();
    const field = screen.getByLabelText(t('recipeImport.field'));
    const image = new File(['photo'], 'copied.png', { type: 'image/png' });

    fireEvent.paste(field, { clipboardData: { files: [image], getData: () => 'text from a document' } });
    fireEvent.paste(field, { clipboardData: { files: [], getData: () => '' } });
    expect(mocks.resizeRecipePhoto).not.toHaveBeenCalled();
    fireEvent.paste(field, { clipboardData: { files: [image], getData: () => '' } });

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.resizeRecipePhoto).toHaveBeenCalledWith(image, 2000, 0.85);
  });

  it('keeps the entered text when the import cannot start', async () => {
    mocks.start.mockRejectedValue(new Error('offline'));
    renderImport();

    enterText('Omlet z 3 jajek');
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.submit') }));

    expect(await screen.findByText(t('recipeImport.failed'))).toBeTruthy();
    expect((await screen.findByLabelText(t('recipeImport.field')) as HTMLTextAreaElement).value).toBe('Omlet z 3 jajek');
  });

  it('imports a recipe from a PDF file', async () => {
    renderImport();
    const input = screen.getByTestId('recipe-import-pdf') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    const pdf = new File(['%PDF-1.7'], 'nalesniki.pdf', { type: 'application/pdf' });

    expect(input.accept).toBe('application/pdf,.pdf');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('recipeImport.pdf')) }));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [] } });
    expect(mocks.start).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [pdf] } });

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledWith({ pdf });
  });

  it('refuses PDF files over the size limit before sending them', () => {
    renderImport();
    const pdf = new File(['%PDF'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(pdf, 'size', { value: 10 * 1024 * 1024 + 1 });

    fireEvent.change(screen.getByTestId('recipe-import-pdf'), { target: { files: [pdf] } });

    expect(screen.getByRole('alert').textContent).toBe(t('recipeImport.pdfTooLarge'));
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('shows which page is being read', async () => {
    mocks.start.mockResolvedValue({ ...QUEUED, source_label: 'kwestiasmaku.com' });
    mocks.get.mockResolvedValue({ ...QUEUED, status: 'READING', source_label: 'kwestiasmaku.com' });
    renderImport();

    enterText('https://kwestiasmaku.com/omlet');
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.submit') }));

    expect(await screen.findByText('kwestiasmaku.com')).toBeTruthy();
  });

  it('shows each stage while the import runs in the background', async () => {
    mocks.get
      .mockResolvedValueOnce({ ...QUEUED, status: 'READING' })
      .mockResolvedValueOnce({ ...QUEUED, status: 'MATCHING' })
      .mockResolvedValue(READY);
    renderImport();

    pickPhoto();

    await waitFor(() => expect(currentStep()).toBe(t('recipeImport.stage.READING')));
    expect(screen.getByText(t('recipeImport.backgroundHint'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: new RegExp(t('recipeImport.camera')) })).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    await waitFor(() => expect(currentStep()).toBe(t('recipeImport.stage.MATCHING')));
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
  });

  it('tells the user the recipe is being sent before the import starts', async () => {
    let started: (job: RecipeImportJob) => void = () => {};
    mocks.start.mockReturnValue(new Promise(resolve => { started = resolve; }));
    mocks.get.mockResolvedValue({ ...QUEUED });
    renderImport();

    pickPhoto();

    expect(await screen.findByText(t('recipeImport.sending'))).toBeTruthy();
    await act(async () => started(QUEUED));
    expect(await screen.findByText(t('recipeImport.stage.QUEUED'))).toBeTruthy();
  });

  it('goes back to the recipes while the import runs', async () => {
    mocks.get.mockResolvedValue({ ...QUEUED, status: 'READING' });
    renderImport();
    pickPhoto();

    fireEvent.click(await screen.findByRole('button', { name: t('recipeImport.backToRecipes') }));

    expect(await screen.findByText('recipes screen')).toBeTruthy();
  });

  it('continues showing an import opened from a notification', async () => {
    mocks.get.mockResolvedValueOnce({ ...QUEUED, status: 'MATCHING' }).mockResolvedValue(READY);
    renderImport({ importId: 'job-1' });

    await waitFor(() => expect(currentStep()).toBe(t('recipeImport.stage.MATCHING')));
    expect(mocks.get).toHaveBeenCalledWith('job-1');
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('opens the first of several found recipes and counts them', async () => {
    mocks.get.mockResolvedValue({ ...READY, recipes: [{ index: 0, recipe: OMELETTE }, { index: 1, recipe: PANCAKES }] });
    renderImport();

    pickPhoto();

    expect(await screen.findByText('form with Omlet from job-1 #0 (1/2)')).toBeTruthy();
  });

  it('shows why a background import failed and clears it from the list', async () => {
    mocks.get.mockResolvedValue({ ...QUEUED, status: 'FAILED', error: 'Nie znaleźliśmy tu przepisu.' });
    renderImport();
    await screen.findByText('Zostały 3 importy na dziś');
    mocks.quota.mockResolvedValue({ ...QUOTA, remaining: 1 });

    pickPhoto();

    expect(await screen.findByText('Nie znaleźliśmy tu przepisu.')).toBeTruthy();
    expect(mocks.dismiss).toHaveBeenCalledWith('job-1');
    expect(await screen.findByText('Został 1 import na dziś')).toBeTruthy();
  });

  it('shows a generic reason when a failed import has none', async () => {
    mocks.get.mockResolvedValue({ ...QUEUED, status: 'FAILED', error: null });
    mocks.dismiss.mockRejectedValue(new Error('offline'));
    renderImport();

    pickPhoto();

    expect(await screen.findByText(t('recipeImport.failed'))).toBeTruthy();
  });

  it('shows the server message and refreshes the quota when the import cannot start', async () => {
    mocks.start.mockRejectedValue(new ApiError('Nie znaleźliśmy tu przepisu.', 422));
    renderImport();
    await screen.findByText('Zostały 3 importy na dziś');
    mocks.quota.mockResolvedValue({ ...QUOTA, remaining: 1 });

    pickPhoto();

    expect(await screen.findByText('Nie znaleźliśmy tu przepisu.')).toBeTruthy();
    expect(await screen.findByText('Został 1 import na dziś')).toBeTruthy();
  });

  it('shows a generic message for unexpected errors', async () => {
    mocks.start.mockRejectedValue(new Error('network'));
    mocks.quota.mockResolvedValueOnce(QUOTA).mockRejectedValueOnce(new Error('offline'));
    renderImport();

    pickPhoto();

    expect(await screen.findByText(t('recipeImport.failed'))).toBeTruthy();
  });

  it('tells the user when the photo cannot be opened', async () => {
    mocks.resizeRecipePhoto.mockRejectedValue(new Error('decode failed'));
    renderImport();

    pickPhoto();

    expect(await screen.findByText(t('recipeImport.photoUnreadable'))).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('counts down to new imports after the daily limit', async () => {
    mocks.quota.mockResolvedValue({ ...QUOTA, remaining: 0 });
    renderImport();

    expect(await screen.findByText('Wykorzystano dzisiejsze importy. Kolejne za 2 h 30 min.')).toBeTruthy();
    expect((screen.getByRole('button', { name: new RegExp(t('recipeImport.camera')) }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(2 * 60 * 60_000 + 30_000); });

    expect(await screen.findByText('Wykorzystano dzisiejsze importy. Kolejne za 30 min.')).toBeTruthy();
  });

  it('explains when import is closed for everyone today', async () => {
    mocks.quota.mockResolvedValue({ ...QUOTA, available: false });
    renderImport();

    expect(await screen.findByText('Import jest dziś niedostępny. Wróci za 2 h 30 min.')).toBeTruthy();
  });

  it('works without quota when it cannot be loaded and closes with the close button', async () => {
    mocks.quota.mockRejectedValue(new Error('offline'));
    renderImport();

    fireEvent.click(screen.getByRole('button', { name: t('recipe.close') }));

    await waitFor(() => expect(screen.getByText('recipes screen')).toBeTruthy());
  });
});

describe('ImportRecipe with several recipes at once', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    mocks.groupPhotos.mockResolvedValue({ groups: [{ name: 'Sernik', photos: [0, 2] }, { name: null, photos: [1] }] });
  });

  function photoFiles(count: number) {
    return Array.from({ length: count }, (_, index) => new File(['photo'], `page-${index}.png`, { type: 'image/png' }));
  }

  function pickPhotos(count: number) {
    const files = photoFiles(count);
    fireEvent.change(screen.getByTestId('recipe-import-gallery'), { target: { files } });
    return files;
  }

  it('sorts photos into recipes and imports each recipe separately', async () => {
    mocks.start.mockResolvedValueOnce(QUEUED).mockResolvedValueOnce({ ...QUEUED, id: 'job-2' });
    renderImport();
    const [first, second, third] = pickPhotos(3);

    expect(await screen.findByRole('checkbox', { name: 'Sernik' })).toBeTruthy();
    expect(mocks.resizeRecipePhoto).toHaveBeenCalledWith(first, 1000, 0.7);
    expect(mocks.start).not.toHaveBeenCalled();
    expect(screen.getByText('2 zdjęcia')).toBeTruthy();
    expect(screen.getByText('Zużyjesz 2 z 3 importów')).toBeTruthy();
    mocks.resizeRecipePhoto.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Importuj 2 przepisy' }));

    expect(await screen.findByText('recipes screen')).toBeTruthy();
    expect(mocks.resizeRecipePhoto.mock.calls.map(call => call[0])).toEqual([first, third, second]);
    expect(mocks.start.mock.calls.map(([source]) => source.photos.length)).toEqual([2, 1]);
  });

  it('imports only the selected recipes and never more than the limit allows', async () => {
    mocks.quota.mockResolvedValue({ ...QUOTA, remaining: 1 });
    renderImport();
    await screen.findByText('Został 1 import na dziś');
    pickPhotos(3);

    const cheesecake = await screen.findByRole('checkbox', { name: 'Sernik' }) as HTMLInputElement;
    const other = screen.getByRole('checkbox', { name: 'Przepis 2' }) as HTMLInputElement;
    expect([cheesecake.checked, other.checked, other.disabled]).toEqual([true, false, true]);
    fireEvent.click(cheesecake);
    expect((screen.getByRole('button', { name: t('recipeImport.selectNone') }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(other);
    fireEvent.click(screen.getByRole('button', { name: 'Importuj 1 przepis' }));

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(mocks.start.mock.calls[0][0].photos).toHaveLength(1);
  });

  it('lets the user correct how the photos are sorted', async () => {
    renderImport();
    pickPhotos(3);
    fireEvent.click(await screen.findByRole('button', { name: 'Popraw zdjęcia: Sernik' }));

    fireEvent.change(screen.getByLabelText('Zdjęcie 1'), { target: { value: 'new' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('Zdjęcie 1'), { target: { value: 'remove' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Popraw zdjęcia: Przepis 1' }));
    const select = screen.getByLabelText('Zdjęcie 1') as HTMLSelectElement;
    const target = Array.from(select.options).find(option => option.text === 'Przepis 2');
    fireEvent.change(select, { target: { value: target?.value } });

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText('2 zdjęcia')).toBeTruthy();
  });

  it('does not import a recipe with more than five photos', async () => {
    mocks.groupPhotos.mockResolvedValue({ groups: [{ name: 'Sernik', photos: [0, 1, 2, 3, 4, 5] }] });
    renderImport();
    pickPhotos(6);

    expect((await screen.findByRole('checkbox', { name: 'Sernik' }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Jeden przepis może mieć do 5 zdjęć. Usuń albo przenieś nadmiar.')).toBeTruthy();
  });

  it('keeps every photo as its own recipe when sorting fails', async () => {
    mocks.groupPhotos.mockRejectedValue(new Error('offline'));
    renderImport();
    pickPhotos(2);

    expect(await screen.findByRole('checkbox', { name: 'Przepis 1' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Przepis 2' })).toBeTruthy();
  });

  it('refuses more than ten photos at once', async () => {
    renderImport();
    pickPhotos(11);

    expect(await screen.findByText('Możesz wybrać maksymalnie 10 zdjęć naraz.')).toBeTruthy();
    expect(mocks.groupPhotos).not.toHaveBeenCalled();
  });

  it('collects links, files and photos before importing', async () => {
    renderImport();
    enterText('https://kwestiasmaku.com/omlet\nhttps://youtu.be/abc\nhttps://kwestiasmaku.com/omlet\nhttps://www.instagram.com/p/abc/');
    expect(screen.getByText('3 linki')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.add') }));

    expect(await screen.findByRole('checkbox', { name: /kwestiasmaku.com/ })).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /instagram.com/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(t('recipeImport.kind.instagram'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.addMore') }));
    const pdf = new File(['%PDF'], 'zeszyt.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('recipe-import-pdf'), { target: { files: [pdf] } });

    expect(await screen.findByRole('checkbox', { name: 'zeszyt.pdf' })).toBeTruthy();
    expect(screen.getByText('Zużyjesz co najmniej 3 z 3 importów')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Importuj' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń: zeszyt.pdf' }));
    expect(screen.queryByRole('checkbox', { name: 'zeszyt.pdf' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Importuj 2 przepisy' })).toBeTruthy();
  });

  it('can go back to the selection without adding anything', async () => {
    renderImport();
    pickPhotos(3);
    fireEvent.click(await screen.findByRole('button', { name: t('recipeImport.addMore') }));
    fireEvent.click(screen.getByRole('button', { name: t('recipeImport.backToSelection') }));

    expect(screen.getByRole('checkbox', { name: 'Sernik' })).toBeTruthy();
  });

  it('keeps the recipes that could not be sent with the reason', async () => {
    mocks.start.mockResolvedValueOnce(QUEUED).mockRejectedValueOnce(new ApiError('Serwer jest teraz zajęty.', 503));
    renderImport();
    pickPhotos(3);
    fireEvent.click(await screen.findByRole('button', { name: 'Importuj 2 przepisy' }));

    expect(await screen.findByText('Serwer jest teraz zajęty.')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Sernik' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Importuj 1 przepis' }));

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledTimes(3);
  });
});

describe('ImportRecipe after the limit renews or the page closes', () => {
  it('loads a fresh quota once the limit renews', async () => {
    mocks.quota.mockResolvedValueOnce({ ...QUOTA, remaining: 0, resets_at: '2026-11-29T21:31:00Z' })
      .mockResolvedValue({ ...QUOTA, remaining: 5, resets_at: '2026-11-30T21:31:00Z' });
    renderImport();
    expect(await screen.findByText('Wykorzystano dzisiejsze importy. Kolejne za 1 min.')).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });

    expect(await screen.findByText('Zostało 5 importów na dziś')).toBeTruthy();
    expect((screen.getByRole('button', { name: new RegExp(t('recipeImport.camera')) }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('does not open the form when the user left before the import finished', async () => {
    let finish: (job: RecipeImportJob) => void = () => {};
    mocks.get.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    renderImport();
    pickPhoto();
    await screen.findByText(t('recipeImport.stage.QUEUED'));

    fireEvent.click(screen.getByRole('button', { name: t('recipe.close') }));
    await screen.findByText('recipes screen');
    await act(async () => finish(READY));

    expect(screen.getByText('recipes screen')).toBeTruthy();
    expect(screen.queryByText(/form with/)).toBeNull();
  });

  it('ignores a failed start after the user left', async () => {
    let fail: (reason: unknown) => void = () => {};
    mocks.start.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    renderImport();
    pickPhoto();
    await screen.findByText(t('recipeImport.sending'));

    fireEvent.click(screen.getByRole('button', { name: t('recipe.close') }));
    await screen.findByText('recipes screen');
    await act(async () => fail(new Error('late')));

    expect(screen.getByText('recipes screen')).toBeTruthy();
  });

  it('ignores a started import after the user left', async () => {
    let started: (job: RecipeImportJob) => void = () => {};
    mocks.start.mockReturnValue(new Promise(resolve => { started = resolve; }));
    renderImport();
    pickPhoto();
    await screen.findByText(t('recipeImport.sending'));

    fireEvent.click(screen.getByRole('button', { name: t('recipe.close') }));
    await screen.findByText('recipes screen');
    const changed = vi.fn();
    window.addEventListener('recipe-imports-changed', changed);
    await act(async () => started(QUEUED));

    expect(mocks.get).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
    window.removeEventListener('recipe-imports-changed', changed);
  });
});

describe('ImportRecipe shared content', () => {
  beforeEach(() => {
    installShareCache();
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    localStorage.clear();
    mocks.hasSession.mockReturnValue(true);
    vi.unstubAllGlobals();
  });

  const confirmShare = async () => {
    fireEvent.click(await screen.findByRole('button', { name: t('recipeImport.sharedImport') }));
  };

  it('waits for the user before importing a shared link', async () => {
    await storeShare({ text: 'Look! https://vm.tiktok.com/abc/' });
    renderImport();

    await screen.findByRole('button', { name: t('recipeImport.sharedImport') });
    expect(screen.getByText('https://vm.tiktok.com/abc/')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
    cleanup();
    renderImport();

    await screen.findByRole('button', { name: t('recipeImport.sharedImport') });
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('imports a confirmed shared link and forgets it', async () => {
    mocks.get.mockResolvedValue({ ...QUEUED, status: 'READING' });
    await storeShare({ text: 'Look! https://vm.tiktok.com/abc/' });
    renderImport();
    await confirmShare();

    expect(await screen.findByText(t('recipeImport.stage.READING'))).toBeTruthy();
    expect(screen.getByText('https://vm.tiktok.com/abc/')).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('recipeImport.sharedImport') })).toBeNull();
    expect(mocks.start).toHaveBeenCalledExactlyOnceWith({ url: 'https://vm.tiktok.com/abc/' });
    cleanup();
    renderImport();
    await screen.findByText('Zostały 3 importy na dziś');
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('imports shared photos, PDF files and text', async () => {
    await storeShare({}, [{ name: 'a.png', type: 'image/png' }]);
    renderImport();
    await confirmShare();
    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenLastCalledWith({ photos: [expect.any(Blob)] });
    cleanup();

    await storeShare({}, [{ name: 'a.pdf', type: 'application/pdf' }]);
    renderImport();
    await confirmShare();
    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start.mock.lastCall?.[0].pdf.name).toBe('a.pdf');
    cleanup();

    await storeShare({ text: '3 eggs and flour' });
    renderImport();
    await confirmShare();
    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenLastCalledWith({ text: '3 eggs and flour' });
  });

  it('keeps a failed share for a manual retry, also after a refresh', async () => {
    mocks.start.mockRejectedValueOnce(new Error('offline'));
    await storeShare({ url: 'https://example.com/omelette' });
    renderImport();
    await confirmShare();
    await waitFor(() => expect(mocks.start).toHaveBeenCalledTimes(1));
    await screen.findByRole('button', { name: t('recipeImport.sharedImport') });
    cleanup();
    renderImport();

    const retry = await screen.findByRole('button', { name: t('recipeImport.sharedImport') });
    expect(mocks.start).toHaveBeenCalledTimes(1);
    fireEvent.click(retry);

    expect(await screen.findByText('form with Omlet from job-1 #0')).toBeTruthy();
    expect(mocks.start).toHaveBeenCalledTimes(2);
  });

  it('discards a failed share', async () => {
    mocks.start.mockRejectedValueOnce(new Error('offline'));
    await storeShare({ url: 'https://example.com/omelette' });
    renderImport();
    await confirmShare();
    await waitFor(() => expect(mocks.start).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: t('recipeImport.sharedDiscard') }));

    expect(screen.queryByText(t('recipeImport.shared'))).toBeNull();
    await waitFor(async () => expect(await loadSharedRecipe()).toBeNull());
    cleanup();
    renderImport();
    await screen.findByText('Zostały 3 importy na dziś');
    expect(screen.queryByText(t('recipeImport.shared'))).toBeNull();
  });

  it('resumes by itself after the session expired', async () => {
    mocks.start.mockImplementationOnce(async () => {
      mocks.hasSession.mockReturnValue(false);
      throw new Error('expired');
    });
    await storeShare({ url: 'https://example.com/omelette' });
    renderImport();
    await confirmShare();

    await waitFor(async () => expect(await hasNewShare()).toBe(true));
  });

  it.each([
    ['tooManyPhotos', Array.from({ length: 6 }, (_, index) => ({ name: `${index}.png`, type: 'image/png' })), t('recipeImport.tooManyPhotos', { count: 5 })],
    ['mixedFiles', [{ name: 'a.pdf', type: 'application/pdf' }, { name: 'b.png', type: 'image/png' }], t('recipeImport.shareMixedFiles')],
    ['pdfTooLarge', [{ name: 'a.pdf', type: 'application/pdf', body: 'x'.repeat(10 * 1024 * 1024 + 1) }], t('recipeImport.pdfTooLarge')],
    ['empty', [], t('recipeImport.shareEmpty')],
  ])('explains a share it cannot import: %s', async (_, files, message) => {
    await storeShare({}, files);
    renderImport();

    expect(await screen.findByText(message)).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it('explains a share that could not be received or read', async () => {
    renderImport({ shareFailed: true });
    expect(await screen.findByText(t('recipeImport.shareFailed'))).toBeTruthy();
    cleanup();

    vi.stubGlobal('caches', { open: vi.fn().mockRejectedValue(new Error('storage')) });
    renderImport();
    expect(await screen.findByText(t('recipeImport.shareFailed'))).toBeTruthy();
  });
});
