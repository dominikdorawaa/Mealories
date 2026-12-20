import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ShareRecipesTip } from '../components/ShareRecipesTip';
import { FeatureTipsProvider } from './FeatureTipsProvider';
import { closeTip, reopenTips } from './closedTips';
import { IMPORT_SUGGESTION, tipTarget, useFeatureTips, type FeatureTipId } from './featureTips';
import { t } from '../i18n';

const mocks = vi.hoisted(() => ({
  data: {
    user: { userId: 'user-1' } as { userId: string } | null,
    profile: { seen_tips: [] } as Record<string, unknown> | null,
    applyProfile: vi.fn(),
  },
  markTipSeen: vi.fn(),
  forgetSeenTips: vi.fn(),
}));

vi.mock('./AppDataContext', () => ({ useAppData: () => mocks.data }));
vi.mock('./apiClient', () => ({
  ApiError: class extends Error {},
  api: {
    auth: { getUser: () => mocks.data.user },
    profile: { markTipSeen: mocks.markTipSeen, forgetSeenTips: mocks.forgetSeenTips },
  },
}));

const COPY_DAY = t('tips.plan-copy-day.title');
const SCAN = t('tips.add-food-scan.title');

const MOMENT_MS = 1000;
const HALF_HOUR_MS = 30 * 60 * 1000;

function Screen({ tips }: { tips: FeatureTipId[] }) {
  const featureTips = useFeatureTips();
  return (
    <>
      {tips.map(id => (
        <button key={id} type="button" {...tipTarget(id)}>{id}</button>
      ))}
      <input aria-label="search" />
      <button type="button" onClick={() => void featureTips?.reset()}>reset</button>
      {featureTips?.isSeen(IMPORT_SUGGESTION) && <p>import suggestion closed</p>}
    </>
  );
}

const app = (tips: FeatureTipId[]) => <FeatureTipsProvider><Screen tips={tips} /></FeatureTipsProvider>;

const wait = (ms = MOMENT_MS) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

const gotIt = () => fireEvent.click(screen.getByRole('button', { name: t('tips.gotIt') }));

const setVisibility = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

