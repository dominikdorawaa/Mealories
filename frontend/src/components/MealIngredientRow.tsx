import { t } from '../i18n';
import { formatCompactNumber } from '../lib/compactNumber';
import { tipTarget } from '../lib/featureTips';
import { formatKitchenAmount } from '../lib/kitchenAmount';
import { steppedAmount, type MealIngredient } from '../lib/mealIngredients';
import { ingredientAmountLabel, ingredientNutrition, ingredientUnitLabel } from '../lib/recipeIngredient';
import { ingredientNameClass } from '../lib/ingredientNameClass';

interface MealIngredientRowProps {
  ingredient: MealIngredient;
  isStepping: boolean;
  showsTip: boolean;
  onToggle: () => void;
  onStep: (amount: number) => void;
  onOpenSteps: () => void;
  onEditAmount: () => void;
}

export function MealIngredientRow({ ingredient, isStepping, showsTip, onToggle, onStep, onOpenSteps, onEditAmount }: MealIngredientRowProps) {
  const { name, amount, unit, product, included } = ingredient;
  const nutrition = ingredientNutrition(ingredient);
  const shortAmount = `${formatKitchenAmount(amount, unit)} ${ingredientUnitLabel(unit, amount, product)}`;

  const stepButton = (direction: 1 | -1) => {
    const next = steppedAmount(amount, unit, direction);
    return (
      <button
        type="button"
        aria-label={t(direction > 0 ? 'recipeDetails.moreOf' : 'recipeDetails.lessOf', { name })}
        disabled={next === amount}
        onClick={() => onStep(next)}
        className="w-11 h-11 shrink-0 flex items-center justify-center text-on-surface active:scale-90 transition-transform disabled:opacity-35"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{direction > 0 ? 'add' : 'remove'}</span>
      </button>
    );
  };

  return (
    <div data-testid="recipe-ingredient" className="flex items-center gap-2 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={included}
        onClick={onToggle}
        className="flex-1 min-w-0 min-h-12 flex items-center gap-3 text-left active:scale-[0.99] transition-transform"
      >
        <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-lg flex items-center justify-center ${included ? 'bg-primary text-on-primary' : 'border-2 border-on-surface-variant/60'}`}>
          {included && <span className="material-symbols-outlined text-[18px]">check</span>}
        </span>
        <span className="min-w-0 flex flex-col gap-0.5">
          <span className={ingredientNameClass(included)}>{name}</span>
          {!included && <span className="text-[12.5px] text-on-surface-variant">{t('recipeDetails.skipped')}</span>}
          {included && nutrition && <span className="text-[12.5px] tabular-nums leading-tight text-primary"><b className="font-bold">{formatCompactNumber(nutrition.kcal)}</b> kcal</span>}
          {included && !nutrition && <span className="text-[12.5px] italic text-on-surface-variant">{t('nutrients.noData')}</span>}
        </span>
      </button>
      {included && product ? (
        <div className="shrink-0 flex items-center rounded-xl bg-surface-container-low" {...tipTarget(showsTip ? 'recipe-adjust-amount' : undefined)}>
          {isStepping && stepButton(-1)}
          <button
            type="button"
            aria-label={t('recipeDetails.changeAmountOf', { name, amount: ingredientAmountLabel(ingredient) })}
            onClick={isStepping ? onEditAmount : onOpenSteps}
            className={`min-h-11 max-w-28 text-sm font-semibold tabular-nums text-on-surface active:scale-95 transition-transform ${isStepping ? 'min-w-12' : 'px-3'}`}
          >
            {shortAmount}
          </button>
          {isStepping && stepButton(1)}
        </div>
      ) : (
        <span className={`shrink-0 max-w-28 px-3 text-sm font-semibold text-right text-on-surface-variant ${included ? '' : 'line-through'}`}>{shortAmount}</span>
      )}
    </div>
  );
}
