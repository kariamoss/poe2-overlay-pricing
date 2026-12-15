import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  StatMatcher,
  normalizeItemCategory,
  parsePoE2Item,
  rankItemMods,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

function loadTrade2Stats(): TradeStatCategory[] {
  const cachePath = resolve(process.cwd(), '.cache/trade2-data-stats.json');
  if (existsSync(cachePath)) {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8')) as { data: TradeStatCategory[] };
    return parsed.data;
  }

  // Fallback fixture mirroring exact Trade2 stat IDs if cache was not synced
  return [
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' },
        { id: 'explicit.stat_681332047', text: '#% increased Attack Speed', type: 'explicit' },
        { id: 'explicit.stat_691932474', text: '# to Accuracy Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_803737631', text: '# to Accuracy Rating', type: 'explicit' },
        { id: 'explicit.stat_3484657501', text: '# to Armour (Local)', type: 'explicit' },
        { id: 'explicit.stat_809229260', text: '# to Armour', type: 'explicit' },
        { id: 'explicit.stat_1062208444', text: '#% increased Armour (Local)', type: 'explicit' },
        { id: 'explicit.stat_2866361420', text: '#% increased Armour', type: 'explicit' },
        { id: 'explicit.stat_53045048', text: '# to Evasion Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_2144192055', text: '# to Evasion Rating', type: 'explicit' },
        { id: 'explicit.stat_124859000', text: '#% increased Evasion Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_2106365538', text: '#% increased Evasion Rating', type: 'explicit' },
        { id: 'explicit.stat_4052037485', text: '# to maximum Energy Shield (Local)', type: 'explicit' },
        { id: 'explicit.stat_3489782002', text: '# to maximum Energy Shield', type: 'explicit' },
        { id: 'explicit.stat_4015621042', text: '#% increased Energy Shield', type: 'explicit' },
        { id: 'explicit.stat_915769802', text: '# to Stun Threshold', type: 'explicit' },
        { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_3032590688', text: 'Adds # to # Physical Damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_1754445556', text: 'Adds # to # Lightning damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_518292764', text: '#% to Critical Hit Chance', type: 'explicit' },
        { id: 'explicit.stat_2541588185', text: '#% increased Duration (Charm)', type: 'explicit' },
        { id: 'explicit.stat_1256719186', text: '#% increased Duration (Flask)', type: 'explicit' },
        { id: 'explicit.stat_50721145', text: 'Your speed is unaffected by Slows', type: 'explicit' },
        { id: 'explicit.stat_1120862500', text: 'Recover # Mana when Used', type: 'explicit' },
        { id: 'explicit.stat_1366840608', text: '#% increased maximum Charges', type: 'explicit' },
        { id: 'explicit.stat_2901986750', text: '#% to all Elemental Resistances', type: 'explicit' },
        { id: 'explicit.stat_2915988346', text: '#% to Fire and Cold Resistances', type: 'explicit' },
        { id: 'explicit.stat_3441501978', text: '#% to Fire and Lightning Resistances', type: 'explicit' },
        { id: 'explicit.stat_4277795662', text: '#% to Cold and Lightning Resistances', type: 'explicit' },
        { id: 'explicit.stat_378817135', text: '#% to Fire and Chaos Resistances', type: 'explicit' },
        { id: 'explicit.stat_1379411836', text: '# to all Attributes', type: 'explicit' },
        { id: 'explicit.stat_1535626285', text: '# to Strength and Intelligence', type: 'explicit' },
        { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
        { id: 'explicit.stat_1050105434', text: '# to maximum Mana', type: 'explicit' },
        { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', type: 'explicit' },
        { id: 'explicit.stat_3695891184', text: 'Gain # Life per enemy killed', type: 'explicit' },
        {
          id: 'explicit.stat_1602191394',
          text: '#% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply',
          type: 'explicit',
        },
      ],
    },
    {
      id: 'implicit',
      entries: [
        { id: 'implicit.stat_4220027924', text: '#% to Cold Resistance', type: 'implicit' },
        {
          id: 'implicit.stat_4041853756',
          text: 'Adds Irradiated to a Map \n# use remaining',
          type: 'implicit',
        },
      ],
    },
    {
      id: 'rune',
      entries: [
        { id: 'rune.stat_1509134228', text: '#% increased Physical Damage', type: 'augment' },
      ],
    },
  ];
}

const statMatcher = new StatMatcher(loadTrade2Stats());

describe('PoE2 Audit Regressions (6 risk areas)', () => {
  describe('1. PoE2 item classes, Trade2 categories & Charm/Flask inherent effects', () => {
    it('maps all PoE2 item classes to exact Trade2 category IDs', () => {
      expect(normalizeItemCategory('Charms', 'Magic', 'Silver Charm')).toBe('flask.charm');
      expect(normalizeItemCategory('Life Flasks', 'Magic', 'Ultimate Life Flask')).toBe('flask.life');
      expect(normalizeItemCategory('Mana Flasks', 'Magic', 'Ultimate Mana Flask')).toBe('flask.mana');
      expect(normalizeItemCategory('Crossbows', 'Rare', 'Expert Dyad Crossbow')).toBe('weapon.crossbow');
      expect(normalizeItemCategory('Quarterstaves', 'Rare', 'Expert Gothic Quarterstaff')).toBe('weapon.warstaff');
      expect(normalizeItemCategory('Flails', 'Rare', 'Splintered Flail')).toBe('weapon.flail');
      expect(normalizeItemCategory('Spears', 'Rare', 'Hardwood Spear')).toBe('weapon.spear');
      expect(normalizeItemCategory('Talismans', 'Rare', 'Jade Talisman')).toBe('weapon.talisman');
      expect(normalizeItemCategory('Foci', 'Rare', 'Tasalian Focus')).toBe('armour.focus');
      expect(normalizeItemCategory('Bucklers', 'Rare', 'Pearl Buckler')).toBe('armour.buckler');
      expect(normalizeItemCategory('Waystones', 'Rare', 'Waystone (Tier 15)')).toBe('map.waystone');
      expect(normalizeItemCategory('Tablets', 'Magic', 'Breach Tablet')).toBe('map.tablet');
      expect(normalizeItemCategory('Expedition Logbooks', 'Rare', 'Expedition Logbook')).toBe('map.logbook');
      expect(normalizeItemCategory('Trial Coins', 'Normal', 'Djinn Barya')).toBe('map.barya');
      expect(normalizeItemCategory('Inscribed Ultimatum', 'Normal', 'Inscribed Ultimatum')).toBe('map.ultimatum');
      expect(normalizeItemCategory('Socketable', 'Currency', 'Iron Rune')).toBe('currency.rune');
      expect(normalizeItemCategory('Socketable', 'Currency', 'Soul Core of Tacati')).toBe('currency.soulcore');
      expect(normalizeItemCategory('Runes', 'Currency', 'Vision Rune')).toBe('currency.rune');
      expect(normalizeItemCategory('Soul Cores', 'Currency', 'Soul Core of Opiloti')).toBe('currency.soulcore');
      expect(normalizeItemCategory('Omens', 'Currency', 'Omen of Gambling')).toBe('currency.omen');
      expect(normalizeItemCategory('Uncut Skill Gems', 'Currency', 'Uncut Skill Gem (Level 19)')).toBe('gem.activegem');
      expect(normalizeItemCategory('Uncut Spirit Gems', 'Currency', 'Uncut Spirit Gem (Level 19)')).toBe('gem.activegem');
      expect(normalizeItemCategory('Uncut Support Gems', 'Currency', 'Uncut Support Gem (Level 3)')).toBe('gem.supportgem');
    });

    it('disambiguates (Charm) vs (Flask) scoped stats accurately', () => {
      const charmDur = statMatcher.matchText('25% increased Duration', {
        sectionCategory: 'explicit',
        itemCategory: 'flask.charm',
      });
      expect(charmDur?.statId).toBe('explicit.stat_2541588185');

      const flaskDur = statMatcher.matchText('25% increased Duration', {
        sectionCategory: 'explicit',
        itemCategory: 'flask.life',
      });
      expect(flaskDur?.statId).toBe('explicit.stat_1256719186');
    });

    it('captures Charm inherent base effects in properties.inherentEffects instead of explicit mods', () => {
      const rawCharm = `Item Class: Charms
Rarity: Magic
Soaked Silver Charm of the Wide
--------
Lasts 3 Seconds
Consumes 20 of 51 (augmented) Charges on use
Currently has 51 Charges
Your speed is unaffected by Slows
--------
Requires: Level 11
--------
Item Level: 15
--------
{ Implicit Modifier }
Used when you are affected by a Slow
--------
{ Prefix Modifier "Soaked" (Tier: 7) — Charm, Mana }
Recover 44(33-50) Mana when Used
{ Suffix Modifier "of the Wide" (Tier: 6) }
29(23-30)% increased maximum Charges
--------
Used automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.`;

      const item = parsePoE2Item(rawCharm, statMatcher);
      expect(item.category).toBe('flask.charm');
      expect(item.properties.inherentEffects).toEqual(['Your speed is unaffected by Slows']);
      expect(item.mods.some((m) => m.rawText.includes('unaffected by Slows'))).toBe(false);
      expect(item.affixCounts).toMatchObject({ prefixes: 1, suffixes: 1, emptyAffixes: 0 });
      expect(item.unparsedLines).toEqual([]);

      const ranking = rankItemMods(item);
      expect(ranking.rankedMods).toHaveLength(2);
    });
  });

  describe('2. Pseudo-mods multipliers, dual stats, sign inversion & damage averages', () => {
    it('multiplies all-ele-res x3, all-attributes x3, and aggregates dual resistances/attributes without double counting', () => {
      const rawRing = `Item Class: Rings
Rarity: Rare
Prismatic Loop
Ruby Ring
--------
Item Level: 82
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+80(75-89) to maximum Life
{ Prefix Modifier "Flaring" (Tier: 1) — Damage, Physical, Attack }
Adds 10(8-12) to 20(18-22) Physical Damage to Attacks
{ Suffix Modifier "of the Rainbow" (Tier: 1) — Resistance, Elemental }
+15(14-16)% to all Elemental Resistances
{ Suffix Modifier "of Frostfire" (Tier: 2) — Resistance, Elemental }
+20(18-22)% to Fire and Cold Resistances
{ Suffix Modifier "of the Abyss" (Tier: 2) — Resistance, Fire, Chaos }
+18(15-20)% to Fire and Chaos Resistances
{ Suffix Modifier "of the Universe" (Tier: 1) — Attribute }
+12(10-12) to all Attributes
{ Suffix Modifier "of the Savant" (Tier: 2) — Attribute }
+20(18-22) to Strength and Intelligence`;

      const item = parsePoE2Item(rawRing, statMatcher);
      const ranking = rankItemMods(item);
      const pMap = new Map(ranking.pseudoEvaluation.pseudoMods.map((p) => [p.id, p.value]));

      // Fire: 15 (all) + 20 (fire+cold) + 18 (fire+chaos) = 53
      // Cold: 15 (all) + 20 (fire+cold) = 35
      // Lightning: 15 (all only -> count:2 rule omits standalone hidden pseudo, still counts in totalEleRes)
      // Total Elemental Res = 53 + 35 + 15 = 103 (allEleRes counted x3, fire+cold x2, fire+chaos x1)
      expect(pMap.get('pseudo.pseudo_total_fire_resistance')).toBe(53);
      expect(pMap.get('pseudo.pseudo_total_cold_resistance')).toBe(35);
      expect(pMap.get('pseudo.pseudo_total_lightning_resistance')).toBeUndefined();
      expect(pMap.get('pseudo.pseudo_total_elemental_resistance')).toBe(103);
      // Chaos: 18 (fire+chaos) — counted once
      expect(pMap.get('pseudo.pseudo_total_chaos_resistance')).toBe(18);

      // Str: 12 (all) + 20 (str+int) = 32
      // Dex: 12 (all only -> count:2 rule omits standalone hidden pseudo, still counts in totalAttributes)
      // Int: 12 (all) + 20 (str+int) = 32
      // Total Attributes = 32 + 12 + 32 = 76 (allAttr counted x3, str+int x2)
      expect(pMap.get('pseudo.pseudo_total_strength')).toBe(32);
      expect(pMap.get('pseudo.pseudo_total_dexterity')).toBeUndefined();
      expect(pMap.get('pseudo.pseudo_total_intelligence')).toBe(32);
      expect(pMap.get('pseudo.pseudo_total_attributes')).toBe(76);

      // Life = 80 + 2 * 32 = 144; Mana = 0 + 2 * 32 = 64 (2 int sources: allAttr + strInt)
      expect(pMap.get('pseudo.pseudo_total_life')).toBe(144);
      expect(pMap.get('pseudo.pseudo_total_mana')).toBe(64);

      // Adds 10 to 20 -> (10 + 20) / 2 = 15
      expect(pMap.get('pseudo.pseudo_adds_physical_damage_to_attacks')).toBe(15);
    });

    it('handles glossary markup + reduced <-> increased sign inversion together and feeds pseudo_increased_movement_speed', () => {
      const m = statMatcher.matchText('10(8-12)% reduced [Movement|Movement] Speed', {
        sectionCategory: 'explicit',
        itemCategory: 'armour.boots',
      });
      expect(m?.statId).toBe('explicit.stat_2250533757');
      expect(m?.invertedSign).toBe(true);
      expect(m?.values[0]).toEqual({ value: -10, min: -12, max: -8 });
    });
  });

  describe('3. Hybrid mods under Ctrl+Alt+C & multi-line stats', () => {
    it('hides companion lines of property-linked hybrid affixes so Accuracy/Stun Threshold do not hijack top filters', () => {
      const rawChest = `Item Class: Body Armours
Rarity: Rare
Doom Shroud
Expert Waxed Jacket
--------
Energy Shield: 350 (augmented)
--------
Item Level: 82
--------
{ Prefix Modifier "Seraphim's" (Tier: 1) — Defences }
45(40-49)% increased Energy Shield
+35(30-40) to Stun Threshold`;

      const chest = parsePoE2Item(rawChest, statMatcher);
      expect(chest.affixCounts.prefixes).toBe(1);
      expect(chest.mods).toHaveLength(2);
      expect(chest.mods[0]?.affixGroupId).toBe(chest.mods[1]?.affixGroupId);

      const ranking = rankItemMods(chest);
      const stunRanked = ranking.rankedMods.find(
        (m) => m.mod.statMatch?.baseStatId === 'stat_915769802',
      );
      expect(stunRanked?.hidden).toBe(true);
      expect(ranking.selectedFilters.map((f) => f.id)).toEqual(['EnergyShield']);
    });

    it('matches multi-line Tablet implicits with plural "uses remaining"', () => {
      const res = statMatcher.matchSectionLines(
        ['Adds Irradiated to a Map (implicit)', '10 uses remaining (implicit)'],
        { sectionCategory: 'implicit', itemCategory: 'map.tablet' },
      );
      expect(res).toHaveLength(1);
      expect(res[0]?.match?.statId).toBe('implicit.stat_4041853756');
      expect(res[0]?.match?.values[0]?.value).toBe(10);
    });
  });

  describe('4. Local vs Global disambiguation & Runes / Quality 20%', () => {
    it('matches weapon-local stats as (Local) ONLY on weapons and global on gloves/jewellery/quivers', () => {
      expect(
        statMatcher.matchText('20% increased Attack Speed', {
          sectionCategory: 'explicit',
          itemCategory: 'weapon.bow',
        })?.statId,
      ).toBe('explicit.stat_210067635');

      expect(
        statMatcher.matchText('14% increased Attack Speed', {
          sectionCategory: 'explicit',
          itemCategory: 'armour.gloves',
        })?.statId,
      ).toBe('explicit.stat_681332047');

      expect(
        statMatcher.matchText('10% increased Attack Speed', {
          sectionCategory: 'explicit',
          itemCategory: 'armour.quiver',
        })?.statId,
      ).toBe('explicit.stat_681332047');

      expect(
        statMatcher.matchText('+250 to Accuracy Rating', {
          sectionCategory: 'explicit',
          itemCategory: 'weapon.crossbow',
        })?.statId,
      ).toBe('explicit.stat_691932474');

      expect(
        statMatcher.matchText('+250 to Accuracy Rating', {
          sectionCategory: 'explicit',
          itemCategory: 'armour.gloves',
        })?.statId,
      ).toBe('explicit.stat_803737631');

      // Armour-local stats stay (Local) on gloves/chests and Global on accessories
      expect(
        statMatcher.matchText('+50 to Armour', {
          sectionCategory: 'explicit',
          itemCategory: 'armour.gloves',
        })?.statId,
      ).toBe('explicit.stat_3484657501');

      expect(
        statMatcher.matchText('+50 to Armour', {
          sectionCategory: 'explicit',
          itemCategory: 'accessory.belt',
        })?.statId,
      ).toBe('explicit.stat_809229260');
    });

    it('computes PDPS/EDPS and 20% quality normalization cleanly with (rune) and (augmented) markers', () => {
      const rawBow = `Item Class: Bows
Rarity: Rare
Dread Volley
Expert Dualstring Bow
--------
Quality: +10% (augmented)
Physical Damage: 150-300 (augmented)
Elemental Damage: 20-40 (augmented), 15-35 (augmented)
Critical Hit Chance: 7.50% (augmented)
Attacks per Second: 1.45 (augmented)
--------
Sockets: S S
--------
Item Level: 82
--------
40% increased Physical Damage (rune)
--------
{ Prefix Modifier "Merciless" (Tier: 1) — Damage, Physical, Attack }
175(170-179)% increased Physical Damage`;

      const item = parsePoE2Item(rawBow, statMatcher);
      expect(item.mods[0]?.section).toBe('rune');
      expect(item.mods[0]?.statMatch?.statId).toBe('rune.stat_1509134228');
      expect(item.normalizedProperties.canNormalizeQuality).toBe(true);
      expect(item.normalizedProperties.qualityScaleFactor).toBeCloseTo(1.2 / 1.1, 5);
      expect(item.normalizedProperties.pdps).toBeCloseTo(225 * 1.45, 2);
      expect(item.normalizedProperties.normalizedPdps).toBeCloseTo(225 * (1.2 / 1.1) * 1.45, 2);
      expect(item.normalizedProperties.edps).toBeCloseTo((30 + 25) * 1.45, 2);
      expect(item.normalizedProperties.criticalStrikeChance).toBe(7.5);
    });
  });

  describe('5. Special PoE2 states & low-tier tierScore guardrail', () => {
    it('parses Sanctified (clamped out-of-range rolls + quality lock), Twice Corrupted, Unidentified, and Unrevealed Desecrated affixes', () => {
      const rawSanctified = `Item Class: Body Armours
Rarity: Rare
Sanctified Plate
Expert Steel Plate
--------
Quality: +10% (augmented)
Armour: 800 (augmented)
--------
Item Level: 82
--------
{ Prefix Modifier "Vigorous" (Tier: 1) — Life }
+115(85-99) to maximum Life
{ Desecrated Suffix Modifier }
Unrevealed Desecrated Suffix
--------
Sanctified
Twice Corrupted`;

      const item = parsePoE2Item(rawSanctified, statMatcher);
      expect(item.states).toMatchObject({
        sanctified: true,
        corrupted: true,
        doubleCorrupted: true,
        desecrated: true,
      });
      // Sanctified locks quality normalization
      expect(item.normalizedProperties.canNormalizeQuality).toBe(false);
      // Out-of-bounds roll 115/(85-99) is clamped cleanly to 1.0
      expect(item.mods[0]?.roll?.percentage).toBe(1);
      // Unrevealed Desecrated Suffix is tracked, counted in affixCounts, and NOT scored
      expect(item.mods[1]?.unrevealed).toBe(true);
      expect(item.mods[1]?.affixType).toBe('suffix');
      expect(item.affixCounts).toMatchObject({ prefixes: 1, suffixes: 1 });

      const ranking = rankItemMods(item);
      expect(ranking.rankedMods).toHaveLength(1);

      // Ctrl+C fallback for Unrevealed Desecrated Prefix + Unidentified
      const rawUnid = `Item Class: Rings
Rarity: Rare
Sapphire Ring
--------
Item Level: 80
--------
Unrevealed Desecrated Prefix
--------
Unidentified`;
      const unid = parsePoE2Item(rawUnid, statMatcher);
      expect(unid.states.unidentified).toBe(true);
      expect(unid.states.desecrated).toBe(true);
      expect(unid.mods[0]?.unrevealed).toBe(true);
      expect(unid.mods[0]?.affixType).toBe('prefix');
      expect(unid.unparsedLines).toEqual([]);
    });

    it('applies low-tier guardrail on endgame T6-T9 mods while scaling leveling iLvl 34 gloves (tests_objets_reels/1.txt)', () => {
      const makeGloves = (ilvl: number) => `Item Class: Gloves
Rarity: Rare
Grim Knuckle
Bolstered Mitts
--------
Armour: 75
--------
Requires: Level 27, 35 Str
--------
Item Level: ${ilvl}
--------
{ Prefix Modifier "Humming" (Tier: 9) — Damage, Elemental, Lightning, Attack }
Adds 1 to 6(4-6) Lightning damage to Attacks
{ Prefix Modifier "Cerulean" (Tier: 5) — Mana }
+55(55-64) to maximum Mana
{ Prefix Modifier "Honed" (Tier: 6) — Damage, Physical, Attack }
Adds 4(4-6) to 11(8-11) Physical Damage to Attacks
{ Suffix Modifier "of Conquest" (Tier: 5) — Life }
Gain 19(19-28) Life per enemy killed`;

      // Endgame iLvl 82: strict T6-T9 guardrail holds
      const endgameItem = parsePoE2Item(makeGloves(82), statMatcher);
      const endgameRanking = rankItemMods(endgameItem);
      const egT9 = endgameRanking.rankedMods.find((m) => m.mod.tier?.current === 9);
      const egT6 = endgameRanking.rankedMods.find((m) => m.mod.tier?.current === 6);
      expect(egT9).toBeDefined();
      expect(egT6).toBeDefined();
      expect(egT9!.score).toBeLessThan(2.0);
      expect(egT6!.score).toBeLessThan(3.0);
      expect(egT6!.score).toBeGreaterThan(egT9!.score);
      expect(egT9!.explanation.lowTierCapApplied).toBeDefined();

      // Leveling iLvl 34 (tests_objets_reels/1.txt): relative tier scale + non-empty filter selection
      const levelingItem = parsePoE2Item(makeGloves(34), statMatcher);
      const levelingRanking = rankItemMods(levelingItem);
      const lvT9 = levelingRanking.rankedMods.find((m) => m.mod.tier?.current === 9);
      const lvT6 = levelingRanking.rankedMods.find((m) => m.mod.tier?.current === 6);
      expect(lvT9).toBeDefined();
      expect(lvT6).toBeDefined();
      expect(lvT9!.score).toBeLessThan(3.0);
      expect(lvT9!.explanation.lowTierCapApplied).toBeDefined();
      expect(lvT6!.score).toBeGreaterThan(lvT9!.score);
      expect(levelingRanking.selectedFilters.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('6. Numeric formatting: thousands separators, decimals, Gems & Waystones', () => {
    it('parses thousands separators in Stack Size, Physical Damage, and stat captures', () => {
      const rawStack = `Item Class: Stackable Currency
Rarity: Currency
Exalted Orb
--------
Stack Size: 1,200/20`;
      const stackItem = parsePoE2Item(rawStack, statMatcher);
      expect(stackItem.stackSize).toEqual({ current: 1200, max: 20 });

      const rawBigWeapon = `Item Class: Two Hand Maces
Rarity: Rare
Titan Maul
Expert Cultist Greathammer
--------
Physical Damage: 850-1,240 (augmented)
Critical Hit Chance: 7.50%
Attacks per Second: 1.45 (augmented)
--------
Item Level: 82
--------
+1,200 to Accuracy Rating`;
      const bigWeapon = parsePoE2Item(rawBigWeapon, statMatcher);
      expect(bigWeapon.properties.physicalDamage).toEqual({ min: 850, max: 1240 });
      expect(bigWeapon.normalizedProperties.pdps).toBeCloseTo(((850 + 1240) / 2) * 1.45, 2);
      expect(bigWeapon.mods[0]?.statMatch?.values[0]?.value).toBe(1200);
    });

    it('parses Gem levels (20 (Max) and corrupted 21) and Waystone properties (Tier, Revives, Pack Size, Rarity)', () => {
      const rawGem = `Item Class: Skill Gems
Rarity: Gem
Lightning Arrow
--------
Level: 21 (Max)
Quality: +20% (augmented)
Cost: 34 Mana
Attack Speed: 100% of base
Attack Damage: 120%
--------
Requires: Level 90, 205 Dex
--------
Sockets: G G G G G
--------
Corrupted`;
      const gem = parsePoE2Item(rawGem, statMatcher);
      expect(gem.category).toBe('gem.activegem');
      expect(gem.properties.gemLevel).toBe(21);
      expect(gem.properties.quality).toBe(20);
      expect(gem.states.corrupted).toBe(true);
      expect(gem.unparsedLines).toEqual([]);

      const rawWaystone = `Item Class: Waystones
Rarity: Rare
Blighted Path
Waystone (Tier 15)
--------
Waystone Tier: 15
Revives Available: 2
Monster Pack Size: +24% (augmented)
Magic Monsters: +45% (augmented)
Rare Monsters: +30% (augmented)
Item Rarity: +85% (augmented)
Waystone Drop Chance: +180% (augmented)
--------
Item Level: 82`;
      const ws = parsePoE2Item(rawWaystone, statMatcher);
      expect(ws.category).toBe('map.waystone');
      expect(ws.properties).toMatchObject({
        waystoneTier: 15,
        revives: 2,
        packSize: 24,
        magicMonsters: 45,
        rareMonsters: 30,
        itemRarity: 85,
        waystoneDropChance: 180,
      });
      expect(ws.unparsedLines).toEqual([]);
    });
  });
});
