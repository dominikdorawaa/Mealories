import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { TipBubble } from '../components/TipBubble';
import { api, ApiError } from './apiClient';
import { useAppData } from './AppDataContext';
import { closedTips, closeTip, markTipSaved, reopenTips, subscribeToClosedTips, unsavedTips } from './closedTips';
import { FEATURE_TIPS, FeatureTipsContext, type FeatureTipId, type FeatureTips } from './featureTips';
import { canShowTip } from './tipTargets';

const CHECK_EVERY_MS = 500;
const NEW_OPENING_AFTER_MS = 30 * 60 * 1000;
const TIP_IDS = Object.keys(FEATURE_TIPS) as FeatureTipId[];
const NO_TIPS: string[] = [];

const isRejected = (error: unknown) => error instanceof ApiError && error.status === 400;

async function saveClosedTips(userId: string) {
  for (const id of unsavedTips(userId)) {
    if (api.auth.getUser()?.userId !== userId) return;
    try {
      await api.profile.markTipSeen(id);
    } catch (error) {
      if (!isRejected(error)) return;
    }
    markTipSaved(userId, id);
  }
}

export function FeatureTipsProvider({ children }: { children: ReactNode }) {
  const { user, profile, applyProfile } = useAppData();
  const userId = user?.userId ?? null;
  const closed = useSyncExternalStore(subscribeToClosedTips, () => (userId ? closedTips(userId) : NO_TIPS));
  const saved: string[] | null = Array.isArray(profile?.seen_tips) ? profile.seen_tips : null;
  const seen = useMemo(() => new Set([...closed, ...(saved ?? NO_TIPS)]), [closed, saved]);
  const [offered, setOffered] = useState<{ userId: string; id: FeatureTipId } | null>(null);
  const offeredId = offered?.userId === userId ? offered.id : null;
  const openTip = offeredId && !seen.has(offeredId) ? offeredId : null;
  const requests = useRef<Promise<unknown>>(Promise.resolve());
  const supported = saved !== null;

  useEffect(() => {
    if (!userId || !supported) return;
    const save = () => {
      requests.current = requests.current.then(() => saveClosedTips(userId));
    };
    save();
    window.addEventListener('online', save);
    return () => window.removeEventListener('online', save);
  }, [userId, supported, closed]);

  useEffect(() => {
    if (!userId || !supported || openTip) return;
    const waiting = TIP_IDS.filter(id => {
      const { after, isNextStep } = FEATURE_TIPS[id];
      return !seen.has(id) && (!after || seen.has(after)) && (!offeredId || isNextStep);
    });
    if (waiting.length === 0) return;
    let candidate: FeatureTipId | undefined;
    const timer = window.setInterval(() => {
      const found = waiting.find(canShowTip);
      if (found && found === candidate) setOffered({ userId, id: found });
      candidate = found;
    }, CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [userId, supported, offeredId, openTip, seen]);

  useEffect(() => {
    let hiddenAt = Infinity;
    const startNewOpening = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (Date.now() - hiddenAt >= NEW_OPENING_AFTER_MS) setOffered(null);
    };
    document.addEventListener('visibilitychange', startNewOpening);
    return () => document.removeEventListener('visibilitychange', startNewOpening);
  }, []);

  const tips = useMemo<FeatureTips>(() => ({
    openTip,
    isSeen: id => seen.has(id),
    close: id => {
      if (userId) closeTip(userId, id);
    },
    reset: async () => {
      if (!userId) return;
      const request = requests.current.then(() => api.profile.forgetSeenTips());
      requests.current = request.catch(() => undefined);
      const updated = await request;
      reopenTips(userId);
      applyProfile(updated);
      setOffered(null);
    },
  }), [openTip, seen, userId, applyProfile]);

  return (
    <FeatureTipsContext.Provider value={tips}>
      {children}
      {openTip && !FEATURE_TIPS[openTip].isCard && (
        <TipBubble key={openTip} id={openTip} kcal={profile?.target_kcal ?? 0} onClose={() => tips.close(openTip)} />
      )}
    </FeatureTipsContext.Provider>
  );
}
