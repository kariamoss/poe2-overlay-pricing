import { useEffect, useState } from 'react';
import type { TradeStaticCategory } from '@poe2-pricecheck/core';
import { resolveCurrencyIconUrl } from '../utils/currency-icons.js';
import { formatShortCurrency } from '../utils/filter-state.js';

interface CurrencyIconProps {
  currency: string;
  staticData?: TradeStaticCategory[] | undefined;
  size?: number;
  title?: string;
  showFallbackText?: boolean;
}

export function CurrencyIcon({
  currency,
  staticData,
  size = 18,
  title,
  showFallbackText = false,
}: CurrencyIconProps) {
  const url = resolveCurrencyIconUrl(currency, staticData);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed) {
    if (!showFallbackText) {
      return null;
    }
    return (
      <span className="currency-fallback-pill mono" title={title ?? currency}>
        {formatShortCurrency(currency)}
      </span>
    );
  }

  return (
    <img
      className="currency-icon"
      src={url}
      width={size}
      height={size}
      alt=""
      title={title ?? currency}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
