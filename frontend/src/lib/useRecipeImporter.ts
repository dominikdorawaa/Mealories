import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { api } from './apiClient';
import { movePhoto, newImportDraft, selectedDrafts, toggleDraft, type ImportDraft } from './importDrafts';
import { IMPORT_MAX_PICKED_PHOTOS, IMPORT_PREVIEW_MAX_SIZE, IMPORT_PREVIEW_QUALITY, type RecipeImportJob } from './recipeImport';
import type { ImportContent } from './sharedRecipe';
import { resizedPhotos, submitImport, useRecipeImportStart } from './useRecipeImportStart';

async function photoDrafts(photos: Blob[]): Promise<ImportDraft[]> {
  try {
    const previews = await resizedPhotos(photos, IMPORT_PREVIEW_MAX_SIZE, IMPORT_PREVIEW_QUALITY);
    const { groups } = await api.recipeImports.groupPhotos(previews);
    return groups.map(group => newImportDraft({ kind: 'photos', photos: group.photos.map(index => photos[index]) }, group.name ?? null));
  } catch {
    return photos.map(photo => newImportDraft({ kind: 'photos', photos: [photo] }));
  }
}

async function draftsFor(content: ImportContent): Promise<ImportDraft[]> {
  return content.kind === 'photos' && content.photos.length > 1 ? photoDrafts(content.photos) : [newImportDraft(content)];
}

type StartedHandler = (jobs: RecipeImportJob[]) => void;

export function useRecipeImporter(initialError: string | null = null) {
  const importer = useRecipeImportStart(initialError);
  const { quota, starting, setError, start, refreshQuota } = importer;
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<ImportDraft[]>([]);
  const [adding, setAdding] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [sending, setSending] = useState(false);
  const mounted = useRef(true);
  const limit = quota?.remaining ?? Infinity;
  const selected = selectedDrafts(drafts, limit);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const collect = async (contents: ImportContent[]) => {
    setError(null);
    if (contents.some(content => content.kind === 'photos' && content.photos.length > IMPORT_MAX_PICKED_PHOTOS)) {
      setError(t('recipeImport.tooManyPhotos', { count: IMPORT_MAX_PICKED_PHOTOS }));
      return;
    }
    setSorting(true);
    const added = (await Promise.all(contents.map(draftsFor))).flat();
    setDrafts(current => [...current, ...added]);
    if (contents.every(content => content.kind === 'link' || content.kind === 'text')) setText('');
    setSorting(false);
    setAdding(false);
  };

  const add = async (contents: ImportContent[], onStarted: StartedHandler) => {
    const [only] = contents;
    if (drafts.length === 0 && contents.length === 1 && !(only.kind === 'photos' && only.photos.length > 1)) {
      await start(only, job => onStarted([job]));
      return;
    }
    await collect(contents);
  };

  const send = async (onStarted: StartedHandler) => {
    setError(null);
    setSending(true);
    const jobs: RecipeImportJob[] = [];
    for (const draft of selected) {
      try {
        jobs.push(await submitImport(draft.content));
        setDrafts(current => current.filter(other => other.id !== draft.id));
      } catch (failure) {
        const { message } = failure as Error;
        setDrafts(current => current.map(other => (other.id === draft.id ? { ...other, error: message } : other)));
      }
    }
    if (!mounted.current) return;
    setSending(false);
    refreshQuota();
    if (jobs.length === selected.length) onStarted(jobs);
  };

  return {
    ...importer,
    text,
    setText,
    drafts,
    selected,
    limit,
    sorting,
    busy: starting || sorting || sending,
    selecting: drafts.length > 0 && !adding,
    add,
    collect,
    send,
    addMore: () => setAdding(true),
    backToSelection: () => setAdding(false),
    toggle: (id: string) => setDrafts(current => toggleDraft(current, id, limit)),
    remove: (id: string) => setDrafts(current => current.filter(draft => draft.id !== id)),
    move: (from: string, photo: Blob, target: string) => setDrafts(current => movePhoto(current, from, photo, target)),
  };
}

export type RecipeImporter = ReturnType<typeof useRecipeImporter>;
