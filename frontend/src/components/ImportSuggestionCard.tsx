import { t } from '../i18n';

export function ImportSuggestionCard({ onImport, onClose }: { onImport: () => void; onClose: () => void }) {
  return (
    <section aria-labelledby="import-suggestion-title" className="mt-2.5 rounded-[22px] bg-primary/10 p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="material-symbols-outlined text-[24px] text-primary">add_photo_alternate</span>
        <div className="flex-1 min-w-0">
          <h2 id="import-suggestion-title" className="text-[15px] font-semibold leading-snug text-on-surface">{t('importSuggestion.title')}</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-on-surface-variant">{t('importSuggestion.text')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('importSuggestion.close')}
          className="w-11 h-11 -mt-2.5 -mr-2.5 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant active:scale-90 transition-transform"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
      <button type="button" onClick={onImport} className="h-11 rounded-full bg-primary text-on-primary text-sm font-bold active:scale-[0.98] transition-transform">
        {t('importSuggestion.action')}
      </button>
    </section>
  );
}
