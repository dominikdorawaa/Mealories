import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, hasSession } from '../lib/apiClient';
import { t } from '../i18n';
import { IMPORT_MAX_PHOTOS, isImportRunning, type RecipeImportJob } from '../lib/recipeImport';
import { useRecipeImportJob } from '../lib/recipeImportJobs';
import { startImportReview } from '../lib/importReview';
import { useRecipeImporter } from '../lib/useRecipeImporter';
import { ImportNotifications } from '../components/ImportNotifications';
import { ImportProgress } from '../components/ImportProgress';
import { ImportQuotaLabel, ImportQuotaNotice } from '../components/ImportQuotaStatus';
import { ImportEntry } from '../components/ImportEntry';
import {
  claimShare,
  discardShare,
  loadSharedRecipe,
  releaseShare,
  type ImportContent,
  type SharedRecipe,
  type ShareProblem,
} from '../lib/sharedRecipe';
import { SharedRecipeCard } from '../components/SharedRecipeCard';

function resumedImportId(state: unknown): string | null {
  const id = (state as { importId?: unknown } | null)?.importId;
  return typeof id === 'string' ? id : null;
}

function shareProblemMessage(problem: ShareProblem): string {
  switch (problem) {
    case 'tooManyPhotos': return t('recipeImport.tooManyPhotos', { count: IMPORT_MAX_PHOTOS });
    case 'pdfTooLarge': return t('recipeImport.pdfTooLarge');
    case 'mixedFiles': return t('recipeImport.shareMixedFiles');
    case 'empty': return t('recipeImport.shareEmpty');
  }
}

interface PendingShare {
  id: string;
  content: ImportContent;
  status: 'sending' | 'sent' | 'waiting';
}

export default function ImportRecipe() {
  const navigate = useNavigate();
  const location = useLocation();
  const requestedId = resumedImportId(location.state);
  const [openedId, setOpenedId] = useState(requestedId);
  const [jobId, setJobId] = useState<string | null>(requestedId);
  if (requestedId !== openedId) {
    setOpenedId(requestedId);
    if (requestedId) setJobId(requestedId);
  }
  const [share, setShare] = useState<PendingShare | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const openRecipe = (finished: RecipeImportJob) => {
    navigate('/add-recipe', { replace: true, state: startImportReview([finished], finished.id, finished.recipes[0].index) });
  };

  const importer = useRecipeImporter(
    (location.state as { shareFailed?: unknown } | null)?.shareFailed === true ? t('recipeImport.shareFailed') : null,
  );
  const { quota, now, blocked, starting, error, setError, refreshQuota, start } = importer;

  const { job, setJob } = useRecipeImportJob(jobId, finished => {
    setShare(current => (current?.status === 'sent' ? null : current));
    if (finished.status === 'FAILED') {
      setError(finished.error ?? t('recipeImport.failed'));
      setJobId(null);
      api.recipeImports.dismiss(finished.id).catch(() => undefined);
    } else if (finished.recipes.length > 0) {
      openRecipe(finished);
    } else {
      navigate('/recipes', { replace: true });
    }
    refreshQuota();
  });
  const showStarted = ([first, ...others]: RecipeImportJob[]) => {
    if (others.length > 0) {
      navigate('/recipes', { replace: true });
      return;
    }
    setJob(first);
    setJobId(first.id);
  };

  const running = job !== null && isImportRunning(job);

  const importContent = (content: ImportContent): Promise<boolean> => {
    setJobId(null);
    return start(content, started => showStarted([started]));
  };

  const sendShare = async ({ id, content }: { id: string; content: ImportContent }) => {
    setShare({ id, content, status: 'sending' });
    const sent = await importContent(content);
    if (sent) await discardShare(id).catch(() => undefined);
    else if (!hasSession()) releaseShare(id);
    if (mounted.current) setShare(current => (current?.id === id ? { ...current, status: sent ? 'sent' : 'waiting' } : current));
  };

  const openShare = useEffectEvent(async ({ id, content }: SharedRecipe) => {
    if (content.kind === 'invalid') {
      setError(shareProblemMessage(content.problem));
      await discardShare(id);
      return;
    }
    const claim = await claimShare(id);
    if (claim !== 'gone') setShare(current => current ?? { id, content, status: 'waiting' });
  });

  useEffect(() => {
    loadSharedRecipe()
      .then(shared => { if (shared && mounted.current) return openShare(shared); })
      .catch(() => { if (mounted.current) setError(t('recipeImport.shareFailed')); });
  }, [setError]);

  const dropShare = (id: string) => {
    setShare(null);
    setError(null);
    discardShare(id).catch(() => undefined);
  };

  const importing = starting || running || share?.status === 'sending';

  return (
    <div className="bg-surface font-body text-on-surface min-h-dvh flex flex-col">
      <header className="sticky top-0 w-full z-40 bg-surface pt-safe">
        <div className="h-16 max-w-xl mx-auto pl-3 pr-5 flex items-center gap-1.5">
          <button onClick={() => navigate(-1)} aria-label={t('recipe.close')} className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-on-surface hover:bg-surface-container active:bg-surface-container-high transition-colors">
            <span aria-hidden="true" className="material-symbols-outlined">close</span>
          </button>
          <h1 className="flex-1 min-w-0 font-headline font-extrabold text-[22px] leading-tight tracking-tight text-on-surface">{t('recipeImport.title')}</h1>
          {quota && <ImportQuotaLabel quota={quota} />}
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-2.5">
        {quota && !importing && <ImportQuotaNotice quota={quota} now={now} />}

        {error && (
          <p role="alert" className="text-sm font-semibold text-error bg-error/10 rounded-2xl px-4 py-3">{error}</p>
        )}

        {share && (
          <SharedRecipeCard
            content={share.content}
            waiting={share.status === 'waiting'}
            disabled={importing || blocked}
            onImport={() => sendShare(share)}
            onDiscard={() => dropShare(share.id)}
          />
        )}

        {importing && (
          <>
            <ImportProgress job={running ? job : null} />
            <ImportNotifications />
            <p className="px-1 text-sm leading-relaxed text-on-surface-variant">{t('recipeImport.backgroundHint')}</p>
            <button
              type="button"
              onClick={() => navigate('/recipes', { replace: true })}
              className="mt-auto w-full h-[52px] shrink-0 rounded-full bg-surface-container text-on-surface font-bold text-[15px] active:scale-[0.98] transition-transform"
            >
              {t('recipeImport.backToRecipes')}
            </button>
          </>
        )}

        {!importing && <ImportEntry layout="page" importer={importer} onStarted={showStarted} />}
      </main>
    </div>
  );
}
