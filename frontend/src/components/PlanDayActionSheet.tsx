import { t } from '../i18n';
import { useAppData } from '../lib/AppDataContext';
import { formatCompactNumber } from '../lib/compactNumber';
import { formatShortWeekday, parseIsoDate, todayIsoDate } from '../lib/planDates';
import { planDayLabel } from '../lib/planLabels';
import { PlanAction, PlanActionGroup, PlanActionSheet, PlanSheetDayBadge } from './PlanActionSheet';

interface PlanDayActionSheetProps {
  date: string;
  onCopyToNextDay: () => void;
  onCopyToOtherDays: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function PlanDayActionSheet({ date, onCopyToNextDay, onCopyToOtherDays, onDelete, onClose }: PlanDayActionSheetProps) {
  const { getConsumedForDay } = useAppData();

  return (
    <PlanActionSheet
      label={t('plan.day.manage')}
      title={t('plan.day.manage')}
      meta={<span className="truncate">{planDayLabel(date)} · <span className="font-semibold text-primary tabular-nums">{formatCompactNumber(getConsumedForDay(date).kcal)} kcal</span></span>}
      leading={<PlanSheetDayBadge day={parseIsoDate(date)?.getDate() ?? 0} weekday={formatShortWeekday(date, t('recipeDetails.locale'))} isToday={date === todayIsoDate()} />}
      onClose={onClose}
    >
      <PlanActionGroup>
        <PlanAction icon="event_upcoming" label={t('plan.copyToNextDay')} onClick={onCopyToNextDay} />
        <PlanAction icon="edit_calendar" label={t('plan.day.copyToOtherDays')} onClick={onCopyToOtherDays} />
      </PlanActionGroup>
      <PlanActionGroup>
        <PlanAction icon="delete_sweep" label={t('plan.day.delete')} onClick={onDelete} danger />
      </PlanActionGroup>
    </PlanActionSheet>
  );
}
