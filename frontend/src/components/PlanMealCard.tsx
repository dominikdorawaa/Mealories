import { useState } from 'react';
import { FoodPlaceholder } from './FoodPlaceholder';
import { RecipeCoverImage } from './RecipeCoverImage';
import { t } from '../i18n';
import { tipTarget, type FeatureTipId } from '../lib/featureTips';
import type { RecipeImage } from '../lib/recipeImage';

interface PlanMealCardProps {
  title: string;
  kcal: string;
  imgSrc?: string | null;
  recipeImage?: RecipeImage | null;
  isRecipe?: boolean;
  onMenuClick: () => void;
  onClick?: () => void;
  isCopyMode?: boolean;
  isSelected?: boolean;
  isManual?: boolean;
  isChanged?: boolean;
  tip?: FeatureTipId;
}

export function PlanMealCard({ title, kcal, imgSrc, recipeImage = null, isRecipe, onMenuClick, onClick, isCopyMode, isSelected, isManual, isChanged, tip }: PlanMealCardProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null);

  const imageClassName = `absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${isCopyMode && !isSelected ? 'grayscale opacity-70' : 'group-hover:scale-105'}`;

  const renderImage = () => {
    if (isRecipe) {
      return (
        <RecipeCoverImage
          image={recipeImage}
          alt={title}
          className="absolute inset-0 w-full h-full"
          imgClassName={imageClassName}
        />
      );
    }
    if (imgSrc && imgSrc !== failedImage) {
      return (
        <img
          src={imgSrc}
          alt={title}
          onError={() => setFailedImage(imgSrc)}
          className={imageClassName}
        />
      );
    }
    return (
      <FoodPlaceholder
        kind={isManual ? 'manual' : 'product'}
        className="absolute inset-0 w-full h-full"
        iconClassName="text-[56px] sm:text-[76px]"
      />
    );
  };

  return (
    <div className="w-full flex flex-col gap-1.5 group relative transition-all duration-300">
      {(isCopyMode || onClick) && (
        <button
          type="button"
          aria-label={title}
          aria-pressed={isCopyMode ? !!isSelected : undefined}
          onClick={isCopyMode ? onMenuClick : onClick}
          className="absolute inset-0 z-[1] rounded-2xl outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
        />
      )}
      <div className={`aspect-square w-full rounded-2xl overflow-hidden bg-surface-container-lowest relative shadow-xs border transition-all ${isSelected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface border-transparent' : 'border-outline-variant/10'}`}>
        {renderImage()}
        <span data-testid="plan-card-kcal" className="absolute left-1 bottom-1 max-w-[calc(100%-8px)] truncate inline-flex items-baseline gap-[2px] rounded-[5px] bg-black/60 backdrop-blur-md px-[5px] py-[3px] leading-none text-white tabular-nums">
          <span className="font-headline text-[10.5px] font-bold">{kcal}</span> <span className="text-[8.5px] font-medium text-white/75">kcal</span>
        </span>
        {isCopyMode ? (
          <div className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${isSelected ? 'bg-primary border-primary text-on-primary' : 'bg-surface/50 backdrop-blur-md border-white/80 text-transparent'}`}>
            <span className="material-symbols-outlined text-[14px] font-bold">check</span>
          </div>
        ) : (
          <button
            type="button"
            aria-label={t('plan.itemMenu', { name: title })}
            onClick={(e) => { e.stopPropagation(); onMenuClick(); }}
            className="absolute top-0 right-0 z-10 w-14 h-14 flex items-start justify-end p-1.5 text-white group/menu active:scale-90 transition-transform"
          >
            <span {...tipTarget(tip)} className="w-8 h-8 bg-black/40 backdrop-blur-md rounded-full shadow-xs flex items-center justify-center group-hover/menu:bg-black/50 transition-colors">
              <span className="material-symbols-outlined text-[18px]">more_horiz</span>
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-col px-0.5 min-w-0">
        <h3 className="font-headline font-semibold text-[12px] sm:text-[13px] text-on-surface leading-tight line-clamp-2">{title}</h3>
        {isChanged && <span className="mt-0.5 text-[11.5px] leading-tight text-on-surface-variant">{t('plan.changedMeal')}</span>}
      </div>
    </div>
  );
}
