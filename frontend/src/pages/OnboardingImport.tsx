import { useNavigate } from 'react-router-dom';
import { t, type MessageKey } from '../i18n';
import { ImportEntry } from '../components/ImportEntry';
import { ImportQuotaLabel, ImportQuotaNotice } from '../components/ImportQuotaStatus';
import { ImportReviewBar } from '../components/ImportReviewBar';
import { PrimaryButton } from '../components/settings/SettingsUi';
import { api } from '../lib/apiClient';
import { startImportReview } from '../lib/importReview';
import type { RecipeImportJob } from '../lib/recipeImport';
import { useRecipeImportJobs } from '../lib/recipeImportJobs';
import { useRecipeImporter } from '../lib/useRecipeImporter';

const HOW_IT_WORKS: { icon: string; label: MessageKey }[] = [
  { icon: 'add_photo_alternate', label: 'onboarding.import.add' },
  { icon: 'receipt_long', label: 'onboarding.import.read' },
  { icon: 'check_circle', label: 'onboarding.import.check' },
];

function QuietButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-12 rounded-full text-[15px] font-bold text-primary active:opacity-60 transition-opacity disabled:opacity-50">
      {label}
    </button>
  );
}

export function OnboardingImport() {
  const navigate = useNavigate();
  const importer = useRecipeImporter();
  const { jobs, setJobs, refresh } = useRecipeImportJobs();
  const { quota, now, error, busy, selecting, sorting } = importer;
  const reading = jobs.length > 0 && !selecting;
  const ready = jobs.find(job => job.status === 'READY');

  const openRecipe = (job: RecipeImportJob, index: number) => {
    navigate('/recipes', { replace: true });
    navigate('/add-recipe', { state: startImportReview(jobs, job.id, index) });
  };

  const dismissFailed = (job: RecipeImportJob) => {
    setJobs(current => current.filter(other => other.id !== job.id));
    api.recipeImports.dismiss(job.id).catch(refresh);
  };

  return (
    <div className="bg-surface font-body text-on-surface min-h-dvh">
      <main className="max-w-xl mx-auto min-h-dvh px-4 pt-safe pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col">
        <h1 className="mt-8 px-1 font-headline font-extrabold tracking-tight text-[28px] leading-tight text-balance">
          {t(reading ? 'onboarding.import.readingTitle' : 'onboarding.import.title')}
        </h1>
        <p className="mt-2.5 px-1 text-[15px] leading-relaxed text-on-surface-variant">
          {t(reading ? 'onboarding.import.readingText' : 'onboarding.import.text')}
        </p>

        {reading ? (
          <>
            <ImportReviewBar asList jobs={jobs} onOpenRecipe={openRecipe} onDismissFailed={dismissFailed} onReplaceFailed={dismissFailed} />
            <div className="mt-auto pt-4 flex flex-col gap-1">
              {ready && (
                <div className="flex">
                  <PrimaryButton onClick={() => openRecipe(ready, ready.recipes[0].index)} icon="arrow_forward">{t('onboarding.import.review')}</PrimaryButton>
                </div>
              )}
              <QuietButton label={t('onboarding.import.openApp')} onClick={() => navigate('/recipes', { replace: true })} />
            </div>
          </>
        ) : (
          <>
            {!selecting && !sorting && (
              <ol className="my-5 grid grid-cols-3 gap-2">
                {HOW_IT_WORKS.map(({ icon, label }) => (
                  <li key={label} className="flex flex-col items-center gap-1.5 text-center text-[13px] leading-snug text-on-surface-variant">
                    <span aria-hidden="true" className="material-symbols-outlined text-[26px] text-primary">{icon}</span>
                    {t(label)}
                  </li>
                ))}
              </ol>
            )}
            <div className={`flex flex-col gap-2.5 ${selecting || sorting ? 'mt-5 flex-1' : ''}`}>
              {quota && <ImportQuotaNotice quota={quota} now={now} />}
              {error && <p role="alert" className="text-sm font-semibold text-error bg-error/10 rounded-2xl px-4 py-3">{error}</p>}
              <ImportEntry layout="sheet" importer={importer} onStarted={setJobs} />
            </div>
            {!selecting && !sorting && (
              <div className="mt-3 px-1 flex flex-col gap-2 text-[13.5px] leading-relaxed text-on-surface-variant">
                <div className="flex items-start justify-between gap-3">
                  <p>{t('onboarding.import.limit')}</p>
                  {quota && <ImportQuotaLabel quota={quota} />}
                </div>
                <p>{t('recipeImport.hint')}</p>
              </div>
            )}
            <div className={`flex flex-col ${selecting ? '' : 'mt-auto pt-4'}`}>
              <QuietButton label={t('onboarding.import.skip')} disabled={busy} onClick={() => navigate('/', { replace: true })} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
