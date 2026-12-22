import { LoadFailed } from '../components/LoadFailed';
import { MealDayNotice } from '../components/MealDayNotice';
import { usePlanWindow, VISIBLE_DAYS } from '../lib/usePlanWindow';
import { useShownMealDays } from '../lib/useShownMealDays';
import { BottomNav } from '../components/BottomNav';
import { useCallback, useEffect, useReducer, useState, useRef } from 'react';
import { api } from '../lib/apiClient';
import { useAppData } from '../lib/AppDataContext';
import { useNavigate } from 'react-router-dom';
import { DaySummary } from '../components/DaySummary';
import { PlanWeekStrip } from '../components/PlanWeekStrip';
import { isDayGoalMet } from '../lib/daySummary';
import { mealColor, mealTypeName, profileMealTypes } from '../lib/mealTypes';
import { STRIP_DAYS, addDaysToIsoDate, formatDayMonth, formatDayWithMonthName, formatRelativeDayLabel, formatShortWeekday, parseIsoDate, todayIsoDate } from '../lib/planDates';
import { PlanConflictDialog } from '../components/PlanConflictDialog';
import { PlanDayDeleteSheet } from '../components/PlanDayDeleteSheet';
import { useCloseOnBack } from '../lib/backNavigation';
import { UndoSnackbar } from '../components/UndoSnackbar';
import { DayCopyBar, MealCopyBar } from '../components/PlanCopyBars';
import { PlanDayActionSheet } from '../components/PlanDayActionSheet';
import { PlanMealActionSheet } from '../components/PlanMealActionSheet';
import { PlanSlot } from '../components/PlanSlot';
import { planDayLabel, planMealTitle } from '../lib/planLabels';
import { t, type MessageKey } from '../i18n';
import {
  deleteMeals,
  entityId,
  findConflicts,
  mealsOfDay,
  placeDayOnDates,
  placeMealInSlots,
  slotKey as toSlotKey,
  transferMeals,
  undoTransfer,
  type ConflictMode,
  type Placement,
  type PlanMeal,
  type TransferResult,
} from '../lib/planTransfer';
import { copySelectionReducer, type MealSelection } from '../lib/planCopySelection';
import { AppLoading } from '../components/AppLoading';
import { tipTarget } from '../lib/featureTips';
import { planTipTargets } from '../lib/planTips';

type PendingTransfer = {
  placements: Placement[];
  conflicts: PlanMeal[];
  removedSources: PlanMeal[];
  successKey: MessageKey;
};

type Snackbar = { id: number; message: string; result?: TransferResult; durationMs?: number };

const DELETED_MEAL_SNACKBAR_DURATION_MS = 3000;

const DAY_COLUMN = "w-[33.3333vw] sm:w-[150px] shrink-0 px-2 sm:px-3";
const TODAY_BAND_INSET_PX = 3;

