import { useRef, useState, type FocusEvent } from 'react';
import { t } from '../i18n';
import { tipTarget } from '../lib/featureTips';
import { shoppingSuggestions, splitShoppingNames, withLastNameReplaced, type ShoppingHistoryEntry } from '../lib/shoppingNames';
import { useTyping } from '../lib/textEntryFocus';

export const COMMA_USED_STORAGE_KEY = 'mp_shopping_comma_used';
const HOLD_MS = 500;
const ADDED_BEFORE_HIDE_TIP = 5;
const MAX_TEXT_LENGTH = 255;

interface ShoppingAddBarProps {
  history: ShoppingHistoryEntry[];
  products: string[];
  listed: string[];
  onAdd: (names: string[]) => void;
  onStopSuggesting: (name: string) => void;
}

function readCommaUsed(): boolean {
  try {
    return localStorage.getItem(COMMA_USED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeCommaUsed() {
  try {
    localStorage.setItem(COMMA_USED_STORAGE_KEY, '1');
  } catch {
    return;
  }
}

export function ShoppingAddBar({ history, products, listed, onAdd, onStopSuggesting }: ShoppingAddBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const typing = useTyping() && focused;
  const [held, setHeld] = useState<string | null>(null);
  const [commaUsed, setCommaUsed] = useState(readCommaUsed);

  const names = splitShoppingNames(text);
  const suggestions = open ? shoppingSuggestions({ text, history, products, listed }) : [];

  const timesAdded = history.reduce((sum, entry) => sum + entry.times_added, 0);
  const tipName = held === null && timesAdded >= ADDED_BEFORE_HIDE_TIP ? suggestions.find(({ fromHistory }) => fromHistory)?.name : undefined;

  const add = (added: string[]) => {
    if (added.length === 0) return;
    if (added.length > 1 && !commaUsed) {
      setCommaUsed(true);
      writeCommaUsed();
    }
    setText('');
    setHeld(null);
    onAdd(added);
  };

  const cancelHold = () => window.clearTimeout(holdTimer.current);

  const startHold = (name: string) => {
    cancelHold();
    holdTimer.current = window.setTimeout(() => setHeld(name), HOLD_MS);
  };

  const closeWhenLeft = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setOpen(false);
    setHeld(null);
  };

  return (
    <div
      onFocus={() => setOpen(true)}
      onBlur={closeWhenLeft}
      data-add-bar
      data-suggesting={suggestions.length > 0 || undefined}
      className={`fixed bottom-0 inset-x-0 z-40 mx-auto w-full max-w-xl px-3 pt-2.5 bg-surface-container-lowest rounded-t-[28px] shadow-ambient ${typing ? 'pb-[calc(0.5rem+env(safe-area-inset-bottom))]' : 'pb-[calc(4.75rem+env(safe-area-inset-bottom))]'}`}
    >
      {suggestions.length > 0 && (
        <ul
          aria-label={t('shopping.suggestions')}
          onMouseDown={event => event.preventDefault()}
          className="mb-2 rounded-[18px] bg-surface-container overflow-hidden"
        >
          {suggestions.map(({ name, fromHistory }) => (
            <li key={name} className="border-t border-outline-variant/10 first:border-t-0">
              {held === name ? (
                <div className="h-12 pl-4 pr-2 flex items-center gap-3">
                  <span className="flex-1 min-w-0 truncate text-[15px] text-on-surface-variant">{name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setHeld(null);
                      onStopSuggesting(name);
                      inputRef.current?.focus();
                    }}
                    aria-label={t('shopping.stopSuggestingName', { name })}
                    className="h-11 px-3 shrink-0 rounded-full text-sm font-semibold text-primary active:bg-surface-container-high"
                  >
                    {t('shopping.stopSuggesting')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    add(withLastNameReplaced(text, name));
                    inputRef.current?.focus();
                  }}
                  {...tipTarget(name === tipName ? 'shopping-hide-suggestion' : undefined)}
                  onPointerDown={() => startHold(name)}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  onContextMenu={event => {
                    event.preventDefault();
                    setHeld(name);
                  }}
                  className="w-full h-12 px-4 flex items-center gap-3 text-left text-[15px] text-on-surface active:bg-surface-container-high transition-colors"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-on-surface-variant">{fromHistory ? 'history' : 'nutrition'}</span>
                  <span className="flex-1 min-w-0 truncate">{name}</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-primary">add</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {typing && !commaUsed && (
        <p id="shopping-comma-hint" className="px-4 pb-2 text-[13px] text-on-surface-variant">{t('shopping.commaHint')}</p>
      )}
      <form
        onSubmit={event => {
          event.preventDefault();
          add(names);
          setOpen(false);
        }}
        className="h-[54px] pl-4 pr-[5px] flex items-center gap-2 rounded-[18px] bg-surface-container-high focus-within:ring-2 focus-within:ring-primary/40"
      >
        <input
          ref={inputRef}
          type="text"
          autoComplete="off"
          enterKeyHint="enter"
          maxLength={MAX_TEXT_LENGTH}
          aria-label={t('shopping.addField')}
          aria-describedby={typing && !commaUsed ? 'shopping-comma-hint' : undefined}
          placeholder={t('shopping.addPlaceholder')}
          value={text}
          onFocus={() => setFocused(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setFocused(false)}
          onChange={event => {
            setText(event.target.value);
            setOpen(true);
            setHeld(null);
          }}
          className="flex-1 min-w-0 h-full bg-transparent text-base font-medium text-on-surface outline-hidden"
        />
        <button
          type="submit"
          disabled={names.length === 0}
          onMouseDown={event => event.preventDefault()}
          aria-label={t('shopping.addToList')}
          className="min-w-11 h-11 shrink-0 px-2.5 rounded-[14px] flex items-center justify-center gap-0.5 bg-primary text-on-primary font-bold text-[15px] tabular-nums active:scale-95 transition-transform disabled:bg-transparent disabled:text-on-surface-variant"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[22px]">add</span>
          {names.length > 1 && <span aria-hidden="true">{names.length}</span>}
        </button>
      </form>
    </div>
  );
}
