import { useState } from 'react';
import { t } from '../i18n';
import { useCloseOnBack } from '../lib/backNavigation';
import { formatCompactNumber } from '../lib/compactNumber';
import { tipTarget, useFeatureTips } from '../lib/featureTips';
import { ingredientNameClass } from '../lib/ingredientNameClass';
import { groupBySection, sectionHeading, sectionsFromIngredients } from '../lib/ingredientSections';
import { macroTextClass } from '../lib/macroColors';
import type { MealIngredient } from '../lib/mealIngredients';
import { portionsAccusative, portionWord } from '../lib/portionWords';
import { ingredientAmountLabel, ingredientNutrition } from '../lib/recipeIngredient';
import type { useMealIngredients } from '../lib/useMealIngredients';
import { IngredientAmountScreen } from './IngredientAmountScreen';
import { IngredientPicker } from './IngredientPicker';
import { MealIngredientRow } from './MealIngredientRow';

const PORTION_STEP = 0.5;
const TEXT_BUTTON_CLASS = 'min-h-11 self-start flex items-center gap-1.5 text-sm font-bold active:scale-95 transition-transform';

interface RecipeIngredientsSectionProps {
  meal: ReturnType<typeof useMealIngredients>;
  basePortions: number;
  gramsPerPortion: number;
  kcalPerPortion: number;
  adjustable: boolean;
  onChange: (ingredients: MealIngredient[] | null) => void;
}

function IngredientRow({ ingredient }: { ingredient: MealIngredient }) {
  const nutrition = ingredientNutrition(ingredient);
  return (
    <div data-testid="recipe-ingredient" className="flex items-start justify-between gap-3 py-3">
      <div className="flex flex-col gap-1 min-w-0">
        <span className={ingredientNameClass(ingredient.included)}>{ingredient.name}</span>
        {!ingredient.included && <span className="text-[12.5px] text-on-surface-variant">{t('recipeDetails.skipped')}</span>}
        {ingredient.included && nutrition && (
          <span className="flex flex-wrap items-baseline gap-x-2 text-[12.5px] tabular-nums leading-tight">
            <span data-testid="ingredient-kcal" className="text-primary"><b className="font-bold">{formatCompactNumber(nutrition.kcal)}</b> kcal</span>
            <span className={macroTextClass.protein}>{t('plan.summary.proteinShort')} <b className="font-bold">{formatCompactNumber(nutrition.protein, 1)}</b></span>
            <span className={macroTextClass.fat}>{t('plan.summary.fatShort')} <b className="font-bold">{formatCompactNumber(nutrition.fat, 1)}</b></span>
            <span className={macroTextClass.carbs}>{t('plan.summary.carbsShort')} <b className="font-bold">{formatCompactNumber(nutrition.carbs, 1)}</b></span>
          </span>
        )}
        {ingredient.included && !nutrition && <span className="text-[12.5px] italic text-on-surface-variant">{t('nutrients.noData')}</span>}
      </div>
      <span className={`text-sm font-semibold text-on-surface-variant whitespace-nowrap shrink-0 text-right ${ingredient.included ? '' : 'line-through'}`}>
        {ingredientAmountLabel(ingredient)}
      </span>
    </div>
  );
}

