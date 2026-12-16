import type { ParsedItem } from '../parser/item-parser.js';
import type { ItemRankingResult } from '../scoring/mod-ranking.js';
import {
  buildTradeQuery,
  type AppliedFilterSummary,
  type BuildTradeQueryOptions,
  type DirectCurrencyInfo,
  type FilterOverride,
  type TradeSearchStatus,
} from './query-builder.js';
import { TradeClientError, type TradeClient, type TradeListing } from './trade-client.js';

export interface SearchLadderOptions {
  item: ParsedItem;
  ranking: ItemRankingResult;
  league: string;
  client: TradeClient;
  queryOptions?: BuildTradeQueryOptions;
  /** Allow Pass 2 relaxation fallback when hits are low or complexity fails (default: true) */
  allowPass2?: boolean;
  /** Minimum Pass 1 hits before triggering Pass 2 relaxation (default: 2 => only when totalHits <= 1) */
  minHitsForPass1?: number;
  /** Maximum search bucket utilization allowed to trigger Pass 2 (default: 0.50) */
  maxUtilizationForPass2?: number;
  /** Fuzzy tolerance for Pass 2 when relaxing 1-2 filters (default: 0.20) */
  pass2FuzzyPct?: number;
}

export interface SearchLadderResult {
  mode: 'direct-currency' | 'trade-search';
  status: TradeSearchStatus;
  listings: TradeListing[];
  totalHits: number;
  queryId?: string;
  ladderStep: 1 | 2;
  appliedFilters: AppliedFilterSummary[];
  tradeUrl?: string;
  directCurrency?: DirectCurrencyInfo;
  relaxationReason?: string;
  fromCache?: boolean;
}

function findLowestScoredFilter(
  filters: AppliedFilterSummary[],
): AppliedFilterSummary | undefined {
  if (filters.length === 0) {
    return undefined;
  }
  let lowest = filters[0]!;
  for (let i = 1; i < filters.length; i++) {
    const candidate = filters[i]!;
    if (candidate.score <= lowest.score) {
      lowest = candidate;
    }
  }
  return lowest;
}

/**
 * Adaptive 2-pass Trade2 search ladder:
 * - Pass 1: standard filters (`fuzzyPct = 0.10` by default).
 * - Pass 2 (Rare/Magic only, if `totalHits < 4` and `getBucketUtilization() < 0.6`):
 *   widens fuzzy tolerance to `20%` when 1-2 filters are active, or drops the
 *   lowest-scored filter when 3+ filters are active, and runs at most 1 retry.
 */
