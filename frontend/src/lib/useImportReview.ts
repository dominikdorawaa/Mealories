import { useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from './apiClient';
import { isImportReview, nextImportReview, type ImportReview } from './importReview';
import { isImportJobRecipe, type ImportJobRecipe } from './recipeImport';

interface ReviewLocation {
  job: ImportJobRecipe | null;
  review: ImportReview;
  dismissed: ImportJobRecipe | null;
}

function reviewLocation(state: unknown): ReviewLocation {
  const { importJob, importReview, dismissedImport } = (state ?? {}) as Record<string, unknown>;
  return {
    job: isImportJobRecipe(importJob) ? importJob : null,
    review: isImportReview(importReview) ? importReview : { position: 1, total: 1 },
    dismissed: isImportJobRecipe(dismissedImport) ? dismissedImport : null,
  };
}

export function useImportReview() {
  const navigate = useNavigate();
  const location = useLocation();
  const [{ job, review, dismissed: initialDismissed }] = useState(() => reviewLocation(location.state));
  const [dismissed, setDismissed] = useState(initialDismissed);

  const openNext = async (justDismissed: ImportJobRecipe | null = null): Promise<boolean> => {
    const next = await nextImportReview(review.position);
    if (!next) return false;
    navigate('/add-recipe', { replace: true, state: { ...next, dismissedImport: justDismissed } });
    window.scrollTo({ top: 0 });
    return true;
  };

  const closeDismissed = useCallback(() => setDismissed(null), []);

  const undoDismissed = async () => {
    if (!dismissed) return;
    closeDismissed();
    await api.recipeImports.restoreRecipe(dismissed.id, dismissed.index);
  };

  return { job, review, dismissed, openNext, closeDismissed, undoDismissed };
}

export function useImportReviewKey(): string {
  const { job } = reviewLocation(useLocation().state);
  return job ? `${job.id}-${job.index}` : 'form';
}
