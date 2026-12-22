import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useAppData } from '../lib/AppDataContext';
import type { DaySelection, MealSelection } from '../lib/planCopySelection';
import { planMealTitle } from '../lib/planLabels';
import { entityId } from '../lib/planTransfer';
import { recipeCoverImage } from '../lib/recipeImage';
import { RecipeCoverImage } from './RecipeCoverImage';

interface CopyBarActions {
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

interface CopyBarProps extends CopyBarActions {
  paddingClass: string;
  confirmLabel: string;
  isEmpty: boolean;
  children: ReactNode;
}

function CopyBar({ paddingClass, confirmLabel, isEmpty, busy, onConfirm, onCancel, children }: CopyBarProps) {
  return (
    <div className={`fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[90%] max-w-[420px] bg-surface-container-lowest shadow-[0_8px_30px_rgb(0,0,0,0.2)] rounded-[2rem] p-3 ${paddingClass} flex items-center justify-between z-[200] animate-slide-up border border-outline-variant/30 overflow-hidden`}>
      {children}
      <div className="flex gap-2 ml-2 shrink-0">
        <button onClick={onCancel} className="px-3 py-2.5 font-bold text-on-surface-variant hover:bg-surface-container-highest rounded-xl transition-colors text-xs active:scale-95">
          {t('plan.cancel')}
        </button>
        <button
          onClick={onConfirm}
          disabled={isEmpty || busy}
          className="px-4 py-2.5 font-bold text-on-primary bg-primary rounded-xl shadow-xs hover:bg-primary/90 transition-colors text-xs disabled:opacity-50 active:scale-95 whitespace-nowrap"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

function CopyBarText({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex flex-col truncate w-full">
      <span className="font-bold text-xs text-on-surface truncate pr-2">{title}</span>
      <span className="text-[10px] text-on-surface-variant font-medium truncate">{detail}</span>
    </div>
  );
}

interface MealCopyBarProps extends CopyBarActions {
  selection: MealSelection;
  sourceDay: string;
}

export function MealCopyBar({ selection: { mode, meal, slots }, sourceDay, ...actions }: MealCopyBarProps) {
  const { recipes, userMeals } = useAppData();
  const recipe = recipes.find(r => r.id === entityId(meal.recipe));
  const isMove = mode === 'move';

  return (
    <CopyBar {...actions} paddingClass="pl-4" isEmpty={slots.length === 0} confirmLabel={isMove ? t('plan.move.confirm') : t('plan.pasteCount', { count: slots.length })}>
      <div className="flex items-center w-[55%] gap-3 overflow-hidden">
        {recipe && (
          <div className="w-10 h-10 rounded-full overflow-hidden shadow-xs shrink-0">
            <RecipeCoverImage
              image={recipeCoverImage(recipe)}
              alt={t('plan.meal.copiedImage')}
              className="w-full h-full"
              imgClassName="w-full h-full object-cover"
            />
          </div>
        )}
        <CopyBarText
          title={isMove ? `${t('plan.move.title')}: ${planMealTitle(meal, recipes, userMeals)}` : (recipe?.name || t('plan.copying'))}
          detail={isMove ? t('plan.move.hint') : t('plan.copyFrom', { day: sourceDay })}
        />
      </div>
    </CopyBar>
  );
}

interface DayCopyBarProps extends CopyBarActions {
  selection: DaySelection;
  sourceDay: string;
}

export function DayCopyBar({ selection: { dates }, sourceDay, ...actions }: DayCopyBarProps) {
  return (
    <CopyBar {...actions} paddingClass="pl-5" isEmpty={dates.length === 0} confirmLabel={t('plan.pasteCount', { count: dates.length })}>
      <div className="flex items-center w-[55%] gap-2 overflow-hidden">
        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-primary text-xl">event_repeat</span>
        </div>
        <CopyBarText title={t('plan.day.copying')} detail={t('plan.day.template', { day: sourceDay })} />
      </div>
    </CopyBar>
  );
}
