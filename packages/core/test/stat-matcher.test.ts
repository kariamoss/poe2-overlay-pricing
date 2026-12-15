import { describe, expect, it } from 'vitest';
import {
  StatMatcher,
  stripTrailingModSuffixes,
  type TradeStatCategory,
} from '@poe2-pricecheck/core';

const TEST_STATS: TradeStatCategory[] = [
  {
    id: 'explicit',
    label: 'Explicit',
    entries: [
      { id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' },
      { id: 'explicit.stat_210067635', text: '#% increased Attack Speed (Local)', type: 'explicit' },
      { id: 'explicit.stat_681332047', text: '#% increased Attack Speed', type: 'explicit' },
      { id: 'explicit.stat_3842000001', text: '#% increased Light Radius', type: 'explicit' },
      { id: 'explicit.stat_644456512', text: '#% reduced Flask Charges used', type: 'explicit' },
      {
        id: 'explicit.stat_1602191394',
        text: '#% increased Rarity of Items found\nYour other Modifiers to Rarity of Items found do not apply',
        type: 'explicit',
      },
      {
        id: 'explicit.stat_3891355829',
        text: 'Upgrades Radius to #',
        type: 'explicit',
        option: {
          options: [
            { id: 1, text: 'Medium' },
            { id: 2, text: 'Large' },
          ],
        },
      },
      {
        id: 'explicit.stat_glossary_1',
        text: '#% increased [Hit|Hits] Damage',
        type: 'explicit',
      },
    ],
  },
  {
    id: 'implicit',
    label: 'Implicit',
    entries: [
      { id: 'implicit.stat_3917489142', text: '#% increased Rarity of Items found', type: 'implicit' },
    ],
  },
  {
    id: 'rune',
    label: 'Augment',
    entries: [
      { id: 'rune.stat_2280525771', text: 'Bonded: # to maximum Life', type: 'augment' },
    ],
  },
];

describe('StatMatcher', () => {
  const matcher = new StatMatcher(TEST_STATS);

  it('matches placeholders with both Ctrl+C values and Ctrl+Alt+C inline ranges', () => {
    const simple = matcher.matchText('+85 to maximum Life', {
      sectionCategory: 'explicit',
    });
    expect(simple?.statId).toBe('explicit.stat_3299347043');
    expect(simple?.values).toEqual([{ value: 85, min: null, max: null }]);

    const advanced = matcher.matchText('+85(70-89) to maximum Life', {
      sectionCategory: 'explicit',
    });
    expect(advanced?.statId).toBe('explicit.stat_3299347043');
    expect(advanced?.values).toEqual([{ value: 85, min: 70, max: 89 }]);
  });

  it('expands entry.option.options[] into <id>|<optionId>', () => {
    const match = matcher.matchText('Upgrades Radius to Large', {
      sectionCategory: 'explicit',
      itemCategory: 'jewel',
    });
    expect(match?.statId).toBe('explicit.stat_3891355829|2');
    expect(match?.values).toEqual([]);
  });

  it('supports [A|B] template alternation and PoE2 glossary links in item text', () => {
    const altMatch = matcher.matchText('25% increased Hits Damage', {
      sectionCategory: 'explicit',
    });
    expect(altMatch?.statId).toBe('explicit.stat_glossary_1');
    expect(altMatch?.values[0]?.value).toBe(25);

    const linkMatch = matcher.matchText('+40 to maximum [Life|Life]', {
      sectionCategory: 'explicit',
    });
    expect(linkMatch?.statId).toBe('explicit.stat_3299347043');
    expect(linkMatch?.values[0]?.value).toBe(40);
  });

  it('matches multi-line mods greedily across lines in matchSectionLines', () => {
    const res = matcher.matchSectionLines(
      [
        '+80 to maximum Life',
        '150% increased Rarity of Items found',
        'Your other Modifiers to Rarity of Items found do not apply',
      ],
      { sectionCategory: 'explicit' },
    );

    expect(res).toHaveLength(2);
    expect(res[0]?.match?.statId).toBe('explicit.stat_3299347043');
    expect(res[0]?.lineCount).toBe(1);
    expect(res[1]?.match?.statId).toBe('explicit.stat_1602191394');
    expect(res[1]?.lineCount).toBe(2);
    expect(res[1]?.match?.values[0]?.value).toBe(150);
  });

  it('strips trailing game suffixes and handles reduced <-> increased sign inversion', () => {
    const stripped = stripTrailingModSuffixes('20% increased Rarity of Items found (implicit) (unmet)');
    expect(stripped).toEqual({
      text: '20% increased Rarity of Items found',
      suffixCategory: 'implicit',
      unmet: true,
    });

    const implicitMatch = matcher.matchText('20% increased Rarity of Items found (implicit)', {
      sectionCategory: 'implicit',
    });
    expect(implicitMatch?.statId).toBe('implicit.stat_3917489142');

    // Direct `reduced` stat should NOT be inverted
    const directReduced = matcher.matchText('15% reduced Flask Charges used', {
      sectionCategory: 'explicit',
    });
    expect(directReduced?.statId).toBe('explicit.stat_644456512');
    expect(directReduced?.invertedSign).toBe(false);
    expect(directReduced?.values[0]?.value).toBe(15);

    // `reduced Light Radius` only exists as `increased Light Radius` -> flips sign & bounds
    const inverted = matcher.matchText('12(10-15)% reduced Light Radius', {
      sectionCategory: 'explicit',
    });
    expect(inverted?.statId).toBe('explicit.stat_3842000001');
    expect(inverted?.invertedSign).toBe(true);
    expect(inverted?.values[0]).toEqual({ value: -12, min: -15, max: -10 });
  });

  it('disambiguates (Local) vs global stats based on itemCategory context', () => {
    const onBow = matcher.matchText('20% increased Attack Speed', {
      sectionCategory: 'explicit',
      itemCategory: 'weapon.bow',
    });
    expect(onBow?.statId).toBe('explicit.stat_210067635');

    const onRing = matcher.matchText('12% increased Attack Speed', {
      sectionCategory: 'explicit',
      itemCategory: 'accessory.ring',
    });
    expect(onRing?.statId).toBe('explicit.stat_681332047');
  });
});
