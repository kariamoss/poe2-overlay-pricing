import type { AffixType, ModTierInfo, ParsedItem, ParsedMod } from '../parser/item-parser.js';
import {
  StatMatcher,
  extractBaseStatId,
  type StatMatch,
  type StatSectionCategory,
} from '../parser/stat-matcher.js';
import type { TradeListing, TradeListingExtendedMod } from '../trade/trade-client.js';
import { DEFAULT_META_WEIGHTS, type MetaWeights } from './default-meta-weights.js';
import { classifyStatTagFamilies } from './meta-calibrator.js';
import { scoreMod } from './mod-ranking.js';

export type ModComparisonStatus = 'upgrade' | 'downgrade' | 'equal' | 'extra';

export type ComparedModBadgeVariant =
  | 'prefix'
  | 'suffix'
  | 'implicit'
  | 'enchant'
  | 'fractured'
  | 'desecrated'
  | 'crafted'
  | 'rune'
  | 'tier';

export interface ComparedModBadge {
  text: string;
  variant: ComparedModBadgeVariant;
}

export interface ComparedListingMod {
  id: string;
  rawText: string;
  section: StatSectionCategory;
  affixType?: AffixType;
  tierLabel?: string;
  badge: ComparedModBadge | null;
  statId?: string;
  baseStatId?: string;
  listingValue: number | null;
  referenceValue: number | null;
  delta: number | null;
  status: ModComparisonStatus;
  formattedDelta: string | null;
  metaScore: number;
  highValue: boolean;
  matchedReferenceModId?: string;
}

export interface MissingKeyModSummary {
  id: string;
  rawText: string;
  shortLabel: string;
  section: StatSectionCategory;
  badge: ComparedModBadge | null;
  metaScore: number;
}

export interface ListingModComparisonResult {
  matchedMods: ComparedListingMod[];
  extraMods: ComparedListingMod[];
  missingKeyMods: MissingKeyModSummary[];
}

const REFERENCE_SECTION_ORDER: Record<StatSectionCategory, number> = {
  enchant: 0,
  implicit: 1,
  fractured: 2,
  explicit: 3,
  desecrated: 4,
  crafted: 5,
  rune: 6,
  sanctum: 7,
  skill: 8,
  pseudo: 9,
};

const EXTRA_GROUP_ORDER: Record<StatSectionCategory, number> = {
  implicit: 0,
  fractured: 1,
  explicit: 1,
  desecrated: 1,
  crafted: 1,
  sanctum: 1,
  rune: 2,
  enchant: 3,
  skill: 4,
  pseudo: 5,
};

type CompatBucket = 'implicit' | 'enchant' | 'rune' | 'affix' | 'skill';

function getCompatBucket(section: StatSectionCategory): CompatBucket {
  switch (section) {
    case 'implicit':
      return 'implicit';
    case 'enchant':
      return 'enchant';
    case 'rune':
      return 'rune';
    case 'skill':
      return 'skill';
    default:
      return 'affix';
  }
}

const EQUAL_DELTA_EPSILON = 0.05;
const MISSING_KEY_MOD_THRESHOLD = 2.5;
const MAJOR_EXTRA_MOD_THRESHOLD = 4.0;
const MAJOR_EXTRA_STAT_IDS = new Set([
  'stat_9187492', // # to Level of all Melee Skills
  'stat_1202301673', // # to Level of all Projectile Skills
  'stat_239953100', // # to Level of all Trap Skills
  'stat_3981240776', // # to Spirit
  'stat_2704225257', // # to Spirit (local/sceptre)
  'stat_2250533757', // #% increased Movement Speed
]);

function isMajorExtraMod(
  rawText: string,
  statMatch: StatMatch | null,
  metaScore: number,
): boolean {
  if (metaScore >= MAJOR_EXTRA_MOD_THRESHOLD) {
    return true;
  }
  if (statMatch && MAJOR_EXTRA_STAT_IDS.has(statMatch.baseStatId)) {
    return metaScore >= 3.0;
  }
  return (
    metaScore >= 3.2 &&
    /\bto level of\b.*\bskills\b|\bto spirit\b|\bincreased movement speed\b/i.test(rawText)
  );
}

/**
 * Formats a mod into a concise 2–3 word human label without roll/tier ranges `(min-max)`
 * for single-line display in `missingKeyMods`.
 */
