import { useId } from 'react';
import { t } from '../i18n';
import { tipTarget, useFeatureTips } from '../lib/featureTips';

export function ShareRecipesTip() {
  const tips = useFeatureTips();
  const titleId = useId();

  return (
    <div {...tipTarget('recipes-share')}>
      {tips?.openTip === 'recipes-share' && (
        <section aria-labelledby={titleId} className="mt-2.5 rounded-[22px] bg-primary/10 px-4 pt-4 pb-1.5">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="material-symbols-outlined text-[24px] text-primary">share</span>
            <div className="flex-1 min-w-0">
              <h2 id={titleId} className="text-[15px] font-semibold leading-snug text-on-surface">{t('tips.recipes-share.title')}</h2>
              <p className="mt-0.5 text-[13px] leading-snug text-on-surface-variant">{t('tips.recipes-share.text')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => tips.close('recipes-share')}
            className="block ml-auto -mr-2 h-11 px-2.5 rounded-full text-sm font-bold text-primary active:opacity-70 transition-opacity"
          >
            {t('tips.gotIt')}
          </button>
        </section>
      )}
    </div>
  );
}