beforeEach(() => {
  vi.useFakeTimers();
  mocks.data.user = { userId: 'user-1' };
  mocks.data.profile = { seen_tips: [] };
  mocks.markTipSeen.mockReset().mockResolvedValue({});
  mocks.forgetSeenTips.mockReset().mockResolvedValue({ seen_tips: [] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  mocks.data.applyProfile.mockClear();
  localStorage.clear();
  reopenTips('user-1');
  reopenTips('user-2');
});

describe('FeatureTipsProvider', () => {
  it('appears a moment after the button does', async () => {
    const view = render(app([]));
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();

    view.rerender(app(['plan-copy-day']));
    expect(screen.queryByText(COPY_DAY)).toBeNull();
    await wait();
    expect(screen.getByRole('region', { name: COPY_DAY })).toBeTruthy();
  });

  it('closes only with the Got it button and saves that on the account', async () => {
    render(app(['plan-copy-day']));
    await wait();

    fireEvent.click(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'plan-copy-day' }));
    expect(screen.getByText(COPY_DAY)).toBeTruthy();
    expect(mocks.markTipSeen).not.toHaveBeenCalled();

    gotIt();
    await wait(0);
    expect(screen.queryByText(COPY_DAY)).toBeNull();
    expect(mocks.markTipSeen).toHaveBeenCalledWith('plan-copy-day');
  });

  it('shows one new tip per app opening', async () => {
    render(app(['plan-copy-day', 'add-food-scan']));
    await wait();
    expect(screen.queryByText(SCAN)).toBeNull();
    gotIt();
    await wait();
    expect(screen.queryByText(SCAN)).toBeNull();

    setVisibility('hidden');
    await wait(HALF_HOUR_MS);
    setVisibility('visible');
    await wait();
    expect(screen.getByText(SCAN)).toBeTruthy();
  });

  it('shows the next step of a tutorial in the same opening', async () => {
    render(app(['recipe-adjust', 'recipe-adjust-amount', 'profile-daily-goal']));
    await wait();
    gotIt();
    await wait(HALF_HOUR_MS);
    expect(screen.queryByText(t('tips.recipe-adjust.title'))).toBeNull();
    expect(screen.getByRole('region', { name: t('tips.recipe-adjust-amount.title') })).toBeTruthy();
    gotIt();
    await wait();
    expect(screen.queryByText(t('tips.profile-daily-goal.title', { kcal: 0 }))).toBeNull();
  });

  it('does not count a short break as a new opening', async () => {
    render(app(['plan-copy-day', 'add-food-scan']));
    await wait();
    gotIt();

    setVisibility('hidden');
    await wait(HALF_HOUR_MS - MOMENT_MS);
    setVisibility('visible');
    await wait();
    expect(screen.queryByText(SCAN)).toBeNull();
  });

  it('comes back after leaving the screen without Got it', async () => {
    const view = render(app(['plan-copy-day']));
    await wait();
    view.rerender(app([]));
    await wait();
    expect(screen.queryByRole('region')).toBeNull();
    view.rerender(app(['plan-copy-day']));
    await wait();
    expect(screen.getByRole('region', { name: COPY_DAY })).toBeTruthy();
  });

  it('never shows tips seen on another device', async () => {
    mocks.data.profile = { seen_tips: ['plan-copy-day'] };
    render(app(['plan-copy-day']));
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();
  });

  it('keeps a follow-up tip until the first one is closed', async () => {
    const first = render(app(['plan-day-summary']));
    await wait();
    expect(screen.queryByText(t('tips.plan-day-summary.title'))).toBeNull();
    first.unmount();

    mocks.data.profile = { seen_tips: ['plan-copy-day'] };
    render(app(['plan-day-summary']));
    await wait();
    expect(screen.getByText(t('tips.plan-day-summary.title'))).toBeTruthy();
  });

  it('waits until typing ends and open sheets are closed', async () => {
    render(app(['plan-copy-day']));
    act(() => screen.getByLabelText('search').focus());
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();

    act(() => screen.getByLabelText('search').blur());
    const sheet = document.body.appendChild(document.createElement('div'));
    sheet.setAttribute('data-scroll-lock', '');
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();

    sheet.remove();
    await wait();
    expect(screen.getByText(COPY_DAY)).toBeTruthy();
  });

  it('shows the suggestion tip while typing', async () => {
    render(app(['shopping-hide-suggestion']));
    act(() => screen.getByLabelText('search').focus());
    await wait();
    expect(screen.getByText(t('tips.shopping-hide-suggestion.title'))).toBeTruthy();
  });

  it('waits until the button is on the screen and not covered', async () => {
    const title = t('tips.recipe-portions.title');
    render(app(['recipe-portions']));
    const button = screen.getByRole('button', { name: 'recipe-portions' });
    const rect = vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 5000, 40, 40));
    await wait();
    expect(screen.queryByText(title)).toBeNull();

    rect.mockReturnValue(new DOMRect(10, 100, 40, 40));
    let hit: Element = document.body.appendChild(document.createElement('div'));
    document.elementFromPoint = () => hit;
    await wait();
    expect(screen.queryByText(title)).toBeNull();

    hit.remove();
    hit = button;
    await wait();
    expect(screen.getByText(title)).toBeTruthy();
    Reflect.deleteProperty(document, 'elementFromPoint');
  });

  it('remembers a closed tip without internet and saves it later', async () => {
    mocks.markTipSeen.mockRejectedValueOnce(new Error('offline'));
    const view = render(app(['plan-copy-day']));
    await wait();
    gotIt();
    await wait();
    view.unmount();
    expect(mocks.markTipSeen).toHaveBeenCalledTimes(1);

    render(app(['plan-copy-day']));
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();
    expect(mocks.markTipSeen).toHaveBeenCalledTimes(2);

    act(() => { window.dispatchEvent(new Event('online')); });
    await wait();
    expect(mocks.markTipSeen).toHaveBeenCalledTimes(2);
  });

  it('keeps the import suggestion closed after it is saved together with another tip', async () => {
    render(app(['plan-copy-day']));
    await wait();
    act(() => closeTip('user-1', IMPORT_SUGGESTION));
    expect(screen.getByText('import suggestion closed')).toBeTruthy();
    gotIt();
    await wait();
    expect(mocks.markTipSeen.mock.calls.flat()).toEqual([IMPORT_SUGGESTION, 'plan-copy-day']);
    expect(screen.getByText('import suggestion closed')).toBeTruthy();
  });

  it('shows every tip again after a reset', async () => {
    mocks.markTipSeen.mockRejectedValue(new Error('offline'));
    render(app(['plan-copy-day']));
    await wait();
    gotIt();
    act(() => closeTip('user-1', IMPORT_SUGGESTION));

    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    await wait(0);
    await wait();
    expect(mocks.data.applyProfile).toHaveBeenCalledWith({ seen_tips: [] });
    expect(screen.queryByText('import suggestion closed')).toBeNull();
    expect(screen.getByText(COPY_DAY)).toBeTruthy();
  });

  it('does not save tips of one user on the account of another', async () => {
    mocks.markTipSeen.mockRejectedValue(new Error('offline'));
    const view = render(app(['plan-copy-day']));
    await wait();
    gotIt();
    await wait(0);
    mocks.markTipSeen.mockClear();

    mocks.data.user = { userId: 'user-2' };
    view.rerender(app(['plan-copy-day']));
    await wait();
    expect(screen.getByText(COPY_DAY)).toBeTruthy();
    expect(mocks.markTipSeen).not.toHaveBeenCalled();
  });

  it('shows nothing when the server does not know tips yet', async () => {
    mocks.data.profile = {};
    render(app(['plan-copy-day']));
    await wait();
    expect(screen.queryByText(COPY_DAY)).toBeNull();
  });

  it('shows a card inside the screen when there is no button to point at', async () => {
    render(<FeatureTipsProvider><ShareRecipesTip /></FeatureTipsProvider>);
    await wait();
    expect(screen.getByRole('region', { name: t('tips.recipes-share.title') })).toBeTruthy();
    gotIt();
    await wait(0);
    expect(screen.queryByRole('region')).toBeNull();
    expect(mocks.markTipSeen).toHaveBeenCalledWith('recipes-share');
  });

  it('returns keyboard focus to the described button', async () => {
    render(app(['plan-copy-day']));
    await wait();
    act(() => screen.getByRole('button', { name: t('tips.gotIt') }).focus());
    gotIt();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'plan-copy-day' }));
  });
});