export function formatShortMissingModLabel(
  rawText: string,
  statMatch?: StatMatch | null,
): string {
  const cleaned = rawText
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const tpl = (statMatch?.templateText ?? '').replace(/\([^)]*\)/g, '').trim();
  const source = tpl || cleaned;

  const skillMatch = /level of all ([a-z]+) skills/i.exec(source) ?? /level of ([a-z]+) skills/i.exec(source);
  if (skillMatch) {
    const kind = skillMatch[1]!.charAt(0).toUpperCase() + skillMatch[1]!.slice(1).toLowerCase();
    return `+Level ${kind} Skills`;
  }
  if (/\blevel of .*skills\b/i.test(source)) {
    return '+Level of Skills';
  }
  const addsElem = /adds .* to .* (physical|fire|cold|lightning|chaos) damage/i.exec(source);
  if (addsElem) {
    const dmgType = addsElem[1]!.charAt(0).toUpperCase() + addsElem[1]!.slice(1).toLowerCase();
    return `${dmgType} Damage`;
  }
  if (/\bincreased physical damage\b/i.test(source)) return 'Physical Damage';
  if (/\bincreased elemental damage with attack\b/i.test(source)) return 'Elemental Attack';
  const incElem = /\bincreased (spell|elemental|fire|cold|lightning|chaos) damage\b/i.exec(source);
  if (incElem) {
    const kind = incElem[1]!.charAt(0).toUpperCase() + incElem[1]!.slice(1).toLowerCase();
    return `${kind} Damage`;
  }
  if (/\bincreased attack speed\b/i.test(source)) return 'Attack Speed';
  if (/\bincreased cast speed\b/i.test(source)) return 'Cast Speed';
  if (/\bcritical (?:hit|strike) chance\b/i.test(source)) return 'Crit Chance';
  if (/\bcritical (?:damage bonus|strike multiplier)\b/i.test(source)) return 'Crit Damage';
  if (/\bto maximum life\b/i.test(source)) return 'Maximum Life';
  if (/\b(?:maximum )?energy shield\b/i.test(source)) return 'Energy Shield';
  if (/\bto maximum mana\b/i.test(source)) return 'Maximum Mana';
  if (/\bspirit\b/i.test(source)) return 'Spirit';
  if (/\bincreased movement speed\b/i.test(source)) return 'Movement Speed';
  if (/\ball elemental resistances\b/i.test(source)) return 'All Ele Res';
  const singleRes = /\b(fire|cold|lightning|chaos) resistance\b/i.exec(source);
  if (singleRes) {
    const resType = singleRes[1]!.charAt(0).toUpperCase() + singleRes[1]!.slice(1).toLowerCase();
    return `${resType} Resistance`;
  }
  if (/\brarity of items found\b/i.test(source)) return 'Item Rarity';
  const attr = /\bto (strength|dexterity|intelligence|all attributes)\b/i.exec(source);
  if (attr) {
    const name = attr[1]!.toLowerCase() === 'all attributes'
      ? 'All Attributes'
      : attr[1]!.charAt(0).toUpperCase() + attr[1]!.slice(1).toLowerCase();
    return name;
  }
  if (/\baccuracy rating\b/i.test(source)) return 'Accuracy';
  if (/\barmour\b/i.test(source)) return 'Armour';
  if (/\bevasion rating\b/i.test(source)) return 'Evasion';

  const words = cleaned
    .replace(/[#%+-]/g, ' ')
    .replace(/\b\d+(?:\.\d+)?\b/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 0 &&
        !/^(?:to|of|the|a|an|with|for|in|on|as|and|all|increased|more|less|reduced|adds|gain|extra|items|found)$/i.test(
          w,
        ),
    );
  return words.slice(0, 3).join(' ') || cleaned;
}

const COST_OR_PENALTY_TEMPLATE_REGEX =
  /\b(?:attribute requirements|mana cost|life cost|cost of skills|flask charges used|charm charges used|spirit reservation|mana reservation|damage taken|duration on you|effect of .* on you)\b/i;

function isCostOrPenaltyStat(templateText: string): boolean {
  return COST_OR_PENALTY_TEMPLATE_REGEX.test(templateText);
}

function shouldInvertBenefitPolarity(
  listMatch: StatMatch | null,
  refMatch: StatMatch | null,
  rawText: string,
): boolean {
  const tpl = listMatch?.templateText ?? refMatch?.templateText ?? rawText;
  if (!isCostOrPenaltyStat(tpl)) {
    return false;
  }
  // Native `#% reduced <cost>` has higher positive values for MORE reduction -> delta > 0 is better.
  // Templates worded `#% increased <cost>` (including when `reduced` is sign-inverted to negative)
  // mean lower numeric value = less cost = upgrade.
  return /\bincreased\b|\bmore\b/i.test(tpl);
}

export function extractComparableModValue(
  rawText: string,
  statMatch: StatMatch | null,
): number | null {
  if (statMatch && statMatch.values.length > 0) {
    const first = statMatch.values[0]!.value;
    if (
      statMatch.values.length >= 2 &&
      (/#\s+to\s+#/i.test(statMatch.templateText) ||
        /\d+(?:\.\d+)?\s+to\s+\d+/i.test(rawText))
    ) {
      const second = statMatch.values[1]!.value;
      return (first + second) / 2;
    }
    return first;
  }

  const cleaned = rawText.replace(/,/g, '');
  const rangeMatch = /([+-]?\d+(?:\.\d+)?)\s+to\s+([+-]?\d+(?:\.\d+)?)/i.exec(cleaned);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return (low + high) / 2;
    }
  }

  const scalarMatch = /([+-]?\d+(?:\.\d+)?)/.exec(cleaned);
  if (scalarMatch) {
    const val = Number(scalarMatch[1]);
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

function isPercentageMod(rawText: string, statMatch: StatMatch | null): boolean {
  return rawText.includes('%') || Boolean(statMatch?.templateText.includes('%'));
}

function roundDelta(rawDelta: number): number {
  return Math.round((rawDelta + Number.EPSILON) * 10) / 10;
}

function formatDeltaValue(roundedDelta: number, isPercent: boolean): string {
  const numStr = Number.isInteger(roundedDelta)
    ? String(roundedDelta)
    : roundedDelta.toFixed(1);
  const signed = roundedDelta > 0 ? `+${numStr}` : numStr;
  return isPercent ? `${signed}%` : signed;
}

function collectStatKeySet(match: StatMatch | null): Set<string> {
  const keys = new Set<string>();
  if (!match) {
    return keys;
  }
  keys.add(match.baseStatId);
  keys.add(extractBaseStatId(match.statId));
  for (const alt of match.alternativeStatIds) {
    keys.add(extractBaseStatId(alt));
  }
  return keys;
}

function hasStatIntersection(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) {
    return false;
  }
  for (const k of a) {
    if (b.has(k)) {
      return true;
    }
  }
  return false;
}

