import { useState, type ReactNode } from 'react';
import { t, type MessageKey } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import type { ImportContent } from '../lib/sharedRecipe';
import { useImportFilePicker } from '../lib/useImportFilePicker';
import { ConfirmSheet } from './ConfirmSheet';
import { ImportSourceArt, type ImportArt } from './ImportSourceArt';
import { ImportSources } from './ImportSources';
import { QuietButton } from './QuietButton';

interface ImportSourceGuideProps {
  text: string;
  disabled: boolean;
  busy: boolean;
  unsent: boolean;
  backToDrafts: ReactNode;
  onTextChange: (text: string) => void;
  onImport: (contents: ImportContent[]) => void;
  onSkip?: () => void;
}

const PASTED = {
  notes: { title: 'onboarding.import.notesTitle', label: 'onboarding.import.notesField', hint: 'onboarding.import.notesPasteHint' },
  links: { title: 'onboarding.import.linksTitle', label: 'onboarding.import.linksField', hint: 'recipeImport.screenshotHint' },
} satisfies Record<string, Record<'title' | 'label' | 'hint', MessageKey>>;

export function ImportSourceGuide({ text, disabled, busy, unsent, backToDrafts, onTextChange, onImport, onSkip }: ImportSourceGuideProps) {
  const [pasting, setPasting] = useState<keyof typeof PASTED | null>(null);
  const [confirmingSkip, setConfirmingSkip] = useState(false);
  const { openGallery, openPdf, inputs } = useImportFilePicker(onImport);
  useCloseOnBack(pasting !== null, () => setPasting(null));

  if (pasting) {
    const { title, label, hint } = PASTED[pasting];
    return (
      <>
        <div className="pb-3 flex items-center gap-1">
          <button type="button" onClick={() => setPasting(null)} aria-label={t('settings.back')} className="w-11 h-11 -ml-2.5 shrink-0 rounded-full flex items-center justify-center text-on-surface active:bg-surface-container transition-colors">
            <span aria-hidden="true" className="material-symbols-outlined">arrow_back</span>
          </button>
          <h1 className="min-w-0 font-headline font-extrabold tracking-tight text-[24px] leading-tight">{t(title)}</h1>
        </div>
        <ImportSources layout="sheet" prompt={{ label: t(label), hint: t(hint) }} collecting text={text} disabled={disabled} busy={busy} onTextChange={onTextChange} onImport={onImport} />
      </>
    );
  }

  const sources: { art: ImportArt; label: MessageKey; hint: MessageKey; open: () => void }[] = [
    { art: 'notes', label: 'onboarding.import.notes', hint: 'onboarding.import.notesHint', open: () => setPasting('notes') },
    { art: 'gallery', label: 'onboarding.import.gallery', hint: 'onboarding.import.galleryHint', open: openGallery },
    { art: 'link', label: 'onboarding.import.links', hint: 'onboarding.import.linksHint', open: () => setPasting('links') },
    { art: 'pdf', label: 'onboarding.import.pdf', hint: 'onboarding.import.pdfHint', open: openPdf },
  ];

  return (
    <>
      {backToDrafts}
      <h1 className="px-1 pb-4 font-headline font-extrabold tracking-tight text-[28px] leading-tight text-balance">{t('onboarding.import.title')}</h1>
      <ul className="flex flex-col gap-2.5">
        {sources.map(({ art, label, hint, open }) => (
          <li key={art}>
            <button
              type="button"
              disabled={disabled}
              onClick={open}
              className="w-full min-h-[76px] rounded-[22px] bg-surface-container py-2 pl-3.5 pr-3 flex items-center gap-4 text-left active:scale-[0.98] transition-transform disabled:opacity-50 disabled:active:scale-100"
            >
              <ImportSourceArt name={art} />
              <span className="flex-1 min-w-0">
                <span className="block text-base font-semibold leading-snug text-on-surface">{t(label)}</span>
                <span className="block mt-0.5 text-[13.5px] leading-snug text-on-surface-variant">{t(hint)}</span>
              </span>
              <span aria-hidden="true" className="material-symbols-outlined text-on-surface-variant">chevron_right</span>
            </button>
          </li>
        ))}
      </ul>
      {inputs}
      {onSkip && (
        <div className="mt-auto pt-2">
          <QuietButton label={t('onboarding.import.skip')} disabled={busy} onClick={() => (unsent ? setConfirmingSkip(true) : onSkip())} />
        </div>
      )}
      {onSkip && confirmingSkip && (
        <ConfirmSheet
          title={t('onboarding.import.skipTitle')}
          description={t('onboarding.import.skipText')}
          confirmLabel={t('onboarding.import.skip')}
          cancelLabel={t('onboarding.import.skipCancel')}
          onConfirm={onSkip}
          onCancel={() => setConfirmingSkip(false)}
        />
      )}
    </>
  );
}
