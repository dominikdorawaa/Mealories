import { useState, type ClipboardEvent } from 'react';
import { pluralForm, t, type MessageKey } from '../i18n';
import { IMPORT_TEXT_MAX_LENGTH } from '../lib/recipeImport';
import { isOnPlatform, linkList, needsScreenshot, normalizedLink, sourceHost } from '../lib/recipeSource';
import { textContent, type ImportContent, type TextContent } from '../lib/sharedRecipe';
import { useImportFilePicker } from '../lib/useImportFilePicker';
import { SheetSubmit } from './FormSheet';

const RECIPE_SIGNS = /\d|\n/;

interface ImportSourcesProps {
  layout: 'page' | 'sheet';
  text: string;
  disabled: boolean;
  busy?: boolean;
  collecting?: boolean;
  prompt?: { label: string; hint: string };
  onTextChange: (text: string) => void;
  onImport: (contents: ImportContent[]) => void;
}

function linkWithText(text: string): { link: TextContent; whole: TextContent; preferred: TextContent['kind'] } | null {
  const link = textContent(text);
  if (link?.kind !== 'link' || normalizedLink(text)) return null;
  const whole = text.trim();
  const rest = whole.replace(link.url, '').trim();
  return { link, whole: { kind: 'text', text: whole }, preferred: RECIPE_SIGNS.test(rest) ? 'text' : 'link' };
}

function describeContent(content: TextContent): { icon: string; label: string; needsScreenshot?: boolean } {
  if (content.kind === 'text') return { icon: 'notes', label: t('recipeImport.kind.text') };
  const host = sourceHost(content.url) ?? '';
  if (needsScreenshot(content.url)) return { icon: 'info', label: t('recipeImport.kind.instagram'), needsScreenshot: true };
  if (isOnPlatform(host, 'tiktok.com')) return { icon: 'smart_display', label: t('recipeImport.kind.tiktok') };
  if (isOnPlatform(host, 'youtube.com') || host === 'youtu.be') return { icon: 'smart_display', label: t('recipeImport.kind.youtube') };
  return { icon: 'link', label: host };
}

export function ImportSources({ layout, text, disabled, busy = false, collecting = false, prompt, onTextChange, onImport }: ImportSourcesProps) {
  const { openCamera, openGallery, openPdf, inputs } = useImportFilePicker(onImport);
  const page = layout === 'page';
  const [chosenKind, setChosenKind] = useState<TextContent['kind'] | null>(null);
  const links = linkList(text);
  const several = links.length > 1;
  const mixed = several ? null : linkWithText(text);
  const kind = chosenKind ?? mixed?.preferred;
  const content = mixed ? (kind === 'text' ? mixed.whole : mixed.link) : textContent(text);
  const recognized = several
    ? { icon: 'link', label: t(`recipeImport.linkCount.${pluralForm(links.length)}` as MessageKey, { count: links.length }), needsScreenshot: false }
    : content && describeContent(content);

  const submitLabel = several || collecting ? 'recipeImport.add' : 'recipeImport.submit';

  const changeText = (value: string) => {
    setChosenKind(null);
    onTextChange(value);
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const photos = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'));
    if (disabled || photos.length === 0 || event.clipboardData.getData('text/plain')) return;
    event.preventDefault();
    onImport([{ kind: 'photos', photos }]);
  };

  const submit = () => {
    if (recognized?.needsScreenshot) openGallery();
    else if (several) onImport(links.map(url => ({ kind: 'link', url })));
    else if (content) onImport([content]);
  };

  const tileClass = `${page ? 'h-[104px]' : 'h-[76px]'} rounded-[22px] bg-surface-container flex flex-col items-center justify-center gap-1 text-sm font-semibold text-on-surface active:scale-[0.98] transition-transform disabled:opacity-50 disabled:active:scale-100`;
  const fieldSize = prompt
    ? 'min-h-[min(50dvh,max(7rem,calc(100dvh-17rem)))] max-h-[max(7rem,calc(100dvh-20rem))]'
    : page ? 'min-h-[120px] max-h-[45dvh]' : 'min-h-[76px] max-h-[30dvh]';
  const fieldLabel = prompt?.label ?? t('recipeImport.field');
  const fieldText = text
    ? 'text-base leading-normal'
    : `font-headline font-bold tracking-tight leading-tight ${page ? 'text-[22px]' : 'text-[19px]'}`;

  return (
    <div className={`flex flex-col gap-2.5 ${page || prompt ? 'flex-1' : ''}`}>
      <div className={`rounded-[22px] bg-surface-container p-4 flex flex-col gap-2 focus-within:ring-2 focus-within:ring-primary/60 transition-shadow ${page ? 'min-h-[260px]' : ''}`}>
        <textarea
          value={text}
          maxLength={IMPORT_TEXT_MAX_LENGTH}
          readOnly={busy}
          onChange={event => changeText(event.target.value)}
          onPaste={handlePaste}
          aria-label={fieldLabel}
          placeholder={fieldLabel}
          className={`w-full flex-1 resize-none bg-transparent text-on-surface outline-hidden field-sizing-content wrap-anywhere placeholder:text-on-surface-variant ${fieldSize} ${fieldText}`}
        />
        {recognized && (
          <div className="min-h-11 -mr-2 -mb-2 flex items-center gap-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-primary">{recognized.icon}</span>
            <span role="status" className="flex-1 min-w-0 truncate text-sm font-semibold text-on-surface">{recognized.label}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => changeText('')}
              aria-label={t('recipeImport.clear')}
              className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant active:scale-90 transition-transform"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        )}
        {mixed && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setChosenKind(kind === 'text' ? 'link' : 'text')}
            className="self-start h-11 -mb-2 text-sm font-bold text-primary active:opacity-60 transition-opacity"
          >
            {t(kind === 'text' ? 'recipeImport.useLink' : 'recipeImport.useText')}
          </button>
        )}
        {(page || prompt) && !recognized && <p className="text-sm leading-relaxed text-on-surface-variant">{prompt?.hint ?? t('recipeImport.hint')}</p>}
      </div>

      {!prompt && (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" disabled={disabled} onClick={openCamera} className={tileClass}>
            <span aria-hidden="true" className="material-symbols-outlined text-primary text-[24px]">photo_camera</span>
            {t('recipeImport.camera')}
          </button>
          <button type="button" disabled={disabled} onClick={openGallery} className={tileClass}>
            <span aria-hidden="true" className="material-symbols-outlined text-primary text-[24px]">photo_library</span>
            {t('recipeImport.gallery')}
          </button>
          <button type="button" disabled={disabled} onClick={openPdf} className={tileClass}>
            <span aria-hidden="true" className="material-symbols-outlined text-primary text-[24px]">picture_as_pdf</span>
            {t('recipeImport.pdf')}
          </button>
        </div>
      )}

      {recognized && (
        <div className={page || prompt ? 'mt-auto pt-2' : ''}>
          <SheetSubmit
            label={t(recognized.needsScreenshot ? 'recipeImport.pickScreenshot' : submitLabel)}
            busy={busy}
            disabled={disabled}
            onClick={submit}
          />
        </div>
      )}

      {inputs}
    </div>
  );
}