export function Plan() {
  const navigate = useNavigate();
  const { recipes, profile, profileStatus, userMeals, setUserMeals, loading: contextLoading, loadFailed, refreshMeals, getConsumedForDay, reload } = useAppData();
  const [activeMealMenu, setActiveMealMenu] = useState<PlanMeal | null>(null);
  const [copySelection, dispatchCopySelection] = useReducer(copySelectionReducer, null);
  const mealSelection = copySelection?.kind === 'meal' ? copySelection : null;
  const daySelection = copySelection?.kind === 'day' ? copySelection : null;
  const [pendingTransfer, setPendingTransfer] = useState<PendingTransfer | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [snackbar, setSnackbar] = useState<Snackbar | null>(null);
  const transferInFlight = useRef(false);

  const [activeDayMenu, setActiveDayMenu] = useState<string | null>(null);
  const [dayToDelete, setDayToDelete] = useState<string | null>(null);

  const planFailed = profileStatus === 'ready' && (loadFailed.meals || loadFailed.recipes);
  const planReady = !contextLoading && profileStatus === 'ready' && !planFailed;
  const { scrollRef, days, todayIndex, todayVisible, visibleStart, settledDays, stripStart, handleScroll, selectDay, swipeStripWeek, goToToday } = usePlanWindow(planReady);

  const mealDays = useShownMealDays(days[0].date, days[days.length - 1].date);
  useShownMealDays(addDaysToIsoDate(stripStart, -STRIP_DAYS), addDaysToIsoDate(stripStart, STRIP_DAYS * 2 - 1));
  const isDayLoaded = (date: string) => mealDays.statusOf(date) === 'loaded';

  const isStripDayGoalMet = (date: string) => isDayGoalMet(getConsumedForDay(date), profile);

  useEffect(() => {
    if (!contextLoading && profileStatus === 'needsOnboarding') navigate('/onboarding');
  }, [contextLoading, profileStatus, navigate]);

  useEffect(() => {
    refreshMeals();
  }, []);

  const handleDeleteMeal = async (meal: PlanMeal) => {
    setActiveMealMenu(null);
    setUserMeals(prev => prev.filter(m => m.id !== meal.id));
    try {
      await api.meals.delete(meal.id);
    } catch (err) {
      console.error("Error deleting meal:", err);
      showSnackbar(t('plan.snackbar.failed'));
      await refreshMeals();
      return;
    }
    await refreshMeals();
    showSnackbar(t('plan.snackbar.deleted'), { created: [], removed: [meal], complete: true }, DELETED_MEAL_SNACKBAR_DURATION_MS);
  };

  const shownDayName = (date: string) => {
    const day = days.find(shown => shown.date === date);
    return day ? formatDayWithMonthName(day.name, day.date) : '';
  };

  const startMealSelection = (mode: MealSelection['mode'], meal: PlanMeal) => {
    dispatchCopySelection({ type: 'startMeal', mode, meal });
    setActiveMealMenu(null);
  };

  const cancelCopySelection = () => dispatchCopySelection({ type: 'cancel' });

  useCloseOnBack(!!copySelection, cancelCopySelection);
  useCloseOnBack(!!pendingTransfer, () => setPendingTransfer(null));

  const closeSnackbar = useCallback(() => setSnackbar(null), []);

  const showSnackbar = (message: string, result?: TransferResult, durationMs?: number) => {
    setSnackbar(previous => ({ id: (previous?.id ?? 0) + 1, message, result, durationMs }));
  };

  const visibleMeals: PlanMeal[] = userMeals.filter(meal => {
    const rid = entityId(meal.recipe);
    return !rid || recipes.some(r => r.id === rid);
  });

  const copyTransfer = (placements: Placement[]): PendingTransfer => ({
    placements,
    conflicts: findConflicts(visibleMeals, placements),
    removedSources: [],
    successKey: 'plan.snackbar.copied',
  });

  const moveTransfer = (meal: PlanMeal, targetSlot: string): PendingTransfer => {
    const placements = placeMealInSlots(meal, [targetSlot]);
    return {
      placements,
      conflicts: findConflicts(visibleMeals, placements, [meal]),
      removedSources: [meal],
      successKey: 'plan.snackbar.moved',
    };
  };

  const runTransfer = async (transfer: PendingTransfer, mode: ConflictMode) => {
    if (transferInFlight.current) return;
    transferInFlight.current = true;
    setTransferBusy(true);
    try {
      const conflicts = findConflicts(visibleMeals, transfer.placements, transfer.removedSources);
      const result = await transferMeals(transfer.placements, conflicts, mode, transfer.removedSources);
      showSnackbar(t(result.complete ? transfer.successKey : 'plan.snackbar.failed'), result);
    } catch (err) {
      console.error("Error transferring meals:", err);
      showSnackbar(t('plan.snackbar.failed'));
    }
    setPendingTransfer(null);
    cancelCopySelection();
    await refreshMeals();
    transferInFlight.current = false;
    setTransferBusy(false);
  };

  const startTransfer = (transfer: PendingTransfer) => {
    setActiveMealMenu(null);
    setActiveDayMenu(null);
    if (transfer.placements.length === 0) {
      cancelCopySelection();
      showSnackbar(t('plan.snackbar.emptyDay'));
    } else if (!transfer.placements.every(placement => isDayLoaded(placement.meal_date))) {
      transfer.placements.forEach(({ meal_date }) => void mealDays.load(meal_date, meal_date));
      showSnackbar(t('plan.snackbar.failed'));
    } else if (transfer.conflicts.length > 0) {
      setPendingTransfer(transfer);
    } else {
      runTransfer(transfer, 'append');
    }
  };

  const handleUndo = async (result: TransferResult) => {
    setSnackbar(null);
    try {
      await undoTransfer(result);
    } catch (err) {
      console.error("Error undoing meal transfer:", err);
      showSnackbar(t('plan.snackbar.failed'));
    }
    await refreshMeals();
  };

  const handleCopyToNextDay = (meal: PlanMeal) => {
    startTransfer(copyTransfer(placeMealInSlots(meal, [toSlotKey(addDaysToIsoDate(meal.meal_date, 1), meal.meal_type)])));
  };

  const handleCopyDayNext = (dateStr: string) => {
    startTransfer(copyTransfer(placeDayOnDates(visibleMeals, dateStr, [addDaysToIsoDate(dateStr, 1)])));
  };

  const submitCopySelection = () => {
    if (mealSelection && mealSelection.slots.length > 0) {
      startTransfer(mealSelection.mode === 'move'
        ? moveTransfer(mealSelection.meal, mealSelection.slots[0])
        : copyTransfer(placeMealInSlots(mealSelection.meal, mealSelection.slots)));
    } else if (daySelection && daySelection.dates.length > 0) {
      startTransfer(copyTransfer(placeDayOnDates(visibleMeals, daySelection.date, daySelection.dates)));
    }
  };

  const mealsInOrder = (dateStr: string) => {
    const mealTypes = profileMealTypes(profile);
    const order = (meal: PlanMeal) => {
      const index = mealTypes.findIndex(type => type.id === meal.meal_type);
      return index === -1 ? mealTypes.length : index;
    };
    return mealsOfDay(visibleMeals, dateStr).sort((first, second) => order(first) - order(second));
  };

  const dayDeleteItems = (dateStr: string) => {
    const mealTypes = profileMealTypes(profile);
    return mealsInOrder(dateStr)
      .map(meal => ({ id: meal.id, title: mealTitle(meal), detail: mealTypeName(meal.meal_type, mealTypes) }));
  };

  const handleDeleteDay = async (dateStr: string, ids: string[]) => {
    const selectedIds = new Set(ids);
    const mealsToDelete = mealsOfDay(visibleMeals, dateStr).filter(meal => selectedIds.has(meal.id));
    setDayToDelete(null);
    const deletedIds = new Set(mealsToDelete.map(m => m.id));
    setUserMeals(prev => prev.filter(m => !deletedIds.has(m.id)));
    try {
      await deleteMeals(mealsToDelete);
    } catch (err) {
      console.error("Error deleting day meals:", err);
      showSnackbar(t('plan.snackbar.failed'));
    }
    await refreshMeals();
  };

  const requestDeleteDay = (dateStr: string) => {
    setActiveDayMenu(null);
    if (mealsOfDay(visibleMeals, dateStr).length === 0) {
      showSnackbar(t('plan.snackbar.emptyDay'));
      return;
    }
    setDayToDelete(dateStr);
  };

  const mealTitle = (meal: PlanMeal) => planMealTitle(meal, recipes, userMeals);

  const shownTypes = new Set(profileMealTypes(profile).filter(type => type.visible).map(type => type.id));
  const tipDays = settledDays.filter(day => isDayLoaded(day.date));
  const tipTargets = planTipTargets(tipDays, date => mealsInOrder(date).filter(meal => shownTypes.has(meal.meal_type)));

  if (!contextLoading && (profileStatus === 'failed' || planFailed)) {
    return (
      <div className="min-h-dvh bg-surface flex flex-col items-center justify-center">
        <LoadFailed title={t(profileStatus === 'failed' ? 'loadFailed.profile' : 'loadFailed.plan')} onRetry={reload} />
        <BottomNav />
      </div>
    );
  }

  if (contextLoading || profileStatus !== 'ready') {
    return (
      <AppLoading message={t('auth.loading')} />
    );
  }

  return (
    <div className="bg-surface font-body text-on-surface min-h-dvh">
      <main className="pt-[calc(7rem+env(safe-area-inset-top))] max-w-[600px] mx-auto pb-bottom-nav relative">
        <div className="fixed top-0 left-0 right-0 z-40 bg-surface/90 backdrop-blur-md border-b border-outline-variant/5 pt-safe max-w-[600px] mx-auto">
          <PlanWeekStrip
            start={stripStart}
            today={todayIsoDate()}
            visibleStart={visibleStart}
            visibleCount={VISIBLE_DAYS}
            isGoalMet={isStripDayGoalMet}
            onSwipeWeek={swipeStripWeek}
            onSelectDay={selectDay}
          />
        </div>
        <div ref={scrollRef} onScroll={handleScroll} className="w-full overflow-x-auto overflow-y-hidden snap-x snap-mandatory scroll-smooth">
          <div className="w-max flex flex-col pb-6 relative [--plan-column:33.3333vw] sm:[--plan-column:150px]">
            {todayIndex >= 0 && (
              <div
                aria-hidden="true"
                data-today-band
                className="absolute top-2 bottom-2 rounded-[22px] bg-linear-to-b/srgb from-today/[0.11] via-today/[0.05] via-30% to-today/[0.035] pointer-events-none"
                style={{ left: `calc(${todayIndex} * var(--plan-column) + ${TODAY_BAND_INSET_PX}px)`, width: `calc(var(--plan-column) - ${TODAY_BAND_INSET_PX * 2}px)` }}
              />
            )}

            <section className="flex relative pt-2 pb-3 border-b border-outline-variant/10">
              {days.map(day => {
                const isDayCopyMode = !!daySelection;
                const dayLoaded = isDayLoaded(day.date);
                const isSelectedCopyDay = !!daySelection?.dates.includes(day.date);
                const dayLabel = `${day.name}, ${formatDayMonth(day.date)}`;
                const locale = t('recipeDetails.locale');
                const dayNumber = parseIsoDate(day.date)?.getDate();
                const weekdayLabel = day.isToday ? t('plan.today') : `${formatShortWeekday(day.date, locale)} ${dayNumber}`;

                return (
                  <div key={day.date} data-day-column data-day={day.date} className={`${DAY_COLUMN} snap-start`}>
                    <div
                      onClick={() => {
                        if (isDayCopyMode && dayLoaded) {
                          dispatchCopySelection({ type: 'toggleDate', date: day.date });
                        }
                      }}
                      className={`flex flex-col gap-1 rounded-[22px] -mx-2 px-2.5 py-2.5 transition-all duration-300 has-[[aria-expanded=true]]:bg-surface-container-lowest ${isSelectedCopyDay ? 'bg-primary/10 ring-2 ring-primary' : ''} ${mealSelection ? 'opacity-40 grayscale-[30%]' : ''} ${isDayCopyMode ? 'cursor-pointer hover:bg-primary/5' : ''}`}
                    >
                      <div className="relative min-h-9 flex items-center">
                        <span className={`pr-5 font-headline text-[12.5px] font-extrabold leading-tight truncate ${day.isToday ? 'text-primary' : 'text-on-surface'}`}>{weekdayLabel}</span>
                        {isDayCopyMode ? (
                          <div className={`absolute right-0 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center transition-colors shrink-0 border ${isSelectedCopyDay ? 'bg-primary border-primary text-on-primary' : 'bg-surface-container-lowest border-outline-variant/40 text-transparent hover:border-primary/50'}`}>
                            <span className="material-symbols-outlined text-[14px] font-bold">check</span>
                          </div>
                        ) : !mealSelection && dayLoaded ? (
                          <button
                            type="button"
                            aria-label={t('plan.dayMenu', { day: dayLabel })}
                            onClick={(e) => { e.stopPropagation(); setActiveDayMenu(day.date); }}
                            className="group/day-menu absolute -right-3 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-on-surface-variant active:scale-95 transition-transform"
                          >
                            <span {...tipTarget(day.date === tipTargets.copyDay ? 'plan-copy-day' : undefined)} className="w-8 h-8 rounded-full flex items-center justify-center group-hover/day-menu:bg-surface-container-highest transition-colors">
                              <span className="material-symbols-outlined text-[20px]">more_horiz</span>
                            </span>
                          </button>
                        ) : null}
                      </div>
                      {dayLoaded
                        ? <DaySummary consumed={getConsumedForDay(day.date)} targets={profile} dayLabel={dayLabel} interactive={!copySelection} tip={day.date === tipTargets.summaryDay ? 'plan-day-summary' : undefined} />
                        : <MealDayNotice date={day.date} className="w-full h-[72px]" />}
                    </div>
                  </div>
                );
              })}
            </section>

            {profileMealTypes(profile)
              .filter(mt => mt.visible)
              .map((mt, mealIndex) => {
                const color = mealColor(mealIndex);
                return (
                <div key={mt.id} className="flex flex-col relative">
                  <div className="h-14 flex items-end pb-3">
                    <h2 className="sticky left-0 w-screen max-w-[600px] pl-4 pr-4 flex items-center gap-2.5 font-headline font-extrabold text-[15px] text-on-surface tracking-tight">
                      <span
                        aria-hidden="true"
                        data-meal-dot
                        className="w-[9px] h-[9px] rounded-full shrink-0"
                        style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}38` }}
                      />
                      {mt.name}
                    </h2>
                  </div>
                  <section className="flex items-start" data-meal-row>
                    {days.map(day => (
                      <div key={day.date} className={`${DAY_COLUMN} flex flex-col gap-2.5 min-h-[var(--slot-fill,0px)]`} data-slot={toSlotKey(day.date, mt.id)}>
                        <PlanSlot
                          date={day.date}
                          mealType={mt.id}
                          isToday={day.isToday}
                          loaded={isDayLoaded(day.date)}
                          meals={mealsOfDay(visibleMeals, day.date).filter(meal => meal.meal_type === mt.id)}
                          selection={copySelection}
                          movedMealId={tipTargets.movedMealId}
                          onToggle={slot => dispatchCopySelection({ type: 'toggleSlot', slot })}
                          onMealMenu={setActiveMealMenu}
                        />
                      </div>
                    ))}
                  </section>
                </div>
                );
              })}
          </div>
        </div>
        {!todayVisible && !copySelection && (
          <button
            type="button"
            onClick={goToToday}
            aria-label={t('plan.goToToday')}
            className="fixed z-40 right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] h-10 px-4 rounded-full bg-primary text-on-primary font-bold text-sm shadow-ambient flex items-center gap-1.5 active:scale-95 transition-transform animate-fade-in"
          >
            <span className="material-symbols-outlined text-[18px]">today</span>
            {t('plan.today')}
          </button>
        )}
      </main>

      <BottomNav />

      {activeDayMenu && (
        <PlanDayActionSheet
          date={activeDayMenu}
          onCopyToNextDay={() => handleCopyDayNext(activeDayMenu)}
          onCopyToOtherDays={() => { dispatchCopySelection({ type: 'startDay', date: activeDayMenu }); setActiveDayMenu(null); }}
          onDelete={() => requestDeleteDay(activeDayMenu)}
          onClose={() => setActiveDayMenu(null)}
        />
      )}

      {daySelection && (
        <DayCopyBar selection={daySelection} sourceDay={shownDayName(daySelection.date)} busy={transferBusy} onConfirm={submitCopySelection} onCancel={cancelCopySelection} />
      )}

      {activeMealMenu && (
        <PlanMealActionSheet
          meal={activeMealMenu}
          onCopyToNextDay={() => handleCopyToNextDay(activeMealMenu)}
          onCopyToOtherDays={() => startMealSelection('copy', activeMealMenu)}
          onMove={() => startMealSelection('move', activeMealMenu)}
          onDelete={() => handleDeleteMeal(activeMealMenu)}
          onClose={() => setActiveMealMenu(null)}
        />
      )}

      {mealSelection && (
        <MealCopyBar selection={mealSelection} sourceDay={shownDayName(mealSelection.meal.meal_date)} busy={transferBusy} onConfirm={submitCopySelection} onCancel={cancelCopySelection} />
      )}

      {pendingTransfer && (
        <PlanConflictDialog
          conflicts={pendingTransfer.conflicts.map(meal => ({
            id: meal.id,
            title: mealTitle(meal),
            detail: `${formatRelativeDayLabel(meal.meal_date)} • ${mealTypeName(meal.meal_type, profileMealTypes(profile))}`,
          }))}
          busy={transferBusy}
          onOverwrite={() => runTransfer(pendingTransfer, 'overwrite')}
          onAppend={() => runTransfer(pendingTransfer, 'append')}
          onCancel={() => setPendingTransfer(null)}
        />
      )}

      {snackbar && (
        <UndoSnackbar
          key={snackbar.id}
          message={snackbar.message}
          onUndo={snackbar.result ? () => handleUndo(snackbar.result!) : undefined}
          onClose={closeSnackbar}
          durationMs={snackbar.durationMs}
        />
      )}

      {dayToDelete && (
        <PlanDayDeleteSheet
          dayLabel={planDayLabel(dayToDelete)}
          items={dayDeleteItems(dayToDelete)}
          onConfirm={ids => handleDeleteDay(dayToDelete, ids)}
          onCancel={() => setDayToDelete(null)}
        />
      )}
    </div>
  );
}
