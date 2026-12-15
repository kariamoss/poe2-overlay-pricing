import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  StatMatcher,
  parsePoE2Item,
  rankItemMods,
  selectTopRanked,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

function loadTrade2Stats(): TradeStatCategory[] {
  const cachePath = resolve(process.cwd(), '.cache/trade2-data-stats.json');
  if (existsSync(cachePath)) {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8')) as { data: TradeStatCategory[] };
    return parsed.data;
  }

  // Fallback fixture mirroring exact real PoE2 Trade2 stat IDs if cache was not synced
  return [
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_691932474', text: '# to Accuracy Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_709508406', text: 'Adds # to # Fire Damage', type: 'explicit' },
        { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' },
        { id: 'explicit.stat_518292764', text: '#% to Critical Hit Chance', type: 'explicit' },
        { id: 'explicit.stat_1202301673', text: '# to Level of all Projectile Skills', type: 'explicit' },
        { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
        { id: 'explicit.stat_1050105434', text: '# to maximum Mana', type: 'explicit' },
        { id: 'explicit.stat_4080418644', text: '# to Strength', type: 'explicit' },
        { id: 'explicit.stat_3261801346', text: '# to Dexterity', type: 'explicit' },
        { id: 'explicit.stat_328541901', text: '# to Intelligence', type: 'explicit' },
        { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', type: 'explicit' },
        { id: 'explicit.stat_4220027924', text: '#% to Cold Resistance', type: 'explicit' },
        { id: 'explicit.stat_1671376347', text: '#% to Lightning Resistance', type: 'explicit' },
        { id: 'explicit.stat_2923486259', text: '#% to Chaos Resistance', type: 'explicit' },
        { id: 'explicit.stat_2901986750', text: '#% to all Elemental Resistances', type: 'explicit' },
        { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
        { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
        { id: 'explicit.stat_3981240776', text: '# to Spirit', type: 'explicit' },
        { id: 'explicit.stat_3325883026', text: '# Life Regeneration per second', type: 'explicit' },
        { id: 'explicit.stat_3484657501', text: '# to Armour (Local)', type: 'explicit' },
        { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_4052037485', text: '# to maximum Energy Shield (Local)', type: 'explicit' },
        { id: 'explicit.stat_3032590688', text: 'Adds # to # Physical Damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_1573130764', text: 'Adds # to # Fire damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_674553446', text: 'Adds # to # Chaos Damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_1574590649', text: 'Allies in your Presence deal # to # added Attack Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_262946222', text: 'Allies in your Presence deal # to # added Attack Chaos Damage', type: 'explicit' },
        { id: 'explicit.stat_3141070085', text: '#% increased Elemental Damage', type: 'explicit' },
        { id: 'explicit.stat_3962278098', text: '#% increased Fire Damage', type: 'explicit' },
        { id: 'explicit.stat_736967255', text: '#% increased Chaos Damage', type: 'explicit' },
        { id: 'explicit.stat_2974417149', text: '#% increased Spell Damage', type: 'explicit' },
      ],
    },
    {
      id: 'implicit',
      entries: [
        { id: 'implicit.stat_3981240776', text: '# to Spirit', type: 'implicit' },
        { id: 'implicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'implicit' },
      ],
    },
    {
      id: 'fractured',
      entries: [
        { id: 'fractured.stat_3372524247', text: '#% to Fire Resistance', type: 'fractured' },
      ],
    },
    {
      id: 'desecrated',
      entries: [
        { id: 'desecrated.stat_4052037485', text: '# to maximum Energy Shield (Local)', type: 'desecrated' },
        { id: 'desecrated.stat_2923486259', text: '#% to Chaos Resistance', type: 'desecrated' },
      ],
    },
  ];
}

const statMatcher = new StatMatcher(loadTrade2Stats());

describe('parsePoE2Item + pseudoMods + modRanking', () => {
  it('parses a Rare Bow (Ctrl+Alt+C), computes DPS, normalizes quality to 20%, and ranks PDPS', () => {
    const rawBow = `Item Class: Bows
Rarity: Rare
Storm Song
Expert Zealot Bow
--------
Physical Damage: 120-220 (augmented)
Elemental Damage: 25-55 (augmented)
Critical Hit Chance: 6.50% (augmented)
Attacks per Second: 1.44 (augmented)
--------
Requires: Level 78, 189 Dex
--------
Sockets: S S
--------
Item Level: 82
--------
{ Prefix Modifier "Merciless" (Tier: 1) — Damage, Physical, Attack }
175(170-179)% increased Physical Damage
{ Prefix Modifier "Emperor's" (Tier: 1) — Damage, Physical, Attack }
79(75-79)% increased Physical Damage
+185(175-200) to Accuracy Rating
{ Prefix Modifier "Scorching" (Tier: 2) — Damage, Elemental, Fire, Attack }
Adds 25(20-29) to 55(48-60) Fire Damage
{ Suffix Modifier "of Celebration" (Tier: 1) — Attack, Speed }
20(18-20)% increased Attack Speed
{ Suffix Modifier "of Piercing" (Tier: 2) — Critical }
+1.50(1.20-1.60)% to Critical Hit Chance`;

    const item = parsePoE2Item(rawBow, statMatcher);

    expect(item.category).toBe('weapon.bow');
    expect(item.rarity).toBe('Rare');
    expect(item.name).toBe('Storm Song');
    expect(item.typeLine).toBe('Expert Zealot Bow');
    expect(item.sockets).toEqual({ raw: 'S S', runeSockets: 2, gemSockets: 0 });
    expect(item.hasAdvancedDecorators).toBe(true);

    // Hybrid Emperor's is 2 lines under 1 prefix decorator -> 3 prefixes, 2 suffixes
    expect(item.affixCounts).toMatchObject({
      prefixes: 3,
      suffixes: 2,
      emptyPrefixes: 0,
      emptySuffixes: 1,
      emptyAffixes: 1,
      estimated: false,
    });

    // Quality 0% -> normalized 20% (factor = 1.2) on physical damage
    expect(item.normalizedProperties.canNormalizeQuality).toBe(true);
    expect(item.normalizedProperties.qualityScaleFactor).toBeCloseTo(1.2, 4);
    expect(item.normalizedProperties.pdps).toBeCloseTo(((120 + 220) / 2) * 1.44, 2);
    expect(item.normalizedProperties.normalizedPdps).toBeCloseTo(((120 + 220) / 2) * 1.2 * 1.44, 2);
    expect(item.normalizedProperties.edps).toBeCloseTo(((25 + 55) / 2) * 1.44, 2);

    const ranking = rankItemMods(item);
    expect(ranking.excluded).toBe(false);

    // PDPS & EDPS & AttacksPerSecond & CriticalStrikeChance properties should be ranked
    const pdpsProp = ranking.rankedProperties.find((p) => p.property === 'PDPS');
    expect(pdpsProp).toBeDefined();
    expect(pdpsProp!.score).toBeGreaterThan(4.5);

    const filterIds = ranking.selectedFilters.map((f) => f.id);
    expect(filterIds).toContain('PDPS');
    expect(ranking.selectedFilters.length).toBeLessThanOrEqual(4);
  });

  it('parses Rare Boots (Ctrl+Alt+C), computes pseudo_total_life (+2/Str) and resistances', () => {
    const rawBoots = `Item Class: Boots
Rarity: Rare
Brimstone Stride
Expert Lizardscale Boots
--------
Quality: +10% (augmented)
Armour: 165 (augmented)
Evasion Rating: 220 (augmented)
--------
Requires: Level 75, 70 Str, 70 Dex
--------
Item Level: 81
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+90(85-99) to maximum Life
{ Prefix Modifier "Cheetah's" (Tier: 1) — Speed }
35(35-35)% increased Movement Speed
{ Suffix Modifier "of the Titan" (Tier: 2) — Attribute }
+25(23-27) to Strength
{ Suffix Modifier "of the Dragon" (Tier: 1) — Resistance, Elemental, Fire }
+45(41-45)% to Fire Resistance
{ Suffix Modifier "of the Yeti" (Tier: 2) — Resistance, Elemental, Cold }
+38(36-40)% to Cold Resistance
{ Suffix Modifier "of Regen" (Tier: 4) — Life }
12(10-14) Life Regeneration per second`;

    const item = parsePoE2Item(rawBoots, statMatcher);
    expect(item.category).toBe('armour.boots');

    // Quality 10% -> normalized 20% (factor = 1.2 / 1.1)
    expect(item.normalizedProperties.normalizedArmour).toBe(Math.round(165 * (1.2 / 1.1)));
    expect(item.normalizedProperties.normalizedEvasionRating).toBe(Math.round(220 * (1.2 / 1.1)));

    const ranking = rankItemMods(item);
    const pseudoMap = new Map(
      ranking.pseudoEvaluation.pseudoMods.map((p) => [p.id, p.value]),
    );

    // PoE2: +2 life per Strength => 90 + 2 * 25 = 140
    expect(pseudoMap.get('pseudo.pseudo_total_life')).toBe(140);
    expect(pseudoMap.get('pseudo.pseudo_total_elemental_resistance')).toBe(83);
    expect(pseudoMap.get('pseudo.pseudo_increased_movement_speed')).toBe(35);

    // Life Regen should get -2.0 statOverride penalty
    const regenMod = ranking.rankedMods.find((m) =>
      m.mod.statMatch?.baseStatId === 'stat_3325883026',
    );
    expect(regenMod).toBeDefined();
    expect(regenMod!.explanation.overrideScore).toBe(-2.0);

    // Movement speed (mono-tag Speed weight 3 on boots: 3*0.75 + 0.5 = 2.75 + tier 2.0 + roll 0.25 = 5.0)
    const movePseudo = ranking.rankedPseudoMods.find(
      (p) => p.pseudoMod.id === 'pseudo.pseudo_increased_movement_speed',
    );
    expect(movePseudo!.score).toBeCloseTo(5.0, 2);
  });

  it('parses Rare Amulet with Spirit, +Projectile Skills and Rarity statOverrides', () => {
    const rawAmulet = `Item Class: Amulets
Rarity: Rare
Sol Collar
Solar Amulet
--------
Requires: Level 72
--------
Item Level: 83
--------
{ Implicit Modifier — Spirit }
+15(10-15) to Spirit (implicit)
--------
{ Prefix Modifier "Spiritual" (Tier: 1) — Caster }
+48(45-50) to Spirit
{ Prefix Modifier "Archaeologist's" (Tier: 1) — Drop }
28(25-30)% increased Rarity of Items found
{ Suffix Modifier "of Mastery" (Tier: 1) — Gem }
+3(3-3) to Level of all Projectile Skills
{ Suffix Modifier "of the Rainbow" (Tier: 1) — Resistance, Elemental }
+16(15-16)% to all Elemental Resistances`;

    const item = parsePoE2Item(rawAmulet, statMatcher);
    expect(item.category).toBe('accessory.amulet');

    const ranking = rankItemMods(item);

    const projMod = ranking.rankedMods.find(
      (m) => m.mod.statMatch?.baseStatId === 'stat_1202301673',
    );
    expect(projMod).toBeDefined();
    expect(projMod!.explanation.overrideScore).toBe(3.0);
    // T1 (2.0) + mono-tag Gem weight 3 (3*0.75 + 0.5 = 2.75) + fixed roll (0.25) + override (3.0) = 8.0
    expect(projMod!.score).toBeCloseTo(8.0, 2);

    const spiritMod = ranking.rankedMods.find(
      (m) => m.mod.statMatch?.baseStatId === 'stat_3981240776',
    );
    expect(spiritMod!.explanation.overrideScore).toBe(3.0);

    const rarityPseudo = ranking.rankedPseudoMods.find(
      (p) => p.pseudoMod.id === 'pseudo.pseudo_increased_item_found_rarity',
    );
    expect(rarityPseudo?.pseudoMod.weightedSum).toBe(true);
    expect(rarityPseudo?.pseudoMod.value).toBe(28);
  });

  it('scores Fractured and Desecrated mods and keeps T1 Fractured mods visible', () => {
    const rawItem = `Item Class: Helmets
Rarity: Rare
Doom Crown
Expert Feathered Tiara
--------
Energy Shield: 240 (augmented)
--------
Item Level: 84
--------
{ Fractured Suffix Modifier "of the Volcano" (Tier: 1) — Resistance, Elemental, Fire }
+45(41-45)% to Fire Resistance (fractured)
{ Desecrated Prefix Modifier "Unfathomable" (Tier: 1) — Defences }
+80(75-85) to maximum Energy Shield
{ Desecrated Suffix Modifier "of the Abyss" (Tier: 2) — Resistance, Chaos }
+24(21-25)% to Chaos Resistance
{ Explicit Suffix Modifier "of the Tempest" (Tier: 2) — Resistance, Elemental, Lightning }
+39(36-40)% to Lightning Resistance`;

    const item = parsePoE2Item(rawItem, statMatcher);
    expect(item.states.fractured).toBe(true);
    expect(item.states.desecrated).toBe(true);

    const ranking = rankItemMods(item);

    // Fractured mod is scored AND NOT hidden even though pseudo_total_elemental_resistance includes it
    const fracturedMod = ranking.rankedMods.find((m) => m.mod.section === 'fractured');
    expect(fracturedMod).toBeDefined();
    expect(fracturedMod!.hidden).toBe(false);
    expect(fracturedMod!.score).toBeGreaterThan(3.5);

    // Total elemental res includes both fractured Fire (45) and explicit Lightning (39) = 84
    const eleRes = ranking.pseudoEvaluation.pseudoMods.find(
      (p) => p.id === 'pseudo.pseudo_total_elemental_resistance',
    );
    expect(eleRes?.value).toBe(84);

    // Desecrated ES gets +0.5 overrideScore
    const desecratedEs = ranking.rankedMods.find(
      (m) => m.mod.section === 'desecrated' && m.mod.statMatch?.baseStatId === 'stat_4052037485',
    );
    expect(desecratedEs?.explanation.overrideScore).toBe(0.5);
  });

  it('handles Unique items and Currency items with Stack Size', () => {
    const rawUnique = `Item Class: Rings
Rarity: Unique
Polcirkeln
Sapphire Ring
--------
Item Level: 75
--------
+28% to Cold Resistance (implicit)
--------
+45 to maximum Mana
+14% to Cold Resistance
+25 to Strength
--------
The snow never bothered them anyway.`;

    const uniqueItem = parsePoE2Item(rawUnique, statMatcher);
    expect(uniqueItem.isUnique).toBe(true);
    expect(uniqueItem.category).toBe('accessory.ring');

    const uniqueRanking = rankItemMods(uniqueItem);
    expect(uniqueRanking.excluded).toBe(true);
    expect(uniqueRanking.selectedFilters).toEqual([]);
    // Unique pseudoMods still evaluate allowed totals (Cold res 28 + 14 = 42, Mana 45)
    expect(
      uniqueRanking.pseudoEvaluation.pseudoMods.find(
        (p) => p.id === 'pseudo.pseudo_total_elemental_resistance',
      )?.value,
    ).toBe(42);

    const rawCurrency = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 15/20
--------
Randomises the numeric values of the random modifiers on an item`;

    const currencyItem = parsePoE2Item(rawCurrency, statMatcher);
    expect(currencyItem.category).toBe('currency');
    expect(currencyItem.rarity).toBe('Currency');
    expect(currencyItem.stackSize).toEqual({ current: 15, max: 20 });
  });

  it('supports simple Ctrl+C fallback without decorators or roll ranges', () => {
    const simpleRing = `Item Class: Rings
Rarity: Rare
Mind Loop
Ruby Ring
--------
Requires: Level 60
--------
Item Level: 79
--------
+24% to Fire Resistance (implicit)
--------
+78 to maximum Life
+35 to Strength
+38% to Cold Resistance
+22% to Chaos Resistance
24% increased Rarity of Items found`;

    const item = parsePoE2Item(simpleRing, statMatcher);
    expect(item.hasAdvancedDecorators).toBe(false);
    expect(item.affixCounts.estimated).toBe(true);
    expect(item.affixCounts.totalAffixes).toBe(5);

    const ranking = rankItemMods(item);
    expect(ranking.excluded).toBe(false);

    // Ctrl+C unknown tier = 1.0, unknown roll = 0.25, + Rarity override 2.0 = 3.25
    const rarityMod = ranking.rankedMods.find(
      (m) => m.mod.statMatch?.baseStatId === 'stat_3917489142',
    );
    expect(rarityMod?.explanation.tierScore).toBe(1.0);
    expect(rarityMod?.explanation.rollScore).toBe(0.25);
    expect(rarityMod?.explanation.overrideScore).toBe(2.0);
    expect(rarityMod?.score).toBeCloseTo(3.25, 2);

    // Life + 2 * Str = 78 + 70 = 148
    const totalLife = ranking.pseudoEvaluation.pseudoMods.find(
      (p) => p.id === 'pseudo.pseudo_total_life',
    );
    expect(totalLife?.value).toBe(148);
  });

  it('computes attack flat, allies in presence, and spell pseudo-mods with weight2 hashes and caps at 2 weightedSum', () => {
    const casterFocusOrGloves = `Item Class: Gloves
Rarity: Rare
Viper Grips
Expert Moulded Mitts
--------
Item Level: 82
--------
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 10(8-12) to 20(18-22) Physical Damage to Attacks
{ Prefix Modifier "Incinerating" (Tier: 1) — Damage, Elemental, Fire, Attack }
Adds 15(12-18) to 35(30-40) Fire Damage to Attacks
{ Prefix Modifier "Malicious" (Tier: 1) — Damage, Chaos, Attack }
Adds 20(18-22) to 40(36-44) Chaos Damage to Attacks
{ Suffix Modifier "Commanding" (Tier: 1) — Damage, Attack }
Allies in your Presence deal 12(10-14) to 24(20-28) added Attack Physical Damage
{ Suffix Modifier "of Spellcraft" (Tier: 1) — Caster }
30(25-35)% increased Spell Damage
{ Suffix Modifier "of Embers" (Tier: 1) — Elemental, Fire }
40(35-45)% increased Fire Damage`;

    const item = parsePoE2Item(casterFocusOrGloves, statMatcher);
    const ranking = rankItemMods(item);

    const pMap = new Map(
      ranking.pseudoEvaluation.pseudoMods.map((p) => [p.id, p]),
    );

    // Flat averages: phys = 15, fire = 25, chaos = 30 => total = 70
    expect(pMap.get('pseudo.pseudo_adds_physical_damage_to_attacks')?.value).toBe(15);
    expect(pMap.get('pseudo.pseudo_adds_elemental_damage_to_attacks')?.value).toBe(25);
    expect(pMap.get('pseudo.pseudo_adds_damage_to_attacks')?.value).toBe(70);
    expect(pMap.get('pseudo.pseudo_adds_damage_to_attacks')?.sourceHashes).toEqual(
      expect.arrayContaining([
        'explicit.stat_3032590688',
        'explicit.stat_1573130764',
        'explicit.stat_674553446',
      ]),
    );

    expect(pMap.get('pseudo.pseudo_adds_physical_damage_to_allies_in_presence')?.value).toBe(18);
    expect(pMap.get('pseudo.pseudo_increased_elemental_spell_damage')?.value).toBe(70);

    // Verify selectTopRanked enforces max 2 weightedSum even when 4+ weightedSum filters score >= 3
    const weightedSelected = ranking.selectedFilters.filter((f) => f.weightedSum);
    expect(weightedSelected.length).toBeLessThanOrEqual(2);

    const syntheticSelected = selectTopRanked([
      { kind: 'pseudo', id: 'w1', label: 'W1', value: 10, score: 5.0, weightedSum: true },
      { kind: 'pseudo', id: 'w2', label: 'W2', value: 10, score: 4.8, weightedSum: true },
      { kind: 'pseudo', id: 'w3', label: 'W3', value: 10, score: 4.6, weightedSum: true },
      { kind: 'mod', id: 'm1', label: 'M1', section: 'explicit', score: 3.5, weightedSum: false, mod: item.mods[0]! },
    ]);
    expect(syntheticSelected.map((s) => s.id)).toEqual(['w1', 'w2', 'm1']);
  });
});
