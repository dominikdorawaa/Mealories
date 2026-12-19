import { useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { ImportEntry } from '../components/ImportEntry';
import { ImportQuotaNotice } from '../components/ImportQuotaStatus';
import { ImportReviewBar } from '../components/ImportReviewBar';
import { PrimaryButton } from '../components/settings/SettingsUi';
import { api } from '../lib/apiClient';
import { startImportReview } from '../lib/importReview';
import { isImportRunning, type RecipeImportJob } from '../lib/recipeImport';
import { useRecipeImportJobs } from '../lib/recipeImportJobs';
import { useRecipeImporter } from '../lib/useRecipeImporter';

function QuietButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-12 rounded-full text-[15px] font-bold text-primary active:opacity-60 transition-opacity disabled:opacity-50">
      {label}
    </button>
  );
}

interface StartedImportsProps {
  jobs: RecipeImportJob[];
  onDismiss: (job: RecipeImportJob) => void;
}

function StartedImports({ jobs, onDismiss }: StartedImportsProps) {
  const navigate = useNavigate();
  const running = jobs.some(isImportRunning);
  const ready = jobs.find(job => job.status === 'READY');

  const enterApp = () => navigate('/recipes', { replace: true });
  const openRecipe = (job: RecipeImportJob, index: number) => {
    enterApp();
    navigate('/add-recipe', { state: startImportReview(jobs, job.id, index) });
  };
  const review = ready && (() => openRecipe(ready, ready.recipes[0].index));

  return (
    <>
      <h1 className="px-1 font-headline font-extrabold tracking-tight text-[28px] leading-tight text-balance">
        {t(running ? 'onboarding.import.runningTitle' : ready ? 'onboarding.import.readyTitle' : 'onboarding.import.failedTitle')}
      </h1>
      {running && <p className="mt-2 px-1 text-[15px] leading-relaxed text-on-surface-variant">{t('onboarding.import.runningText')}</p>}
      <div className="mt-3">
        <ImportReviewBar asList jobs={jobs} onOpenRecipe={openRecipe} onDismissFailed={onDismiss} onReplaceFailed={onDismiss} />
      </div>
      <div className="mt-auto pt-4 flex flex-col gap-1">
        <div className="flex">
          {running || !review
            ? <PrimaryButton onClick={enterApp} icon="arrow_forward">{t('onboarding.import.openApp')}</PrimaryButton>
            : <PrimaryButton onClick={review} icon="arrow_forward">{t('onboarding.import.review')}</PrimaryButton>}
        </div>
        {review && (running
          ? <QuietButton label={t('onboarding.import.reviewReady')} onClick={review} />
          : <QuietButton label={t('onboarding.import.later')} onClick={enterApp} />)}
      </div>
    </>
  );
}

export function OnboardingImport() {
  const navigate = useNavigate();
  const importer = useRecipeImporter();
  const { jobs, setJobs, refresh } = useRecipeImportJobs();
  const { quota, now, error, busy, selecting } = importer;

  const dismissFailed = (job: RecipeImportJob) => {
    setJobs(current => current.filter(other => other.id !== job.id));
    api.recipeImports.dismiss(job.id).catch(refresh);
  };

  return (
    <div className="bg-surface font-body text-on-surface min-h-dvh pt-safe">
      <main className="max-w-xl mx-auto min-h-[calc(100dvh-env(safe-area-inset-top))] px-4 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col">
        {jobs.length > 0 && !selecting ? (
          <StartedImports jobs={jobs} onDismiss={dismissFailed} />
        ) : (
          <>
            <div className="flex-1 flex flex-col">
              {quota && <div className="pb-3 empty:hidden"><ImportQuotaNotice quota={quota} now={now} /></div>}
              {error && <p role="alert" className="mb-3 text-sm font-semibold text-error bg-error/10 rounded-2xl px-4 py-3">{error}</p>}
              <ImportEntry layout="guide" importer={importer} onStarted={setJobs} />
            </div>
            <div className="pt-2 flex flex-col">
              <QuietButton label={t('onboarding.import.skip')} disabled={busy} onClick={() => navigate('/', { replace: true })} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
