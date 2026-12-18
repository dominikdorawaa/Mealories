import { formatCompactNumber } from './compactNumber';
import { AMOUNT_DECIMALS } from './inputLimits';

const BASE_DECIMALS: Record<string, number> = { g: 1, ml: 1, kg: 2, l: 2 };
const TOLERANCE = 0.02;
const NO_BREAK_SPACE = '\u00a0';
const FRACTIONS: [number, string][] = [
  [0, ''],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
];

let showFractions = true;

export function setKitchenFractions(fractions: boolean) {
  showFractions = fractions;
}

function nearestFraction(amount: number): { whole: number; symbol: string } | null {
  if (!showFractions) return null;
  const whole = Math.floor(amount);
  const match = FRACTIONS.find(([value]) => Math.abs(amount - whole - value) <= TOLERANCE);
  if (!match) return null;
  const [value, symbol] = match;
  const nearest = { whole: value === 1 ? whole + 1 : whole, symbol };
  return nearest.whole > 0 || symbol ? nearest : null;
}

export function shownKitchenAmount(amount: number): number {
  const nearest = nearestFraction(amount);
  return nearest && !nearest.symbol ? nearest.whole : Number(amount.toFixed(AMOUNT_DECIMALS));
}

export function formatKitchenAmount(amount: number, unit: string): string {
  const baseDecimals = BASE_DECIMALS[unit.trim().toLowerCase()];
  if (baseDecimals != null) return formatCompactNumber(amount, baseDecimals);
  const nearest = nearestFraction(amount);
  if (!nearest) return formatCompactNumber(amount, AMOUNT_DECIMALS);
  return [nearest.whole || '', nearest.symbol].filter(Boolean).join(NO_BREAK_SPACE);
}
