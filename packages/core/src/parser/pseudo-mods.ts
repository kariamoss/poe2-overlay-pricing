import type { ParsedItem, ParsedMod } from './item-parser.js';

export type EquipmentPropertyKey =
  | 'PDPS'
  | 'EDPS'
  | 'DPS'
  | 'Armour'
  | 'EvasionRating'
  | 'EnergyShield'
  | 'Ward'
  | 'Spirit'
  | 'AttacksPerSecond'
  | 'CriticalStrikeChance';

export interface PseudoModResult {
  /** Trade2 pseudo ID (`pseudo.pseudo_*`) */
  id: string;
  /** Human-readable label */
  label: string;
  /** Aggregated numeric value */
  value: number;
  /** Source Trade2 stat hashes (`<section>.stat_*`) that contributed to this pseudo-mod */
  sourceHashes: string[];
  /** Indices/IDs of ParsedMod entries that contributed */
  sourceModIds: string[];
  /** Whether this pseudo-mod translates into a `weight2` query group in Trade2 */
  weightedSum: boolean;
  /** Whether this pseudo-mod is internal-only (not shown directly in UI/search) */
  hidden: boolean;
  /** Optional target equipment property if this aggregates local gear stats */
  property?: EquipmentPropertyKey;
  /** Hashes allowed for Trade2 weight2 group serialization */
  weight2Hashes?: string[];
}

export interface PropertyModLink {
  property: EquipmentPropertyKey;
  sourceModIds: string[];
  sourceHashes: string[];
  sourceAffixGroupIds?: number[];
}

export interface PseudoModsEvaluation {
  pseudoMods: PseudoModResult[];
  /** Local gear mods mapped to equipment properties for score propagation */
  propertyLinks: Partial<Record<EquipmentPropertyKey, PropertyModLink>>;
  /** IDs of source mods that were merged into a visible pseudo-mod or local property */
  mergedSourceModIds: string[];
}

interface ModContribution {
  mod: ParsedMod;
  baseStatId: string;
  fullHash: string;
  /** Primary scalar value (or average for `Adds # to #` two-value mods) */
  scalarValue: number;
}

const VALID_PSEUDO_SECTIONS = new Set([
  'explicit',
  'implicit',
  'enchant',
  'rune',
  'desecrated',
  'crafted',
  'fractured',
]);

// Trade2 base stat IDs (verified against /api/trade2/data/stats)
const STAT = {
  // Attributes
  STR: 'stat_4080418644',
  DEX: 'stat_3261801346',
  INT: 'stat_328541901',
  STR_DEX: 'stat_538848803',
  STR_INT: 'stat_1535626285',
  DEX_INT: 'stat_2300185227',
  ALL_ATTR_1: 'stat_1379411836',
  ALL_ATTR_2: 'stat_2897413282',

  // Life & Mana
  MAX_LIFE: 'stat_3299347043',
  MAX_MANA: 'stat_1050105434',

  // Resistances
  FIRE_RES: 'stat_3372524247',
  COLD_RES: 'stat_4220027924',
  LIGHTNING_RES: 'stat_1671376347',
  ALL_ELE_RES: 'stat_2901986750',
  FIRE_COLD_RES: 'stat_2915988346',
  FIRE_LIGHTNING_RES: 'stat_3441501978',
  COLD_LIGHTNING_RES: 'stat_4277795662',
  FIRE_CHAOS_RES: 'stat_378817135',
  COLD_CHAOS_RES: 'stat_3393628375',
  LIGHTNING_CHAOS_RES: 'stat_3465022881',
  CHAOS_RES: 'stat_2923486259',

  // Movement & Rarity
  MOVEMENT_SPEED: 'stat_2250533757',
  ITEM_RARITY: 'stat_3917489142',

  // Attack flat damage (to Attacks)
  ATTACK_PHYS: 'stat_3032590688',
  ATTACK_FIRE: 'stat_1573130764',
  ATTACK_COLD: 'stat_4067062424',
  ATTACK_LIGHTNING: 'stat_1754445556',
  ATTACK_CHAOS: 'stat_674553446',

  // Allies in Presence flat attack damage
  ALLY_PHYS: 'stat_1574590649',
  ALLY_FIRE: 'stat_849987426',
  ALLY_COLD: 'stat_2347036682',
  ALLY_LIGHTNING: 'stat_2854751904',
  ALLY_CHAOS: 'stat_262946222',

  // Spell & Elemental % damage
  ELEM_DMG: 'stat_3141070085',
  FIRE_DMG: 'stat_3962278098',
  COLD_DMG: 'stat_3291658075',
  LIGHTNING_DMG: 'stat_2231156303',
  CHAOS_DMG: 'stat_736967255',
  SPELL_DMG: 'stat_2974417149',

  // Local equipment stats -> property ranking sync
  LOCAL_PHYS_FLAT: 'stat_1940865751',
  LOCAL_PHYS_PCT: 'stat_1509134228',
  LOCAL_FIRE_FLAT: 'stat_709508406',
  LOCAL_COLD_FLAT: 'stat_1037193709',
  LOCAL_LIGHTNING_FLAT: 'stat_3336890334',
  LOCAL_CHAOS_FLAT: 'stat_2223678961',
  LOCAL_IAS: 'stat_210067635',
  LOCAL_CRIT_FLAT: 'stat_518292764',
  CRIT_PCT_1: 'stat_587431675',
  CRIT_PCT_2: 'stat_2375316951',
  LOCAL_ARMOUR_FLAT: 'stat_3484657501',
  LOCAL_ARMOUR_PCT: 'stat_1062208444',
  LOCAL_EVASION_FLAT: 'stat_53045048',
  LOCAL_EVASION_PCT: 'stat_124859000',
  LOCAL_ES_FLAT: 'stat_4052037485',
  LOCAL_ES_PCT: 'stat_4015621042',
  HYBRID_ARMOUR_EVASION_PCT: 'stat_2451402625',
  HYBRID_ARMOUR_ES_PCT: 'stat_3321629045',
  HYBRID_EVASION_ES_PCT: 'stat_1999113824',
  HYBRID_AR_EV_ES_PCT: 'stat_3523867985',
  WARD_FLAT_1: 'stat_774059442',
  WARD_FLAT_2: 'stat_3336230913',
  WARD_PCT_1: 'stat_830161081',
  WARD_PCT_2: 'stat_4273473110',
  SPIRIT_FLAT_1: 'stat_3981240776',
  SPIRIT_FLAT_2: 'stat_2704225257',
  SPIRIT_PCT_1: 'stat_3984865854',
  SPIRIT_PCT_2: 'stat_1416406066',
} as const;

