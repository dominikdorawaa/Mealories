import { getLanguage, LANGUAGE_OPTIONS, t, type Language } from '../../i18n';

type LanguageSwitchProps = {
  onChange: (language: Language) => void;
  disabled: boolean;
};

export function LanguageSwitch({ onChange, disabled }: LanguageSwitchProps) {
  const current = getLanguage();

  return (
    <div role="group" aria-label={t('auth.language')} className="flex p-1 rounded-full bg-surface-container">
      {LANGUAGE_OPTIONS.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-pressed={value === current}
          disabled={disabled}
          onClick={() => {
            if (value !== current) onChange(value);
          }}
          className={`min-h-11 rounded-full px-3 text-[13.5px] font-semibold transition-colors disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-primary ${
            value === current ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
