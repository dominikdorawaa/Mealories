import { t } from '../i18n';
import type { RecipeImportJob } from '../lib/recipeImport';
import type { RecipeImporter } from '../lib/useRecipeImporter';
import { ImportSpinner } from './ImportProgress';
import { ImportSelection } from './ImportSelection';
import { ImportSourceGuide } from './ImportSourceGuide';
import { ImportSources } from './ImportSources';

interface ImportEntryProps {
  layout: 'page' | 'sheet' | 'guide';
  importer: RecipeImporter;
  onStarted: (jobs: RecipeImportJob[]) => void;
  onSkip?: () => void;
}

export function ImportEntry({ layout, importer, onStarted, onSkip }: ImportEntryProps) {
  const { text, setText, drafts, blocked, busy, sorting, selecting, add, collect, backToSelection } = importer;
  const collecting = drafts.length > 0;

  if (sorting) {
    return (
      <p role="status" className="rounded-[22px] bg-surface-container p-5 flex items-center gap-3.5 text-base font-semibold text-on-surface">
        <ImportSpinner />
        {t('recipeImport.sorting')}
      </p>
    );
  }
  if (selecting) return <ImportSelection prominent={layout === 'guide'} importer={importer} onStarted={onStarted} />;
  const backToDrafts = collecting && (
    <button type="button" onClick={backToSelection} className="self-start h-11 px-1 flex items-center gap-1.5 text-sm font-bold text-primary active:opacity-60 transition-opacity">
      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">arrow_back</span>
      {t('recipeImport.backToSelection')}
    </button>
  );
  if (layout === 'guide') {
    return (
      <ImportSourceGuide
        text={text}
        disabled={blocked || busy}
        busy={busy}
        unsent={collecting || text.trim() !== ''}
        backToDrafts={backToDrafts}
        onTextChange={setText}
        onImport={collect}
        onSkip={onSkip}
      />
    );
  }
  return (
    <>
      {backToDrafts}
      <ImportSources layout={layout} text={text} collecting={collecting} disabled={blocked || busy} busy={busy} onTextChange={setText} onImport={contents => add(contents, onStarted)} />
    </>
  );
}