const PROPERTY_STAT_MAP: Record<EquipmentPropertyKey, readonly string[]> = {
  PDPS: [STAT.LOCAL_PHYS_FLAT, STAT.LOCAL_PHYS_PCT],
  EDPS: [STAT.LOCAL_FIRE_FLAT, STAT.LOCAL_COLD_FLAT, STAT.LOCAL_LIGHTNING_FLAT],
  DPS: [
    STAT.LOCAL_PHYS_FLAT,
    STAT.LOCAL_PHYS_PCT,
    STAT.LOCAL_FIRE_FLAT,
    STAT.LOCAL_COLD_FLAT,
    STAT.LOCAL_LIGHTNING_FLAT,
    STAT.LOCAL_CHAOS_FLAT,
    STAT.LOCAL_IAS,
  ],
  AttacksPerSecond: [STAT.LOCAL_IAS],
  CriticalStrikeChance: [STAT.LOCAL_CRIT_FLAT, STAT.CRIT_PCT_1, STAT.CRIT_PCT_2],
  Armour: [
    STAT.LOCAL_ARMOUR_FLAT,
    STAT.LOCAL_ARMOUR_PCT,
    STAT.HYBRID_ARMOUR_EVASION_PCT,
    STAT.HYBRID_ARMOUR_ES_PCT,
    STAT.HYBRID_AR_EV_ES_PCT,
  ],
  EvasionRating: [
    STAT.LOCAL_EVASION_FLAT,
    STAT.LOCAL_EVASION_PCT,
    STAT.HYBRID_ARMOUR_EVASION_PCT,
    STAT.HYBRID_EVASION_ES_PCT,
    STAT.HYBRID_AR_EV_ES_PCT,
  ],
  EnergyShield: [
    STAT.LOCAL_ES_FLAT,
    STAT.LOCAL_ES_PCT,
    STAT.HYBRID_ARMOUR_ES_PCT,
    STAT.HYBRID_EVASION_ES_PCT,
    STAT.HYBRID_AR_EV_ES_PCT,
  ],
  Ward: [STAT.WARD_FLAT_1, STAT.WARD_FLAT_2, STAT.WARD_PCT_1, STAT.WARD_PCT_2],
  Spirit: [STAT.SPIRIT_FLAT_1, STAT.SPIRIT_FLAT_2, STAT.SPIRIT_PCT_1, STAT.SPIRIT_PCT_2],
};

/**
 * Base Trade2 `stat_*` IDs composing each aggregated equipment property, used to deduplicate
 * local mods (including fractured) whenever the aggregated property is selected.
 */
