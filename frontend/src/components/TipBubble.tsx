import { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import type { FeatureTipId } from '../lib/featureTips';
import { focusTipTarget, followTipTarget } from '../lib/tipTargets';

interface TipBubbleProps {
  id: FeatureTipId;
  kcal: number;
  onClose: () => void;
}

export function TipBubble({ id, kcal, onClose }: TipBubbleProps) {
  const bubbleRef = useRef<HTMLElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const ids = useId();
  const params = { kcal, scope: t('recipes.scope.mine'), action: t('shopping.stopSuggesting') };

  useLayoutEffect(() => {
    if (bubbleRef.current && ringRef.current) return followTipTarget(id, bubbleRef.current, ringRef.current);
  }, [id]);

  const close = () => {
    if (bubbleRef.current?.contains(document.activeElement)) focusTipTarget(id);
    onClose();
  };

  return createPortal(
    <>
      <span ref={ringRef} aria-hidden="true" className="pointer-events-none ring-2 ring-primary animate-tip-pulse" />
      <section
        ref={bubbleRef}
        aria-labelledby={`${ids}-title`}
        aria-describedby={`${ids}-text`}
        aria-live="polite"
        className="group/tip w-[min(296px,calc(100vw-24px))] rounded-[20px] bg-primary text-on-primary pt-4 px-[18px] pb-2 shadow-[0_10px_30px_rgb(0_0_0/0.4)] animate-fade-in"
      >
        <span
          aria-hidden="true"
          className="absolute left-(--tip-arrow) -top-1.5 group-data-[above=true]/tip:top-auto group-data-[above=true]/tip:-bottom-1.5 -ml-[7px] w-3.5 h-3.5 rotate-45 rounded-[3px] bg-primary"
        />
        <h2 id={`${ids}-title`} className="font-headline font-extrabold text-lg leading-[1.22] tracking-tight text-balance text-on-primary">{t(`tips.${id}.title`, params)}</h2>
        <p id={`${ids}-text`} className="mt-1.5 text-[15px] font-medium leading-snug text-pretty">{t(`tips.${id}.text`, params)}</p>
        <button
          type="button"
          onMouseDown={event => event.preventDefault()}
          onClick={close}
          className="block ml-auto -mr-2 h-11 px-2.5 rounded-full text-[15px] font-extrabold outline-hidden focus-visible:ring-2 focus-visible:ring-on-primary active:opacity-70 transition-opacity"
        >
          {t('tips.gotIt')}
        </button>
      </section>
    </>,
    document.body,
  );
}
