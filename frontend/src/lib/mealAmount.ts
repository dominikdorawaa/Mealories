import { isBaseMeasure, measureBaseAmount, type MeasuredProduct } from './measures';

export interface MealAmount {
  portions_consumed: number;
  measure_code: string | null;
  measure_amount: number | null;
}

export function mealAmount(product: MeasuredProduct, code: string, amount: number): MealAmount {
  const base = isBaseMeasure(product, code);
  return {
    portions_consumed: measureBaseAmount(product, code, amount) ?? 0,
    measure_code: base ? null : code,
    measure_amount: base ? null : amount,
  };
}
