import { describe, expect, it } from 'vitest';
import { mealAmount } from './mealAmount';
import { measure, withMeasures } from './measureFixtures';

const banana = withMeasures({ unit: '100g' }, measure('piece', 120, true), measure('package', 1000));
const egg = { unit: 'pc' };

describe('mealAmount', () => {
  it('saves a measure with its weight and the base unit without a measure', () => {
    expect(mealAmount(banana, 'package', 2)).toEqual({ portions_consumed: 2000, measure_code: 'package', measure_amount: 2 });
    expect(mealAmount(banana, 'g', 150)).toEqual({ portions_consumed: 150, measure_code: null, measure_amount: null });
    expect(mealAmount(egg, 'piece', 2)).toEqual({ portions_consumed: 2, measure_code: null, measure_amount: null });
  });
});
