import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MeasureAmountRows } from './MeasureAmountRows';
import { withGenericMeasures, withMeasures } from '../lib/measureFixtures';
import type { Product } from '../lib/apiClient';
import type { MeasureValues } from '../lib/measures';
import { t } from '../i18n';

const PRODUCT: Product = withGenericMeasures(withMeasures({ id: 'oil', name: 'Olive oil', kcal: 884, protein: 0, fat: 100, carbs: 0, unit: 'g' }));

function renderRows(values: MeasureValues, activeCode = 'g') {
  const onActivate = vi.fn();
  const onChange = vi.fn();
  render(<MeasureAmountRows product={PRODUCT} values={values} activeCode={activeCode} onActivate={onActivate} onChange={onChange} />);
  return { onActivate, onChange, select: screen.getByLabelText(t('amount.kitchenMeasure')) as HTMLSelectElement };
}

describe('MeasureAmountRows', () => {
  afterEach(cleanup);

  it('offers kitchen measures in a select large enough to avoid zooming on focus', () => {
    const { select } = renderRows({});

    expect(select.value).toBe('tbsp');
    expect(select.className).toContain('text-base');
  });

  it('keeps the amount within the new measure limit when another measure is chosen', () => {
    const { select, onActivate, onChange } = renderRows({ tbsp: 80 });

    fireEvent.change(select, { target: { value: 'cup' } });

    expect(onChange).toHaveBeenCalledWith('cup', 50);
    expect(onActivate).toHaveBeenCalledWith('cup');
  });

  it('activates the shown measure on focus and follows the active measure', () => {
    const { select, onActivate } = renderRows({}, 'tsp');

    fireEvent.focus(select);

    expect(select.value).toBe('tsp');
    expect(onActivate).toHaveBeenCalledWith('tsp');
  });
});
