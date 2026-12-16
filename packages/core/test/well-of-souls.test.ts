import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_META_WEIGHTS,
  StatMatcher,
  TradeClient,
  buildTradeQuery,
  buildWellSimulatedOverrides,
  cleanOcrModLine,
  evaluateWellOfSoulsOptions,
  parsePoE2Item,
  rankItemMods,
  runSearchLadder,
  validateMetaWeights,
  type FilterOverride,
  type HttpTransport,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

function loadWellTestStats(): TradeStatCategory[] {
  const cachePath = resolve(process.cwd(), '.cache/trade2-data-stats.json');
  if (existsSync(cachePath)) {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8')) as { data: TradeStatCategory[] };
    return parsed.data;
  }

  return [
    {
      id: 'implicit',
      entries: [
        { id: 'implicit.stat_2901986750', text: '#% to all Elemental Resistances', type: 'implicit' },
      ],
    },
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
        { id: 'explicit.stat_1754445556', text: 'Adds # to # Lightning damage to Attacks', type: 'explicit' },
        { id: 'explicit.stat_2144192055', text: '# to Evasion Rating', type: 'explicit' },
        { id: 'explicit.stat_53045048', text: '# to Evasion Rating (Local)', type: 'explicit' },
        { id: 'explicit.stat_3372524247', text: '#% to Fire Resistance', type: 'explicit' },
        { id: 'explicit.stat_4220027924', text: '#% to Cold Resistance', type: 'explicit' },
        { id: 'explicit.stat_3261801346', text: '# to Dexterity', type: 'explicit' },
        { id: 'explicit.stat_1050105434', text: '# to maximum Mana', type: 'explicit' },
        { id: 'explicit.stat_3325883026', text: '# Life Regeneration per second', type: 'explicit' },
        { id: 'explicit.stat_709508406', text: 'Adds # to # Fire Damage', type: 'explicit' },
        { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' },
        { id: 'explicit.stat_55876295', text: 'Leech #% of Physical Attack Damage as Life', type: 'explicit' },
        { id: 'explicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'explicit' },
      ],
    },
    {
      id: 'desecrated',
      entries: [
        { id: 'desecrated.stat_3299347043', text: '# to maximum Life', type: 'desecrated' },
        { id: 'desecrated.stat_1754445556', text: 'Adds # to # Lightning damage to Attacks', type: 'desecrated' },
        { id: 'desecrated.stat_2144192055', text: '# to Evasion Rating', type: 'desecrated' },
        { id: 'desecrated.stat_53045048', text: '# to Evasion Rating (Local)', type: 'desecrated' },
        { id: 'desecrated.stat_1050105434', text: '# to maximum Mana', type: 'desecrated' },
        { id: 'desecrated.stat_3325883026', text: '# Life Regeneration per second', type: 'desecrated' },
        { id: 'desecrated.stat_709508406', text: 'Adds # to # Fire Damage', type: 'desecrated' },
        { id: 'desecrated.stat_3372524247', text: '#% to Fire Resistance', type: 'desecrated' },
      ],
    },
    {
      id: 'pseudo',
      entries: [
        { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
        { id: 'pseudo.pseudo_total_elemental_resistance', text: '+#% total Elemental Resistance', type: 'pseudo' },
      ],
    },
  ];
}

const statMatcher = new StatMatcher(loadWellTestStats());

const FOE_COIL_RAW = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Requirements:
Level: 26
--------
Item Level: 35
--------
+8% to all Elemental Resistances (implicit)
--------
+24% to Fire Resistance
+19% to Cold Resistance
+14 to Dexterity
Unrevealed Desecrated Prefix
--------
Desecrated`;

describe('Well of Souls analyzer (evaluateWellOfSoulsOptions)', () => {
  it('evaluates Foe Coil (Prismatic Ring, iLvl 35) choices, ranks Life > Lightning > Evasion, computes deltas and clones simulatedItem', () => {
    const item = parsePoE2Item(FOE_COIL_RAW, statMatcher);
    expect(item.category).toBe('accessory.ring');
    expect(item.itemLevel).toBe(35);
    expect(item.states.desecrated).toBe(true);
    expect(item.mods.some((m) => m.unrevealed && m.affixType === 'prefix')).toBe(true);

    const evaluation = evaluateWellOfSoulsOptions(
      item,
      [
        '+42 to maximum Life',
        'Adds 1 to 23 Lightning Damage to Attacks',
        '+44 to Evasion Rating',
      ],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );

    expect(evaluation.slotAffixType).toBe('prefix');
    expect(evaluation.options).toHaveLength(3);

    const [first, second, third] = evaluation.options;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();

    // Ranking order: #1 Life -> #2 Lightning Damage -> #3 Evasion Rating
    expect(first!.rank).toBe(1);
    expect(first!.statMatch?.baseStatId).toBe('stat_3299347043');
    expect(first!.isRecommended).toBe(true);
    expect(first!.metaScore).toBeGreaterThanOrEqual(2.0);
    expect(first!.tierLabel).toMatch(/^P\d+$/);

    expect(second!.rank).toBe(2);
    expect(second!.statMatch?.baseStatId).toBe('stat_1754445556');
    expect(second!.isRecommended).toBe(false);

    expect(third!.rank).toBe(3);
    expect(third!.statMatch?.baseStatId).toBe('stat_2144192055');
    expect(third!.isRecommended).toBe(false);

    expect(first!.metaScore).toBeGreaterThan(second!.metaScore);
    expect(second!.metaScore).toBeGreaterThan(third!.metaScore);

    // Stat deltas
    expect(first!.statDeltas.map((d) => d.formatted)).toContain('+42 Vie');
    expect(first!.afterStats.totalLife - first!.beforeStats.totalLife).toBe(42);

    expect(second!.statDeltas.map((d) => d.formatted)).toContain('+12 Dégâts Élem.');
    expect(second!.afterStats.attackEleDmg - second!.beforeStats.attackEleDmg).toBe(12);

    expect(third!.statDeltas.map((d) => d.formatted)).toContain('+44 Evasion');
    expect(third!.afterStats.evasion - third!.beforeStats.evasion).toBe(44);

    // Simulated item integrity: unrevealed mod replaced cleanly without mutating original item
    expect(item.mods.some((m) => m.unrevealed)).toBe(true);
    expect(first!.simulatedItem.mods.some((m) => m.unrevealed)).toBe(false);
    const simulatedDesecrated = first!.simulatedItem.mods.find((m) => m.section === 'desecrated');
    expect(simulatedDesecrated).toBeDefined();
    expect(simulatedDesecrated?.affixType).toBe('prefix');
    expect(simulatedDesecrated?.statMatch?.baseStatId).toBe('stat_3299347043');
    expect(
      first!.simulatedRanking.pseudoEvaluation.pseudoMods.find(
        (p) => p.id === 'pseudo.pseudo_total_life',
      )?.value,
    ).toBe(42);
  });

  it('also preserves Foe Coil ranking with bundled calibrated meta-weights.json', () => {
    const weightsPath = resolve(process.cwd(), 'meta-weights.json');
    if (!existsSync(weightsPath)) {
      return;
    }
    const rawWeights = JSON.parse(readFileSync(weightsPath, 'utf8')) as unknown;
    const validated = validateMetaWeights(rawWeights);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const item = parsePoE2Item(FOE_COIL_RAW, statMatcher);
    const evaluation = evaluateWellOfSoulsOptions(
      item,
      [
        '+42 to maximum Life',
        'Adds 1 to 23 Lightning Damage to Attacks',
        '+44 to Evasion Rating',
      ],
      statMatcher,
      validated.weights,
    );

    expect(evaluation.options.map((o) => o.statMatch?.baseStatId)).toEqual([
      'stat_3299347043',
      'stat_1754445556',
      'stat_2144192055',
    ]);
    expect(evaluation.recommendedOption?.statMatch?.baseStatId).toBe('stat_3299347043');
  });

  it('tolerates OCR digit/character confusions (O->0, I/l->1, casing, fuzzy typos)', () => {
    expect(cleanOcrModLine('+4O to maximum Life')).toBe('+40 to maximum Life');
    expect(cleanOcrModLine('Adds l to 23 Lightning Damage to Attacks')).toBe(
      'Adds 1 to 23 Lightning Damage to Attacks',
    );
    expect(cleanOcrModLine('+I5% to Fire Resistance')).toBe('+15% to Fire Resistance');

    const item = parsePoE2Item(FOE_COIL_RAW, statMatcher);
    const evaluation = evaluateWellOfSoulsOptions(
      item,
      [
        '+42 to maxirnum Life',
        'ADDS l TO 23 LIGHTNING DAMAGE TO ATTACKS',
        '+44 to Evas1on Rating',
      ],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );

    expect(evaluation.options.every((o) => o.resolved)).toBe(true);
    expect(evaluation.options.map((o) => o.statMatch?.baseStatId)).toEqual([
      'stat_3299347043',
      'stat_1754445556',
      'stat_2144192055',
    ]);
    expect(evaluation.options[0]?.isRecommended).toBe(true);
  });

  it('recomputes weapon eDPS and statDeltas when simulating elemental damage on a bow', () => {
    const rawBow = `Item Class: Bows
Rarity: Rare
Gale String
Expert Zealot Bow
--------
Physical Damage: 80-140 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.40
--------
Item Level: 75
--------
100% increased Physical Damage
Unrevealed Desecrated Prefix
--------
Desecrated`;

    const bow = parsePoE2Item(rawBow, statMatcher);
    const evaluation = evaluateWellOfSoulsOptions(
      bow,
      ['Adds 10 to 20 Fire Damage'],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );

    const opt = evaluation.options[0]!;
    expect(opt.resolved).toBe(true);
    // (10 + 20) / 2 * 1.40 = 21 eDPS
    expect(opt.afterStats.eDPS - opt.beforeStats.eDPS).toBeCloseTo(21, 1);
    expect(opt.statDeltas.map((d) => d.formatted)).toContain('+21 eDPS');
  });

  it('does not mark any choice as recommended when all options score below 2.0', () => {
    const item = parsePoE2Item(FOE_COIL_RAW, statMatcher);
    const evaluation = evaluateWellOfSoulsOptions(
      item,
      ['+15 to maximum Mana', '+12 to Evasion Rating'],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );

    expect(evaluation.options.every((o) => o.resolved)).toBe(true);
    expect(evaluation.options.every((o) => !o.isRecommended)).toBe(true);
    expect(evaluation.recommendedOption).toBeNull();
  });

  it('detects real in-game "Desecrated Prefix" / "Desecrated Suffix" lines without "Unrevealed" in Ctrl+Alt+C and Ctrl+C', () => {
    const rawFoeCoilInGame = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Requirements:
Level: 35
--------
Item Level: 35
--------
{ Implicit Modifier — Elemental, Resistance }
+8(7-10)% to all Elemental Resistances (implicit)
--------
{ Prefix Modifier "Magpie's" (Tier: 2) — Rarity }
14(12-15)% increased Rarity of Items found
{ Suffix Modifier "of the Inuit" (Tier: 6) — Elemental, Cold, Resistance }
+17(16-20)% to Cold Resistance
{ Suffix Modifier "of the Ember" (Tier: 7) — Elemental, Fire, Resistance }
+11(11-15)% to Fire Resistance
{ Prefix Modifier }
Desecrated Prefix`;

    const parsed = parsePoE2Item(rawFoeCoilInGame, statMatcher);
    expect(parsed.states.desecrated).toBe(true);
    const desMod = parsed.mods.find((m) => m.rawText === 'Desecrated Prefix');
    expect(desMod).toBeDefined();
    expect(desMod?.section).toBe('desecrated');
    expect(desMod?.unrevealed).toBe(true);
    expect(desMod?.affixType).toBe('prefix');

    const ctrlC = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Item Level: 35
--------
Desecrated Suffix`;
    const parsedSimple = parsePoE2Item(ctrlC, statMatcher);
    expect(parsedSimple.states.desecrated).toBe(true);
    expect(parsedSimple.mods[0]).toMatchObject({
      section: 'desecrated',
      unrevealed: true,
      affixType: 'suffix',
    });
  });

  it('builds simulated Trade2 query from active user filters (keeps unchecked Leech/req.lvl out and applies -10% margin on Exact)', () => {
    const rawWithLeech = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Requirements:
Level: 35
--------
Item Level: 35
--------
+8% to all Elemental Resistances (implicit)
--------
14% increased Rarity of Items found
+17% to Cold Resistance
Leech 6.57% of Physical Attack Damage as Life
+11% to Fire Resistance
Desecrated Prefix`;

    const baseItem = parsePoE2Item(rawWithLeech, statMatcher);
    const baseRanking = rankItemMods(baseItem, { metaWeights: DEFAULT_META_WEIGHTS });
    const leechMod = baseItem.mods.find((m) => m.rawText.includes('Leech'));
    const rarityMod = baseItem.mods.find((m) => m.rawText.includes('Rarity'));
    expect(leechMod?.statMatch?.statId).toBeDefined();
    expect(rarityMod?.statMatch?.statId).toBeDefined();

    const leechStatId = leechMod!.statMatch!.statId;
    const rarityStatId = rarityMod!.statMatch!.statId;

    const evaluation = evaluateWellOfSoulsOptions(
      baseItem,
      [
        '+42 to maximum Life',
        'Adds 1 to 23 Lightning Damage to Attacks',
        '+44 to Evasion Rating',
      ],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );

    const lifeOpt = evaluation.options.find((o) => o.cleanedText.includes('maximum Life'));
    expect(lifeOpt).toBeDefined();
    expect(lifeOpt?.statMatch?.statId).toBeDefined();

    // User keeps Total Ele Res (min 36) + Rarity (min 14), unchecks Leech + Req. Level
    const baseOverrides: FilterOverride[] = [
      { id: 'req.lvl', enabled: false },
      { id: 'pseudo.pseudo_total_elemental_resistance', enabled: true, min: 36 },
      { id: rarityStatId, enabled: true, min: 14 },
      { id: leechStatId, enabled: false },
    ];

    // Exact (0%) tolerance on overlay -> added candidate Life mod (+42) gets default -10% margin => min 37
    const simOverridesExact = buildWellSimulatedOverrides({
      baseItem,
      baseRanking,
      option: lifeOpt!,
      baseOverrides,
      baseFuzzyPct: 0,
    });

    const builtExact = buildTradeQuery(lifeOpt!.simulatedItem, lifeOpt!.simulatedRanking, {
      overrides: simOverridesExact,
      fuzzyPct: 0,
      tradeStats: loadWellTestStats(),
      allowWeight2: false,
    });

    const flatFilters = (builtExact.payload?.query.stats ?? []).flatMap((g) => g.filters);
    const flatIds = flatFilters.map((f) => f.id);
    expect(flatIds).not.toContain(leechStatId);
    expect(flatIds.some((id) => id.startsWith('desecrated.'))).toBe(false);
    expect(builtExact.payload?.query.filters.req_filters?.filters?.lvl).toBeUndefined();
    expect(flatIds).toContain(rarityStatId);
    expect(flatFilters.find((f) => f.id === rarityStatId)?.value?.min).toBe(14);
    expect(flatIds).toContain('pseudo.pseudo_total_life');
    expect(flatFilters.find((f) => f.id === 'pseudo.pseudo_total_life')?.value?.min).toBe(37);

    // Manual -5% tolerance -> candidate pseudo_total_life respects -5% => floor(42 * 0.95) = 39
    const simOverrides5 = buildWellSimulatedOverrides({
      baseItem,
      baseRanking,
      option: lifeOpt!,
      baseOverrides,
      baseFuzzyPct: 0.05,
    });
    const built5 = buildTradeQuery(lifeOpt!.simulatedItem, lifeOpt!.simulatedRanking, {
      overrides: simOverrides5,
      fuzzyPct: 0.05,
      tradeStats: loadWellTestStats(),
      allowWeight2: false,
    });
    const flat5 = (built5.payload?.query.stats ?? []).flatMap((g) => g.filters);
    expect(flat5.some((f) => f.id.startsWith('desecrated.'))).toBe(false);
    expect(flat5.find((f) => f.id === 'pseudo.pseudo_total_life')?.value?.min).toBe(39);

    // Non-pseudo candidate (+44 Evasion Rating) normalizes desecrated.* -> explicit.*
    const evaOpt = evaluation.options.find((o) => o.cleanedText.includes('Evasion Rating'))!;
    expect(evaOpt.statMatch?.statId.startsWith('explicit.')).toBe(true);
    const simEvaOverrides = buildWellSimulatedOverrides({
      baseItem,
      baseRanking,
      option: evaOpt,
      baseOverrides,
      baseFuzzyPct: 0,
    });
    const builtEva = buildTradeQuery(evaOpt.simulatedItem, evaOpt.simulatedRanking, {
      overrides: simEvaOverrides,
      fuzzyPct: 0,
      tradeStats: loadWellTestStats(),
      allowWeight2: false,
    });
    const flatEvaIds = (builtEva.payload?.query.stats ?? []).flatMap((g) => g.filters).map((f) => f.id);
    expect(flatEvaIds.some((id) => id.startsWith('desecrated.'))).toBe(false);
    expect(flatEvaIds).toContain(evaOpt.statMatch!.statId);
  });

  it('updates active parent pseudo-mod delta without duplicating raw candidate mod and limits Well ladder to 1 pass', async () => {
    const rawRingWithLife = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Item Level: 35
--------
+8% to all Elemental Resistances (implicit)
--------
+30 to maximum Life
+17% to Cold Resistance
Desecrated Prefix`;

    const baseItem = parsePoE2Item(rawRingWithLife, statMatcher);
    const baseRanking = rankItemMods(baseItem, { metaWeights: DEFAULT_META_WEIGHTS });
    const evalRes = evaluateWellOfSoulsOptions(
      baseItem,
      ['+42 to maximum Life', '+44 to Evasion Rating', '+20 to maximum Mana'],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );
    const lifeOpt = evalRes.options.find((o) => o.cleanedText.includes('maximum Life'))!;

    const baseOverrides: FilterOverride[] = [
      { id: 'pseudo.pseudo_total_life', enabled: true, min: 30 },
    ];
    const simOverrides = buildWellSimulatedOverrides({
      baseItem,
      baseRanking,
      option: lifeOpt,
      baseOverrides,
      baseFuzzyPct: 0,
    });

    // Total Life pseudo updated from 30 + floor(42 * 0.9) = 67; raw desecrated life not added separately
    const lifePseudoOv = simOverrides.find((o) => o.id === 'pseudo.pseudo_total_life');
    expect(lifePseudoOv).toMatchObject({ enabled: true, min: 67 });
    expect(simOverrides.some((o) => o.id === lifeOpt.statMatch!.statId && o.enabled)).toBe(false);

    // Strictly 1 search request when allowPass2: false even with 0 hits
    let searchCalls = 0;
    const mockTransport: HttpTransport = {
      async request(req) {
        if (req.url.includes('/search/')) {
          searchCalls += 1;
        }
        return {
          status: 200,
          headers: {},
          body: JSON.stringify({ id: 'q-well-1', result: [], total: 0 }),
        };
      },
    };
    const client = new TradeClient({ transport: mockTransport });
    const ladder = await runSearchLadder({
      item: lifeOpt.simulatedItem,
      ranking: lifeOpt.simulatedRanking,
      league: 'Standard',
      client,
      queryOptions: { overrides: simOverrides, fuzzyPct: 0, allowWeight2: false },
      allowPass2: false,
    });
    expect(searchCalls).toBe(1);
    expect(ladder.ladderStep).toBe(1);
    expect(ladder.totalHits).toBe(0);
  });

  it('produces exact Trade2 payload parity between simulated "+42 to maximum Life" before reveal and revealed Foe Coil', () => {
    const rawFoeCoilBeforeReveal = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Requirements:
Level: 35
--------
Item Level: 35
--------
+8% to all Elemental Resistances (implicit)
--------
14% increased Rarity of Items found
+17% to Cold Resistance
Leech 6.57% of Physical Attack Damage as Life
+11% to Fire Resistance
Desecrated Prefix`;

    const rawFoeCoilAfterReveal = `Item Class: Rings
Rarity: Rare
Foe Coil
Prismatic Ring
--------
Requirements:
Level: 35
--------
Item Level: 35
--------
+8% to all Elemental Resistances (implicit)
--------
14% increased Rarity of Items found
+17% to Cold Resistance
Leech 6.57% of Physical Attack Damage as Life
+11% to Fire Resistance
+42 to maximum Life (desecrated)`;

    const stats = loadWellTestStats();
    const unrevealed = parsePoE2Item(rawFoeCoilBeforeReveal, statMatcher);
    const unrevealedRanking = rankItemMods(unrevealed, { metaWeights: DEFAULT_META_WEIGHTS });
    const revealed = parsePoE2Item(rawFoeCoilAfterReveal, statMatcher);
    const revealedRanking = rankItemMods(revealed, { metaWeights: DEFAULT_META_WEIGHTS });

    const builtRevealed = buildTradeQuery(revealed, revealedRanking, {
      status: 'securable',
      priceOption: 'any',
      indexed: '3days',
      fuzzyPct: 0,
      tradeStats: stats,
      allowWeight2: false,
    });

    const evalRes = evaluateWellOfSoulsOptions(
      unrevealed,
      [
        '+42 to maximum Life',
        'Adds 1 to 23 Lightning Damage to Attacks',
        '+44 to Evasion Rating',
      ],
      statMatcher,
      DEFAULT_META_WEIGHTS,
    );
    const lifeOpt = evalRes.options.find((o) => o.cleanedText.includes('maximum Life'))!;

    const rarityMod = unrevealed.mods.find((m) => m.rawText.includes('Rarity'))!;
    const leechMod = unrevealed.mods.find((m) => m.rawText.includes('Leech'))!;

    const revealedWithUserFilters = buildTradeQuery(revealed, revealedRanking, {
      status: 'securable',
      priceOption: 'any',
      indexed: '3days',
      fuzzyPct: 0,
      overrides: [
        { id: 'req.lvl', enabled: false, max: null },
        { id: 'type.base', enabled: false },
        { id: 'type.ilvl', enabled: false, min: null, max: null },
        { id: 'type.rarity', enabled: true, option: 'nonunique' },
        { id: 'pseudo.pseudo_total_life', enabled: true, min: 42, max: null },
        { id: 'pseudo.pseudo_total_elemental_resistance', enabled: true, min: 52, max: null },
        { id: 'pseudo.pseudo_increased_item_found_rarity', enabled: true, min: 14, max: null },
        { id: leechMod.statMatch!.statId, enabled: true, min: 6, max: null },
        { id: 'pseudo.pseudo_number_of_empty_prefix_mods', enabled: false },
      ],
      tradeStats: stats,
      allowWeight2: false,
    });

    const userOverlayOverrides: FilterOverride[] = [
      { id: 'req.lvl', enabled: false, max: null },
      { id: 'type.base', enabled: false },
      { id: 'type.ilvl', enabled: false, min: null, max: null },
      { id: 'type.rarity', enabled: true, option: 'nonunique' },
      { id: 'pseudo.pseudo_total_elemental_resistance', enabled: true, min: 52, max: null },
      { id: rarityMod.statMatch!.statId, enabled: true, min: 14, max: null },
      { id: leechMod.statMatch!.statId, enabled: true, min: 6, max: null },
      { id: 'pseudo.pseudo_number_of_empty_prefix_mods', enabled: false },
    ];

    // Exact 0% comparison: payload must match revealed Foe Coil JSON identically, with zero desecrated.stat_* IDs
    const simOverridesExactParity = buildWellSimulatedOverrides({
      baseItem: unrevealed,
      baseRanking: unrevealedRanking,
      option: lifeOpt,
      baseOverrides: userOverlayOverrides,
      baseFuzzyPct: 0,
      candidateFuzzyPct: 0,
    });
    const builtSimulatedExactParity = buildTradeQuery(
      lifeOpt.simulatedItem,
      lifeOpt.simulatedRanking,
      {
        status: 'securable',
        priceOption: 'any',
        indexed: '3days',
        fuzzyPct: 0,
        overrides: simOverridesExactParity,
        tradeStats: stats,
        allowWeight2: false,
      },
    );

    const simPayloadJson = JSON.stringify(builtSimulatedExactParity.payload);
    expect(simPayloadJson).not.toContain('desecrated.');

    // Canonicalize `stats[0].filters` order before deep equality check on the full Trade2 payload
    const normalizePayload = (p: NonNullable<typeof builtSimulatedExactParity.payload>) => ({
      ...p,
      query: {
        ...p.query,
        stats: p.query.stats.map((g) => ({
          ...g,
          filters: [...g.filters].sort((a, b) => a.id.localeCompare(b.id)),
        })),
      },
    });

    expect(builtSimulatedExactParity.payload).toBeDefined();
    expect(revealedWithUserFilters.payload).toBeDefined();
    expect(normalizePayload(builtSimulatedExactParity.payload!)).toEqual(
      normalizePayload(revealedWithUserFilters.payload!),
    );
    expect(builtRevealed.payload?.query.type).toEqual(builtSimulatedExactParity.payload?.query.type);

    const flatSimFilters = (builtSimulatedExactParity.payload?.query.stats ?? []).flatMap((g) => g.filters);
    expect(flatSimFilters.find((f) => f.id === 'pseudo.pseudo_total_life')?.value?.min).toBe(42);
    expect((builtSimulatedExactParity.payload?.query.filters as Record<string, unknown>)['misc_filters']).toBeUndefined();
  });
});
