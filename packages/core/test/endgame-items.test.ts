import { describe, expect, it } from 'vitest';
import {
  DEFAULT_META_WEIGHTS,
  StatMatcher,
  buildTradeQuery,
  calibrateMetaWeights,
  parsePoE2Item,
  rankItemMods,
  type TradeListing,
  type TradeStatCategory,
} from '../src/index.js';

const ENDGAME_MOCK_STATS: TradeStatCategory[] = [
  {
    id: 'explicit',
    label: 'Explicit',
    entries: [
      {
        id: 'explicit.stat_tablet_quant',
        text: '#% increased Quantity of Items found in your Maps',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_tablet_breach_speed',
        text: 'Breaches in Area open and close #% faster',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_map_danger',
        text: 'Monsters deal #% of Damage as Extra Lightning',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_3585532255',
        text: '#% increased Charm Charges gained',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_3917489142',
        text: '#% increased Rarity of Items found',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_1276056105',
        text: '#% increased Gold found in Map (Gold Piles)',
        type: 'explicit',
      },
    ],
  },
  {
    id: 'implicit',
    label: 'Implicit',
    entries: [
      {
        id: 'implicit.stat_tablet_breach_imp',
        text: '# Maps in Range contain Breaches',
        type: 'implicit',
      },
    ],
  },
  {
    id: 'enchant',
    label: 'Enchant',
    entries: [
      {
        id: 'enchant.stat_1715784068',
        text: 'Players in Area are #% Delirious',
        type: 'enchant',
      },
    ],
  },
  {
    id: 'sanctum',
    label: 'Sanctum',
    entries: [
      {
        id: 'sanctum.stat_3096543632',
        text: '#% to Maximum Honour Resistance',
        type: 'sanctum',
      },
      {
        id: 'sanctum.stat_2287831219',
        text: '#% to Honour Resistance',
        type: 'sanctum',
      },
      {
        id: 'sanctum.stat_1680962389',
        text: '#% increased quantity of Relics dropped by Monsters',
        type: 'sanctum',
      },
      {
        id: 'sanctum.stat_1040593638',
        text: '# metre to Dodge Roll distance',
        type: 'sanctum',
      },
      {
        id: 'sanctum.stat_3096446459',
        text: '#% increased Merchant Prices',
        type: 'sanctum',
      },
    ],
  },
  {
    id: 'pseudo',
    label: 'Pseudo',
    entries: [
      {
        id: 'pseudo.pseudo_number_of_uses_remaining',
        text: '# uses remaining (Tablets)',
        type: 'pseudo',
      },
    ],
  },
];

