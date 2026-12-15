import { describe, expect, it } from 'vitest';
import {
  CurrencyConversionError,
  CurrencyRatesLoader,
  MemoryCacheStorage,
  convert,
  createCurrencyConverter,
  estimateDirectCurrencyPrice,
  parsePoE2Item,
  parsePoeNinjaAllCurrencyRates,
  parsePoeNinjaCurrencyOverview,
  parsePoeNinjaSparklines,
  toBestCurrency,
  type CurrencyRatesSnapshot,
  type HttpTransport,
  type TradeStaticCategory,
} from '@poe2-pricecheck/core';

const SAMPLE_RATES: CurrencyRatesSnapshot = {
  league: 'Conquerors of Wraeclast',
  ratesInExalted: {
    exalted: 1,
    divine: 150,
    chaos: 6,
  },
  divineInExalted: 150,
  chaosInExalted: 6,
  divineInChaos: 25,
  fetchedAt: 1_000_000,
  source: 'poe.ninja',
};

describe('convert & toBestCurrency', () => {
  it('converts accurately across exalted, divine, chaos and common aliases', () => {
    expect(convert(2, 'divine', 'exalted', SAMPLE_RATES)).toBe(300);
    expect(convert(300, 'ex', 'div', SAMPLE_RATES)).toBe(2);
    expect(convert(5, 'Chaos Orb', 'Exalted Orb', SAMPLE_RATES)).toBe(30);
    expect(convert(1, 'div', 'c', SAMPLE_RATES)).toBe(25);
    expect(convert(12.5, 'exa', 'exalted', SAMPLE_RATES)).toBe(12.5);
    expect(convert(0, 'divine', 'exalted', SAMPLE_RATES)).toBe(0);
  });

  it('throws CurrencyConversionError on invalid amounts or unknown currencies', () => {
    expect(() => convert(Number.NaN, 'exalted', 'divine', SAMPLE_RATES)).toThrow(
      CurrencyConversionError,
    );
    expect(() => convert(10, 'mirror', 'divine', SAMPLE_RATES)).toThrow(
      CurrencyConversionError,
    );
  });

  it('selects exalted below 1 divine and divine at or above 1 divine', () => {
    expect(toBestCurrency(0, SAMPLE_RATES)).toEqual({
      amount: 0,
      rawAmount: 0,
      currency: 'exalted',
      formatted: '0 ex',
    });

    expect(toBestCurrency(75, SAMPLE_RATES)).toEqual({
      amount: 75,
      rawAmount: 75,
      currency: 'exalted',
      formatted: '75 ex',
    });

    expect(toBestCurrency(149.5, SAMPLE_RATES)).toEqual({
      amount: 149.5,
      rawAmount: 149.5,
      currency: 'exalted',
      formatted: '149.5 ex',
    });

    expect(toBestCurrency(150, SAMPLE_RATES)).toEqual({
      amount: 1,
      rawAmount: 1,
      currency: 'divine',
      formatted: '1 div',
    });

    expect(toBestCurrency(225, SAMPLE_RATES)).toEqual({
      amount: 1.5,
      rawAmount: 1.5,
      currency: 'divine',
      formatted: '1.5 div',
    });

    expect(toBestCurrency(200, SAMPLE_RATES, { decimals: 2 })).toEqual({
      amount: 1.33,
      rawAmount: 200 / 150,
      currency: 'divine',
      formatted: '1.33 div',
    });
  });

  it('binds snapshot via createCurrencyConverter', () => {
    const conv = createCurrencyConverter({ exalted: 1, divine: 160, chaos: 8 });
    expect(conv.convert(2, 'div', 'c')).toBe(40);
    expect(conv.toBestCurrency(240)).toEqual({
      amount: 1.5,
      rawAmount: 1.5,
      currency: 'divine',
      formatted: '1.5 div',
    });
  });
});

