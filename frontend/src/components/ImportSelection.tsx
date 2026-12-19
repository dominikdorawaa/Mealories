import { useState } from 'react';
import { pluralForm, t, type MessageKey } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import { NEW_RECIPE, REMOVE_PHOTO, draftProblem, mayHoldMoreRecipes, type ImportDraft } from '../lib/importDrafts';
import type { RecipeImportJob } from '../lib/recipeImport';
import type { ImportContent } from '../lib/sharedRecipe';
import type { RecipeImporter } from '../lib/useRecipeImporter';
import { SheetSubmit } from './FormSheet';
import { PhotoThumbnail } from './PhotoThumbnail';

const SHOWN_PHOTOS = 2;
const CONTENT_ICONS = { link: 'link', pdf: 'picture_as_pdf', text: 'notes' };

function counted(key: string, count: number): string {
  return t(`${key}.${pluralForm(count)}` as MessageKey, { count });
}

function DraftPreview({ content }: { content: ImportContent }) {
  if (content.kind !== 'photos') {
    return (
      <span aria-hidden="true" className="w-11 h-11 shrink-0 rounded-xl bg-surface-container-highest text-primary flex items-center justify-center">
        <span className="material-symbols-outlined text-[22px]">{CONTENT_ICONS[content.kind]}</span>
      </span>
    );
  }
  return (
    <span className="shrink-0 flex -space-x-6">
      {content.photos.slice(0, SHOWN_PHOTOS).map((photo, index) => (
        <PhotoThumbnail key={index} photo={photo} className="w-11 h-11 rounded-xl border-2 border-surface-container" />
      ))}
    </span>
  );
}

function contentDetail(content: ImportContent): string {
  switch (content.kind) {
    case 'photos': return counted('recipeImport.photoCount', content.photos.length);
    case 'link': return content.url.replace(/^https?:\/\/(www\.)?/i, '');
    case 'pdf': return t('recipeImport.pdf');
    case 'text': return t('recipeImport.kind.text');
  }
}

interface PhotoEditorProps {
  id: string;
  photos: Blob[];
  targets: { id: string; name: string }[];
  disabled: boolean;
  onMove: (photo: Blob, target: string) => void;
}

function PhotoEditor({ id, photos, targets, disabled, onMove }: PhotoEditorProps) {
  return (
    <ul className="mt-2 pr-1 pb-1 flex flex-col gap-2">
      {photos.map((photo, index) => (
        <li key={index} className="flex items-center gap-3">
          <PhotoThumbnail photo={photo} className="w-16 h-16 shrink-0 rounded-xl" />
          <select
            aria-label={t('recipeImport.photoNumber', { number: index + 1 })}
            value={id}
            disabled={disabled}
            onChange={event => onMove(photo, event.target.value)}
            className="flex-1 min-w-0 h-11 rounded-xl bg-surface-container-highest px-3 text-base text-on-surface outline-hidden focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {targets.map(target => <option key={target.id} value={target.id}>{target.name}</option>)}
            {photos.length > 1 && <option value={NEW_RECIPE}>{t('recipeImport.newRecipe')}</option>}
            <option value={REMOVE_PHOTO}>{t('recipeImport.removePhoto')}</option>
          </select>
        </li>
      ))}
    </ul>
  );
}

const ROW_BUTTON = 'w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant active:scale-90 transition-transform disabled:opacity-50';

interface ImportSelectionProps {
  prominent?: boolean;
  importer: RecipeImporter;
  onStarted: (jobs: RecipeImportJob[]) => void;
}

export function ImportSelection({ prominent = false, importer, onStarted }: ImportSelectionProps) {
  const { drafts, selected, limit, busy, blocked, toggle, remove, move, addMore, send } = importer;
  useCloseOnBack(prominent && !busy, addMore);
  const Heading = prominent ? 'h1' : 'h2';
  const [edited, setEdited] = useState<string | null>(null);
  const named = drafts.map((draft, index) => ({ ...draft, name: draft.name || t('recipeImport.unnamed', { number: index + 1 }) }));
  const photoDrafts = named.filter(draft => draft.content.kind === 'photos');

  const countUnknown = selected.some(mayHoldMoreRecipes);
  const submitLabel = countUnknown ? t('recipeImport.submit') : counted('recipeImport.importCount', selected.length);

  const renderDraft = (draft: ImportDraft & { name: string }) => {
    const { id, name, content } = draft;
    const problem = draftProblem(draft);
    const checked = selected.some(other => other.id === id);
    const note = problem ?? draft.error;
    const open = edited === id;
    return (
      <li key={id} className="rounded-[18px] bg-surface-container p-2 pl-3">
        <div className="flex items-center gap-1">
          <label className="flex-1 min-w-0 min-h-12 flex items-center gap-3">
            <input
              type="checkbox"
              aria-label={name}
              checked={checked}
              disabled={busy || problem !== null || (!checked && selected.length >= limit)}
              onChange={() => toggle(id)}
              className="w-[22px] h-[22px] shrink-0 accent-primary"
            />
            <DraftPreview content={content} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold leading-snug text-on-surface line-clamp-2 wrap-anywhere">{name}</span>
              <span className="block text-[13px] text-on-surface-variant truncate">{contentDetail(content)}</span>
            </span>
          </label>
          {content.kind === 'photos' ? (
            <button type="button" aria-expanded={open} aria-label={t('recipeImport.editPhotos', { name })} onClick={() => setEdited(open ? null : id)} className={ROW_BUTTON}>
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">{open ? 'expand_less' : 'expand_more'}</span>
            </button>
          ) : (
            <button type="button" disabled={busy} aria-label={t('recipeImport.removeDraft', { name })} onClick={() => remove(id)} className={ROW_BUTTON}>
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span>
            </button>
          )}
        </div>
        {note && <p className="mt-1 pr-2 pb-1 text-[13px] leading-snug font-semibold text-error">{note}</p>}
        {open && content.kind === 'photos' && (
          <PhotoEditor id={id} photos={content.photos} targets={photoDrafts} disabled={busy} onMove={(photo, target) => move(id, photo, target)} />
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="import-selection-title" className="flex-1 flex flex-col gap-2.5">
      <div className="px-1 pb-1">
        <Heading id="import-selection-title" className={prominent ? 'font-headline font-extrabold tracking-tight text-[28px] leading-tight text-balance' : 'text-base font-bold text-on-surface'}>{t('recipeImport.selectionTitle')}</Heading>
        <p className={`text-sm leading-relaxed text-pretty text-on-surface-variant ${prominent ? 'mt-2' : 'mt-0.5'}`}>{t('recipeImport.selectionHint')}</p>
      </div>
      <ul className="flex flex-col gap-2">{named.map(renderDraft)}</ul>
      <button
        type="button"
        disabled={busy}
        onClick={addMore}
        className="self-center h-11 px-4 flex items-center gap-1.5 text-sm font-bold text-primary active:opacity-60 transition-opacity disabled:opacity-50"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add</span>
        {t('recipeImport.addMore')}
      </button>
      <div className="mt-auto pt-2 flex flex-col gap-2">
        {Number.isFinite(limit) && (
          <p role="status" className="text-center text-[13px] text-on-surface-variant tabular-nums">{t(countUnknown ? 'recipeImport.usageAtLeast' : 'recipeImport.usage', { count: selected.length, remaining: limit })}</p>
        )}
        <SheetSubmit
          label={selected.length > 0 ? submitLabel : t('recipeImport.selectNone')}
          busy={busy}
          disabled={blocked || selected.length === 0}
          onClick={() => send(onStarted)}
        />
      </div>
    </section>
  );
}
