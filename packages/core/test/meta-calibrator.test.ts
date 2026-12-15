import { describe, expect, it } from 'vitest';
import {
  DEFAULT_META_WEIGHTS,
  StatMatcher,
  calibrateMetaWeights,
  classifyStatTagFamilies,
  computeLaplaceLift,
  deduplicateListingsBySeller,
  mergeMetaSnapshots,
  parsePoE2Item,
  rankItemMods,
  validateMetaOverridesFile,
  validateMetaWeights,
  type MetaSyncSnapshot,
  type TradeListing,
  type TradeStatCategory,
} from '../src/index.js';

const MOCK_TRADE_STATS: TradeStatCategory[] = [
  {
    id: 'explicit',
    label: 'Explicit',
    entries: [
      { id: 'explicit.stat_3981240776', text: '# to Spirit', type: 'explicit' },
      { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
      { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
      { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', type: 'explicit' },
      { id: 'explicit.stat_3325883026', text: '# Life Regeneration per second', type: 'explicit' },
      { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
      { id: 'explicit.stat_1050105434', text: '# to maximum Mana', type: 'explicit' },
      { id: 'explicit.stat_4052037485', text: '# to maximum Energy Shield', type: 'explicit' },
      { id: 'explicit.stat_1202301673', text: '# to Level of all Projectile Skills', type: 'explicit' },
      { id: 'explicit.stat_light_radius', text: '#% increased Light Radius', type: 'explicit' },
    ],
  },
];

function makeMockListing(
  id: string,
  explicitMods: string[],
  accountName = `seller-${id}`,
): TradeListing {
  return {
    id,
    indexed: '2026-12-14T12:00:00Z',
    indexedMs: Date.parse('2026-12-14T12:00:00Z'),
    accountName,
    onlineStatus: 'securable',
    itemDetails: {
      typeLine: 'Stellar Amulet',
      corrupted: false,
      fractured: false,
      properties: [],
      implicitMods: [],
      enchantMods: [],
      fracturedMods: [],
      explicitMods,
      desecratedMods: [],
      craftedMods: [],
      runeMods: [],
    },
  };
}

describe('validateMetaWeights', () => {
  it('accepts valid v1 payload, clamps weights to [-3.0, +4.0], and fills missing slots from DEFAULT_META_WEIGHTS', () => {
    const res = validateMetaWeights({
      version: 1,
      league: 'Fate of the Vaal',
      generatedAt: '2026-12-15T01:00:00.000Z',
      source: 'meta-sync',
      slotTagWeights: {
        'accessory.amulet': {
          Spirit: 9.5,
          Mana: -7.2,
          Life: 2.1,
        },
      },
      statOverrides: {
        stat_3981240776: 12.0,
        stat_3325883026: -5.5,
      },
      notes: '  calibrated live  ',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.weights.version).toBe(1);
    expect(res.weights.league).toBe('Fate of the Vaal');
    expect(res.weights.source).toBe('meta-sync');
    expect(res.weights.notes).toBe('calibrated live');
    expect(res.weights.slotTagWeights['accessory.amulet']).toEqual({
      Spirit: 4.0,
      Mana: -3.0,
      Life: 2.1,
    });
    expect(res.weights.slotTagWeights['armour.boots']).toEqual(
      DEFAULT_META_WEIGHTS.slotTagWeights['armour.boots'],
    );
    expect(res.weights.statOverrides['stat_3981240776']).toBe(4.0);
    expect(res.weights.statOverrides['stat_3325883026']).toBe(-3.0);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('cleanly rejects corrupted, obsolete, or wrongly typed JSON payloads', () => {
    const invalidInputs: unknown[] = [
      null,
      'not-an-object',
      [],
      {},
      { version: 'poe2-default-1.0.0', slotTagWeights: {}, statOverrides: {} },
      { version: 2, slotTagWeights: {}, statOverrides: {} },
      { version: 1, league: '', slotTagWeights: {}, statOverrides: {} },
      { version: 1, generatedAt: 'not-a-date', slotTagWeights: {}, statOverrides: {} },
      { version: 1, source: 'unknown-src', slotTagWeights: {}, statOverrides: {} },
      { version: 1, slotTagWeights: null, statOverrides: {} },
      { version: 1, slotTagWeights: { 'armour.boots': 'bad' }, statOverrides: {} },
      { version: 1, slotTagWeights: { 'armour.boots': { Speed: Number.NaN } }, statOverrides: {} },
      {
        version: 1,
        slotTagWeights: { 'armour.boots': { Speed: Number.POSITIVE_INFINITY } },
        statOverrides: {},
      },
      { version: 1, slotTagWeights: {}, statOverrides: [] },
      { version: 1, slotTagWeights: {}, statOverrides: { stat_1: 'high' } },
      {
        version: 1,
        slotTagWeights: {},
        statOverrides: {},
        sampleSummary: { totalHighItems: -1, totalLowItems: 0, slotsAnalyzed: 0 },
      },
    ];

    for (const payload of invalidInputs) {
      const res = validateMetaWeights(payload);
      expect(res.ok).toBe(false);
    }
  });
});

describe('calibrateMetaWeights', () => {
  const matcher = new StatMatcher(MOCK_TRADE_STATS);

  it('uses symmetric support so low-only trash mods get true maluses and shrinks small samples', () => {
    const highItems: TradeListing[] = Array.from({ length: 30 }, (_, idx) =>
      makeMockListing(`h-${idx}`, [
        ...(idx < 20 ? ['+42 to Spirit'] : []),
        ...(idx < 18 ? ['32% increased Rarity of Items found'] : []),
        ...(idx < 15 ? ['+75 to maximum Life'] : []),
        ...(idx === 0 ? ['+120 to maximum Energy Shield'] : []), // total support 1 < minSupport=5
      ]),
    );

    const lowItems: TradeListing[] = Array.from({ length: 30 }, (_, idx) =>
      makeMockListing(`l-${idx}`, [
        ...(idx < 14 ? ['12.4 Life Regeneration per second'] : []), // 0 high, 14 low -> symmetric support 14 >= 5!
        ...(idx < 10 ? ['15% increased Light Radius'] : []), // 0 high, 10 low -> true malus!
        ...(idx < 15 ? ['+40 to maximum Life'] : []),
      ]),
    );

    const snapshot: MetaSyncSnapshot = {
      league: 'Fate of the Vaal',
      collectedAt: '2026-12-15T01:30:00.000Z',
      highMinDiv: 3,
      lowMaxEx: 5,
      slots: {
        'accessory.amulet': {
          slot: 'accessory.amulet',
          highTierItems: highItems,
          lowTierItems: lowItems,
          highTotalHits: 120,
          lowTotalHits: 4500,
        },
      },
    };

    const neutralBase = {
      ...DEFAULT_META_WEIGHTS,
      statOverrides: {},
    };

    const { weights, report } = calibrateMetaWeights(snapshot, neutralBase, {
      statMatcher: matcher,
      minSupport: 5,
      epsilon: 0.05,
      alpha: 0.45,
    });

    const spiritLift = computeLaplaceLift(20, 30, 0, 30, 0.05);
    expect(spiritLift.lift).toBeGreaterThan(3.5);

    // High-tier meta stars get positive override bonuses
    expect(weights.statOverrides['stat_3981240776']).toBeGreaterThan(0.8); // Spirit
    expect(weights.statOverrides['stat_3917489142']).toBeGreaterThan(0.7); // Rarity

    // Low-only trash mods (0 high, >= 5 low) enter via symmetric support and receive negative malus
    expect(weights.statOverrides['stat_3325883026']).toBeLessThan(-0.5); // Life Regen
    expect(weights.statOverrides['stat_light_radius']).toBeLessThan(-0.5); // Light Radius

    // Below minSupport (1/30 high, 0/30 low) must be ignored
    expect(weights.statOverrides['stat_4052037485']).toBeUndefined();

    // Verify shrinkage = 30 / (30 + 10) = 0.75
    const amuletReport = report.slots[0]!;
    expect(amuletReport.topRising[0]!.shrinkage).toBeCloseTo(0.75, 2);
    expect(amuletReport.topFalling.map((e) => e.statId)).toContain('stat_3325883026');
    expect(amuletReport.topFalling.map((e) => e.statId)).toContain('stat_light_radius');
  });

  it('rewards roll magnitude (+6 vs +1 at equal frequency) and never classifies positive scores under topFalling', () => {
    const highItems: TradeListing[] = Array.from({ length: 20 }, (_, i) =>
      makeMockListing(`h-${i}`, [
        // Equal frequency (10/20 high vs 10/20 low), but +6 in high vs +1 in low
        ...(i < 10 ? ['+6 to Level of all Projectile Skills'] : []),
        // Slightly lower frequency in high (6/20 vs 8/20), but much bigger roll (35% vs 10%)
        ...(i < 6 ? ['35% increased Rarity of Items found'] : []),
        // Prior = 3.0 on Spirit, present 12/20 high vs 2/20 low -> still strictly positive even if < prior
        ...(i < 12 ? ['+45 to Spirit'] : []),
      ]),
    );

    const lowItems: TradeListing[] = Array.from({ length: 20 }, (_, i) =>
      makeMockListing(`l-${i}`, [
        ...(i < 10 ? ['+1 to Level of all Projectile Skills'] : []),
        ...(i < 8 ? ['10% increased Rarity of Items found'] : []),
        ...(i < 2 ? ['+15 to Spirit'] : []),
        ...(i < 10 ? ['10 Life Regeneration per second'] : []),
      ]),
    );

    const customBase = {
      ...DEFAULT_META_WEIGHTS,
      statOverrides: {
        ...DEFAULT_META_WEIGHTS.statOverrides,
        stat_1202301673: 0, // start at 0 to prove magnitude alone creates positive score
        stat_3917489142: 0, // start at 0 for Rarity
        stat_3981240776: 3.0, // high prior on Spirit -> calibrated < prior, yet STILL positive!
      },
    };

    const { weights, report } = calibrateMetaWeights(
      {
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T02:50:00.000Z',
        slots: {
          'weapon.crossbow': {
            slot: 'weapon.crossbow',
            highTierItems: highItems,
            lowTierItems: lowItems,
          },
        },
      },
      customBase,
      {
        statMatcher: matcher,
        minSupport: 5,
        alpha: 0.45,
      },
    );

    const slotRep = report.slots[0]!;
    // +6 vs +1 Projectile Skills at equal frequency must receive positive magnitude bonus & positive override
    expect(weights.statOverrides['stat_1202301673']).toBeGreaterThan(0.4);
    const projEntry = slotRep.topRising.find((e) => e.statId === 'stat_1202301673');
    expect(projEntry).toBeDefined();
    expect(projEntry!.medianHigh).toBe(6);
    expect(projEntry!.medianLow).toBe(1);
    expect(projEntry!.magnitudeBonus).toBeGreaterThan(1.0);

    // 35% Rarity vs 10% Rarity (6/20 vs 8/20) must remain positive thanks to magnitude bonus
    expect(weights.statOverrides['stat_3917489142']).toBeGreaterThan(0);

    // Strict sign separation: NO positive-score or positive-override stat in topFalling!
    for (const falling of slotRep.topFalling) {
      expect(falling.combinedScore).toBeLessThan(0);
      expect(falling.calibratedOverride).toBeLessThan(0);
    }
    expect(slotRep.topFalling.some((e) => e.statId === 'stat_3981240776')).toBe(false);
    expect(slotRep.topFalling.some((e) => e.statId === 'stat_3917489142')).toBe(false);
    expect(slotRep.topFalling.some((e) => e.statId === 'stat_3325883026')).toBe(true);
  });

  it('applies additive bounded prior adjustment (prior + alpha * measured in [-3.0, +4.0]) and excludes damage taken/recouped/reflected from Damage tag', () => {
    // 1. Tag family exclusion for defensive stats containing "damage"
    expect(classifyStatTagFamilies('stat_x1', '#% of Damage Taken Recouped as Life')).not.toContain('Damage');
    expect(classifyStatTagFamilies('stat_x2', '#% of Physical Damage from Hits taken as Fire')).not.toContain('Damage');
    expect(classifyStatTagFamilies('stat_x3', 'Reflects # Physical Damage to Melee Attackers')).not.toContain('Damage');
    expect(classifyStatTagFamilies('stat_x4', '#% increased Physical Damage')).toContain('Damage');

    const highItems = Array.from({ length: 30 }, (_, i) =>
      makeMockListing(`h-${i}`, [
        ...(i < 18 ? ['+50 to Spirit'] : []), // moderate positive lift
        '+30% increased Movement Speed',
      ]),
    );
    const lowItems = Array.from({ length: 30 }, (_, i) =>
      makeMockListing(`l-${i}`, [
        ...(i < 3 ? ['+20 to Spirit'] : []),
        '15 Life Regeneration per second',
      ]),
    );

    const snapshot: MetaSyncSnapshot = {
      league: 'Fate of the Vaal',
      collectedAt: '2026-12-15T01:40:00.000Z',
      slots: {
        'armour.boots': {
          slot: 'armour.boots',
          highTierItems: highItems,
          lowTierItems: lowItems,
        },
      },
    };

    const customBase = {
      ...DEFAULT_META_WEIGHTS,
      statOverrides: {
        ...DEFAULT_META_WEIGHTS.statOverrides,
        stat_3981240776: 3.0, // prior = 3.0
        stat_2250533757: 0.0, // prior = 0.0
        stat_3325883026: -2.0, // prior = -2.0
      },
    };

    // Additive boost on prior=3.0 with positive lift increases above 3.0 (never drops!) and clamps to +4.0
    const additive = calibrateMetaWeights(snapshot, customBase, {
      statMatcher: matcher,
      statAlpha: 0.4,
      tagAlpha: 0.5,
      liftOverrideScale: 0.85,
    });
    expect(additive.weights.statOverrides['stat_3981240776']).toBeGreaterThan(3.0);
    expect(additive.weights.statOverrides['stat_3981240776']).toBeLessThanOrEqual(4.0);
    expect(additive.weights.statOverrides['stat_3325883026']).toBeGreaterThanOrEqual(-3.0);
    expect(additive.weights.statOverrides['stat_3325883026']).toBeLessThan(-2.0);
    // Tag prior=3.0 (Speed on boots) + positive Speed lift increases above 3.0
    expect(additive.weights.slotTagWeights['armour.boots']?.['Speed']).toBeGreaterThan(3.0);
    expect(additive.weights.slotTagWeights['armour.boots']?.['Speed']).toBeLessThanOrEqual(4.0);

    // Extreme alpha = 1.0 clamps cleanly to [-3.0, +4.0]
    const clamped = calibrateMetaWeights(snapshot, customBase, {
      statMatcher: matcher,
      alpha: 1.0,
      liftOverrideScale: 2.0,
    });
    expect(clamped.weights.statOverrides['stat_3981240776']).toBe(4.0);
    expect(clamped.weights.statOverrides['stat_3325883026']).toBe(-3.0);
  });

  it('merges manual meta-overrides.json on top of calibrated weights and stays compatible with rankItemMods', () => {
    const highItems = Array.from({ length: 10 }, (_, i) =>
      makeMockListing(`h-${i}`, ['+40 to Spirit']),
    );
    const lowItems = Array.from({ length: 10 }, (_, i) =>
      makeMockListing(`l-${i}`, ['10 Life Regeneration per second']),
    );

    const overridesValidation = validateMetaOverridesFile({
      slotTagWeights: {
        'accessory.amulet': {
          Spirit: 3.9,
          Mana: -2.8,
        },
      },
      statOverrides: {
        stat_3981240776: 3.8,
        stat_999999999: 1.5,
      },
      notes: 'Manual league hotfix',
    });
    expect(overridesValidation.ok).toBe(true);
    if (!overridesValidation.ok) return;

    const { weights } = calibrateMetaWeights(
      {
        league: 'Fate of the Vaal',
        collectedAt: '2026-12-15T01:50:00.000Z',
        slots: {
          'accessory.amulet': {
            slot: 'accessory.amulet',
            highTierItems: highItems,
            lowTierItems: lowItems,
          },
        },
      },
      DEFAULT_META_WEIGHTS,
      {
        statMatcher: matcher,
        minSupport: 5,
        manualOverrides: overridesValidation.overrides,
      },
    );

    expect(weights.slotTagWeights['accessory.amulet']?.['Spirit']).toBe(3.9);
    expect(weights.slotTagWeights['accessory.amulet']?.['Mana']).toBe(-2.8);
    expect(weights.statOverrides['stat_3981240776']).toBe(3.8);
    expect(weights.statOverrides['stat_999999999']).toBe(1.5);
    expect(weights.notes).toContain('Manual league hotfix');

    const rawAmulet = [
      'Item Class: Amulets',
      'Rarity: Rare',
      'Spirit Choker',
      'Stellar Amulet',
      '--------',
      'Item Level: 78',
      '--------',
      '+42 to Spirit',
      '12 Life Regeneration per second',
    ].join('\n');
    const parsed = parsePoE2Item(rawAmulet, matcher);
    const ranked = rankItemMods(parsed, { metaWeights: weights });
    expect(ranked.excluded).toBe(false);
    const spiritRank = ranked.rankedMods.find(
      (m) => m.mod.statMatch?.baseStatId === 'stat_3981240776',
    );
    const regenRank = ranked.rankedMods.find(
      (m) => m.mod.statMatch?.baseStatId === 'stat_3325883026',
    );
    expect(spiritRank).toBeDefined();
    expect(regenRank).toBeDefined();
    expect(spiritRank!.score).toBeGreaterThan(regenRank!.score + 4);
  });

  it('deduplicates dump-tab sellers to 1 item per seller, scales dynamic minSupport (8%), and merges multi-day snapshots', () => {
    // 10 items from ONE dump-tab seller ("dump-farmer") + 79 distinct sellers = 89 raw -> 80 kept (9 duplicates removed)
    const dumpHighItems: TradeListing[] = [
      ...Array.from({ length: 10 }, (_, i) =>
        makeMockListing(`dump-${i}`, ['+120 to maximum Energy Shield'], 'DumpFarmer'),
      ),
      ...Array.from({ length: 79 }, (_, i) =>
        makeMockListing(
          `h-${i}`,
          i < 25 ? ['+45 to Spirit'] : ['+65 to maximum Life'],
          `high-seller-${i}`,
        ),
      ),
    ];

    const lowItems: TradeListing[] = Array.from({ length: 80 }, (_, i) =>
      makeMockListing(
        `l-${i}`,
        i < 25 ? ['12 Life Regeneration per second'] : ['+60 to maximum Life'],
        `low-seller-${i}`,
      ),
    );

    const dedupCheck = deduplicateListingsBySeller(dumpHighItems, 1);
    expect(dedupCheck.rawCount).toBe(89);
    expect(dedupCheck.duplicatesRemoved).toBe(9);
    expect(dedupCheck.items).toHaveLength(80);

    // Omit minSupport -> dynamic minSupport = max(5, round(80 * 0.08)) = 6
    const { weights, report } = calibrateMetaWeights(
      {
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T03:00:00.000Z',
        slots: {
          'accessory.amulet': {
            slot: 'accessory.amulet',
            highTierItems: dumpHighItems,
            lowTierItems: lowItems,
          },
        },
      },
      { ...DEFAULT_META_WEIGHTS, statOverrides: {} },
      { statMatcher: matcher },
    );

    const slotRep = report.slots[0]!;
    expect(slotRep.highRawSampleSize).toBe(89);
    expect(slotRep.highSampleSize).toBe(80);
    expect(slotRep.highDuplicatesRemoved).toBe(9);
    expect(slotRep.lowSampleSize).toBe(80);
    expect(slotRep.minSupportUsed).toBe(6);
    // DumpFarmer's 10 Energy Shield listings collapsed to 1 -> below minSupport=6 -> zero skew!
    expect(weights.statOverrides['stat_4052037485']).toBeUndefined();

    // Multi-day snapshot merge deduplicates overlapping listing IDs and sellers
    const day1: MetaSyncSnapshot = {
      league: 'Conquerors of Wraeclast',
      collectedAt: '2026-12-14T10:00:00.000Z',
      slots: {
        'accessory.amulet': {
          slot: 'accessory.amulet',
          highTierItems: Array.from({ length: 80 }, (_, i) =>
            makeMockListing(`d1-h-${i}`, ['+45 to Spirit'], `seller-a-${i}`),
          ),
          lowTierItems: Array.from({ length: 80 }, (_, i) =>
            makeMockListing(`d1-l-${i}`, ['10 Life Regeneration per second'], `seller-la-${i}`),
          ),
        },
      },
    };
    const day2: MetaSyncSnapshot = {
      league: 'Conquerors of Wraeclast',
      collectedAt: '2026-12-15T10:00:00.000Z',
      slots: {
        'accessory.amulet': {
          slot: 'accessory.amulet',
          highTierItems: [
            // 5 overlapping listing IDs & 5 overlapping sellers from Day 1 + 120 fresh sellers
            ...Array.from({ length: 5 }, (_, i) =>
              makeMockListing(`d1-h-${i}`, ['+45 to Spirit'], `seller-a-${i}`),
            ),
            ...Array.from({ length: 5 }, (_, i) =>
              makeMockListing(`d2-dup-seller-${i}`, ['+45 to Spirit'], `seller-a-${10 + i}`),
            ),
            ...Array.from({ length: 120 }, (_, i) =>
              makeMockListing(`d2-h-${i}`, ['+45 to Spirit'], `seller-b-${i}`),
            ),
          ],
          lowTierItems: Array.from({ length: 120 }, (_, i) =>
            makeMockListing(`d2-l-${i}`, ['10 Life Regeneration per second'], `seller-lb-${i}`),
          ),
        },
      },
    };

    const merged = mergeMetaSnapshots([day1, day2], 1);
    expect(merged.slots['accessory.amulet']!.highTierItems).toHaveLength(200);
    expect(merged.slots['accessory.amulet']!.lowTierItems).toHaveLength(200);
  });
});
