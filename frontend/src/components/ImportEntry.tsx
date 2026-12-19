import { t } from '../i18n';
import type { RecipeImportJob } from '../lib/recipeImport';
import type { RecipeImporter } from '../lib/useRecipeImporter';
import { ImportSpinner } from './ImportProgress';
import { ImportSelection } from './ImportSelection';
import { ImportSources } from './ImportSources';

interface ImportEntryProps {
  layout: 'page' | 'sheet';
  importer: RecipeImporter;
  onStarted: (jobs: RecipeImportJob[]) => void;
}

export function ImportEntry({ layout, importer, onStarted }: ImportEntryProps) {
  const { text, setText, drafts, blocked, busy, sorting, selecting, add, backToSelection } = importer;
  const collecting = drafts.length > 0;

  if (sorting) {
    return (
      <p role="status" className="rounded-[22px] bg-surface-container p-5 flex items-center gap-3.5 text-base font-semibold text-on-surface">
        <ImportSpinner />
        {t('recipeImport.sorting')}
      </p>
    );
  }
  if (selecting) return <ImportSelection importer={importer} onStarted={onStarted} />;
  return (
    <>
      {collecting && (
        <button type="button" onClick={backToSelection} className="self-start h-11 px-1 flex items-center gap-1.5 text-sm font-bold text-primary active:opacity-60 transition-opacity">
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">arrow_back</span>
          {t('recipeImport.backToSelection')}
        </button>
      )}
      <ImportSources layout={layout} text={text} collecting={collecting} disabled={blocked || busy} busy={busy} onTextChange={setText} onImport={contents => add(contents, onStarted)} />
    </>
  );
}