function parseExtendedTier(rawTier: string | undefined): {
  affixType?: AffixType;
  tier?: ModTierInfo;
  tierText?: string;
} {
  if (!rawTier) {
    return {};
  }
  const trimmed = rawTier.trim();
  const psMatch = /^([PS])(\d+)$/i.exec(trimmed);
  if (psMatch) {
    const side = psMatch[1]!.toUpperCase();
    const num = Number.parseInt(psMatch[2]!, 10);
    return {
      affixType: side === 'P' ? 'prefix' : 'suffix',
      tier: { current: num, max: 1 },
      tierText: `${side}${num}`,
    };
  }
  const numMatch = /^[RT](\d+)$/i.exec(trimmed);
  if (numMatch) {
    const num = Number.parseInt(numMatch[1]!, 10);
    return {
      tier: { current: num, max: 1 },
      tierText: `T${num}`,
    };
  }
  return {};
}

function buildSectionBadge(
  section: StatSectionCategory,
  affixType: AffixType | undefined,
  tier: ModTierInfo | undefined,
): ComparedModBadge | null {
  if (section === 'fractured') {
    if (affixType === 'prefix' && tier) {
      return { text: `Frac P${tier.current}`, variant: 'fractured' };
    }
    if (affixType === 'suffix' && tier) {
      return { text: `Frac S${tier.current}`, variant: 'fractured' };
    }
    if (tier) {
      return { text: `Frac T${tier.current}`, variant: 'fractured' };
    }
    return { text: 'Frac', variant: 'fractured' };
  }
  if (section === 'implicit') {
    return { text: 'Imp', variant: 'implicit' };
  }
  if (section === 'enchant') {
    return { text: 'Ench', variant: 'enchant' };
  }
  if (section === 'rune') {
    return { text: 'Rune', variant: 'rune' };
  }
  if (section === 'crafted') {
    if (affixType === 'prefix' && tier) {
      return { text: `P${tier.current}`, variant: 'prefix' };
    }
    if (affixType === 'suffix' && tier) {
      return { text: `S${tier.current}`, variant: 'suffix' };
    }
    return { text: 'Craft', variant: 'crafted' };
  }
  if (section === 'desecrated') {
    if (affixType === 'prefix' && tier) {
      return { text: `Des P${tier.current}`, variant: 'desecrated' };
    }
    if (affixType === 'suffix' && tier) {
      return { text: `Des S${tier.current}`, variant: 'desecrated' };
    }
    if (tier) {
      return { text: `Des T${tier.current}`, variant: 'desecrated' };
    }
    return { text: 'Des', variant: 'desecrated' };
  }
  if (affixType === 'prefix' && tier) {
    return { text: `P${tier.current}`, variant: 'prefix' };
  }
  if (affixType === 'suffix' && tier) {
    return { text: `S${tier.current}`, variant: 'suffix' };
  }
  if (tier) {
    return { text: `T${tier.current}`, variant: 'tier' };
  }
  // Standard explicit without extended.mods tier: omit bulky grey "Mod" badge
  return null;
}

