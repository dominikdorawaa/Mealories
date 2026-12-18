import { afterEach, describe, expect, it } from 'vitest';
import { formatKitchenAmount, setKitchenFractions } from './kitchenAmount';

afterEach(() => setKitchenFractions(true));

describe('formatKitchenAmount', () => {
  it('shows common fractions of kitchen measures as fraction characters', () => {
    expect(formatKitchenAmount(0.25, 'tbsp')).toBe('¼');
    expect(formatKitchenAmount(0.33, 'cup')).toBe('⅓');
    expect(formatKitchenAmount(0.5, 'tsp')).toBe('½');
    expect(formatKitchenAmount(0.67, 'cup')).toBe('⅔');
    expect(formatKitchenAmount(0.75, 'piece')).toBe('¾');
  });

  it('shows whole numbers and mixed numbers', () => {
    expect(formatKitchenAmount(2, 'tbsp')).toBe('2');
    expect(formatKitchenAmount(1.5, 'cup')).toBe('1 ½');
    expect(formatKitchenAmount(2.333, 'tsp')).toBe('2 ⅓');
    expect(formatKitchenAmount(1.99, 'piece')).toBe('2');
  });

  it('shows values far from a common fraction with up to two decimals', () => {
    expect(formatKitchenAmount(0.3, 'tbsp')).toBe('0.3');
    expect(formatKitchenAmount(1.15, 'cup')).toBe('1.15');
    expect(formatKitchenAmount(0.01, 'pinch')).toBe('0.01');
    expect(formatKitchenAmount(0, 'pinch')).toBe('0');
  });

  it('keeps weights and volumes as numbers', () => {
    expect(formatKitchenAmount(0.25, 'kg')).toBe('0.25');
    expect(formatKitchenAmount(1.5, ' L ')).toBe('1.5');
    expect(formatKitchenAmount(12.5, 'g')).toBe('12.5');
    expect(formatKitchenAmount(250.25, 'ml')).toBe('250.3');
  });

  it('shows kitchen measures as decimals when fractions are turned off', () => {
    setKitchenFractions(false);
    expect(formatKitchenAmount(0.25, 'tbsp')).toBe('0.25');
    expect(formatKitchenAmount(1.5, 'cup')).toBe('1.5');
    expect(formatKitchenAmount(12.5, 'g')).toBe('12.5');
  });
});
