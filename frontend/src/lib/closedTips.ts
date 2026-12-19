import { IMPORT_SUGGESTION } from './featureTips';

interface TipRecord {
  closed: string[];
  unsaved: string[];
}

const records = new Map<string, TipRecord>();
const subscribers = new Set<() => void>();

const storageKey = (userId: string) => `mp_unsaved_tips_${userId}`;
const oldImportSuggestionKey = (userId: string) => `mp_import_suggestion_hidden_${userId}`;

function readStored(userId: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]');
    const ids = Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : [];
    return localStorage.getItem(oldImportSuggestionKey(userId)) === 'true' ? [...ids, IMPORT_SUGGESTION] : ids;
  } catch {
    return [];
  }
}

function writeStored(userId: string, ids: string[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(ids));
    localStorage.removeItem(oldImportSuggestionKey(userId));
  } catch {
    return;
  }
}

function recordOf(userId: string): TipRecord {
  const known = records.get(userId);
  if (known) return known;
  const stored = readStored(userId);
  const record = { closed: stored, unsaved: stored };
  records.set(userId, record);
  return record;
}

function update(userId: string, record: TipRecord) {
  records.set(userId, record);
  writeStored(userId, record.unsaved);
  subscribers.forEach(notify => notify());
}

export function subscribeToClosedTips(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

export const closedTips = (userId: string) => recordOf(userId).closed;

export const unsavedTips = (userId: string) => recordOf(userId).unsaved;

export function closeTip(userId: string, id: string) {
  const { closed, unsaved } = recordOf(userId);
  if (closed.includes(id)) return;
  update(userId, { closed: [...closed, id], unsaved: [...unsaved, id] });
}

export function markTipSaved(userId: string, id: string) {
  const { closed, unsaved } = recordOf(userId);
  update(userId, { closed, unsaved: unsaved.filter(other => other !== id) });
}

export function reopenTips(userId: string) {
  update(userId, { closed: [], unsaved: [] });
}