describe('PoE2 endgame items (Waystones, Tablets, Relics, Charms, Logbooks, Trials)', () => {
  const matcher = new StatMatcher(ENDGAME_MOCK_STATS);

  it('parses, ranks all 2 mods, and builds Trade2 query for a Magic Precursor Tablet', () => {
    const rawTablet = [
      'Item Class: Precursor Tablets',
      'Rarity: Magic',
      'Expeditious Breach Precursor Tablet of Bounty',
      '--------',
      'Item Level: 80',
      '--------',
      '{ Implicit Modifier }',
      '10 Maps in Range contain Breaches (implicit)',
      '10 uses remaining (implicit)',
      '--------',
      '{ Prefix Modifier "Expeditious" (Tier: 1) — Breach, Speed }',
      'Breaches in Area open and close 14(12-16)% faster',
      '{ Suffix Modifier "of Bounty" (Tier: 1) — Drop, Quantity }',
      '12(10-15)% increased Quantity of Items found in your Maps',
    ].join('\n');

    const item = parsePoE2Item(rawTablet, matcher);
    expect(item.category).toBe('map.tablet');
    expect(item.rarity).toBe('Magic');
    expect(item.properties.tabletUses).toBe(10);

    const ranking = rankItemMods(item);
    expect(ranking.excluded).toBe(false);
    expect(ranking.rankedMods).toHaveLength(2);
    expect(ranking.rankedMods[0]!.score).toBeGreaterThan(1.5);
    expect(ranking.rankedMods[1]!.score).toBeGreaterThan(1.5);

    const built = buildTradeQuery(item, ranking, {
      fuzzyPct: 0,
      tradeStats: ENDGAME_MOCK_STATS,
    });
    expect(built.mode).toBe('trade-search');
    expect(built.payload?.query.type).toBe('Breach Precursor Tablet');
    expect(built.payload?.query.filters.type_filters?.filters.category?.option).toBe('map.tablet');

    const andFilters = built.payload?.query.stats?.[0]?.filters ?? [];
    const filterIds = andFilters.map((f) => f.id);
    expect(filterIds).toContain('explicit.stat_tablet_breach_speed');
    expect(filterIds).toContain('explicit.stat_tablet_quant');
    expect(filterIds).toContain('pseudo.pseudo_number_of_uses_remaining');
  });

  it('parses Waystone T15 Corrupted + Delirious and maps all structural properties to map_filters', () => {
    const rawWaystone = [
      'Item Class: Waystones',
      'Rarity: Rare',
      'Blighted Wasteland',
      'Waystone (Tier 15)',
      '--------',
      'Waystone Tier: 15',
      'Revives Available: 4',
      'Item Quantity: +42%',
      'Item Rarity: +85%',
      'Monster Pack Size: +26%',
      'Rare Monsters: +48%',
      'Waystone Drop Chance: +140%',
      '--------',
      'Item Level: 81',
      '--------',
      '{ Enchant Modifier }',
      'Players in Area are 36% Delirious',
      '--------',
      '{ Prefix Modifier "Electrified" (Tier: 1) }',
      'Monsters deal 45% of Damage as Extra Lightning',
      '--------',
      'Corrupted',
    ].join('\n');

    const item = parsePoE2Item(rawWaystone, matcher);
    expect(item.category).toBe('map.waystone');
    expect(item.states.corrupted).toBe(true);
    expect(item.properties.waystoneTier).toBe(15);
    expect(item.properties.itemQuantity).toBe(42);
    expect(item.properties.itemRarity).toBe(85);
    expect(item.properties.packSize).toBe(26);
    expect(item.properties.rareMonsters).toBe(48);
    expect(item.properties.waystoneDropChance).toBe(140);
    expect(item.properties.revives).toBe(4);
    expect(item.properties.deliriumPct).toBe(36);

    const ranking = rankItemMods(item);
    expect(ranking.excluded).toBe(false);
    // Danger mod must NOT be scored as an armour/weapon affix
    expect(
      ranking.rankedMods.some((m) => m.mod.statMatch?.statId === 'explicit.stat_map_danger'),
    ).toBe(false);
    // Delirium enchant IS retained
    expect(
      ranking.rankedMods.some((m) => m.mod.statMatch?.statId === 'enchant.stat_1715784068'),
    ).toBe(true);

    const built = buildTradeQuery(item, ranking, {
      fuzzyPct: 0.1,
      tradeStats: ENDGAME_MOCK_STATS,
    });
    const mf = built.payload?.query.filters.map_filters?.filters;
    expect(mf?.map_tier).toEqual({ min: 15, max: 15 });
    expect(mf?.map_iiq?.min).toBe(37);
    expect(mf?.map_iir?.min).toBe(76);
    expect(mf?.map_packsize?.min).toBe(23);
    expect(mf?.map_rare_monsters?.min).toBe(43);
    expect(mf?.map_bonus?.min).toBe(126);
    expect(mf?.map_revives?.min).toBe(3);
    expect(built.payload?.query.filters.misc_filters?.filters.corrupted?.option).toBe('true');

    const statIds = (built.payload?.query.stats?.[0]?.filters ?? []).map((f) => f.id);
    expect(statIds).toContain('enchant.stat_1715784068');
  });

  it('parses, scores, and queries a Sanctum Relic (Ctrl+Alt+C) using sanctum.* stats', () => {
    const rawRelic = [
      'Item Class: Relics',
      'Rarity: Magic',
      'Fortified Urn Relic of Resistance',
      '--------',
      'Item Level: 79',
      '--------',
      '{ Prefix Modifier "Fortified" (Tier: 1) }',
      '2(1-3)% to Maximum Honour Resistance',
      '{ Suffix Modifier "of Resistance" (Tier: 1) }',
      '32(25-35)% to Honour Resistance',
    ].join('\n');

    const item = parsePoE2Item(rawRelic, matcher);
    expect(item.category).toBe('sanctum.relic');
    expect(item.mods).toHaveLength(2);
    expect(item.mods[0]!.section).toBe('sanctum');
    expect(item.mods[0]!.statMatch?.statId).toBe('sanctum.stat_3096543632');
    expect(item.mods[1]!.statMatch?.statId).toBe('sanctum.stat_2287831219');

    const ranking = rankItemMods(item);
    expect(ranking.excluded).toBe(false);
    expect(ranking.rankedMods).toHaveLength(2);
    expect(ranking.rankedMods[0]!.score).toBeGreaterThan(3);

    const built = buildTradeQuery(item, ranking, {
      fuzzyPct: 0,
      tradeStats: ENDGAME_MOCK_STATS,
    });
    expect(built.payload?.query.type).toBe('Urn Relic');
    expect(built.payload?.query.filters.type_filters?.filters.category?.option).toBe(
      'sanctum.relic',
    );
    const statIds = (built.payload?.query.stats?.[0]?.filters ?? []).map((f) => f.id);
    expect(statIds).toContain('sanctum.stat_3096543632');
    expect(statIds).toContain('sanctum.stat_2287831219');
  });

  it('filters Logbook / Barya / Ultimatum by typeLine + Area Level (+ ultimatum_hint) and keeps Charms active in modRanking', () => {
    const rawUltimatum = [
      'Item Class: Inscribed Ultimatum',
      'Rarity: Normal',
      'Inscribed Ultimatum',
      '--------',
      'Area Level: 80',
      'Number of Trials: 10',
      'Fate: Victorious',
      '--------',
      'Item Level: 80',
    ].join('\n');

    const ultimatum = parsePoE2Item(rawUltimatum, matcher);
    expect(ultimatum.category).toBe('map.ultimatum');
    expect(ultimatum.properties.areaLevel).toBe(80);
    expect(ultimatum.properties.numberOfTrials).toBe(10);
    expect(ultimatum.properties.ultimatumHint).toBe('Victorious');

    const uQuery = buildTradeQuery(ultimatum, rankItemMods(ultimatum));
    expect(uQuery.payload?.query.type).toBe('Inscribed Ultimatum');
    expect(uQuery.payload?.query.filters.misc_filters?.filters.area_level?.min).toBe(80);
    expect(uQuery.payload?.query.filters.map_filters?.filters.ultimatum_hint?.option).toBe(
      'Victorious',
    );

    const rawCharm = [
      'Item Class: Charms',
      'Rarity: Magic',
      'Bountiful Golden Charm of Plunder',
      '--------',
      'Lasts 3 Seconds',
      'Consumes 40 of 40 Charges on use',
      'Currently has 40 Charges',
      'Grants 20% increased Rarity of Items found',
      '--------',
      'Item Level: 78',
      '--------',
      '25% increased Charm Charges gained',
      '18% increased Rarity of Items found',
    ].join('\n');

    const charm = parsePoE2Item(rawCharm, matcher);
    expect(charm.category).toBe('flask.charm');
    const charmRank = rankItemMods(charm);
    expect(charmRank.excluded).toBe(false);
    expect(charmRank.rankedMods).toHaveLength(2);
  });

  it('calibrates T15-T16 Waystone property lifts into report.waystoneSummary', () => {
    const makeWaystoneListing = (
      id: string,
      iiq: number,
      deliriumPct: number,
      corrupted: boolean,
    ): TradeListing => ({
      id,
      indexed: '2026-12-15T00:00:00Z',
      indexedMs: Date.parse('2026-12-15T00:00:00Z'),
      accountName: `mapper-${id}`,
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Waystone (Tier 15)',
        corrupted,
        fractured: false,
        properties: [
          { name: 'Waystone Tier', value: '15' },
          { name: 'Item Quantity', value: `+${iiq}%` },
          { name: 'Monster Pack Size', value: '+25%' },
        ],
        implicitMods: [],
        enchantMods: deliriumPct > 0 ? [`Players in Area are ${deliriumPct}% Delirious`] : [],
        fracturedMods: [],
        explicitMods: [],
        desecratedMods: [],
        craftedMods: [],
        runeMods: [],
      },
    });

    const { weights, report } = calibrateMetaWeights(
      {
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T02:40:00.000Z',
        slots: {
          'map.waystone': {
            slot: 'map.waystone',
            highTierItems: Array.from({ length: 6 }, (_, i) =>
              makeWaystoneListing(`h-${i}`, 45, 36, true),
            ),
            lowTierItems: Array.from({ length: 6 }, (_, i) =>
              makeWaystoneListing(`l-${i}`, 12, 0, false),
            ),
          },
        },
      },
      DEFAULT_META_WEIGHTS,
      { statMatcher: matcher },
    );

    expect(report.waystoneSummary).toBeDefined();
    const deliriumMetric = report.waystoneSummary!.metrics.find(
      (m) => m.metric === 'deliriumPct',
    );
    expect(deliriumMetric?.lift).toBeGreaterThan(2);
    expect(weights.slotTagWeights['map.waystone']?.['Delirium']).toBeGreaterThan(1);
    expect(weights.slotTagWeights['map.waystone']?.['Quantity']).toBeGreaterThan(0);
  });

  it('resolves sanctum.* mods inside explicitMods on Sanctum Relics (with minSupport=4) and Gold Piles on Tablets', () => {
    // 1. Direct StatMatcher resolution for Trade2 explicitMods on sanctum.relic & tablet (Gold Piles)
    const relicMatch = matcher.matchText('+21% to Honour Resistance', {
      sectionCategory: 'explicit',
      itemCategory: 'sanctum.relic',
    });
    expect(relicMatch?.statId).toBe('sanctum.stat_2287831219');

    const dodgeMatch = matcher.matchText('+0.3 metres to Dodge Roll distance', {
      sectionCategory: 'explicit',
      itemCategory: 'sanctum.relic',
    });
    expect(dodgeMatch?.statId).toBe('sanctum.stat_1040593638');

    const merchantMatch = matcher.matchText('6% reduced Merchant Prices', {
      sectionCategory: 'explicit',
      itemCategory: 'sanctum.relic',
    });
    expect(merchantMatch?.statId).toBe('sanctum.stat_3096446459');
    expect(merchantMatch?.invertedSign).toBe(true);

    const goldTabletMatch = matcher.matchText('29% increased Gold found in Map', {
      sectionCategory: 'explicit',
      itemCategory: 'map.tablet',
    });
    expect(goldTabletMatch?.statId).toBe('explicit.stat_1276056105');

    // 2. Calibrating 80H/80L sanctum.relic listings uses dynamic minSupport = max(4, round(80 * 0.05)) = 4
    const makeRelicListing = (id: string, explicitMods: string[]): TradeListing => ({
      id,
      indexed: '2026-12-15T00:00:00Z',
      indexedMs: Date.parse('2026-12-15T00:00:00Z'),
      accountName: `relic-seller-${id}`,
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Seal Relic',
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
    });

    const highRelics = Array.from({ length: 80 }, (_, i) =>
      makeRelicListing(`rh-${i}`, [
        ...(i < 16 ? ['17% increased quantity of Relics dropped by Monsters'] : []),
        ...(i < 4 ? ['+24% to Honour Resistance'] : ['+0.3 metres to Dodge Roll distance']), // 4 hits >= minSupport 4!
      ]),
    );
    const lowRelics = Array.from({ length: 80 }, (_, i) =>
      makeRelicListing(`rl-${i}`, ['6% reduced Merchant Prices']),
    );

    const { report: relicCalReport } = calibrateMetaWeights(
      {
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T13:15:00.000Z',
        slots: {
          'sanctum.relic': {
            slot: 'sanctum.relic',
            highTierItems: highRelics,
            lowTierItems: lowRelics,
          },
        },
      },
      DEFAULT_META_WEIGHTS,
      { statMatcher: matcher },
    );

    const relicRep = relicCalReport.slots[0]!;
    expect(relicRep.minSupportUsed).toBe(4);
    expect(relicRep.statsAnalyzed).toBeGreaterThanOrEqual(4);
    expect(relicRep.topRising.map((r) => r.statId)).toContain('stat_1680962389');
    expect(relicRep.topRising.map((r) => r.statId)).toContain('stat_2287831219');
  });

  it('extracts PoE2 Waystone Monster Rarity, Monster Effectiveness, Monster Level, Revives 0, and Delirium', () => {
    const rawWs = [
      'Item Class: Waystones',
      'Rarity: Rare',
      'Stained Choice',
      'Waystone (Tier 16)',
      '--------',
      'Monster Level: 80',
      'Revives Available: 0',
      'Item Rarity: +22%',
      'Pack Size: +13%',
      'Monster Rarity: +25%',
      'Monster Effectiveness: +13%',
      'Waystone Drop Chance: +85%',
      '--------',
      'Item Level: 81',
      '--------',
      '{ Enchant Modifier }',
      'Players in Area are 30% Delirious',
      '--------',
      'Corrupted',
    ].join('\n');

    const parsedWs = parsePoE2Item(rawWs, matcher);
    expect(parsedWs.properties.waystoneTier).toBe(16);
    expect(parsedWs.properties.areaLevel).toBe(80);
    expect(parsedWs.properties.revives).toBe(0);
    expect(parsedWs.properties.itemRarity).toBe(22);
    expect(parsedWs.properties.packSize).toBe(13);
    expect(parsedWs.properties.rareMonsters).toBe(25);
    expect(parsedWs.properties.magicMonsters).toBe(13);
    expect(parsedWs.properties.waystoneDropChance).toBe(85);
    expect(parsedWs.properties.deliriumPct).toBe(30);

    const makeListing = (
      id: string,
      monsterRarity: number,
      revives: number,
      deliriumPct: number,
    ): TradeListing => ({
      id,
      indexed: '2026-12-15T00:00:00Z',
      indexedMs: Date.parse('2026-12-15T00:00:00Z'),
      accountName: `ws-${id}`,
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Waystone (Tier 16)',
        corrupted: revives === 0,
        fractured: false,
        properties: [
          { name: 'Monster Level', value: '80' },
          { name: 'Revives Available', value: String(revives) },
          { name: 'Pack Size', value: '+24%' },
          { name: 'Monster Rarity', value: `+${monsterRarity}%` },
          { name: 'Monster Effectiveness', value: '+14%' },
        ],
        implicitMods: [],
        enchantMods: deliriumPct > 0 ? [`Players in Area are ${deliriumPct}% Delirious`] : [],
        fracturedMods: [],
        explicitMods: [],
        desecratedMods: [],
        craftedMods: [],
        runeMods: [],
      },
    });

    const { report } = calibrateMetaWeights(
      {
        league: 'Conquerors of Wraeclast',
        collectedAt: '2026-12-15T13:15:00.000Z',
        slots: {
          'map.waystone': {
            slot: 'map.waystone',
            highTierItems: Array.from({ length: 10 }, (_, i) => makeListing(`h-${i}`, 32, 0, 24)),
            lowTierItems: Array.from({ length: 10 }, (_, i) => makeListing(`l-${i}`, 10, 4, 0)),
          },
        },
      },
      DEFAULT_META_WEIGHTS,
      { statMatcher: matcher },
    );

    const metrics = report.waystoneSummary!.metrics;
    const rareM = metrics.find((m) => m.metric === 'rareMonsters');
    const revivesM = metrics.find((m) => m.metric === 'revives');
    const delM = metrics.find((m) => m.metric === 'deliriumPct');
    expect(rareM?.highAvg).toBe(32);
    expect(rareM?.lowAvg).toBe(10);
    expect(revivesM?.highPresenceRate).toBe(1); // 0 revives is counted!
    expect(revivesM?.highAvg).toBe(0);
    expect(revivesM?.lowAvg).toBe(4);
    expect(delM?.highAvg).toBe(24);
  });
});
