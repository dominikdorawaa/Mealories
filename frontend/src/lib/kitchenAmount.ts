import { formatCompactNumber } from './compactNumber';

const BASE_DECIMALS: Record<string, number> = { g: 1, ml: 1, kg: 2, l: 2 };
const KITCHEN_DECIMALS = 2;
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

function asFraction(amount: number): string | null {
  const whole = Math.floor(amount);
  const match = FRACTIONS.find(([value]) => Math.abs(amount - whole - value) <= TOLERANCE);
  if (!match) return null;
  const [value, symbol] = match;
  const wholePart = whole + (value === 1 ? 1 : 0);
  if (!symbol) return wholePart > 0 ? String(wholePart) : null;
  return wholePart > 0 ? `${wholePart}${NO_BREAK_SPACE}${symbol}` : symbol;
}

export function formatKitchenAmount(amount: number, unit: string): string {
  const baseDecimals = BASE_DECIMALS[unit.trim().toLowerCase()];
  if (baseDecimals != null) return formatCompactNumber(amount, baseDecimals);
  return (showFractions ? asFraction(amount) : null) ?? formatCompactNumber(amount, KITCHEN_DECIMALS);
}
