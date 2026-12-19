import { expect, it } from 'vitest';
import { planTipTargets } from './planTips';

const DAYS = [{ date: 'friday', isToday: false }, { date: 'saturday', isToday: true }, { date: 'sunday', isToday: false }];

const targets = (meals: Record<string, string[]>) => planTipTargets(DAYS, date => (meals[date] ?? []).map(id => ({ id })));

it('has nothing to point at in an empty plan', () => {
  expect(targets({})).toEqual({ copyDay: undefined, summaryDay: undefined, movedMealId: undefined });
});

it('points at copying only a day with at least two meals', () => {
  expect(targets({ saturday: ['a'] })).toEqual({ copyDay: undefined, summaryDay: 'saturday', movedMealId: undefined });
  expect(targets({ saturday: ['a'], sunday: ['b', 'c'] })).toEqual({ copyDay: 'sunday', summaryDay: 'saturday', movedMealId: 'a' });
});

it('prefers today over earlier days', () => {
  expect(targets({ friday: ['a', 'b'], saturday: ['c', 'd'] })).toEqual({ copyDay: 'saturday', summaryDay: 'saturday', movedMealId: 'c' });
});