export const PROPERTY_COMPOSING_BASE_STAT_IDS: Readonly<
  Record<EquipmentPropertyKey, ReadonlySet<string>>
> = {
  PDPS: new Set(PROPERTY_STAT_MAP.PDPS),
  EDPS: new Set(PROPERTY_STAT_MAP.EDPS),
  DPS: new Set(PROPERTY_STAT_MAP.DPS),
  AttacksPerSecond: new Set(PROPERTY_STAT_MAP.AttacksPerSecond),
  CriticalStrikeChance: new Set(PROPERTY_STAT_MAP.CriticalStrikeChance),
  Armour: new Set(PROPERTY_STAT_MAP.Armour),
  EvasionRating: new Set(PROPERTY_STAT_MAP.EvasionRating),
  EnergyShield: new Set(PROPERTY_STAT_MAP.EnergyShield),
  Ward: new Set(PROPERTY_STAT_MAP.Ward),
  Spirit: new Set(PROPERTY_STAT_MAP.Spirit),
};

// Weight2 hash groups matching Trade2 API & docs/parser-and-scoring-spec.md §2.3
const WEIGHT2_GROUPS = {
  rarity: ['explicit.stat_3917489142', 'implicit.stat_3917489142', 'enchant.stat_3917489142'],
  addsPhysAttacks: ['explicit.stat_3032590688', 'implicit.stat_3032590688'],
  addsElemAttacks: [
    'explicit.stat_1573130764',
    'implicit.stat_1573130764',
    'explicit.stat_4067062424',
    'explicit.stat_1754445556',
    'implicit.stat_1754445556',
  ],
  addsChaosAttacks: ['explicit.stat_674553446'],
  allyPhys: ['explicit.stat_1574590649'],
  allyElem: ['explicit.stat_849987426', 'explicit.stat_2347036682', 'explicit.stat_2854751904'],
  allyChaos: ['explicit.stat_262946222'],
  spellFire: [
    'explicit.stat_3141070085',
    'explicit.stat_3962278098',
    'explicit.stat_2974417149',
    'enchant.stat_2974417149',
  ],
  spellCold: [
    'explicit.stat_3141070085',
    'explicit.stat_3291658075',
    'explicit.stat_2974417149',
    'enchant.stat_2974417149',
  ],
  spellLightning: [
    'explicit.stat_3141070085',
    'explicit.stat_2231156303',
    'implicit.stat_2231156303',
    'explicit.stat_2974417149',
    'enchant.stat_2974417149',
  ],
  spellChaos: [
    'explicit.stat_736967255',
    'implicit.stat_736967255',
    'explicit.stat_2974417149',
    'enchant.stat_2974417149',
  ],
};

function computeScalarValue(mod: ParsedMod): number | null {
  const match = mod.statMatch;
  if (!match || match.values.length === 0) {
    return null;
  }
  if (match.values.length === 2) {
    return (match.values[0]!.value + match.values[1]!.value) / 2;
  }
  return match.values[0]!.value;
}

function collectContributions(item: ParsedItem): ModContribution[] {
  const out: ModContribution[] = [];
  for (const mod of item.mods) {
    if (!VALID_PSEUDO_SECTIONS.has(mod.section)) {
      continue;
    }
    if (!mod.statMatch || mod.statMatch.category === 'sanctum') {
      continue;
    }
    const scalar = computeScalarValue(mod);
    if (scalar === null) {
      continue;
    }
    out.push({
      mod,
      baseStatId: mod.statMatch.baseStatId,
      fullHash: mod.statMatch.statId,
      scalarValue: scalar,
    });
  }
  return out;
}

function sumMatching(
  contributions: ModContribution[],
  targetBaseIds: Set<string>,
): { sum: number; items: ModContribution[]; count: number } {
  let sum = 0;
  const items: ModContribution[] = [];
  for (const c of contributions) {
    if (targetBaseIds.has(c.baseStatId)) {
      sum += c.scalarValue;
      items.push(c);
    }
  }
  return { sum, items, count: items.length };
}

function uniqueModsMeta(items: ModContribution[]): {
  sourceHashes: string[];
  sourceModIds: string[];
} {
  const hashes = new Set<string>();
  const modIds = new Set<string>();
  for (const item of items) {
    hashes.add(item.fullHash);
    modIds.add(item.mod.id);
  }
  return {
    sourceHashes: Array.from(hashes),
    sourceModIds: Array.from(modIds),
  };
}

function sumUniqueModValues(items: ModContribution[]): number {
  const seen = new Set<string>();
  let total = 0;
  for (const item of items) {
    if (seen.has(item.mod.id)) {
      continue;
    }
    seen.add(item.mod.id);
    total += item.scalarValue;
  }
  return total;
}

