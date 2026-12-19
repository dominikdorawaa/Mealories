import { t } from '../i18n';
import { IMPORT_MAX_PHOTOS, IMPORT_PDF_MAX_BYTES } from './recipeImport';
import { needsScreenshot, sourceHost } from './recipeSource';
import type { ImportContent } from './sharedRecipe';

export interface ImportDraft {
  id: string;
  name: string | null;
  content: ImportContent;
  selected: boolean;
  error?: string;
}

const NAME_MAX_LENGTH = 80;

export const NEW_RECIPE = 'new';
export const REMOVE_PHOTO = 'remove';

function contentName(content: ImportContent): string | null {
  switch (content.kind) {
    case 'photos': return null;
    case 'pdf': return content.pdf.name;
    case 'link': return sourceHost(content.url);
    case 'text': return content.text.split('\n', 1)[0].slice(0, NAME_MAX_LENGTH).trim();
  }
}

export function newImportDraft(content: ImportContent, name: string | null = contentName(content)): ImportDraft {
  return { id: crypto.randomUUID(), name, content, selected: true };
}

export function draftProblem({ content }: ImportDraft): string | null {
  if (content.kind === 'photos' && content.photos.length > IMPORT_MAX_PHOTOS) {
    return t('recipeImport.tooManyRecipePhotos', { count: IMPORT_MAX_PHOTOS });
  }
  if (content.kind === 'pdf' && content.pdf.size > IMPORT_PDF_MAX_BYTES) return t('recipeImport.pdfTooLarge');
  if (content.kind === 'link' && needsScreenshot(content.url)) return t('recipeImport.kind.instagram');
  return null;
}

export function mayHoldMoreRecipes({ content }: ImportDraft): boolean {
  return content.kind === 'text' || content.kind === 'pdf';
}

export function selectedDrafts(drafts: ImportDraft[], limit: number): ImportDraft[] {
  return drafts.filter(draft => draft.selected && !draftProblem(draft)).slice(0, limit);
}

export function toggleDraft(drafts: ImportDraft[], id: string, limit: number): ImportDraft[] {
  const chosen = new Set(selectedDrafts(drafts, limit).map(draft => draft.id));
  if (!chosen.delete(id)) chosen.add(id);
  return drafts.map(draft => ({ ...draft, selected: chosen.has(draft.id) }));
}

export function movePhoto(drafts: ImportDraft[], from: string, photo: Blob, target: string): ImportDraft[] {
  const moved = drafts.flatMap(draft => {
    const { content } = draft;
    if (content.kind !== 'photos') return [draft];
    if (draft.id === target) return [{ ...draft, content: { ...content, photos: [...content.photos, photo] } }];
    if (draft.id !== from) return [draft];
    const photos = content.photos.filter(other => other !== photo);
    return photos.length > 0 ? [{ ...draft, content: { ...content, photos } }] : [];
  });
  return target === NEW_RECIPE ? [...moved, newImportDraft({ kind: 'photos', photos: [photo] })] : moved;
}
