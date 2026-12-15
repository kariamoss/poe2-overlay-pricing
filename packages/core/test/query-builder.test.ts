import { describe, expect, it } from 'vitest';
import {
  StatMatcher,
  buildTradeQuery,
  parsePoE2Item,
  rankItemMods,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

const TEST_STATS: TradeStatCategory[] = [
  {
    id: 'pseudo',
    entries: [
      { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
      {
        id: 'pseudo.pseudo_total_elemental_resistance',
        text: '+#% total Elemental Resistance',
        type: 'pseudo',
      },
      { id: 'pseudo.pseudo_increased_movement_speed', text: '#% increased Movement Speed', type: 'pseudo' },
    ],
  },
  {
    id: 'explicit',
    entries: [
      { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
      { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', type: 'explicit' },
      { id: 'explicit.stat_4220027924', text: '#% to Cold Resistance', type: 'explicit' },
      { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
      { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
      { id: 'explicit.stat_3032590688', text: 'Adds # to # Physical Damage to Attacks', type: 'explicit' },
      { id: 'explicit.stat_1754445556', text: 'Adds # to # Lightning damage to Attacks', type: 'explicit' },
      { id: 'explicit.stat_3962278098', text: '#% increased Fire Damage', type: 'explicit' },
      { id: 'explicit.stat_2974417149', text: '#% increased Spell Damage', type: 'explicit' },
      { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'explicit' },
      { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' },
      { id: 'explicit.stat_4052037485', text: '# to maximum Energy Shield (Local)', type: 'explicit' },
      { id: 'explicit.stat_4015621042', text: '#% increased Energy Shield', type: 'explicit' },
    ],
  },
];

const matcher = new StatMatcher(TEST_STATS);

describe('QueryBuilder', () => {
  it('builds Rare query with defaults, equipment_filters, fuzzy 10% and weight2 pseudo groups', () => {
    const rawRing = `Item Class: Rings
Rarity: Rare
Storm Loop
Iron Ring
--------
Item Level: 82
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+90(85-99) to maximum Life
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 12(10-14) to 28(25-30) Physical Damage to Attacks
{ Suffix Modifier "of the Dragon" (Tier: 1) — Elemental, Fire, Resistance }
+42(41-45)% to Fire Resistance
{ Suffix Modifier "of the Yeti" (Tier: 1) — Elemental, Cold, Resistance }
+40(36-40)% to Cold Resistance
{ Suffix Modifier "of Excavation" (Tier: 1) — Drop }
+30(25-32)% increased Rarity of Items found`;

    const item = parsePoE2Item(rawRing, matcher);
    const ranking = rankItemMods(item);
    const built = buildTradeQuery(item, ranking, { tradeStats: TEST_STATS });

    expect(built.mode).toBe('trade-search');
    expect(built.tradeCategory).toBe('accessory.ring');
    const payload = built.payload!;
    expect(payload.query.status).toEqual({ option: 'securable' });
    expect(payload.sort).toEqual({ price: 'asc' });
    expect(payload.query.filters.type_filters?.filters.category).toEqual({
      option: 'accessory.ring',
    });
    expect(payload.query.filters.trade_filters?.filters).toEqual({
      price: { min: 0 },
      collapse: { option: 'true' },
    });

    // Standard pseudo.pseudo_total_life (90 -> floor(81)) + pseudo_total_elemental_resistance (82 -> floor(73)) in AND
    const andGroup = payload.query.stats?.find((g) => g.type === 'and');
    expect(andGroup).toBeDefined();
    if (andGroup && andGroup.type === 'and') {
      const lifeFilter = andGroup.filters.find((f) => f.id === 'pseudo.pseudo_total_life');
      const resFilter = andGroup.filters.find(
        (f) => f.id === 'pseudo.pseudo_total_elemental_resistance',
      );
      expect(lifeFilter?.value?.min).toBe(81);
      expect(resFilter?.value?.min).toBe(73);
    }

    // Weight2 groups for pseudo_adds_physical_damage_to_attacks (avg 20 -> 18) and rarity (30 -> 27)
    const weight2Groups = payload.query.stats?.filter((g) => g.type === 'weight2') ?? [];
    expect(weight2Groups.length).toBeGreaterThanOrEqual(1);
    const physW2 = weight2Groups.find(
      (g) => g.type === 'weight2' && g.filters.some((f) => f.id === 'explicit.stat_3032590688'),
    );
    expect(physW2).toBeDefined();
    if (physW2 && physW2.type === 'weight2') {
      expect(physW2.value?.min).toBe(18);
      expect(physW2.filters.every((f) => f.value.weight === 1)).toBe(true);
    }
  });

  it('populates equipment_filters (pdps, es) when aggregated gear properties are selected', () => {
    const rawChest = `Item Class: Body Armours
Rarity: Rare
Dread Shell
Expert Hexer's Robe
--------
Quality: +10% (augmented)
Energy Shield: 400 (augmented)
--------
Item Level: 82
--------
{ Prefix Modifier "Resplendent" (Tier: 1) — Defences }
+120(101-130) to maximum Energy Shield
{ Prefix Modifier "Unfaltering" (Tier: 1) — Defences }
100(92-110)% increased Energy Shield`;

    const item = parsePoE2Item(rawChest, matcher);
    const ranking = rankItemMods(item);
    const built = buildTradeQuery(item, ranking);

    expect(built.mode).toBe('trade-search');
    expect(built.payload?.query.filters.type_filters?.filters.category).toEqual({
      option: 'armour.chest',
    });
    const esFilter = built.payload?.query.filters.equipment_filters?.filters.es;
    expect(esFilter?.min).toBe(Math.floor(item.normalizedProperties.normalizedEnergyShield! * 0.9));
  });

  it('auto-converts any pseudo.* absent from API stats into weight2 using sourceHashes', () => {
    const rawBoots = `Item Class: Boots
Rarity: Rare
Wind Stride
Expert Lizardscale Boots
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+80(75-89) to maximum Life
{ Suffix Modifier "of the Cheetah" (Tier: 1) — Speed }
30(30-30)% increased Movement Speed`;

    const item = parsePoE2Item(rawBoots, matcher);
    const ranking = rankItemMods(item);
    // Simulate API missing `pseudo.pseudo_total_life`
    const apiWithoutTotalLife = new Set(['pseudo.pseudo_increased_movement_speed']);
    const built = buildTradeQuery(item, ranking, { knownPseudoStatIds: apiWithoutTotalLife });

    const w2 = built.payload?.query.stats?.find(
      (g) => g.type === 'weight2' && g.filters.some((f) => f.id === 'explicit.stat_3299347043'),
    );
    expect(w2).toBeDefined();
    if (w2 && w2.type === 'weight2') {
      expect(w2.value?.min).toBe(72);
      expect(w2.filters).toEqual([{ id: 'explicit.stat_3299347043', value: { weight: 1 } }]);
    }
  });

  it('supports interactive UI overrides (disable filter, enable hidden/unselected mod, adjust min/max)', () => {
    const rawRing = `Item Class: Rings
Rarity: Rare
Blood Circle
Gold Ring
--------
Item Level: 82
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+80(75-89) to maximum Life
{ Suffix Modifier "of the Dragon" (Tier: 1) — Elemental, Fire, Resistance }
+40(36-40)% to Fire Resistance
{ Suffix Modifier "of the Yeti" (Tier: 1) — Elemental, Cold, Resistance }
+40(36-40)% to Cold Resistance`;

    const item = parsePoE2Item(rawRing, matcher);
    const ranking = rankItemMods(item);

    const built = buildTradeQuery(item, ranking, {
      status: 'online',
      overrides: [
        { id: 'pseudo.pseudo_total_life', min: 75, max: 110 },
        { id: 'pseudo.pseudo_total_elemental_resistance', enabled: false },
        { id: 'explicit.stat_3372524247', enabled: true, min: 35 },
      ],
    });

    expect(built.payload?.query.status).toEqual({ option: 'online' });
    const andGroup = built.payload?.query.stats?.find((g) => g.type === 'and');
    expect(andGroup?.type).toBe('and');
    if (andGroup && andGroup.type === 'and') {
      expect(andGroup.filters.find((f) => f.id === 'pseudo.pseudo_total_life')?.value).toEqual({
        min: 75,
        max: 110,
      });
      expect(
        andGroup.filters.find((f) => f.id === 'pseudo.pseudo_total_elemental_resistance'),
      ).toBeUndefined();
      expect(andGroup.filters.find((f) => f.id === 'explicit.stat_3372524247')?.value).toEqual({
        min: 35,
      });
    }
  });

  it('builds Unique query with name, type and misc_filters', () => {
    const rawUnique = `Item Class: Body Armours
Rarity: Unique
Dustbloom
Studded Vest
--------
Evasion Rating: 431 (augmented)
--------
Item Level: 26
--------
Corrupted`;

    const item = parsePoE2Item(rawUnique, matcher);
    const ranking = rankItemMods(item);
    const built = buildTradeQuery(item, ranking);

    expect(built.mode).toBe('trade-search');
    expect(built.payload?.query.name).toBe('Dustbloom');
    expect(built.payload?.query.type).toBe('Studded Vest');
    expect(built.payload?.query.filters.misc_filters?.filters).toEqual({
      corrupted: { option: 'true' },
      twice_corrupted: { option: 'false' },
      identified: { option: 'true' },
      sanctified: { option: 'false' },
      mirrored: { option: 'false' },
    });
  });

  it('returns direct-currency mode for Currency/Runes/Omens/Fragments unless forceSearch is set', () => {
    const rawDivine = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 3/10`;

    const divItem = parsePoE2Item(rawDivine, matcher);
    const divRanking = rankItemMods(divItem);
    const direct = buildTradeQuery(divItem, divRanking);

    expect(direct.mode).toBe('direct-currency');
    expect(direct.payload).toBeUndefined();
    expect(direct.directCurrency).toEqual({
      typeLine: 'Divine Orb',
      category: 'currency',
      stackSize: 3,
      knownCurrencyId: 'divine',
    });

    const rawOmen = `Item Class: Omens
Rarity: Currency
Omen of Gambling`;
    const omenItem = parsePoE2Item(rawOmen, matcher);
    const omenForced = buildTradeQuery(omenItem, rankItemMods(omenItem), { forceSearch: true });
    expect(omenForced.mode).toBe('trade-search');
    expect(omenForced.payload?.query.type).toBe('Omen of Gambling');
    expect(omenForced.payload?.query.filters.type_filters?.filters.category).toEqual({
      option: 'currency.omen',
    });
  });

  it('supports priceOption (default exalted_divine, specific currencies, and any) and indexed freshness filter', () => {
    const rawRing = `Item Class: Rings
Rarity: Rare
Amber Loop
Gold Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+85(80-89) to maximum Life`;

    const item = parsePoE2Item(rawRing, matcher);
    const ranking = rankItemMods(item);

    // Default priceOption = any (omits price.option), no indexed filter
    const defQuery = buildTradeQuery(item, ranking);
    expect(defQuery.payload?.query.filters.trade_filters?.filters.price).toEqual({
      min: 0,
    });
    expect(defQuery.payload?.query.filters.trade_filters?.filters.indexed).toBeUndefined();

    // Explicit exalted_divine
    const exDivQuery = buildTradeQuery(item, ranking, {
      priceOption: 'exalted_divine',
    });
    expect(exDivQuery.payload?.query.filters.trade_filters?.filters.price).toEqual({
      min: 0,
      option: 'exalted_divine',
    });

    // Explicit divine + 3days
    const divQuery = buildTradeQuery(item, ranking, {
      priceOption: 'divine',
      indexed: '3days',
    });
    expect(divQuery.payload?.query.filters.trade_filters?.filters.price).toEqual({
      min: 0,
      option: 'divine',
    });
    expect(divQuery.payload?.query.filters.trade_filters?.filters.indexed).toEqual({
      option: '3days',
    });

    // priceOption = 'any' omits price.option, indexed = 'any' omits indexed
    const anyQuery = buildTradeQuery(item, ranking, {
      priceOption: 'any',
      indexed: 'any',
    });
    expect(anyQuery.payload?.query.filters.trade_filters?.filters.price).toEqual({ min: 0 });
    expect(anyQuery.payload?.query.filters.trade_filters?.filters.indexed).toBeUndefined();
  });

  it('supports crafter filters: Empty Prefix/Suffix pseudos, exact Base, iLvl and Rarity', () => {
    // 1. White Normal ilvl 82 base -> auto-enables Base + iLvl + rarity: normal
    const rawWhiteBase = `Item Class: Bows
Rarity: Normal
Composite Bow
--------
Item Level: 82`;
    const whiteItem = parsePoE2Item(rawWhiteBase, matcher);
    const whiteQuery = buildTradeQuery(whiteItem, rankItemMods(whiteItem));
    expect(whiteQuery.payload?.query.type).toBe('Composite Bow');
    expect(whiteQuery.payload?.query.filters.type_filters?.filters.rarity).toEqual({
      option: 'normal',
    });
    expect(whiteQuery.payload?.query.filters.type_filters?.filters.ilvl).toEqual({ min: 82 });

    // 2. High-ilvl Magic base -> auto-enables Base + iLvl + rarity: nonunique
    const rawMagicBase = `Item Class: Rings
Rarity: Magic
Vigorous Gold Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+85(80-89) to maximum Life`;
    const magicItem = parsePoE2Item(rawMagicBase, matcher);
    const magicQuery = buildTradeQuery(magicItem, rankItemMods(magicItem));
    expect(magicQuery.payload?.query.type).toBe('Gold Ring');
    expect(magicQuery.payload?.query.filters.type_filters?.filters.ilvl).toEqual({ min: 80 });
    expect(magicQuery.payload?.query.filters.type_filters?.filters.rarity).toEqual({
      option: 'nonunique',
    });

    // 3. Standard Rare with Empty Prefix/Suffix overrides -> Base/iLvl unchecked by default, Empty Prefix included when enabled
    const rawRare = `Item Class: Rings
Rarity: Rare
Amber Loop
Gold Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+85(80-89) to maximum Life
{ Suffix Modifier "of the Dragon" (Tier: 1) — Elemental, Fire, Resistance }
+40(36-40)% to Fire Resistance`;
    const rareItem = parsePoE2Item(rawRare, matcher);
    const rareRanking = rankItemMods(rareItem);

    const defaultRare = buildTradeQuery(rareItem, rareRanking);
    expect(defaultRare.payload?.query.type).toBeUndefined();
    expect(defaultRare.payload?.query.filters.type_filters?.filters.ilvl).toBeUndefined();
    expect(defaultRare.payload?.query.filters.type_filters?.filters.rarity).toEqual({
      option: 'nonunique',
    });

    const crafterRare = buildTradeQuery(rareItem, rareRanking, {
      overrides: [
        { id: 'type.base', enabled: true },
        { id: 'type.ilvl', enabled: true, min: 78 },
        { id: 'type.rarity', enabled: true, option: 'rare' },
        { id: 'pseudo.pseudo_number_of_empty_prefix_mods', enabled: true, min: 2 },
        { id: 'pseudo.pseudo_number_of_empty_suffix_mods', enabled: true, min: 2 },
      ],
    });
    expect(crafterRare.payload?.query.type).toBe('Gold Ring');
    expect(crafterRare.payload?.query.filters.type_filters?.filters.ilvl).toEqual({ min: 78 });
    expect(crafterRare.payload?.query.filters.type_filters?.filters.rarity).toEqual({
      option: 'rare',
    });
    const andGroup = crafterRare.payload?.query.stats?.find((g) => g.type === 'and');
    expect(andGroup?.type).toBe('and');
    if (andGroup && andGroup.type === 'and') {
      expect(
        andGroup.filters.find((f) => f.id === 'pseudo.pseudo_number_of_empty_prefix_mods')?.value,
      ).toEqual({ min: 2 });
      expect(
        andGroup.filters.find((f) => f.id === 'pseudo.pseudo_number_of_empty_suffix_mods')?.value,
      ).toEqual({ min: 2 });
    }
  });
});