/**
 * Compute PoE2 local pseudo-mods directly from Trade2 `*.stat_*` hashes and link local gear mods
 * to their corresponding aggregated equipment properties (`PDPS`, `Armour`, `Spirit`, etc.).
 */
export function evaluatePseudoMods(item: ParsedItem): PseudoModsEvaluation {
  const contributions = collectContributions(item);
  const pseudoMods: PseudoModResult[] = [];
  const mergedNonFracturedModIds = new Set<string>();

  const markMerged = (items: ModContribution[], isHiddenPseudo: boolean) => {
    if (isHiddenPseudo) {
      return;
    }
    for (const c of items) {
      if (c.mod.section !== 'fractured') {
        mergedNonFracturedModIds.add(c.mod.id);
      }
    }
  };

  // --- 1. Attributes ---
  const strSingle = sumMatching(contributions, new Set([STAT.STR]));
  const dexSingle = sumMatching(contributions, new Set([STAT.DEX]));
  const intSingle = sumMatching(contributions, new Set([STAT.INT]));
  const strDex = sumMatching(contributions, new Set([STAT.STR_DEX]));
  const strInt = sumMatching(contributions, new Set([STAT.STR_INT]));
  const dexInt = sumMatching(contributions, new Set([STAT.DEX_INT]));
  const allAttr = sumMatching(contributions, new Set([STAT.ALL_ATTR_1, STAT.ALL_ATTR_2]));

  const strItems = [...strSingle.items, ...strDex.items, ...strInt.items, ...allAttr.items];
  const dexItems = [...dexSingle.items, ...strDex.items, ...dexInt.items, ...allAttr.items];
  const intItems = [...intSingle.items, ...strInt.items, ...dexInt.items, ...allAttr.items];

  const totalStr = strSingle.sum + strDex.sum + strInt.sum + allAttr.sum;
  const totalDex = dexSingle.sum + strDex.sum + dexInt.sum + allAttr.sum;
  const totalInt = intSingle.sum + strInt.sum + dexInt.sum + allAttr.sum;

  if (totalStr !== 0 && (strSingle.count + strDex.count + strInt.count >= 1 || allAttr.count >= 2)) {
    const meta = uniqueModsMeta(strItems);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_strength',
      label: '+# total to Strength',
      value: totalStr,
      ...meta,
      weightedSum: false,
      hidden: true,
    });
  }

  if (totalDex !== 0 && (dexSingle.count + strDex.count + dexInt.count >= 1 || allAttr.count >= 2)) {
    const meta = uniqueModsMeta(dexItems);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_dexterity',
      label: '+# total to Dexterity',
      value: totalDex,
      ...meta,
      weightedSum: false,
      hidden: true,
    });
  }

  if (totalInt !== 0 && (intSingle.count + strInt.count + dexInt.count >= 1 || allAttr.count >= 2)) {
    const meta = uniqueModsMeta(intItems);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_intelligence',
      label: '+# total to Intelligence',
      value: totalInt,
      ...meta,
      weightedSum: false,
      hidden: true,
    });
  }

  const allAttrItems = [...strItems, ...dexItems, ...intItems];
  const totalAttributes = totalStr + totalDex + totalInt;
  if (totalAttributes > 0 && uniqueModsMeta(allAttrItems).sourceModIds.length > 0) {
    const meta = uniqueModsMeta(allAttrItems);
    const hasDistinctAttrMods =
      strSingle.count + dexSingle.count + intSingle.count + strDex.count + strInt.count + dexInt.count + allAttr.count >= 2 ||
      strDex.count + strInt.count + dexInt.count + allAttr.count >= 1;
    if (hasDistinctAttrMods) {
      pseudoMods.push({
        id: 'pseudo.pseudo_total_attributes',
        label: '+# total to Attributes',
        value: totalAttributes,
        ...meta,
        weightedSum: false,
        hidden: false,
      });
      markMerged(allAttrItems, false);
    }
  }

  // --- 2. Life & Mana (PoE2: +2 maximum Life per Strength, +2 maximum Mana per Intelligence) ---
  const flatLife = sumMatching(contributions, new Set([STAT.MAX_LIFE]));
  const totalLife = flatLife.sum + totalStr * 2;
  const lifeSources = [...flatLife.items, ...strItems];
  if (totalLife > 0 && (flatLife.count > 0 || strItems.length >= 2)) {
    const meta = uniqueModsMeta(lifeSources);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_life',
      label: '+# total maximum Life',
      value: totalLife,
      ...meta,
      weightedSum: false,
      hidden: false,
    });
    markMerged(lifeSources, false);
  }

  const flatMana = sumMatching(contributions, new Set([STAT.MAX_MANA]));
  const totalMana = flatMana.sum + totalInt * 2;
  const manaSources = [...flatMana.items, ...intItems];
  if (totalMana > 0 && (flatMana.count > 0 || intItems.length >= 2)) {
    const meta = uniqueModsMeta(manaSources);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_mana',
      label: '+# total maximum Mana',
      value: totalMana,
      ...meta,
      weightedSum: false,
      hidden: false,
    });
    markMerged(manaSources, false);
  }

  // --- 3. Resistances ---
  const fireSingle = sumMatching(contributions, new Set([STAT.FIRE_RES]));
  const coldSingle = sumMatching(contributions, new Set([STAT.COLD_RES]));
  const lightSingle = sumMatching(contributions, new Set([STAT.LIGHTNING_RES]));
  const allEleRes = sumMatching(contributions, new Set([STAT.ALL_ELE_RES]));
  const fireCold = sumMatching(contributions, new Set([STAT.FIRE_COLD_RES]));
  const fireLight = sumMatching(contributions, new Set([STAT.FIRE_LIGHTNING_RES]));
  const coldLight = sumMatching(contributions, new Set([STAT.COLD_LIGHTNING_RES]));
  const fireChaos = sumMatching(contributions, new Set([STAT.FIRE_CHAOS_RES]));
  const coldChaos = sumMatching(contributions, new Set([STAT.COLD_CHAOS_RES]));
  const lightChaos = sumMatching(contributions, new Set([STAT.LIGHTNING_CHAOS_RES]));
  const chaosSingle = sumMatching(contributions, new Set([STAT.CHAOS_RES]));

  const fireItems = [
    ...fireSingle.items,
    ...allEleRes.items,
    ...fireCold.items,
    ...fireLight.items,
    ...fireChaos.items,
  ];
  const coldItems = [
    ...coldSingle.items,
    ...allEleRes.items,
    ...fireCold.items,
    ...coldLight.items,
    ...coldChaos.items,
  ];
  const lightItems = [
    ...lightSingle.items,
    ...allEleRes.items,
    ...fireLight.items,
    ...coldLight.items,
    ...lightChaos.items,
  ];

  const totalFire = fireSingle.sum + allEleRes.sum + fireCold.sum + fireLight.sum + fireChaos.sum;
  const totalCold = coldSingle.sum + allEleRes.sum + fireCold.sum + coldLight.sum + coldChaos.sum;
  const totalLight =
    lightSingle.sum + allEleRes.sum + fireLight.sum + coldLight.sum + lightChaos.sum;

  if (
    totalFire !== 0 &&
    (fireSingle.count + fireCold.count + fireLight.count + fireChaos.count >= 1 ||
      allEleRes.count >= 2)
  ) {
    pseudoMods.push({
      id: 'pseudo.pseudo_total_fire_resistance',
      label: '+#% total to Fire Resistance',
      value: totalFire,
      ...uniqueModsMeta(fireItems),
      weightedSum: false,
      hidden: true,
    });
  }
  if (
    totalCold !== 0 &&
    (coldSingle.count + fireCold.count + coldLight.count + coldChaos.count >= 1 ||
      allEleRes.count >= 2)
  ) {
    pseudoMods.push({
      id: 'pseudo.pseudo_total_cold_resistance',
      label: '+#% total to Cold Resistance',
      value: totalCold,
      ...uniqueModsMeta(coldItems),
      weightedSum: false,
      hidden: true,
    });
  }
  if (
    totalLight !== 0 &&
    (lightSingle.count + fireLight.count + coldLight.count + lightChaos.count >= 1 ||
      allEleRes.count >= 2)
  ) {
    pseudoMods.push({
      id: 'pseudo.pseudo_total_lightning_resistance',
      label: '+#% total to Lightning Resistance',
      value: totalLight,
      ...uniqueModsMeta(lightItems),
      weightedSum: false,
      hidden: true,
    });
  }

  const eleResItems = [...fireItems, ...coldItems, ...lightItems];
  const totalEleRes = totalFire + totalCold + totalLight;
  if (totalEleRes > 0 && uniqueModsMeta(eleResItems).sourceModIds.length > 0) {
    const meta = uniqueModsMeta(eleResItems);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_elemental_resistance',
      label: '+#% total Elemental Resistance',
      value: totalEleRes,
      ...meta,
      weightedSum: false,
      hidden: false,
    });
    markMerged(eleResItems, false);
  }

  const chaosItems = [
    ...chaosSingle.items,
    ...fireChaos.items,
    ...coldChaos.items,
    ...lightChaos.items,
  ];
  const totalChaos = chaosSingle.sum + fireChaos.sum + coldChaos.sum + lightChaos.sum;
  if (totalChaos > 0 && chaosItems.length > 0) {
    const meta = uniqueModsMeta(chaosItems);
    pseudoMods.push({
      id: 'pseudo.pseudo_total_chaos_resistance',
      label: '+#% total to Chaos Resistance',
      value: totalChaos,
      ...meta,
      weightedSum: false,
      hidden: false,
    });
    markMerged(chaosItems, false);
  }

  // --- 4. Movement Speed & Item Rarity ---
  if (!item.isUnique) {
    const moveSpeed = sumMatching(contributions, new Set([STAT.MOVEMENT_SPEED]));
    if (moveSpeed.sum !== 0 && moveSpeed.count > 0) {
      const meta = uniqueModsMeta(moveSpeed.items);
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_movement_speed',
        label: '#% increased Movement Speed',
        value: moveSpeed.sum,
        ...meta,
        weightedSum: false,
        hidden: false,
      });
      markMerged(moveSpeed.items, false);
    }
  }

  const rarity = sumMatching(contributions, new Set([STAT.ITEM_RARITY]));
  if (rarity.sum !== 0 && rarity.count > 0) {
    const meta = uniqueModsMeta(rarity.items);
    pseudoMods.push({
      id: 'pseudo.pseudo_increased_item_found_rarity',
      label: '#% increased Rarity of Items found',
      value: rarity.sum,
      ...meta,
      weightedSum: true,
      hidden: false,
      weight2Hashes: WEIGHT2_GROUPS.rarity,
    });
    markMerged(rarity.items, false);
  }

  // --- 5. Non-unique Combat WeightedSum Pseudo-Mods ---
  if (!item.isUnique) {
    // 5a. Adds flat damage to Attacks
    const atkPhys = sumMatching(contributions, new Set([STAT.ATTACK_PHYS]));
    const atkElem = sumMatching(
      contributions,
      new Set([STAT.ATTACK_FIRE, STAT.ATTACK_COLD, STAT.ATTACK_LIGHTNING]),
    );
    const atkChaos = sumMatching(contributions, new Set([STAT.ATTACK_CHAOS]));

    if (atkPhys.count > 0) {
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_physical_damage_to_attacks',
        label: 'Adds # Physical Damage to Attacks',
        value: atkPhys.sum,
        ...uniqueModsMeta(atkPhys.items),
        weightedSum: true,
        hidden: false,
        weight2Hashes: WEIGHT2_GROUPS.addsPhysAttacks,
      });
      markMerged(atkPhys.items, false);
    }

    if (atkElem.count > 0) {
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_elemental_damage_to_attacks',
        label: 'Adds # Elemental Damage to Attacks',
        value: atkElem.sum,
        ...uniqueModsMeta(atkElem.items),
        weightedSum: true,
        hidden: false,
        weight2Hashes: WEIGHT2_GROUPS.addsElemAttacks,
      });
      markMerged(atkElem.items, false);
    }

    if (atkChaos.count > 0) {
      const allAtkItems = [...atkPhys.items, ...atkElem.items, ...atkChaos.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_damage_to_attacks',
        label: 'Adds # Damage to Attacks',
        value: atkPhys.sum + atkElem.sum + atkChaos.sum,
        ...uniqueModsMeta(allAtkItems),
        weightedSum: true,
        hidden: false,
        weight2Hashes: [
          ...WEIGHT2_GROUPS.addsPhysAttacks,
          ...WEIGHT2_GROUPS.addsElemAttacks,
          ...WEIGHT2_GROUPS.addsChaosAttacks,
        ],
      });
      markMerged(allAtkItems, false);
    }

    // 5b. Allies in Presence added attack damage
    const allyPhys = sumMatching(contributions, new Set([STAT.ALLY_PHYS]));
    const allyElem = sumMatching(
      contributions,
      new Set([STAT.ALLY_FIRE, STAT.ALLY_COLD, STAT.ALLY_LIGHTNING]),
    );
    const allyChaos = sumMatching(contributions, new Set([STAT.ALLY_CHAOS]));

    if (allyPhys.count > 0) {
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_physical_damage_to_allies_in_presence',
        label: 'Allies in Presence deal # added Attack Physical Damage',
        value: allyPhys.sum,
        ...uniqueModsMeta(allyPhys.items),
        weightedSum: true,
        hidden: false,
        weight2Hashes: WEIGHT2_GROUPS.allyPhys,
      });
      markMerged(allyPhys.items, false);
    }

    if (allyElem.count > 0) {
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_elemental_damage_to_allies_in_presence',
        label: 'Allies in Presence deal # added Attack Elemental Damage',
        value: allyElem.sum,
        ...uniqueModsMeta(allyElem.items),
        weightedSum: true,
        hidden: false,
        weight2Hashes: WEIGHT2_GROUPS.allyElem,
      });
      markMerged(allyElem.items, false);
    }

    if (allyChaos.count > 0) {
      const allAllyItems = [...allyPhys.items, ...allyElem.items, ...allyChaos.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_adds_damage_to_allies_in_presence',
        label: 'Allies in Presence deal # added Attack Damage',
        value: allyPhys.sum + allyElem.sum + allyChaos.sum,
        ...uniqueModsMeta(allAllyItems),
        weightedSum: true,
        hidden: false,
        weight2Hashes: [
          ...WEIGHT2_GROUPS.allyPhys,
          ...WEIGHT2_GROUPS.allyElem,
          ...WEIGHT2_GROUPS.allyChaos,
        ],
      });
      markMerged(allAllyItems, false);
    }

    // 5c. Spell % damage hierarchy (requires increased Spell Damage on item or caster slot)
    const elemPct = sumMatching(contributions, new Set([STAT.ELEM_DMG]));
    const firePct = sumMatching(contributions, new Set([STAT.FIRE_DMG]));
    const coldPct = sumMatching(contributions, new Set([STAT.COLD_DMG]));
    const lightPct = sumMatching(contributions, new Set([STAT.LIGHTNING_DMG]));
    const chaosPct = sumMatching(contributions, new Set([STAT.CHAOS_DMG]));
    const spellPct = sumMatching(contributions, new Set([STAT.SPELL_DMG]));

    const isCasterSlot =
      item.category === 'weapon.wand' ||
      item.category === 'weapon.staff' ||
      item.category === 'armour.focus';
    const allowSpellDamagePseudo = spellPct.count > 0 || isCasterSlot;

    const hasFireSpell = allowSpellDamagePseudo && firePct.count > 0;
    const hasColdSpell = allowSpellDamagePseudo && coldPct.count > 0;
    const hasLightSpell = allowSpellDamagePseudo && lightPct.count > 0;
    const hasChaosSpell = allowSpellDamagePseudo && chaosPct.count > 0;

    if (hasFireSpell) {
      const items = [...elemPct.items, ...firePct.items, ...spellPct.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_fire_spell_damage',
        label: '#% increased Fire Spell Damage',
        value: sumUniqueModValues(items),
        ...uniqueModsMeta(items),
        weightedSum: true,
        hidden: true,
        weight2Hashes: WEIGHT2_GROUPS.spellFire,
      });
    }

    if (hasColdSpell) {
      const items = [...elemPct.items, ...coldPct.items, ...spellPct.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_cold_spell_damage',
        label: '#% increased Cold Spell Damage',
        value: sumUniqueModValues(items),
        ...uniqueModsMeta(items),
        weightedSum: true,
        hidden: true,
        weight2Hashes: WEIGHT2_GROUPS.spellCold,
      });
    }

    if (hasLightSpell) {
      const items = [...elemPct.items, ...lightPct.items, ...spellPct.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_lightning_spell_damage',
        label: '#% increased Lightning Spell Damage',
        value: sumUniqueModValues(items),
        ...uniqueModsMeta(items),
        weightedSum: true,
        hidden: true,
        weight2Hashes: WEIGHT2_GROUPS.spellLightning,
      });
    }

    const elemSpellItems: ModContribution[] = [];
    if (hasFireSpell) elemSpellItems.push(...elemPct.items, ...firePct.items, ...spellPct.items);
    if (hasColdSpell) elemSpellItems.push(...elemPct.items, ...coldPct.items, ...spellPct.items);
    if (hasLightSpell) elemSpellItems.push(...elemPct.items, ...lightPct.items, ...spellPct.items);

    if (elemSpellItems.length > 0) {
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_elemental_spell_damage',
        label: '#% increased Elemental Spell Damage',
        value: sumUniqueModValues(elemSpellItems),
        ...uniqueModsMeta(elemSpellItems),
        weightedSum: true,
        hidden: false,
        weight2Hashes: Array.from(
          new Set([
            ...WEIGHT2_GROUPS.spellFire,
            ...WEIGHT2_GROUPS.spellCold,
            ...WEIGHT2_GROUPS.spellLightning,
          ]),
        ),
      });
      markMerged(elemSpellItems, false);
    }

    if (hasChaosSpell) {
      const chaosSpellItems = [...chaosPct.items, ...spellPct.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_chaos_spell_damage',
        label: '#% increased Chaos Spell Damage',
        value: sumUniqueModValues(chaosSpellItems),
        ...uniqueModsMeta(chaosSpellItems),
        weightedSum: true,
        hidden: false,
        weight2Hashes: WEIGHT2_GROUPS.spellChaos,
      });
      markMerged(chaosSpellItems, false);
    }

    if (elemSpellItems.length > 0 && hasChaosSpell) {
      const allSpellItems = [...elemSpellItems, ...chaosPct.items, ...spellPct.items];
      pseudoMods.push({
        id: 'pseudo.pseudo_increased_spell_damage',
        label: '#% increased Spell Damage',
        value: sumUniqueModValues(allSpellItems),
        ...uniqueModsMeta(allSpellItems),
        weightedSum: true,
        hidden: true,
        weight2Hashes: Array.from(
          new Set([
            ...WEIGHT2_GROUPS.spellFire,
            ...WEIGHT2_GROUPS.spellCold,
            ...WEIGHT2_GROUPS.spellLightning,
            ...WEIGHT2_GROUPS.spellChaos,
          ]),
        ),
      });
    }
  }

  // --- 6. Local Equipment Property Links (for ModRanking property score propagation) ---
  const propertyLinks: Partial<Record<EquipmentPropertyKey, PropertyModLink>> = {};
  const propertyLinkedAffixGroups = new Set<number>();
  const isWeapon = item.category.startsWith('weapon.');
  const isArmour = item.category.startsWith('armour.') && item.category !== 'armour.quiver';
  const hasLocalSpirit =
    item.category === 'weapon.sceptre' ||
    (isArmour && item.normalizedProperties.spirit !== undefined);

  const linkProperty = (
    property: EquipmentPropertyKey,
    targetStatIds: readonly string[],
    hideMergedSource = true,
  ) => {
    const matched = sumMatching(contributions, new Set(targetStatIds));
    if (matched.count === 0) {
      return;
    }
    const meta = uniqueModsMeta(matched.items);
    const groupIds = Array.from(new Set(matched.items.map((c) => c.mod.affixGroupId)));
    const existing = propertyLinks[property];
    if (existing) {
      existing.sourceModIds = Array.from(new Set([...existing.sourceModIds, ...meta.sourceModIds]));
      existing.sourceHashes = Array.from(new Set([...existing.sourceHashes, ...meta.sourceHashes]));
      existing.sourceAffixGroupIds = Array.from(
        new Set([...(existing.sourceAffixGroupIds ?? []), ...groupIds]),
      );
    } else {
      propertyLinks[property] = {
        property,
        ...meta,
        sourceAffixGroupIds: groupIds,
      };
    }

    if (hideMergedSource && !item.isUnique) {
      markMerged(matched.items, false);
      for (const c of matched.items) {
        if (c.mod.section !== 'fractured') {
          propertyLinkedAffixGroups.add(c.mod.affixGroupId);
        }
      }
    }
  };

  if (isWeapon) {
    linkProperty('PDPS', PROPERTY_STAT_MAP.PDPS);
    linkProperty('EDPS', PROPERTY_STAT_MAP.EDPS);
    linkProperty('DPS', PROPERTY_STAT_MAP.DPS);
    linkProperty('AttacksPerSecond', PROPERTY_STAT_MAP.AttacksPerSecond);
    linkProperty('CriticalStrikeChance', PROPERTY_STAT_MAP.CriticalStrikeChance);
  }

  if (isArmour) {
    linkProperty('Armour', PROPERTY_STAT_MAP.Armour);
    linkProperty('EvasionRating', PROPERTY_STAT_MAP.EvasionRating);
    linkProperty('EnergyShield', PROPERTY_STAT_MAP.EnergyShield);
    linkProperty('Ward', PROPERTY_STAT_MAP.Ward);
  }

  if (hasLocalSpirit) {
    linkProperty('Spirit', PROPERTY_STAT_MAP.Spirit);
  }

  // Hide companion stat lines of non-fractured hybrid affixes (e.g. +Accuracy on hybrid %Phys,
  // +Stun Threshold on hybrid %ES) when the primary line was already merged into a local property.
  if (propertyLinkedAffixGroups.size > 0 && !item.isUnique) {
    for (const mod of item.mods) {
      if (mod.section !== 'fractured' && propertyLinkedAffixGroups.has(mod.affixGroupId)) {
        mergedNonFracturedModIds.add(mod.id);
      }
    }
  }

  return {
    pseudoMods,
    propertyLinks,
    mergedSourceModIds: Array.from(mergedNonFracturedModIds),
  };
}
