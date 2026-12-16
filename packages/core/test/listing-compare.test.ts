import { describe, expect, it } from 'vitest';
import {
  DEFAULT_META_WEIGHTS,
  StatMatcher,
  compareListingMods,
  parsePoE2Item,
  type TradeListing,
  type TradeStatCategory,
} from '../src/index.js';

const BOW_TEST_STATS: TradeStatCategory[] = [
  {
    id: 'implicit',
    entries: [
      { id: 'implicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'implicit' },
    ],
  },
  {
    id: 'explicit',
    entries: [
      { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage (Local)', type: 'explicit' },
      { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'explicit' },
      { id: 'explicit.stat_3336890334', text: 'Adds # to # Lightning Damage', type: 'explicit' },
      { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' },
      { id: 'explicit.stat_587431675', text: '#% increased Critical Hit Chance (Local)', type: 'explicit' },
      { id: 'explicit.stat_691932474', text: '# to Accuracy Rating (Local)', type: 'explicit' },
      { id: 'explicit.stat_1202301673', text: '# to Level of all Projectile Skills', type: 'explicit' },
      { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', type: 'explicit' },
      { id: 'explicit.stat_3695891184', text: '#% reduced Attribute Requirements (Local)', type: 'explicit' },
    ],
  },
  {
    id: 'rune',
    entries: [
      { id: 'rune.stat_1509134228', text: '#% increased Physical Damage', type: 'rune' },
      { id: 'rune.stat_210067635', text: '#% increased Attack Speed', type: 'rune' },
    ],
  },
];

const matcher = new StatMatcher(BOW_TEST_STATS);

function makeBaseBowRaw(): string {
  return `Item Class: Bows
Rarity: Rare
Storm Sting
Composite Bow
--------
Quality: +20% (augmented)
Physical Damage: 85-160 (augmented)
Attacks per Second: 1.32 (augmented)
--------
Item Level: 79
--------
{ Implicit Modifier }
Adds 4 to 8 Physical Damage (implicit)
--------
{ Fractured Modifier "Cruel" (Tier: 2) — Physical, Damage, Attack }
140% increased Physical Damage (fractured)
--------
{ Prefix Modifier "Heavy" (Tier: 3) — Physical, Damage, Attack }
Adds 12(10-14) to 24(20-26) Physical Damage
{ Suffix Modifier "of Quickness" (Tier: 2) — Attack, Speed }
18% increased Attack Speed
{ Suffix Modifier "of the Phoenix" (Tier: 2) — Fire, Elemental, Resistance }
+32% to Fire Resistance
--------
{ Rune Modifier }
20% increased Physical Damage (rune)`;
}

describe('compareListingMods', () => {
  it('matches bow mods across compatible pools, computes percentage/range/decimal deltas, and keeps runes separate', () => {
    const refBow = parsePoE2Item(makeBaseBowRaw(), matcher);

    const listing: TradeListing = {
      id: 'bow-comp-1',
      indexed: '2026-12-16T20:00:00Z',
      indexedMs: Date.parse('2026-12-16T20:00:00Z'),
      accountName: 'RangerTrade',
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Composite Bow',
        rarity: 'Rare',
        ilvl: 81,
        corrupted: false,
        fractured: false,
        properties: [],
        implicitMods: [],
        enchantMods: [],
        fracturedMods: [],
        // Intentional shuffled order vs referenceItem!
        explicitMods: [
          '16% increased Attack Speed', // -2% vs 18%
          'Adds 16 to 30 Physical Damage', // midpoint 23 vs 18 -> +5
          '155% increased Physical Damage', // matches fractured 140% on ref -> +15%
          '+4 to Level of all Projectile Skills', // extra highValue (+3.0 override)
          '+28% increased Critical Hit Chance', // extra highValue (Critical tag on weapon.bow)
        ],
        desecratedMods: [],
        craftedMods: [],
        runeMods: ['24% increased Physical Damage'], // matches rune on ref -> +4%, NOT explicit phys%
        extendedMods: {
          explicit: [
            { tier: 'S2', hashes: ['explicit.stat_210067635'] },
            { tier: 'P2', hashes: ['explicit.stat_1940865751'] },
            { tier: 'P1', hashes: ['explicit.stat_1509134228'] },
            { tier: 'S1', hashes: ['explicit.stat_1202301673'] },
            { tier: 'S2', hashes: ['explicit.stat_587431675'] },
          ],
        },
      },
    };

    const result = compareListingMods(refBow, listing, matcher, DEFAULT_META_WEIGHTS);

    // Matched mods must follow referenceItem display order:
    // 1. Fractured/Explicit Phys % (140% -> 155% => +15%)
    // 2. Flat Phys (Adds 12-24 [18] -> Adds 16-30 [23] => +5)
    // 3. Attack Speed (18% -> 16% => -2%)
    // 4. Rune Phys % (20% -> 24% => +4%)
    expect(result.matchedMods.map((m) => m.baseStatId)).toEqual([
      'stat_1509134228',
      'stat_1940865751',
      'stat_210067635',
      'stat_1509134228',
    ]);

    const physPct = result.matchedMods[0]!;
    expect(physPct.section).toBe('explicit');
    expect(physPct.badge).toEqual({ text: 'P1', variant: 'prefix' });
    expect(physPct.delta).toBe(15);
    expect(physPct.status).toBe('upgrade');
    expect(physPct.formattedDelta).toBe('+15%');

    const flatPhys = result.matchedMods[1]!;
    expect(flatPhys.badge).toEqual({ text: 'P2', variant: 'prefix' });
    expect(flatPhys.referenceValue).toBe(18);
    expect(flatPhys.listingValue).toBe(23);
    expect(flatPhys.delta).toBe(5);
    expect(flatPhys.status).toBe('upgrade');
    expect(flatPhys.formattedDelta).toBe('+5');

    const ias = result.matchedMods[2]!;
    expect(ias.badge).toEqual({ text: 'S2', variant: 'suffix' });
    expect(ias.delta).toBe(-2);
    expect(ias.status).toBe('downgrade');
    expect(ias.formattedDelta).toBe('-2%');

    const runePhys = result.matchedMods[3]!;
    expect(runePhys.section).toBe('rune');
    expect(runePhys.badge).toEqual({ text: 'Rune', variant: 'rune' });
    expect(runePhys.delta).toBe(4);
    expect(runePhys.status).toBe('upgrade');
    expect(runePhys.formattedDelta).toBe('+4%');

    // Extra mods: +4 Projectile Skills and Critical Hit Chance both flagged highValue
    expect(result.extraMods).toHaveLength(2);
    expect(result.extraMods.every((m) => m.status === 'extra')).toBe(true);
    expect(result.extraMods.every((m) => m.highValue)).toBe(true);
    expect(result.extraMods[0]!.rawText).toContain('Projectile Skills');

    // Reference Fire Resistance was missing on listing -> reported in missingKeyMods (shortLabel without parens)
    expect(Array.isArray(result.missingKeyMods)).toBe(true);
  });

  it('preserves fracturedMods -> Frac, omits grey "Mod" badge on untiered explicit, skips highValue on Accuracy, and formats clean missingKeyMods', () => {
    const refRaw = `Item Class: Bows
Rarity: Rare
Miracle Grinder
Composite Bow
--------
Item Level: 79
--------
{ Prefix Modifier "Electrocuting" (Tier: 2) — Lightning, Elemental, Damage, Attack }
Adds 2(1-3) to 40(28-40) Lightning Damage
{ Prefix Modifier "Commander's" (Tier: 1) }
+3 to Level of all Projectile Skills`;

    const refItem = parsePoE2Item(refRaw, matcher);
    const listing: TradeListing = {
      id: 'bow-frac-1',
      indexed: '2026-12-16T20:00:00Z',
      indexedMs: Date.parse('2026-12-16T20:00:00Z'),
      accountName: 'MaelstromSeller',
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Composite Bow',
        rarity: 'Rare',
        corrupted: false,
        fractured: true,
        properties: [],
        implicitMods: [],
        enchantMods: [],
        fracturedMods: ['135% increased Physical Damage'],
        explicitMods: [
          'Adds 12 to 24 Physical Damage', // untiered explicit -> badge null (no "Mod")
          '+240 to Accuracy Rating', // extra mod -> NOT highValue
        ],
        desecratedMods: [],
        craftedMods: [],
        runeMods: [],
      },
    };

    const result = compareListingMods(refItem, listing, matcher, DEFAULT_META_WEIGHTS);
    expect(result.matchedMods).toEqual([]);

    const fracMod = result.extraMods.find((m) => m.section === 'fractured');
    expect(fracMod?.badge).toEqual({ text: 'Frac', variant: 'fractured' });

    const flatPhysExtra = result.extraMods.find((m) => m.baseStatId === 'stat_1940865751');
    expect(flatPhysExtra?.badge).toBeNull();

    const accuracyExtra = result.extraMods.find((m) => m.baseStatId === 'stat_691932474');
    expect(accuracyExtra?.highValue).toBe(false);

    // missingKeyMods must contain short clean labels without "(1-3)" or "(28-40)"
    expect(result.missingKeyMods.length).toBeGreaterThanOrEqual(2);
    const labels = result.missingKeyMods.map((m) => m.shortLabel);
    expect(labels).toContain('+Level Projectile Skills');
    expect(labels).toContain('Lightning Damage');
    for (const label of labels) {
      expect(label).not.toMatch(/\(\d+-\d+\)/);
    }
  });

  it('preserves reference order even with decimal/equal deltas and handles beneficial reduced stats', () => {
    const refRaw = `Item Class: Bows
Rarity: Rare
Test Bow
Composite Bow
--------
Item Level: 75
--------
{ Prefix Modifier "Heavy" }
Adds 10 to 20 Physical Damage
{ Suffix Modifier "of Ease" }
20% reduced Attribute Requirements
{ Suffix Modifier "of Quickness" }
15.0% increased Attack Speed`;

    const refItem = parsePoE2Item(refRaw, matcher);
    const listing: TradeListing = {
      id: 'bow-comp-2',
      indexed: '2026-12-16T20:00:00Z',
      indexedMs: Date.parse('2026-12-16T20:00:00Z'),
      accountName: 'Seller2',
      onlineStatus: 'online',
      itemDetails: {
        typeLine: 'Composite Bow',
        rarity: 'Rare',
        corrupted: false,
        fractured: false,
        properties: [],
        implicitMods: [],
        enchantMods: [],
        fracturedMods: [],
        explicitMods: [
          '15.02% increased Attack Speed', // |delta| = 0.02 < 0.05 -> equal '='
          '25% reduced Attribute Requirements', // +5% more reduction -> upgrade
          'Adds 11 to 20 Physical Damage', // +0.5 avg -> '+0.5'
        ],
        desecratedMods: [],
        craftedMods: [],
        runeMods: [],
      },
    };

    const result = compareListingMods(refItem, listing, matcher, DEFAULT_META_WEIGHTS);
    expect(result.matchedMods).toHaveLength(3);

    expect(result.matchedMods[0]!.formattedDelta).toBe('+0.5');
    expect(result.matchedMods[0]!.status).toBe('upgrade');

    expect(result.matchedMods[1]!.formattedDelta).toBe('+5%');
    expect(result.matchedMods[1]!.status).toBe('upgrade');

    expect(result.matchedMods[2]!.formattedDelta).toBe('=');
    expect(result.matchedMods[2]!.status).toBe('equal');
  });

  it('handles zero common mods cleanly by putting all competitor mods into extraMods without crashing', () => {
    const refRaw = `Item Class: Bows
Rarity: Rare
My Bow
Composite Bow
--------
Item Level: 75
--------
{ Suffix Modifier "of the Phoenix" }
+30% to Fire Resistance
{ Prefix Modifier "Commander's" }
+3 to Level of all Projectile Skills`;

    const refItem = parsePoE2Item(refRaw, matcher);
    const listing: TradeListing = {
      id: 'bow-comp-empty',
      indexed: '2026-12-16T20:00:00Z',
      indexedMs: Date.parse('2026-12-16T20:00:00Z'),
      accountName: 'DisjointSeller',
      onlineStatus: 'securable',
      itemDetails: {
        typeLine: 'Composite Bow',
        rarity: 'Rare',
        corrupted: false,
        fractured: false,
        properties: [],
        implicitMods: ['Adds 5 to 11 Physical Damage'],
        enchantMods: [],
        fracturedMods: [],
        explicitMods: ['120% increased Physical Damage'],
        desecratedMods: [],
        craftedMods: [],
        runeMods: ['10% increased Attack Speed'],
      },
    };

    const result = compareListingMods(refItem, listing, matcher, DEFAULT_META_WEIGHTS);

    expect(result.matchedMods).toEqual([]);
    // extraMods grouped cleanly: implicit -> affix -> rune
    expect(result.extraMods.map((m) => m.section)).toEqual(['implicit', 'explicit', 'rune']);
    // +3 Projectile Skills from referenceItem is missing and high-value -> surfaced in missingKeyMods
    expect(result.missingKeyMods.length).toBeGreaterThanOrEqual(1);
    expect(result.missingKeyMods[0]!.rawText).toContain('Projectile Skills');
  });
});
