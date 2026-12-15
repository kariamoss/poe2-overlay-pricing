import {
  convert,
  type CurrencyRatesSnapshot,
  type TradeStaticCategory,
} from '@poe2-pricecheck/core';
import { formatAmountNumber } from './filter-state.js';

export type QuickConverterCurrency = 'divine' | 'exalted' | 'chaos';

export const CONVERTER_CURRENCIES: readonly QuickConverterCurrency[] = [
  'divine',
  'exalted',
  'chaos',
] as const;

export const CONVERTER_QUICK_AMOUNTS = ['0.25', '0.5', '0.75'] as const;

export const CONVERTER_CURRENCY_LABELS: Record<
  QuickConverterCurrency,
  { short: string; full: string }
> = {
  divine: { short: 'Div', full: 'Divine Orb' },
  exalted: { short: 'Ex', full: 'Exalted Orb' },
  chaos: { short: 'Chaos', full: 'Chaos Orb' },
};

export interface ConvertedCurrencyRow {
  currency: QuickConverterCurrency;
  shortLabel: string;
  fullLabel: string;
  rawValue: number;
  roundedText: string;
}

/**
 * Parse a decimal amount accepting both `.` and `,` (e.g. `0.4` or `0,4`).
 * Returns `null` when empty, incomplete, negative, or invalid.
 */
export function parseConverterAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!cleaned || cleaned === '.') {
    return null;
  }
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

/**
 * Compute equivalents in the remaining main currencies using in-memory `CurrencyRatesSnapshot`
 * (zero network requests).
 */
export function computeCurrencyConversions(
  amount: number | null,
  fromCurrency: QuickConverterCurrency,
  rates: CurrencyRatesSnapshot,
  staticData?: TradeStaticCategory[],
): ConvertedCurrencyRow[] {
  const targets = CONVERTER_CURRENCIES.filter((c) => c !== fromCurrency);
  return targets.map((target) => {
    const meta = CONVERTER_CURRENCY_LABELS[target];
    if (amount === null) {
      return {
        currency: target,
        shortLabel: meta.short,
        fullLabel: meta.full,
        rawValue: Number.NaN,
        roundedText: '—',
      };
    }

    let rawValue = 0;
    try {
      rawValue = convert(amount, fromCurrency, target, rates, staticData);
    } catch {
      rawValue = Number.NaN;
    }

    const roundedText = Number.isFinite(rawValue)
      ? formatAmountNumber(rawValue, target)
      : '—';

    return {
      currency: target,
      shortLabel: meta.short,
      fullLabel: meta.full,
      rawValue,
      roundedText,
    };
  });
}
