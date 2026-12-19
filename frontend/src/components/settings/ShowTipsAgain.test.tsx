import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ShowTipsAgain } from './ShowTipsAgain';
import { FeatureTipsContext, type FeatureTips } from '../../lib/featureTips';
import { t } from '../../i18n';

const reset = vi.fn();

const tips: FeatureTips = { openTip: null, isSeen: () => false, close: vi.fn(), reset };

const renderLink = () => render(<FeatureTipsContext.Provider value={tips}><ShowTipsAgain /></FeatureTipsContext.Provider>);

const openConfirmation = () => fireEvent.click(screen.getByRole('button', { name: t('tips.reset') }));

const confirm = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: t('tips.resetConfirm') })); });

afterEach(() => {
  cleanup();
  reset.mockReset();
  vi.useRealTimers();
});

it('asks before bringing the tips back', async () => {
  renderLink();
  openConfirmation();
  fireEvent.click(screen.getByRole('button', { name: t('common.cancel') }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(reset).not.toHaveBeenCalled();

  vi.useFakeTimers();
  reset.mockResolvedValue(undefined);
  openConfirmation();
  await confirm();
  expect(reset).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain(t('tips.resetDone'));

  act(() => { vi.runAllTimers(); });
  expect(screen.queryByRole('status')).toBeNull();
});

it('says when the tips could not be brought back', async () => {
  reset.mockRejectedValue(new Error('offline'));
  renderLink();
  openConfirmation();
  await confirm();
  expect(screen.getByRole('alert').textContent).toBe(t('tips.resetFailed'));
  expect(screen.queryByRole('status')).toBeNull();
});

it('is hidden when tips are not available', () => {
  render(<ShowTipsAgain />);
  expect(screen.queryByRole('button')).toBeNull();
});
