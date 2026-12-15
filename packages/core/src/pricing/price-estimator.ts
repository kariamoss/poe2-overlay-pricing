import {
  CurrencyConversionError,
  convert,
  normalizeCurrencyId,
  toBestCurrency,
  type BestCurrencyResult,
  type CurrencyRatesInput,
  type CurrencySparkline,
} from '../data/currency-rates.js';
import type { TradeStaticCategory } from '../data/trade-data.js';
import type { ParsedItem } from '../parser/item-parser.js';
import type { ItemRankingResult } from '../scoring/mod-ranking.js';
import type { AppliedFilterSummary, TradeSearchStatus } from '../trade/query-builder.js';
import type { TradeListing } from '../trade/trade-client.js';

export type ConfidenceLabel = 'Very High' | 'High' | 'Moderate' | 'Low' | 'Very Low';

export interface ConfidenceAssessment {
  score: number;
  label: ConfidenceLabel;
  reasons: string[];
  comparablesCount: number;
  dispersionRatio: number;
  medianAgeHours: number;
  ladderStep: 1 | 2;
}

export interface PriceKeyDriver {
  id: string;
  kind: 'property' | 'pseudo' | 'mod';
  label: string;
  score: number;
  normalizedScore?: number;
  value?: number;
  selected: boolean;
}

export interface NativeFloorPrice {
  amount: number;
  currency: string;
}

export interface EvaluatedListing {
  listing: TradeListing;
  priceInExalted: number;
  ageHours: number;
  freshnessWeight: number;
  outlierStatus: 'kept' | 'price-fixer' | 'iqr-outlier' | 'currency-noise';
}

export interface PriceEstimationMeta {
  item?: ParsedItem;
  status?: TradeSearchStatus;
  totalHits?: number;
  ladderStep?: 1 | 2;
  appliedFilters?: AppliedFilterSummary[];
  ranking?: ItemRankingResult;
  staticData?: TradeStaticCategory[];
  nowMs?: number;
}

export interface PriceEstimate {
  hasEstimate: boolean;
  low?: BestCurrencyResult;
  estimated?: BestCurrencyResult;
  high?: BestCurrencyResult;
  lowExalted?: number;
  estimatedExalted?: number;
  highExalted?: number;
  nativeFloorPrice?: NativeFloorPrice;
  confidence: ConfidenceAssessment;
  keyDrivers: PriceKeyDriver[];
  evaluatedListings: EvaluatedListing[];
  stats: {
    totalListingsReceived: number;
    validPricedCount: number;
    ignoredCount: number;
    excludedCount: number;
    priceFixersRemoved: number;
    iqrOutliersRemoved: number;
    keptCount: number;
    totalHits: number;
  };
}

const COMMON_TRADE_CURRENCIES = new Set(['alch', 'regal', 'exalted', 'chaos', 'divine']);

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Compute freshness weight for a listing based on its `indexed` age.
 * - `< 24h` => `1.0`
 * - `1–3d` => `0.5`
 * - `3–7d` => `0.2`
 * - `> 7d` => `0.05`
 */
export function computeFreshnessWeight(ageHours: number): number {
  if (!Number.isFinite(ageHours) || ageHours < 0) {
    return 1.0;
  }
  if (ageHours < 24) {
    return 1.0;
  }
  if (ageHours < 72) {
    return 0.5;
  }
  if (ageHours < 168) {
    return 0.2;
  }
  return 0.05;
}