describe('parsePoeNinjaCurrencyOverview & CurrencyRatesLoader', () => {
  it('parses live poe.ninja PoE2 exchange overview schema', () => {
    const payload = {
      core: {
        primary: 'divine',
        secondary: 'chaos',
        rates: {
          exalted: 154.1,
          chaos: 25.5,
        },
      },
      lines: [],
    };

    const parsed = parsePoeNinjaCurrencyOverview(payload);
    expect(parsed).not.toBeNull();
    expect(parsed!.exalted).toBe(1);
    expect(parsed!.divine).toBeCloseTo(154.1, 6);
    expect(parsed!.chaos).toBeCloseTo(154.1 / 25.5, 6);
  });

  it('falls back to lines[] primaryValue when core.rates omits a currency', () => {
    const payload = {
      core: {
        primary: 'divine',
        rates: {
          exalted: 200,
        },
      },
      lines: [{ id: 'chaos', primaryValue: 0.05 }],
    };

    const parsed = parsePoeNinjaCurrencyOverview(payload);
    expect(parsed).toEqual({
      exalted: 1,
      divine: 200,
      chaos: 10,
    });
  });

  it('caches rates for 1h and falls back cleanly on unavailability or schema change', async () => {
    let nowMs = 1_000_000;
    let mode: 'ok' | 'bad-schema' | 'network-error' = 'ok';
    let networkCalls = 0;

    const transport: HttpTransport = {
      async request() {
        networkCalls++;
        if (mode === 'network-error') {
          throw new Error('ECONNREFUSED');
        }
        if (mode === 'bad-schema') {
          return {
            status: 200,
            headers: {},
            body: JSON.stringify({ unexpected: true }),
          };
        }
        return {
          status: 200,
          headers: { etag: 'W/"rates-1"' },
          body: JSON.stringify({
            core: {
              primary: 'divine',
              rates: { exalted: 180, chaos: 30 },
            },
          }),
        };
      },
    };

    const cache = new MemoryCacheStorage();
    const loader = new CurrencyRatesLoader({
      transport,
      cache,
      now: () => nowMs,
      fallbackRatesInExalted: { exalted: 1, divine: 120, chaos: 5 },
    });

    // 1. Fresh fallback when poe.ninja fails with empty cache
    mode = 'network-error';
    const initialFallback = await loader.loadRates('Standard');
    expect(initialFallback.source).toBe('fallback');
    expect(initialFallback.divineInExalted).toBe(120);

    // 2. Live fetch populates cache
    mode = 'ok';
    const live = await loader.loadRates('Standard');
    expect(live.source).toBe('poe.ninja');
    expect(live.divineInExalted).toBe(180);
    expect(live.chaosInExalted).toBe(6);

    // 3. Within 1h TTL -> served from cache without hitting transport
    const prevCalls = networkCalls;
    nowMs += 30 * 60 * 1000;
    const cached = await loader.loadRates('Standard');
    expect(cached.source).toBe('cache');
    expect(networkCalls).toBe(prevCalls);

    // 4. After 1h TTL + schema change -> clean fallback to stale-cache
    nowMs += 31 * 60 * 1000;
    mode = 'bad-schema';
    const stale = await loader.loadRates('Standard');
    expect(stale.source).toBe('stale-cache');
    expect(stale.divineInExalted).toBe(180);
    expect(stale.fallbackReason).toContain('schema');
  });

  it('maps and converts all poe.ninja lines[] currencies (alch, vaal, regal, annul, gcp, mirror) using static Currency IDs', () => {
    const staticData: TradeStaticCategory[] = [
      {
        id: 'Currency',
        entries: [
          { id: 'alch', text: 'Orb of Alchemy' },
          { id: 'vaal', text: 'Vaal Orb' },
          { id: 'regal', text: 'Regal Orb' },
          { id: 'annul', text: 'Orb of Annulment' },
          { id: 'gcp', text: "Gemcutter's Prism" },
          { id: 'mirror', text: 'Mirror of Kalandra' },
        ],
      },
    ];

    const payload = {
      core: {
        primary: 'divine',
        rates: { exalted: 150, chaos: 25 },
      },
      lines: [
        { id: 'alch', primaryValue: 0.01 }, // 1.5 ex
        { id: 'vaal', primaryValue: 0.008 }, // 1.2 ex
        { id: 'regal', primaryValue: 0.004 }, // 0.6 ex
        { id: 'annul', primaryValue: 0.16 }, // 24 ex
        { id: 'gcp', primaryValue: 0.03 }, // 4.5 ex
        { id: 'mirror', primaryValue: 500 }, // 75000 ex
      ],
    };

    const allRates = parsePoeNinjaAllCurrencyRates(payload, staticData);
    expect(allRates).not.toBeNull();
    expect(convert(1, 'alch', 'exalted', allRates!, staticData)).toBeCloseTo(1.5, 4);
    expect(convert(2, 'vaal', 'exalted', allRates!, staticData)).toBeCloseTo(2.4, 4);
    expect(convert(1, 'Orb of Alchemy', 'exalted', allRates!, staticData)).toBeCloseTo(1.5, 4);
    expect(convert(2, "Gemcutter's Prism", 'exalted', allRates!, staticData)).toBeCloseTo(9.0, 4);
    expect(convert(1, 'regal', 'exalted', allRates!, staticData)).toBeCloseTo(0.6, 4);
    expect(convert(1, 'annul', 'exalted', allRates!, staticData)).toBeCloseTo(24, 4);
    expect(convert(1, 'mirror', 'divine', allRates!, staticData)).toBeCloseTo(500, 4);
  });

  it('extracts and caches 7-day poe.ninja sparklines and surfaces them in direct currency estimates', async () => {
    const payload = {
      core: {
        primary: 'divine',
        rates: { exalted: 150, chaos: 25 },
      },
      lines: [
        {
          id: 'divine',
          primaryValue: 1,
          sparkline: {
            totalChange: 6.4,
            data: [0, 1.2, 2.5, null, 4.1, 5.8, 6.4],
          },
        },
        {
          id: 'annul',
          primaryValue: 0.2,
          sparkline: {
            totalChange: -3.2,
            data: [0, -0.5, -1.1, -2.0, -2.8, -3.2],
          },
        },
      ],
    };

    const sparklines = parsePoeNinjaSparklines(payload);
    expect(sparklines['divine']).toEqual({
      data: [0, 1.2, 2.5, 4.1, 5.8, 6.4],
      totalChange: 6.4,
    });
    expect(sparklines['annul']).toEqual({
      data: [0, -0.5, -1.1, -2.0, -2.8, -3.2],
      totalChange: -3.2,
    });

    const cache = new MemoryCacheStorage();
    const loader = new CurrencyRatesLoader({
      transport: {
        async request() {
          return { status: 200, headers: {}, body: JSON.stringify(payload) };
        },
      },
      cache,
    });

    const liveSnap = await loader.loadRates('Standard');
    expect(liveSnap.sparklines?.['divine']?.totalChange).toBe(6.4);

    // Reload from cache preserves sparklines
    const cachedSnap = await loader.loadRates('Standard');
    expect(cachedSnap.source).toBe('cache');
    expect(cachedSnap.sparklines?.['divine']?.data).toEqual([0, 1.2, 2.5, 4.1, 5.8, 6.4]);

    // Direct currency estimate carries sparkline
    const divItem = parsePoE2Item(`Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 4/10`);
    const est = estimateDirectCurrencyPrice(divItem, cachedSnap);
    expect(est.supported).toBe(true);
    expect(est.sparkline).toEqual({
      data: [0, 1.2, 2.5, 4.1, 5.8, 6.4],
      totalChange: 6.4,
    });
  });
});