export async function runSearchLadder(
  options: SearchLadderOptions,
): Promise<SearchLadderResult> {
  const { item, ranking, league, client } = options;
  const queryOptions = options.queryOptions ?? {};
  const status: TradeSearchStatus = queryOptions.status ?? 'securable';
  const allowPass2 = options.allowPass2 ?? true;
  const minHits = options.minHitsForPass1 ?? 2;
  const maxUtilization = options.maxUtilizationForPass2 ?? 0.5;
  const pass1Fuzzy = queryOptions.fuzzyPct ?? 0.10;
  const pass2Fuzzy = options.pass2FuzzyPct ?? 0.20;
  const allowWeight2 = queryOptions.allowWeight2 ?? client.hasSessionCookie();

  const built1 = buildTradeQuery(item, ranking, {
    ...queryOptions,
    fuzzyPct: pass1Fuzzy,
    allowWeight2,
  });

  if (built1.mode === 'direct-currency' || !built1.payload) {
    const res: SearchLadderResult = {
      mode: 'direct-currency',
      status,
      listings: [],
      totalHits: 0,
      ladderStep: 1,
      appliedFilters: built1.appliedFilters,
    };
    if (built1.directCurrency !== undefined) {
      res.directCurrency = built1.directCurrency;
    }
    return res;
  }

  let pass1: Awaited<ReturnType<TradeClient['searchAndFetch']>>;
  try {
    pass1 = await client.searchAndFetch(league, built1.payload);
  } catch (err) {
    const isComplexityError =
      err instanceof TradeClientError &&
      err.status === 400 &&
      /too complex/i.test(err.message);

    if (!allowPass2 || !isComplexityError || client.getSearchBucketUtilization() >= maxUtilization) {
      throw err;
    }

    // Fallback when unauthenticated Trade2 rejects `weight2` or high query complexity
    const w2Filters = built1.appliedFilters.filter((f) => f.weight2);
    const toDisable =
      w2Filters.length > 0
        ? w2Filters
        : (() => {
            const lowest = findLowestScoredFilter(
              built1.appliedFilters.filter(
                (f) => f.kind === 'property' || f.kind === 'pseudo' || f.kind === 'mod',
              ),
            );
            return lowest ? [lowest] : [];
          })();

    if (toDisable.length === 0) {
      throw err;
    }

    const fallbackOverrides: FilterOverride[] = [
      ...(queryOptions.overrides ?? []),
      ...toDisable.map((f) => ({ id: f.candidateId ?? f.id, enabled: false as const })),
    ];
    const builtFallback = buildTradeQuery(item, ranking, {
      ...queryOptions,
      fuzzyPct: pass1Fuzzy,
      allowWeight2: false,
      overrides: fallbackOverrides,
    });
    if (!builtFallback.payload) {
      throw err;
    }

    const pass2Fallback = await client.searchAndFetch(league, builtFallback.payload);
    const res: SearchLadderResult = {
      mode: 'trade-search',
      status,
      listings: pass2Fallback.listings,
      totalHits: pass2Fallback.totalHits,
      queryId: pass2Fallback.queryId,
      ladderStep: 2,
      appliedFilters: builtFallback.appliedFilters,
      tradeUrl: pass2Fallback.tradeUrl,
      fromCache: pass2Fallback.fromCache === true,
      relaxationReason:
        w2Filters.length > 0
          ? `Simplified weight2 group(s) due to Trade2 complexity limit: ${w2Filters.map((f) => f.label).join(', ')}`
          : `Dropped filter due to Trade2 complexity limit: ${toDisable[0]!.label}`,
    };
    if (builtFallback.directCurrency !== undefined) {
      res.directCurrency = builtFallback.directCurrency;
    }
    return res;
  }

  const isRareOrMagic =
    (item.rarity === 'Rare' || item.rarity === 'Magic') && !item.isUnique;

  const relaxableFilters = built1.appliedFilters.filter(
    (f) => f.kind === 'property' || f.kind === 'pseudo' || f.kind === 'mod',
  );

  const shouldTryPass2 =
    allowPass2 &&
    isRareOrMagic &&
    pass1.totalHits < minHits &&
    relaxableFilters.length > 0 &&
    client.getSearchBucketUtilization() < maxUtilization;

  if (!shouldTryPass2) {
    const res: SearchLadderResult = {
      mode: 'trade-search',
      status,
      listings: pass1.listings,
      totalHits: pass1.totalHits,
      queryId: pass1.queryId,
      ladderStep: 1,
      appliedFilters: built1.appliedFilters,
      tradeUrl: pass1.tradeUrl,
      fromCache: pass1.fromCache === true,
    };
    if (built1.directCurrency !== undefined) {
      res.directCurrency = built1.directCurrency;
    }
    return res;
  }

  // Determine Pass 2 relaxation strategy
  let built2 = built1;
  let relaxationReason = '';
  const pass1PayloadStr = JSON.stringify(built1.payload);

  if (relaxableFilters.length <= 2) {
    const widened = buildTradeQuery(item, ranking, {
      ...queryOptions,
      fuzzyPct: Math.max(pass1Fuzzy, pass2Fuzzy),
      allowWeight2,
    });
    if (widened.payload && JSON.stringify(widened.payload) !== pass1PayloadStr) {
      built2 = widened;
      relaxationReason = `Widened fuzzy tolerance to ${Math.round(Math.max(pass1Fuzzy, pass2Fuzzy) * 100)}%`;
    } else if (relaxableFilters.length === 2) {
      const lowest = findLowestScoredFilter(relaxableFilters);
      if (lowest) {
        const nextOverrides: FilterOverride[] = [
          ...(queryOptions.overrides ?? []),
          { id: lowest.candidateId ?? lowest.id, enabled: false },
        ];
        built2 = buildTradeQuery(item, ranking, {
          ...queryOptions,
          fuzzyPct: pass1Fuzzy,
          allowWeight2,
          overrides: nextOverrides,
        });
        relaxationReason = `Dropped lowest-scored filter: ${lowest.label}`;
      }
    }
  } else {
    const lowest = findLowestScoredFilter(relaxableFilters);
    if (lowest) {
      const nextOverrides: FilterOverride[] = [
        ...(queryOptions.overrides ?? []),
        { id: lowest.candidateId ?? lowest.id, enabled: false },
      ];
      built2 = buildTradeQuery(item, ranking, {
        ...queryOptions,
        fuzzyPct: pass1Fuzzy,
        allowWeight2,
        overrides: nextOverrides,
      });
      relaxationReason = `Dropped lowest-scored filter: ${lowest.label}`;
    }
  }

  if (!built2.payload || JSON.stringify(built2.payload) === pass1PayloadStr) {
    const res: SearchLadderResult = {
      mode: 'trade-search',
      status,
      listings: pass1.listings,
      totalHits: pass1.totalHits,
      queryId: pass1.queryId,
      ladderStep: 1,
      appliedFilters: built1.appliedFilters,
      tradeUrl: pass1.tradeUrl,
      fromCache: pass1.fromCache === true,
    };
    if (built1.directCurrency !== undefined) {
      res.directCurrency = built1.directCurrency;
    }
    return res;
  }

  const pass2 = await client.searchAndFetch(league, built2.payload);
  const res: SearchLadderResult = {
    mode: 'trade-search',
    status,
    listings: pass2.listings,
    totalHits: pass2.totalHits,
    queryId: pass2.queryId,
    ladderStep: 2,
    appliedFilters: built2.appliedFilters,
    tradeUrl: pass2.tradeUrl,
    fromCache: pass2.fromCache === true,
    relaxationReason,
  };
  if (built2.directCurrency !== undefined) {
    res.directCurrency = built2.directCurrency;
  }
  return res;
}