function getExtendedEntriesForSection(
  extendedMods: Record<string, TradeListingExtendedMod[]> | undefined,
  section: StatSectionCategory,
): TradeListingExtendedMod[] {
  if (!extendedMods) {
    return [];
  }
  if (Array.isArray(extendedMods[section]) && extendedMods[section]!.length > 0) {
    return extendedMods[section]!;
  }
  if (section === 'rune' && Array.isArray(extendedMods['augment'])) {
    return extendedMods['augment']!;
  }
  return [];
}

function matchExtendedEntry(
  entries: TradeListingExtendedMod[],
  usedIndices: Set<number>,
  statKeys: Set<string>,
  lineIdx: number,
  totalLinesInSection: number,
): TradeListingExtendedMod | undefined {
  if (entries.length === 0) {
    return undefined;
  }

  if (statKeys.size > 0) {
    for (let i = 0; i < entries.length; i++) {
      if (usedIndices.has(i)) continue;
      const entry = entries[i]!;
      const hashes = entry.hashes ?? [];
      if (hashes.some((h) => statKeys.has(h) || statKeys.has(extractBaseStatId(h)))) {
        usedIndices.add(i);
        return entry;
      }
    }
  }

  if (entries.length === totalLinesInSection && !usedIndices.has(lineIdx) && entries[lineIdx]) {
    usedIndices.add(lineIdx);
    return entries[lineIdx];
  }

  return undefined;
}

function scoreCandidateLine(
  id: string,
  section: StatSectionCategory,
  rawText: string,
  statMatch: StatMatch | null,
  affixType: AffixType | undefined,
  tier: ModTierInfo | undefined,
  referenceItem: ParsedItem,
  metaWeights: MetaWeights,
): number {
  if (!statMatch) {
    return 0;
  }
  const categoryTagWeights = metaWeights.slotTagWeights[referenceItem.category] ?? {};
  const tags = classifyStatTagFamilies(statMatch.baseStatId, statMatch.templateText);
  const parsed: ParsedMod = {
    id,
    affixGroupId: 0,
    section,
    tags,
    rawText,
    statMatch,
    unmet: false,
    ...(affixType ? { affixType } : {}),
    ...(tier ? { tier } : {}),
  };
  return scoreMod(
    parsed,
    categoryTagWeights,
    metaWeights.statOverrides,
    referenceItem.itemLevel,
    referenceItem.category,
  ).score;
}

function collectListingModSections(listing: TradeListing): Array<{
  section: StatSectionCategory;
  lines: string[];
}> {
  const details = listing.itemDetails;
  const summary = listing.item;
  const implicitLines =
    details && details.implicitMods.length > 0
      ? details.implicitMods
      : (summary?.implicitMods ?? []);
  const explicitLines =
    details && details.explicitMods.length > 0
      ? details.explicitMods
      : (summary?.explicitMods ?? []);

  return [
    { section: 'enchant', lines: details?.enchantMods ?? [] },
    { section: 'implicit', lines: implicitLines },
    { section: 'fractured', lines: details?.fracturedMods ?? [] },
    { section: 'explicit', lines: explicitLines },
    { section: 'desecrated', lines: details?.desecratedMods ?? [] },
    { section: 'crafted', lines: details?.craftedMods ?? [] },
    { section: 'rune', lines: details?.runeMods ?? [] },
  ];
}

