import { api } from './apiClient';
import type { ImportedRecipe, ImportJobRecipe, RecipeImportJob } from './recipeImport';

export interface ImportReview {
  position: number;
  total: number;
}

interface ImportReviewState {
  importedRecipe: ImportedRecipe;
  importJob: ImportJobRecipe;
  importReview: ImportReview;
}

function readyRecipes(jobs: RecipeImportJob[]) {
  return jobs.filter(job => job.status === 'READY').flatMap(job => job.recipes.map(({ index, recipe }) => ({
    importedRecipe: recipe,
    importJob: { id: job.id, index },
  })));
}

export function startImportReview(jobs: RecipeImportJob[], id: string, index: number): ImportReviewState | null {
  const ready = readyRecipes(jobs);
  const opened = ready.find(({ importJob }) => importJob.id === id && importJob.index === index);
  return opened ? { ...opened, importReview: { position: 1, total: ready.length } } : null;
}

export async function nextImportReview(reviewed: number): Promise<ImportReviewState | null> {
  const ready = await api.recipeImports.list().then(({ imports }) => readyRecipes(imports), () => []);
  return ready.length > 0 ? { ...ready[0], importReview: { position: reviewed + 1, total: reviewed + ready.length } } : null;
}

export function isImportReview(value: unknown): value is ImportReview {
  if (!value || typeof value !== 'object') return false;
  const review = value as Partial<ImportReview>;
  return typeof review.position === 'number' && typeof review.total === 'number';
}
