import { buildCurrencyAliasMap, type TradeStaticCategory } from '@poe2-pricecheck/core';

const POE_CDN_BASE = 'https://web.poecdn.com';

const iconMapCache = new WeakMap<TradeStaticCategory[], Map<string, string>>();

function toCdnUrl(rawPath: string): string {
  if (/^https?:\/\//i.test(rawPath)) {
    return rawPath;
  }
  return rawPath.startsWith('/') ? `${POE_CDN_BASE}${rawPath}` : `${POE_CDN_BASE}/${rawPath}`;
}

/**
 * Build a lookup map from canonical currency IDs, short abbreviations (`ex`, `div`, `c`),
 * and display names (`Exalted Orb`, `Orb of Alchemy`) to official `web.poecdn.com` icon URLs
 * extracted from cached `/api/trade2/data/static`.
 */
export function buildCurrencyIconMap(staticData?: TradeStaticCategory[]): Map<string, string> {
  if (!staticData || staticData.length === 0) {
    return new Map();
  }
  const cached = iconMapCache.get(staticData);
  if (cached) {
    return cached;
  }

  const map = new Map<string, string>();
  const aliasMap = buildCurrencyAliasMap(staticData);

  for (const category of staticData) {
    for (const entry of category.entries) {
      if (!entry.id || entry.id === 'sep' || !entry.image) {
        continue;
      }
      const url = toCdnUrl(entry.image);
      const idKey = entry.id.trim().toLowerCase();
      if (!map.has(idKey)) {
        map.set(idKey, url);
      }
      if (entry.text && entry.text.trim().length > 0) {
        const textKey = entry.text.trim().toLowerCase();
        if (!map.has(textKey)) {
          map.set(textKey, url);
        }
        const noApos = textKey.replace(/'/g, '');
        if (!map.has(noApos)) {
          map.set(noApos, url);
        }
      }
    }
  }

  // Bind common abbreviations / aliases to their canonical currency icon URLs
  for (const [alias, canonicalId] of Object.entries(aliasMap)) {
    const url = map.get(canonicalId.toLowerCase());
    if (url && !map.has(alias)) {
      map.set(alias, url);
    }
  }

  iconMapCache.set(staticData, map);
  return map;
}

export function resolveCurrencyIconUrl(
  currency: string | undefined,
  staticData?: TradeStaticCategory[],
): string | null {
  if (!currency || !staticData) {
    return null;
  }
  const key = currency.trim().toLowerCase();
  if (!key) {
    return null;
  }
  const map = buildCurrencyIconMap(staticData);
  return map.get(key) ?? map.get(key.replace(/'/g, '')) ?? null;
}
