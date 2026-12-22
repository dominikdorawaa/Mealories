import { t } from '../../i18n';
import { NumberStepper } from './NumberStepper';

const MIN_AGE = 16;

export function AgeRow({ age, onChange }: { age: number; onChange: (age: number) => void }) {
  return (
    <div className="min-h-[66px] flex items-center justify-between gap-3">
      <div>
        <span className="block text-base font-medium text-on-surface">{t('settings.profile.age')}</span>
        <span className="block text-[13px] text-on-surface-variant">{t('settings.profile.ageMinimum', { age: MIN_AGE })}</span>
      </div>
      <NumberStepper label={t('settings.profile.age')} value={age} onChange={onChange} min={MIN_AGE} max={100} step={1} unit={t('settings.unit.years')} />
    </div>
  );
}