/**
 * Pure line-by-line mod comparison between the evaluated `referenceItem` and a Trade2 `listing`.
 * Matches mods by canonical `statId`/`baseStatId` within compatible section pools (`implicit`,
 * `enchant`, `rune`, and shared `explicit`/`fractured`/`desecrated`/`crafted`), computes numeric
 * deltas (including `Adds X to Y` range midpoints), and classifies extra high-value competitor mods.
 */
export function compareListingMods(
  referenceItem: ParsedItem,
  listing: TradeListing,
  statMatcher: StatMatcher,
  metaWeights: MetaWeights = DEFAULT_META_WEIGHTS,
): ListingModComparisonResult {
  const orderedRefMods = referenceItem.mods
    .filter((m) => !m.hidden)
    .map((mod, idx) => ({
      mod,
      orderKey:
        (REFERENCE_SECTION_ORDER[mod.section] ?? 9) * 1000 + idx,
      statKeys: collectStatKeySet(mod.statMatch),
      compatBucket: getCompatBucket(mod.section),
    }))
    .sort((a, b) => a.orderKey - b.orderKey);

  const refOrderMap = new Map<string, number>();
  orderedRefMods.forEach((entry, displayIndex) => {
    refOrderMap.set(entry.mod.id, displayIndex);
  });

  const consumedRefIds = new Set<string>();
  const matchedMods: ComparedListingMod[] = [];
  const extraModsWithOrder: Array<{ mod: ComparedListingMod; seq: number }> = [];
  let seqCounter = 0;

  const extendedModsMap = listing.itemDetails?.extendedMods;
  const sections = collectListingModSections(listing);

  for (const { section, lines } of sections) {
    if (lines.length === 0) {
      continue;
    }

    const matchedLines = statMatcher.matchSectionLines(lines, {
      sectionCategory: section,
      itemCategory: referenceItem.category,
    });
    const extEntries = getExtendedEntriesForSection(extendedModsMap, section);
    const usedExtIndices = new Set<number>();

    for (let idx = 0; idx < matchedLines.length; idx++) {
      const item = matchedLines[idx]!;
      const rawText = item.rawLines.join(' ');
      const listMatch = item.match;
      const listStatKeys = collectStatKeySet(listMatch);
      const listCompatBucket = getCompatBucket(section);

      const extEntry = matchExtendedEntry(
        extEntries,
        usedExtIndices,
        listStatKeys,
        item.lineStart,
        lines.length,
      );
      const parsedExt = parseExtendedTier(extEntry?.tier);

      // Find best matching unconsumed reference mod in a compatible bucket (exact section first)
      let matchedRefEntry: (typeof orderedRefMods)[number] | undefined;
      if (listStatKeys.size > 0) {
        matchedRefEntry =
          orderedRefMods.find(
            (ref) =>
              !consumedRefIds.has(ref.mod.id) &&
              ref.compatBucket === listCompatBucket &&
              ref.mod.section === section &&
              hasStatIntersection(ref.statKeys, listStatKeys),
          ) ??
          orderedRefMods.find(
            (ref) =>
              !consumedRefIds.has(ref.mod.id) &&
              ref.compatBucket === listCompatBucket &&
              hasStatIntersection(ref.statKeys, listStatKeys),
          );
      }

      const modId = `cmp:${listing.id}:${section}:${seqCounter}`;
      const effectiveAffixType = parsedExt.affixType;
      const effectiveTier = parsedExt.tier;
      const badge = buildSectionBadge(section, effectiveAffixType, effectiveTier);
      const metaScore = scoreCandidateLine(
        modId,
        section,
        rawText,
        listMatch,
        effectiveAffixType,
        effectiveTier,
        referenceItem,
        metaWeights,
      );

      const listingValue = extractComparableModValue(rawText, listMatch);

      if (matchedRefEntry) {
        consumedRefIds.add(matchedRefEntry.mod.id);
        const refMod = matchedRefEntry.mod;
        const referenceValue = extractComparableModValue(refMod.rawText, refMod.statMatch);

        let delta: number | null = null;
        let status: ModComparisonStatus = 'equal';
        let formattedDelta: string | null = '=';

        if (listingValue !== null && referenceValue !== null) {
          const rawDelta = listingValue - referenceValue;
          if (Math.abs(rawDelta) < EQUAL_DELTA_EPSILON) {
            delta = 0;
            status = 'equal';
            formattedDelta = '=';
          } else {
            delta = roundDelta(rawDelta);
            const invert = shouldInvertBenefitPolarity(listMatch, refMod.statMatch, rawText);
            const benefitDelta = invert ? -rawDelta : rawDelta;
            status = benefitDelta > 0 ? 'upgrade' : 'downgrade';
            const percent =
              isPercentageMod(rawText, listMatch) ||
              isPercentageMod(refMod.rawText, refMod.statMatch);
            formattedDelta = formatDeltaValue(delta, percent);
          }
        }

        const compared: ComparedListingMod = {
          id: modId,
          rawText,
          section,
          badge,
          listingValue,
          referenceValue,
          delta,
          status,
          formattedDelta,
          metaScore,
          highValue: false,
          matchedReferenceModId: refMod.id,
          ...(effectiveAffixType ? { affixType: effectiveAffixType } : {}),
          ...(parsedExt.tierText ? { tierLabel: parsedExt.tierText } : {}),
          ...(listMatch?.statId ? { statId: listMatch.statId } : {}),
          ...(listMatch?.baseStatId ? { baseStatId: listMatch.baseStatId } : {}),
        };
        matchedMods.push(compared);
      } else {
        const extra: ComparedListingMod = {
          id: modId,
          rawText,
          section,
          badge,
          listingValue,
          referenceValue: null,
          delta: null,
          status: 'extra',
          formattedDelta: null,
          metaScore,
          highValue: isMajorExtraMod(rawText, listMatch, metaScore),
          ...(effectiveAffixType ? { affixType: effectiveAffixType } : {}),
          ...(parsedExt.tierText ? { tierLabel: parsedExt.tierText } : {}),
          ...(listMatch?.statId ? { statId: listMatch.statId } : {}),
          ...(listMatch?.baseStatId ? { baseStatId: listMatch.baseStatId } : {}),
        };
        extraModsWithOrder.push({ mod: extra, seq: seqCounter });
      }

      seqCounter += 1;
    }
  }

  matchedMods.sort((a, b) => {
    const orderA = a.matchedReferenceModId
      ? (refOrderMap.get(a.matchedReferenceModId) ?? Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;
    const orderB = b.matchedReferenceModId
      ? (refOrderMap.get(b.matchedReferenceModId) ?? Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;
    return orderA - orderB;
  });

  extraModsWithOrder.sort((a, b) => {
    const groupA = EXTRA_GROUP_ORDER[a.mod.section] ?? 9;
    const groupB = EXTRA_GROUP_ORDER[b.mod.section] ?? 9;
    if (groupA !== groupB) {
      return groupA - groupB;
    }
    if (groupA === 1 && Math.abs(b.mod.metaScore - a.mod.metaScore) > 0.001) {
      return b.mod.metaScore - a.mod.metaScore;
    }
    return a.seq - b.seq;
  });

  const extraMods = extraModsWithOrder.map((entry) => entry.mod);

  // Up to 3 high-value mods present on referenceItem that are missing on the competitor listing
  const categoryTagWeights = metaWeights.slotTagWeights[referenceItem.category] ?? {};
  const missingKeyMods: MissingKeyModSummary[] = orderedRefMods
    .filter(
      (entry) =>
        !consumedRefIds.has(entry.mod.id) &&
        !entry.mod.unrevealed &&
        entry.mod.section !== 'enchant' &&
        entry.mod.section !== 'rune',
    )
    .map((entry) => {
      const refMod = entry.mod;
      const metaScore = scoreMod(
        refMod,
        categoryTagWeights,
        metaWeights.statOverrides,
        referenceItem.itemLevel,
        referenceItem.category,
      ).score;
      return {
        id: refMod.id,
        rawText: refMod.rawText,
        shortLabel: formatShortMissingModLabel(refMod.rawText, refMod.statMatch),
        section: refMod.section,
        badge: buildSectionBadge(refMod.section, refMod.affixType, refMod.tier),
        metaScore,
      };
    })
    .filter((m) => m.metaScore >= MISSING_KEY_MOD_THRESHOLD)
    .sort((a, b) => b.metaScore - a.metaScore)
    .slice(0, 3);

  return {
    matchedMods,
    extraMods,
    missingKeyMods,
  };
}