function computeUnweightedQuantile(sortedAsc: number[], p: number): number {
  const n = sortedAsc.length;
  if (n === 0) return 0;
  if (n === 1) return sortedAsc[0]!;
  const pos = (n - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  const vLo = sortedAsc[lo]!;
  const vHi = sortedAsc[hi]!;
  return vLo + (vHi - vLo) * frac;
}

/**
 * Weighted quantile using midpoint empirical CDF linear interpolation.
 */
export function computeWeightedQuantile(
  sortedPairs: Array<{ value: number; weight: number }>,
  p: number,
): number {
  const n = sortedPairs.length;
  if (n === 0) return 0;
  if (n === 1) return sortedPairs[0]!.value;

  const totalWeight = sortedPairs.reduce((acc, item) => acc + item.weight, 0);
  if (totalWeight <= 0) {
    return computeUnweightedQuantile(
      sortedPairs.map((x) => x.value),
      p,
    );
  }

  const positions: number[] = [];
  let cum = 0;
  for (let i = 0; i < n; i++) {
    const w = sortedPairs[i]!.weight;
    positions.push((cum + w / 2) / totalWeight);
    cum += w;
  }

  if (p <= positions[0]!) {
    return sortedPairs[0]!.value;
  }
  if (p >= positions[n - 1]!) {
    return sortedPairs[n - 1]!.value;
  }

  for (let i = 0; i < n - 1; i++) {
    const posA = positions[i]!;
    const posB = positions[i + 1]!;
    if (p >= posA && p <= posB) {
      const span = posB - posA;
      const t = span > 0 ? (p - posA) / span : 0;
      const valA = sortedPairs[i]!.value;
      const valB = sortedPairs[i + 1]!.value;
      return valA + t * (valB - valA);
    }
  }

  return sortedPairs[n - 1]!.value;
}

function getConfidenceLabel(score: number): ConfidenceLabel {
  if (score >= 80) return 'Very High';
  if (score >= 65) return 'High';
  if (score >= 50) return 'Moderate';
  if (score >= 30) return 'Low';
  return 'Very Low';
}

function formatAgeSummary(ageHours: number): string {
  if (ageHours < 1) {
    return `${Math.max(1, Math.round(ageHours * 60))}m`;
  }
  if (ageHours < 48) {
    return `${ageHours.toFixed(1)}h`;
  }
  return `${(ageHours / 24).toFixed(1)}j`;
}

/**
 * Extract top price-driving modifiers/properties from `modRanking`.
 */
export function extractKeyDrivers(
  ranking?: ItemRankingResult,
  maxDrivers = 4,
): PriceKeyDriver[] {
  if (!ranking || ranking.excluded) {
    return [];
  }

  const propNorm = new Map(ranking.rankedProperties.map((p) => [p.property as string, p.normalized]));
  const pseudoNorm = new Map(ranking.rankedPseudoMods.map((p) => [p.pseudoMod.id, p.normalized]));
  const modNorm = new Map(
    ranking.rankedMods.map((m) => [m.mod.statMatch?.statId ?? m.mod.id, m.normalized]),
  );

  if (ranking.selectedFilters.length > 0) {
    return ranking.selectedFilters.slice(0, maxDrivers).map((f) => {
      const driver: PriceKeyDriver = {
        id: f.id,
        kind: f.kind === 'map' ? 'property' : f.kind,
        label: f.label,
        score: f.score,
        selected: true,
      };
      if (f.kind === 'property' || f.kind === 'map') {
        driver.value = f.value;
        const norm = propNorm.get(f.id);
        if (norm !== undefined) driver.normalizedScore = norm;
      } else if (f.kind === 'pseudo') {
        driver.value = f.value;
        const norm = pseudoNorm.get(f.id);
        if (norm !== undefined) driver.normalizedScore = norm;
      } else {
        const norm = modNorm.get(f.id);
        if (norm !== undefined) driver.normalizedScore = norm;
      }
      return driver;
    });
  }

  // Fallback when no mod cleared auto-select threshold (>= 3)
  const fallback: PriceKeyDriver[] = [];
  for (const p of ranking.rankedProperties) {
    fallback.push({
      id: p.property,
      kind: 'property',
      label: p.property,
      score: p.score,
      normalizedScore: p.normalized,
      value: p.value,
      selected: false,
    });
  }
  for (const pm of ranking.rankedPseudoMods) {
    fallback.push({
      id: pm.pseudoMod.id,
      kind: 'pseudo',
      label: pm.pseudoMod.label,
      score: pm.score,
      normalizedScore: pm.normalized,
      value: pm.pseudoMod.value,
      selected: false,
    });
  }
  for (const rm of ranking.rankedMods) {
    if (rm.hidden) continue;
    fallback.push({
      id: rm.mod.statMatch?.statId ?? rm.mod.id,
      kind: 'mod',
      label: rm.mod.rawText,
      score: rm.score,
      normalizedScore: rm.normalized,
      selected: false,
    });
  }

  return fallback.sort((a, b) => b.score - a.score).slice(0, maxDrivers);
}

/**
 * Statistical local price estimator from normalized Trade2 listings, `CurrencyRates`,
 * freshness weights, anti-price-fixer / IQR outlier rejection, and `modRanking` drivers.
 */
export function estimatePrice(
  listings: TradeListing[],
  rates: CurrencyRatesInput,
  meta: PriceEstimationMeta = {},
): PriceEstimate {
  const status: TradeSearchStatus = meta.status ?? 'securable';
  const ladderStep: 1 | 2 = meta.ladderStep ?? 1;
  const totalHits = meta.totalHits ?? listings.length;
  const nowMs = meta.nowMs ?? Date.now();
  const keyDrivers = extractKeyDrivers(meta.ranking);

  const validEvaluated: EvaluatedListing[] = [];
  let ignoredCount = 0;

  for (const listing of listings) {
    if (
      !listing.price ||
      !Number.isFinite(listing.price.amount) ||
      listing.price.amount <= 0
    ) {
      ignoredCount++;
      continue;
    }

    let priceInExalted: number;
    try {
      priceInExalted = convert(
        listing.price.amount,
        listing.price.currency,
        'exalted',
        rates,
        meta.staticData,
      );
    } catch (err) {
      if (err instanceof CurrencyConversionError) {
        ignoredCount++;
        continue;
      }
      throw err;
    }

    if (!Number.isFinite(priceInExalted) || priceInExalted <= 0) {
      ignoredCount++;
      continue;
    }

    const indexedMs =
      listing.indexedMs > 0
        ? listing.indexedMs
        : listing.indexed
          ? Date.parse(listing.indexed)
          : nowMs;
    const ageHours = Number.isFinite(indexedMs)
      ? Math.max(0, (nowMs - indexedMs) / HOUR_MS)
      : 48;
    const freshnessWeight = computeFreshnessWeight(ageHours);

    validEvaluated.push({
      listing,
      priceInExalted,
      ageHours,
      freshnessWeight,
      outlierStatus: 'kept',
    });
  }

  // Sort ascending by Exalted price
  validEvaluated.sort((a, b) => a.priceInExalted - b.priceInExalted);

  if (validEvaluated.length === 0) {
    return {
      hasEstimate: false,
      confidence: {
        score: 0,
        label: 'Very Low',
        reasons: [
          totalHits === 0
            ? 'Aucun résultat trouvé sur Trade2 pour ces critères'
            : `Aucun comparable exploitable (${ignoredCount} offre(s) ignorée(s) sans prix convertible)`,
        ],
        comparablesCount: 0,
        dispersionRatio: 0,
        medianAgeHours: 0,
        ladderStep,
      },
      keyDrivers,
      evaluatedListings: [],
      stats: {
        totalListingsReceived: listings.length,
        validPricedCount: 0,
        ignoredCount,
        excludedCount: 0,
        priceFixersRemoved: 0,
        iqrOutliersRemoved: 0,
        keptCount: 0,
        totalHits,
      },
    };
  }

  // Step 0: Anti-mispriced non-standard currency shield (e.g. 1 chance / annul / fracturing-orb noise)
  let excludedCount = 0;
  let currencyCleanList = validEvaluated;
  const normalizedCurrByEntry = new Map<EvaluatedListing, string>();
  let minCommonExalted: number | undefined;

  for (let i = 0; i < validEvaluated.length; i++) {
    const entry = validEvaluated[i]!;
    let normCurr = entry.listing.price!.currency.trim().toLowerCase();
    try {
      normCurr = normalizeCurrencyId(entry.listing.price!.currency, meta.staticData);
    } catch {
      // Keep lowercase raw currency string
    }
    normalizedCurrByEntry.set(entry, normCurr);

    if (i < 10 && COMMON_TRADE_CURRENCIES.has(normCurr)) {
      if (minCommonExalted === undefined || entry.priceInExalted < minCommonExalted) {
        minCommonExalted = entry.priceInExalted;
      }
    }
  }

  const filteredAfterCurrency: EvaluatedListing[] = [];
  for (let i = 0; i < validEvaluated.length; i++) {
    const entry = validEvaluated[i]!;
    const normCurr = normalizedCurrByEntry.get(entry)!;
    const isStandard = COMMON_TRADE_CURRENCIES.has(normCurr);

    const isSaturatedChanceNoise =
      totalHits >= 10_000 && normCurr === 'chance' && entry.listing.price!.amount <= 1;
    const isInflatedNonStandardInTop10 =
      !isStandard &&
      i < 10 &&
      minCommonExalted !== undefined &&
      entry.priceInExalted > 2.5 * minCommonExalted;

    if (isSaturatedChanceNoise || isInflatedNonStandardInTop10) {
      entry.outlierStatus = 'currency-noise';
      excludedCount++;
    } else {
      filteredAfterCurrency.push(entry);
    }
  }
  currencyCleanList = filteredAfterCurrency;

  if (currencyCleanList.length === 0) {
    return {
      hasEstimate: false,
      confidence: {
        score: 0,
        label: 'Very Low',
        reasons: [
          `Aucune offre exploitable après exclusion de ${excludedCount} offre(s) en devise non standard (chance/annul/etc.)`,
        ],
        comparablesCount: 0,
        dispersionRatio: 0,
        medianAgeHours: 0,
        ladderStep,
      },
      keyDrivers,
      evaluatedListings: validEvaluated,
      stats: {
        totalListingsReceived: listings.length,
        validPricedCount: validEvaluated.length,
        ignoredCount,
        excludedCount,
        priceFixersRemoved: 0,
        iqrOutliersRemoved: 0,
        keptCount: 0,
        totalHits,
      },
    };
  }

  // Step 1: Windowing (securable floor-oriented) or anti-price-fixer filter (online/any)
  let priceFixersRemoved = 0;
  let workingList = currencyCleanList;
  const isSecurable = status === 'securable';

  if (isSecurable) {
    const maxWindow =
      totalHits <= 25 ? Math.min(10, Math.max(5, Math.ceil(totalHits * 0.4))) : 10;
    workingList = currencyCleanList.slice(0, maxWindow);
  } else if (currencyCleanList.length >= 5) {
    const refPrice = currencyCleanList[2]!.priceInExalted;
    const threshold = 0.65 * refPrice;
    const remaining: EvaluatedListing[] = [];
    for (let i = 0; i < currencyCleanList.length; i++) {
      const entry = currencyCleanList[i]!;
      if (i < 2 && entry.priceInExalted < threshold) {
        entry.outlierStatus = 'price-fixer';
        priceFixersRemoved++;
      } else {
        remaining.push(entry);
      }
    }
    workingList = remaining;
  }

  // Step 2: IQR outlier filter (when N >= 6)
  let iqrOutliersRemoved = 0;
  if (workingList.length >= 6) {
    const prices = workingList.map((e) => e.priceInExalted);
    const q1 = computeUnweightedQuantile(prices, 0.25);
    const q3 = computeUnweightedQuantile(prices, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;

    const iqrFiltered = workingList.filter(
      (e) => e.priceInExalted >= lowerFence && e.priceInExalted <= upperFence,
    );

    if (iqrFiltered.length > 0) {
      const keptSet = new Set(iqrFiltered);
      for (const entry of workingList) {
        if (!keptSet.has(entry)) {
          entry.outlierStatus = 'iqr-outlier';
          iqrOutliersRemoved++;
        }
      }
      workingList = iqrFiltered;
    }
  }

  // Step 3: Weighted floor-oriented quantiles in securable mode (P20 / P35 / P55)
  // vs standard P25 / P50 / P75 in online/any mode
  const pairs = workingList.map((e) => ({
    value: e.priceInExalted,
    weight: e.freshnessWeight,
  }));

  const [pLow, pMid, pHigh] = isSecurable ? [0.2, 0.35, 0.55] : [0.25, 0.5, 0.75];
  const lowExalted = computeWeightedQuantile(pairs, pLow);
  const estimatedExalted = computeWeightedQuantile(pairs, pMid);
  const highExalted = computeWeightedQuantile(pairs, pHigh);

  const low = toBestCurrency(lowExalted, rates);
  const estimated = toBestCurrency(estimatedExalted, rates);
  const high = toBestCurrency(highExalted, rates);

  // Detect dominant native floor currency (>= 60% of kept floor listings in same non-exalted currency)
  let nativeFloorPrice: NativeFloorPrice | undefined;
  const byNativeCurrency = new Map<string, EvaluatedListing[]>();
  for (const entry of workingList) {
    const normCurr = normalizedCurrByEntry.get(entry) ?? entry.listing.price!.currency.trim().toLowerCase();
    const bucket = byNativeCurrency.get(normCurr) ?? [];
    bucket.push(entry);
    byNativeCurrency.set(normCurr, bucket);
  }
  let domCurrency: string | undefined;
  let domEntries: EvaluatedListing[] = [];
  for (const [curr, entries] of byNativeCurrency.entries()) {
    if (entries.length > domEntries.length) {
      domCurrency = curr;
      domEntries = entries;
    }
  }
  if (
    domCurrency &&
    domCurrency !== 'exalted' &&
    workingList.length > 0 &&
    domEntries.length / workingList.length >= 0.6
  ) {
    const nativePairs = domEntries
      .map((e) => ({
        value: e.listing.price!.amount,
        weight: e.freshnessWeight,
      }))
      .sort((a, b) => a.value - b.value);
    const rawNative = computeWeightedQuantile(nativePairs, pMid);
    const roundedNative = Math.round((rawNative + Number.EPSILON) * 100) / 100;
    if (roundedNative > 0) {
      nativeFloorPrice = {
        amount: roundedNative,
        currency: domCurrency,
      };
    }
  }

  // Step 4: Confidence index (0-100) + reasons[]
  const keptCount = workingList.length;
  const dispersionRatio =
    estimatedExalted > 0 ? Math.max(0, (highExalted - lowExalted) / estimatedExalted) : 1;

  const sortedAges = workingList.map((e) => e.ageHours).sort((a, b) => a - b);
  const medianAgeHours = computeUnweightedQuantile(sortedAges, 0.5);

  // Sample size points (max 40)
  let countPts = 3;
  if (keptCount >= 15) countPts = 40;
  else if (keptCount >= 10) countPts = 34;
  else if (keptCount >= 6) countPts = 26;
  else if (keptCount >= 4) countPts = 18;
  else if (keptCount >= 2) countPts = 10;

  // Dispersion points (max 35, capped at 10 when < 3 comparables)
  let dispPts = 2;
  if (keptCount < 3) {
    dispPts = 10;
  } else if (dispersionRatio <= 0.15) {
    dispPts = 35;
  } else if (dispersionRatio <= 0.35) {
    dispPts = 28;
  } else if (dispersionRatio <= 0.60) {
    dispPts = 20;
  } else if (dispersionRatio <= 1.0) {
    dispPts = 10;
  }

  // Freshness / median age points (max 25)
  let agePts = 3;
  if (medianAgeHours < 24) agePts = 25;
  else if (medianAgeHours < 72) agePts = 18;
  else if (medianAgeHours < 168) agePts = 10;

  // Ladder Step penalty
  const ladderPenalty = ladderStep === 2 ? 15 : 0;

  const rawScore = countPts + dispPts + agePts - ladderPenalty;
  let score = Math.min(100, Math.max(0, Math.round(rawScore)));

  // Apply realistic confidence caps for under-constrained Rare/Magic queries
  const isUniqueItem =
    meta.item?.isUnique === true ||
    meta.item?.rarity === 'Unique' ||
    (meta.appliedFilters?.some((f) => f.id === 'misc.corrupted') ?? false);
  const isRareOrMagic = meta.item
    ? (meta.item.rarity === 'Rare' || meta.item.rarity === 'Magic') && !meta.item.isUnique
    : meta.ranking
      ? !meta.ranking.excluded
      : meta.appliedFilters !== undefined && !isUniqueItem;
  const isRareOnly = meta.item
    ? meta.item.rarity === 'Rare' && !meta.item.isUnique
    : isRareOrMagic;

  const hasFilterContext = meta.appliedFilters !== undefined || meta.ranking !== undefined;
  const statFilters: Array<{ kind: string; id: string; tradeFilterKey?: string }> =
    meta.appliedFilters !== undefined
      ? meta.appliedFilters.filter(
          (f) => f.kind === 'property' || f.kind === 'pseudo' || f.kind === 'mod',
        )
      : (meta.ranking?.selectedFilters ?? []).map((f) => ({ kind: f.kind, id: f.id }));

  const statFilterCount = statFilters.length;
  const hasStrongWeaponPrimaryFilter = statFilters.some(
    (f) =>
      (f.kind === 'property' && (f.id === 'PDPS' || f.id === 'EDPS' || f.id === 'DPS')) ||
      f.tradeFilterKey === 'pdps' ||
      f.tradeFilterKey === 'edps' ||
      f.tradeFilterKey === 'dps',
  );

  const capReasons: string[] = [];
  if (dispersionRatio > 1.5) {
    score = Math.min(score, 44);
    capReasons.push('Dispersion très élevée (> 150%, confiance plafonnée à Low)');
  } else if (dispersionRatio > 1.0) {
    score = Math.min(score, 59);
    capReasons.push('Dispersion élevée (> 100%, confiance plafonnée à Moderate)');
  }

  if (hasFilterContext && isRareOrMagic) {
    if (statFilterCount === 0) {
      score = Math.min(score, 25);
      capReasons.push("Aucun filtre d'affixe/stat appliqué (recherche générique)");
    } else if (totalHits >= 10_000 && statFilterCount <= 1) {
      score = Math.min(score, 45);
      capReasons.push("Trop d'offres génériques (10000+, requête trop peu spécifique)");
    } else if (isRareOnly && statFilterCount < 2 && !hasStrongWeaponPrimaryFilter) {
      score = Math.min(score, 79);
      capReasons.push('Moins de 2 filtres pertinents (confiance plafonnée sous Very High)');
    }
  }

  const label = getConfidenceLabel(score);

  const outlierNotes: string[] = [];
  if (excludedCount > 0) outlierNotes.push(`${excludedCount} devise(s) non standard écartée(s)`);
  if (priceFixersRemoved > 0) outlierNotes.push(`${priceFixersRemoved} price-fixer(s)`);
  if (iqrOutliersRemoved > 0) outlierNotes.push(`${iqrOutliersRemoved} outlier(s) IQR`);
  if (ignoredCount > 0) outlierNotes.push(`${ignoredCount} ignoré(s)`);
  const outlierSuffix = outlierNotes.length > 0 ? `, écartés: ${outlierNotes.join(', ')}` : '';

  const dispLabel =
    keptCount < 3
      ? 'échantillon trop réduit pour mesurer la dispersion'
      : dispersionRatio <= 0.25
        ? 'faible'
        : dispersionRatio <= 0.6
          ? 'modérée'
          : 'élevée';

  const quantileRangeLabel = isSecurable ? 'écart P20–P55 / P35' : 'écart P25–P75 / médiane';

  const reasons: string[] = [
    ...capReasons,
    `${keptCount} comparable(s) retenu(s) (total Trade2: ${totalHits}${outlierSuffix})`,
    `Dispersion ${dispLabel} (${quantileRangeLabel}: ${(dispersionRatio * 100).toFixed(0)}%)`,
    `Âge médian des offres: ${formatAgeSummary(medianAgeHours)}`,
    ladderStep === 1
      ? 'Requête Passe 1 (filtres standards sans relâchement)'
      : 'Requête Passe 2 (filtres relâchés faute de comparables, -15 pts)',
  ];

  const result: PriceEstimate = {
    hasEstimate: true,
    low,
    estimated,
    high,
    lowExalted,
    estimatedExalted,
    highExalted,
    confidence: {
      score,
      label,
      reasons,
      comparablesCount: keptCount,
      dispersionRatio,
      medianAgeHours,
      ladderStep,
    },
    keyDrivers,
    evaluatedListings: validEvaluated,
    stats: {
      totalListingsReceived: listings.length,
      validPricedCount: validEvaluated.length,
      ignoredCount,
      excludedCount,
      priceFixersRemoved,
      iqrOutliersRemoved,
      keptCount,
      totalHits,
    },
  };
  if (nativeFloorPrice !== undefined) {
    result.nativeFloorPrice = nativeFloorPrice;
  }
  return result;
}

export interface DirectCurrencyEstimate {
  supported: boolean;
  typeLine: string;
  stackSize: number;
  unitExalted?: number;
  unitFormatted?: BestCurrencyResult;
  stackExalted?: number;
  stackFormatted?: BestCurrencyResult;
  sparkline?: CurrencySparkline;
  reason: string;
}

/**
 * Direct poe.ninja currency valuation without consuming Trade2 quota.
 */
export function estimateDirectCurrencyPrice(
  item: ParsedItem,
  rates: CurrencyRatesInput,
  staticData?: TradeStaticCategory[],
): DirectCurrencyEstimate {
  const stackSize = item.stackSize?.current ?? 1;
  try {
    const currencyId = normalizeCurrencyId(item.typeLine, staticData);
    const unitExalted = convert(1, currencyId, 'exalted', rates, staticData);
    const stackExalted = unitExalted * stackSize;
    const estimate: DirectCurrencyEstimate = {
      supported: true,
      typeLine: item.typeLine,
      stackSize,
      unitExalted,
      unitFormatted: toBestCurrency(unitExalted, rates),
      stackExalted,
      stackFormatted: toBestCurrency(stackExalted, rates),
      reason: `Valorisation directe CurrencyRates (${currencyId})`,
    };
    if ('sparklines' in rates && rates.sparklines && typeof rates.sparklines === 'object') {
      const sparkline =
        rates.sparklines[currencyId] ?? rates.sparklines[item.typeLine.trim().toLowerCase()];
      if (sparkline) {
        estimate.sparkline = sparkline;
      }
    }
    return estimate;
  } catch {
    return {
      supported: false,
      typeLine: item.typeLine,
      stackSize,
      reason: `"${item.typeLine}" n'est pas dans les taux poe.ninja chargés (utilisez --force-search pour interroger Trade2).`,
    };
  }
}

export { DAY_MS };
