import { t } from '../i18n';
import type { RecipeImportJob } from '../lib/recipeImport';
import { useRecipeImporter } from '../lib/useRecipeImporter';
import { FormSheet } from './FormSheet';
import { ImportEntry } from './ImportEntry';
import { ImportQuotaLabel, ImportQuotaNotice } from './ImportQuotaStatus';

interface ImportSheetProps {
  onClose: () => void;
  onStarted: (jobs: RecipeImportJob[]) => void;
}

export function ImportSheet({ onClose, onStarted }: ImportSheetProps) {
  const importer = useRecipeImporter();
  const { quota, now, busy, sorting, error } = importer;

  return (
    <FormSheet
      title={t('recipeImport.title')}
      hint={quota ? <ImportQuotaLabel quota={quota} /> : '\u00a0'}
      closeLabel={t('recipe.close')}
      busy={busy}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2.5 pt-0.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {quota && <ImportQuotaNotice quota={quota} now={now} />}
        {error && <p role="alert" className="text-sm font-semibold text-error bg-error/10 rounded-2xl px-4 py-3">{error}</p>}
        {busy && !sorting && <p role="status" className="px-1 text-sm font-semibold text-on-surface">{t('recipeImport.sending')}</p>}
        <ImportEntry layout="sheet" importer={importer} onStarted={onStarted} />
      </div>
    </FormSheet>
  );
}