export function RecipeIngredientsSection({ meal, basePortions, gramsPerPortion, kcalPerPortion, adjustable, onChange }: RecipeIngredientsSectionProps) {
  const tips = useFeatureTips();
  const [chosenPortions, setChosenPortions] = useState<number | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [steppedIndex, setSteppedIndex] = useState<number | null>(null);
  const [editedIndex, setEditedIndex] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  useCloseOnBack(editedIndex !== null, () => setEditedIndex(null));

  const portions = chosenPortions ?? basePortions;
  const shown = sectionsFromIngredients(meal.ingredients.map(ingredient => ({ ...ingredient, amount: ingredient.amount * portions })));
  const tipIndex = shown.ingredients.findLastIndex(ingredient => ingredient.included && ingredient.product);
  const edited = editedIndex === null ? null : shown.ingredients[editedIndex];

  const toggleAdjusting = () => {
    if (!adjusting) tips?.close('recipe-adjust');
    setAdjusting(!adjusting);
    setSteppedIndex(null);
  };

  const changeAmount = (index: number, amount: number, unit: string) =>
    onChange(meal.withQuantity(index, { amount: amount / portions, unit }));

  return (
    <section className="px-4 mt-8 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline font-extrabold text-lg tracking-tight text-on-surface">{t('recipeDetails.ingredients')}</h2>
        <div className="flex items-center h-9 rounded-full bg-surface-container-low">
          <button
            type="button"
            onClick={() => setChosenPortions(Math.max(PORTION_STEP, portions - PORTION_STEP))}
            aria-label={t('recipeDetails.fewerPortions')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface active:scale-90 transition-transform"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">remove</span>
          </button>
          <span className="min-w-16 px-1 text-center text-[13.5px] font-bold tabular-nums text-on-surface whitespace-nowrap">
            {formatCompactNumber(portions, 2)} {portionWord(portions)}
          </span>
          <button
            type="button"
            onClick={() => setChosenPortions(portions + PORTION_STEP)}
            aria-label={t('recipeDetails.morePortions')}
            {...tipTarget('recipe-portions')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface active:scale-90 transition-transform"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">add</span>
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1 min-h-8">
        <span className="text-[13px] text-on-surface-variant">
          {t('recipeDetails.ingredientsFor', { portions: portionsAccusative(portions) })} · {formatCompactNumber(portions * gramsPerPortion)} g
          {adjusting && <span role="status" className="font-bold text-primary"> · {formatCompactNumber(kcalPerPortion * portions)} kcal</span>}
        </span>
        {Math.abs(portions - basePortions) > 1e-9 && (
          <button
            type="button"
            onClick={() => setChosenPortions(null)}
            className="flex items-center gap-1 text-[13px] font-bold text-primary px-2 py-1.5 rounded-lg active:scale-95 transition-transform"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">restart_alt</span>
            {t('recipeDetails.wholeRecipe')}
          </button>
        )}
      </div>

      {groupBySection(shown.ingredients, shown.sections).map((group, groupIndex) => (
        <div key={group.section?.name ?? 'all'} className={`flex flex-col ${groupIndex > 0 ? 'mt-5 pt-4 border-t border-outline-variant/20' : ''}`}>
          {group.section && (
            <h3 className={`${groupIndex > 0 ? '' : 'mt-4'} mb-1 font-headline font-bold text-[15px] text-on-surface`}>{sectionHeading(group.section.name)}</h3>
          )}
          <div className="flex flex-col divide-y divide-outline-variant/10">
            {group.items.map(({ ingredient, index }) => (adjusting ? (
              <MealIngredientRow
                key={index}
                ingredient={ingredient}
                isStepping={steppedIndex === index}
                showsTip={tipIndex === index}
                onToggle={() => onChange(meal.withIncluded(index, !ingredient.included))}
                onStep={amount => changeAmount(index, amount, ingredient.unit)}
                onOpenSteps={() => setSteppedIndex(index)}
                onEditAmount={() => setEditedIndex(index)}
              />
            ) : (
              <IngredientRow key={index} ingredient={ingredient} />
            )))}
          </div>
        </div>
      ))}

      {!meal.hasIncluded && <p role="alert" className="mt-2 text-sm font-semibold text-error">{t('recipeDetails.noneIncluded')}</p>}

      {adjusting && (
        <div className="mt-1 flex flex-col">
          <button type="button" onClick={() => setPicking(true)} className={`${TEXT_BUTTON_CLASS} text-primary`}>
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">add</span>
            {t('recipeDetails.addIngredient')}
          </button>
          {meal.changedIngredients && (
            <button type="button" onClick={() => onChange(null)} className={`${TEXT_BUTTON_CLASS} text-on-surface-variant`}>
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">restart_alt</span>
              {t('recipeDetails.adjustReset')}
            </button>
          )}
        </div>
      )}

      {adjustable && (
        <div className="mt-2 pt-2 min-h-12 flex items-center justify-between gap-3 border-t border-outline-variant/10">
          <span className="text-[13px] leading-snug text-on-surface-variant">{t(adjusting || meal.changedIngredients ? 'recipeDetails.adjustNote' : 'recipeDetails.adjustHint')}</span>
          <button
            type="button"
            aria-expanded={adjusting}
            onClick={toggleAdjusting}
            {...tipTarget(adjusting ? undefined : 'recipe-adjust')}
            className={`shrink-0 min-h-11 text-sm font-bold text-primary active:scale-95 transition-transform ${adjusting ? 'px-4 rounded-full bg-primary/10' : ''}`}
          >
            {t(adjusting ? 'recipeDetails.adjustDone' : 'recipeDetails.adjustLabel')}
          </button>
        </div>
      )}

      {edited?.product && editedIndex !== null && (
        <IngredientAmountScreen
          product={edited.product}
          initial={{ amount: Math.round(edited.amount * 100) / 100, unit: edited.unit }}
          submitLabel={t('recipeIngredients.save')}
          onSubmit={({ amount, unit }) => {
            changeAmount(editedIndex, amount, unit);
            setEditedIndex(null);
          }}
          onBack={() => setEditedIndex(null)}
        />
      )}

      {picking && (
        <IngredientPicker
          onPick={(product, { amount, unit }) => {
            onChange(meal.withAdded(product, { amount: amount / portions, unit }));
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}
