import { pluralForm, t, type MessageKey } from '../i18n';

function portionForm(count: number): string {
  return Number.isInteger(count) ? pluralForm(count) : 'fraction';
}

export function portionWord(count: number): string {
  return t(`recipeDetails.portionWord.${portionForm(count)}` as MessageKey);
}

export function portionsAccusative(count: number): string {
  return t(`recipeDetails.portionsAccusative.${portionForm(count)}` as MessageKey, { count: Math.round(count * 100) / 100 });
}
