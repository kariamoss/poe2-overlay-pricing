import { describe, expect, it } from 'vitest';
import {
  StatMatcher,
  computeFreshnessWeight,
  estimateDirectCurrencyPrice,
  estimatePrice,
  parsePoE2Item,
  rankItemMods,
  type CurrencyRatesSnapshot,
  type TradeListing,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

const NOW_MS = Date.parse('2026-12-14T12:00:00Z');

const RATES: CurrencyRatesSnapshot = {
  league: 'Conquerors of Wraeclast',
  ratesInExalted: { exalted: 1, divine: 150, chaos: 6 },
  divineInExalted: 150,
  chaosInExalted: 6,
  divineInChaos: 25,
  fetchedAt: NOW_MS,
  source: 'cache',
};

function makeListing(
  id: string,
  amount: number | undefined,
  currency: string,
  hoursAgo: number,
): TradeListing {
  const indexedMs = NOW_MS - hoursAgo * 3_600_000;
  const listing: TradeListing = {
    id,
    indexed: new Date(indexedMs).toISOString(),
    indexedMs,
    accountName: `acc_${id}#0001`,
    onlineStatus: 'securable',
  };
  if (amount !== undefined) {
    listing.price = { type: '~b/o', amount, currency };
  }
  return listing;
}

describe('PriceEstimator', () => {
  it('computes exact freshness weights across age buckets', () => {
    expect(computeFreshnessWeight(2)).toBe(1.0); // < 24h
    expect(computeFreshnessWeight(36)).toBe(0.5); // 1-3d
    expect(computeFreshnessWeight(100)).toBe(0.2); // 3-7d
    expect(computeFreshnessWeight(200)).toBe(0.05); // > 7d
  });

  it('weights fresh listings heavily over stale ones and converts divine/chaos/exalted', () => {
    const listings: TradeListing[] = [
      makeListing('stale1', 10, 'exalted', 240), // >7d (0.05)
      makeListing('stale2', 12, 'exalted', 200), // >7d (0.05)
      makeListing('fresh1', 100, 'exalted', 2), // <24h (1.0)
      makeListing('fresh2', 1, 'divine', 4), // 150 ex, <24h (1.0)
      makeListing('fresh3', 20, 'chaos', 6), // 120 ex, <24h (1.0)
      makeListing('invalid_no_price', undefined, 'exalted', 1),
      makeListing('invalid_alch', 5, 'alch', 1), // unsupported minor currency ignored cleanly
    ];

    const est = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 7,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.hasEstimate).toBe(true);
    expect(est.stats.ignoredCount).toBe(2);
    expect(est.stats.validPricedCount).toBe(5);
    // Fresh listings cluster at 100, 120, 150 => weighted median ~ 120 ex (not pulled down to 12)
    expect(est.estimatedExalted!).toBeGreaterThan(105);
    expect(est.estimatedExalted!).toBeLessThan(140);
    expect(est.lowExalted!).toBeLessThanOrEqual(est.estimatedExalted!);
    expect(est.estimatedExalted!).toBeLessThanOrEqual(est.highExalted!);
    expect(est.estimated?.currency).toBe('exalted');
  });

  it('rejects price-fixers when status !== "securable" and N >= 5, but preserves them in securable mode', () => {
    const listings: TradeListing[] = [
      makeListing('fixer1', 5, 'exalted', 2), // < 0.65 * 100 = 65 -> rejected
      makeListing('fixer2', 10, 'exalted', 2), // < 65 -> rejected
      makeListing('real1', 100, 'exalted', 2),
      makeListing('real2', 105, 'exalted', 2),
      makeListing('real3', 110, 'exalted', 2),
    ];

    const onlineEst = estimatePrice(listings, RATES, {
      status: 'online',
      totalHits: 5,
      ladderStep: 1,
      nowMs: NOW_MS,
    });
    expect(onlineEst.stats.priceFixersRemoved).toBe(2);
    expect(onlineEst.stats.keptCount).toBe(3);
    expect(onlineEst.estimatedExalted!).toBeCloseTo(105, 1);

    const securableEst = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 5,
      ladderStep: 1,
      nowMs: NOW_MS,
    });
    expect(securableEst.stats.priceFixersRemoved).toBe(0);
    expect(securableEst.stats.keptCount).toBe(5);
  });

  it('filters IQR outliers when N >= 6 and formats high-value estimates in Divine', () => {
    const listings: TradeListing[] = [
      makeListing('a', 140, 'exalted', 3),
      makeListing('b', 150, 'exalted', 3),
      makeListing('c', 155, 'exalted', 3),
      makeListing('d', 160, 'exalted', 3),
      makeListing('e', 165, 'exalted', 3),
      makeListing('f', 170, 'exalted', 3),
      makeListing('outlier_troll', 10, 'divine', 3), // 1500 ex -> IQR outlier!
    ];

    const est = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 20,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.stats.iqrOutliersRemoved).toBe(1);
    expect(est.stats.keptCount).toBe(6);
    expect(est.estimated?.currency).toBe('divine');
    expect(est.estimatedExalted!).toBeCloseTo(153, 1);
    expect(est.confidence.score).toBeGreaterThanOrEqual(80);
    expect(est.confidence.label).toBe('Very High');
    expect(est.confidence.reasons.length).toBeGreaterThanOrEqual(4);
  });

  it('penalizes confidence on ladderStep 2 and extracts keyDrivers from modRanking', () => {
    const stats: TradeStatCategory[] = [
      {
        id: 'pseudo',
        entries: [
          { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
        ],
      },
      {
        id: 'explicit',
        entries: [
          { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
          { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
        ],
      },
    ];
    const matcher = new StatMatcher(stats);
    const item = parsePoE2Item(
      `Item Class: Boots
Rarity: Rare
Gale Stride
Expert Boots
--------
Item Level: 82
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+85(80-89) to maximum Life
{ Suffix Modifier "of the Cheetah" (Tier: 1) — Speed }
30(30-30)% increased Movement Speed`,
      matcher,
    );
    const ranking = rankItemMods(item);

    const listings = [
      makeListing('1', 20, 'exalted', 48),
      makeListing('2', 25, 'exalted', 48),
    ];

    const step1 = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 2,
      ladderStep: 1,
      ranking,
      nowMs: NOW_MS,
    });
    const step2 = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 2,
      ladderStep: 2,
      ranking,
      nowMs: NOW_MS,
    });

    expect(step1.confidence.score - step2.confidence.score).toBe(15);
    expect(step2.keyDrivers.length).toBeGreaterThanOrEqual(2);
    expect(step2.keyDrivers[0]!.selected).toBe(true);
  });

  it('estimates direct currency stack prices without Trade2', () => {
    const matcher = new StatMatcher([]);
    const divItem = parsePoE2Item(
      `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 2/10`,
      matcher,
    );
    const direct = estimateDirectCurrencyPrice(divItem, RATES);
    expect(direct.supported).toBe(true);
    expect(direct.unitExalted).toBe(150);
    expect(direct.stackExalted).toBe(300);
    expect(direct.stackFormatted?.formatted).toBe('2 div');
  });

  it('converts and estimates listings priced in alch and vaal when extended rates are loaded', () => {
    const extendedRates: CurrencyRatesSnapshot = {
      ...RATES,
      ratesInExalted: {
        ...RATES.ratesInExalted,
        alch: 1.5,
        vaal: 1.1,
      },
    };

    const listings: TradeListing[] = [
      makeListing('a1', 1, 'alch', 2), // 1.5 ex
      makeListing('v1', 2, 'vaal', 3), // 2.2 ex
      makeListing('a2', 2, 'alch', 4), // 3.0 ex
    ];

    const est = estimatePrice(listings, extendedRates, {
      status: 'securable',
      totalHits: 3,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.hasEstimate).toBe(true);
    expect(est.stats.ignoredCount).toBe(0);
    expect(est.stats.keptCount).toBe(3);
    expect(est.estimatedExalted!).toBeCloseTo(1.885, 2);
  });

  it('uses floor-oriented window (top 10, P20/P35/P55) on asymmetric securable listings and enforces dispersion caps', () => {
    // 20 asymmetric listings out of 38 totalHits: top 4 are 6..36 ex, followed by 50..95 ex, then 100..300 ex tail
    const prices = [
      6, 12, 24, 36, 50, 60, 70, 80, 90, 95,
      105, 120, 140, 160, 180, 200, 220, 250, 280, 300,
    ];
    const listings = prices.map((p, idx) => makeListing(`asym_${idx}`, p, 'exalted', 2));

    const secEst = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 38,
      ladderStep: 1,
      nowMs: NOW_MS,
    });
    expect(secEst.hasEstimate).toBe(true);
    // Securable slices to first 10 valid offers (6..95 ex) and uses P20/P35/P55 -> floor-oriented ~36 ex, not ~100 ex!
    expect(secEst.stats.keptCount).toBe(10);
    expect(secEst.estimatedExalted!).toBeLessThan(45);
    expect(secEst.lowExalted!).toBeLessThan(secEst.estimatedExalted!);
    expect(secEst.highExalted!).toBeLessThan(70);
    // Dispersion (high - low) / estimated > 1.0 -> capped at <= 59 (Moderate)
    expect(secEst.confidence.dispersionRatio).toBeGreaterThan(1.0);
    expect(secEst.confidence.score).toBeLessThanOrEqual(59);

    // Online mode keeps full sample (P25/P50/P75)
    const onlineEst = estimatePrice(listings, RATES, {
      status: 'online',
      totalHits: 38,
      ladderStep: 1,
      nowMs: NOW_MS,
    });
    expect(onlineEst.estimatedExalted!).toBeGreaterThan(90);

    // Extreme dispersion > 1.5 (150%) -> capped at <= 44 (Low)
    const extremePrices = [5, 6, 8, 40, 60, 70, 80, 90, 100, 110];
    const extremeListings = extremePrices.map((p, idx) => makeListing(`ext_${idx}`, p, 'exalted', 2));
    const extremeEst = estimatePrice(extremeListings, RATES, {
      status: 'securable',
      totalHits: 30,
      ladderStep: 1,
      nowMs: NOW_MS,
    });
    expect(extremeEst.confidence.dispersionRatio).toBeGreaterThan(1.5);
    expect(extremeEst.confidence.score).toBeLessThanOrEqual(44);
    expect(extremeEst.confidence.label).toBe('Low');
  });

  it('exposes nativeFloorPrice when >= 60% of floor listings share a non-exalted currency (e.g. 10x 1 alch)', () => {
    const extendedRates: CurrencyRatesSnapshot = {
      ...RATES,
      ratesInExalted: {
        ...RATES.ratesInExalted,
        alch: 1.5,
      },
    };

    const listings = Array.from({ length: 10 }, (_, i) => makeListing(`u_${i}`, 1, 'alch', 2));
    const est = estimatePrice(listings, extendedRates, {
      status: 'securable',
      totalHits: 2500,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.hasEstimate).toBe(true);
    expect(est.nativeFloorPrice).toEqual({ amount: 1, currency: 'alch' });
    expect(est.estimatedExalted!).toBeCloseTo(1.5, 2);
  });

  it('discards mispriced non-standard currencies (1 chance at 25 ex on 10000 hits alongside 1 alch)', () => {
    const extendedRates: CurrencyRatesSnapshot = {
      ...RATES,
      ratesInExalted: {
        ...RATES.ratesInExalted,
        alch: 1.5,
        chance: 25,
      },
    };

    const listings: TradeListing[] = [
      makeListing('alch_1', 1, 'alch', 2),
      ...Array.from({ length: 9 }, (_, i) => makeListing(`chance_${i}`, 1, 'chance', 2)),
    ];

    const est = estimatePrice(listings, extendedRates, {
      status: 'securable',
      totalHits: 10_000,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.hasEstimate).toBe(true);
    expect(est.stats.excludedCount).toBe(9);
    expect(est.stats.keptCount).toBe(1);
    expect(est.estimatedExalted!).toBeCloseTo(1.5, 2);
    expect(est.nativeFloorPrice).toEqual({ amount: 1, currency: 'alch' });
  });

  it('sorts listings by Exalted equivalent ascending before securable slicing (5 ex < 4 chaos < 17 chaos)', () => {
    const listings: TradeListing[] = [
      makeListing('c4', 4, 'chaos', 2), // 24 ex (returned first by Trade2)
      makeListing('c17', 17, 'chaos', 2), // 102 ex
      makeListing('e5', 5, 'exalted', 2), // 5 ex (true cheapest!)
    ];

    const est = estimatePrice(listings, RATES, {
      status: 'securable',
      totalHits: 3,
      ladderStep: 1,
      nowMs: NOW_MS,
    });

    expect(est.hasEstimate).toBe(true);
    expect(est.evaluatedListings.map((e) => e.listing.id)).toEqual(['e5', 'c4', 'c17']);
    expect(est.evaluatedListings.map((e) => e.priceInExalted)).toEqual([5, 24, 102]);
    expect(est.lowExalted!).toBeLessThan(24);
  });
});
