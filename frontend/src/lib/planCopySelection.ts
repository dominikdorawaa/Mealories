import { slotKey, type PlanMeal } from './planTransfer';

type MealSelectionMode = 'copy' | 'move';
export type MealSelection = { kind: 'meal'; mode: MealSelectionMode; meal: PlanMeal; slots: string[] };
export type DaySelection = { kind: 'day'; date: string; dates: string[] };

export type CopySelection = MealSelection | DaySelection;

export type CopySelectionAction =
  | { type: 'startMeal'; mode: MealSelectionMode; meal: PlanMeal }
  | { type: 'startDay'; date: string }
  | { type: 'toggleSlot'; slot: string }
  | { type: 'toggleDate'; date: string }
  | { type: 'cancel' };

const toggled = (items: string[], item: string) =>
  items.includes(item) ? items.filter(selected => selected !== item) : [...items, item];

const toggledSlots = ({ mode, meal, slots }: MealSelection, slot: string) => {
  if (mode === 'copy') return toggled(slots, slot);
  if (slot === slotKey(meal.meal_date, meal.meal_type)) return slots;
  return slots.includes(slot) ? [] : [slot];
};

export function copySelectionReducer(selection: CopySelection | null, action: CopySelectionAction): CopySelection | null {
  switch (action.type) {
    case 'startMeal':
      return { kind: 'meal', mode: action.mode, meal: action.meal, slots: [] };
    case 'startDay':
      return { kind: 'day', date: action.date, dates: [] };
    case 'toggleSlot':
      if (selection?.kind !== 'meal') return selection;
      return { ...selection, slots: toggledSlots(selection, action.slot) };
    case 'toggleDate':
      if (selection?.kind !== 'day' || action.date === selection.date) return selection;
      return { ...selection, dates: toggled(selection.dates, action.date) };
    case 'cancel':
      return null;
  }
}
