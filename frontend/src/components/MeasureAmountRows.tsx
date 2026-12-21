import { useState } from 'react';
import type { Product } from '../lib/apiTypes';
import {
  amountRowMeasures,
  genericMeasures,
  isBaseMeasure,
  measureLabel,
  measureRowLabel,
  measureRowUnit,
  type MeasureValues,
  type ProductMeasure,
} from '../lib/measures';
import { ingredientMacros } from '../lib/recipeIngredient';
import { t } from '../i18n';
import { AmountRow } from './AmountRow';

interface MeasureAmountRowsProps {
  product: Product;
  values: MeasureValues;
  activeCode: string;
  onActivate: (code: string) => void;
  onChange: (code: string, value: number | '') => void;
}

function rowKcal(product: Product, code: string, amount: number): number {
  return ingredientMacros({ amount, unit: code, product }).kcal;
}

interface GenericMeasureRowProps extends MeasureAmountRowsProps {
  measures: ProductMeasure[];
}

function GenericMeasureRow({ product, measures, values, activeCode, onActivate, onChange }: GenericMeasureRowProps) {
  const [chosenCode, setChosenCode] = useState(measures[0].code);
  const activeMeasure = measures.find(item => item.code === activeCode);
  if (activeMeasure && activeMeasure.code !== chosenCode) setChosenCode(activeMeasure.code);
  const measure = activeMeasure ?? measures.find(item => item.code === chosenCode) ?? measures[0];
  const value = values[measure.code] ?? '';
  const amount = Number(value) || 0;

  const choose = (code: string) => {
    setChosenCode(code);
    onActivate(code);
  };

  return (
    <AmountRow
      label={measureRowLabel(product, measure)}
      max={measure.max_amount}
      unit={
        <select
          aria-label={t('amount.kitchenMeasure')}
          value={measure.code}
          onFocus={() => onActivate(measure.code)}
          onChange={event => choose(event.target.value)}
          className="min-w-0 bg-surface-container-lowest border border-outline-variant/20 rounded-xl py-2 px-1.5 text-base font-bold text-on-surface outline-hidden focus:ring-2 focus:ring-primary/20"
        >
          {measures.map(item => (
            <option key={item.code} value={item.code}>{measureLabel(item, amount)}</option>
          ))}
        </select>
      }
      value={value}
      kcal={rowKcal(product, measure.code, amount)}
      active={activeCode === measure.code}
      onActivate={() => onActivate(measure.code)}
      onChange={next => onChange(measure.code, next)}
    />
  );
}

export function MeasureAmountRows(props: MeasureAmountRowsProps) {
  const { product, values, activeCode, onActivate, onChange } = props;
  const generic = genericMeasures(product);
  const measures = amountRowMeasures(product);
  const base = measures.filter(measure => isBaseMeasure(product, measure.code));
  const renderRow = (measure: ProductMeasure) => {
    const value = values[measure.code] ?? '';
    const amount = Number(value) || 0;
    return (
      <AmountRow
        key={measure.code}
        label={measureRowLabel(product, measure)}
        max={measure.max_amount}
        unit={measureRowUnit(product, measure, amount)}
        value={value}
        kcal={rowKcal(product, measure.code, amount)}
        active={activeCode === measure.code}
        onActivate={() => onActivate(measure.code)}
        onChange={next => onChange(measure.code, next)}
      />
    );
  };
  return (
    <>
      {measures.filter(measure => !base.includes(measure)).map(renderRow)}
      {generic.length > 0 && <GenericMeasureRow {...props} measures={generic} />}
      {base.map(renderRow)}
    </>
  );
}
