interface TipDay {
  date: string;
  isToday: boolean;
}

const MEALS_WORTH_COPYING = 2;
const MEALS_WORTH_MOVING = 3;

export function planTipTargets<M extends { id: string }>(days: TipDay[], mealsOf: (date: string) => M[]) {
  const todayFirst = [...days].sort((first, second) => Number(second.isToday) - Number(first.isToday));
  const planned = todayFirst.map(({ date }) => ({ date, meals: mealsOf(date) })).filter(({ meals }) => meals.length > 0);
  const mealCount = planned.reduce((sum, { meals }) => sum + meals.length, 0);
  return {
    copyDay: planned.find(({ meals }) => meals.length >= MEALS_WORTH_COPYING)?.date,
    summaryDay: planned[0]?.date,
    movedMealId: mealCount >= MEALS_WORTH_MOVING ? planned[0].meals[0].id : undefined,
  };
}
