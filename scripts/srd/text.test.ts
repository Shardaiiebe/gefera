import { describe, expect, it } from 'vitest';
import type { TextBlock } from '@/domain/pack';
import { cleanText, patchBlocks, toBlocks } from './text';

describe('cleanText', () => {
  it('strips emphasis and turns double hyphens into dashes', () => {
    expect(cleanText('Choose *explosive runes* or a *spell glyph*.')).toBe('Choose explosive runes or a spell glyph.');
    expect(cleanText('If the cord is cut--something that can happen')).toBe(
      'If the cord is cut—something that can happen',
    );
    expect(cleanText('--')).toBe('—');
  });

  it('capitalises ability names before a roll, also with a skill', () => {
    expect(cleanText('must make a wisdom saving throw')).toBe('must make a Wisdom saving throw');
    expect(cleanText('a dexterity (Stealth) check')).toBe('a Dexterity (Stealth) check');
    expect(cleanText('the strength of your convictions')).toBe('the strength of your convictions');
  });

  it('lowercases glossary capitals mid-sentence but keeps the Attack action', () => {
    expect(cleanText('make a melee weapon Attack on Your Turn as a Bonus Action')).toBe(
      'make a melee weapon attack on your turn as a bonus action',
    );
    expect(cleanText('when you take the Attack action')).toBe('when you take the Attack action');
    expect(cleanText('Attack rolls start a sentence')).toBe('Attack rolls start a sentence');
  });

  it('straightens quotes, collapses spaces and fixes known typos', () => {
    expect(cleanText('You’ve  got   it ')).toBe("You've got it");
    expect(cleanText('Wondous item, rare')).toBe('Wondrous item, rare');
  });
});

describe('toBlocks', () => {
  it('reads paragraphs with and without a lead', () => {
    expect(
      toBlocks(['Plain text.', '***Spell Absorption.*** You absorb it.', '**The Fates.** Reality unravels.']),
    ).toEqual([
      { kind: 'paragraph', lead: null, text: 'Plain text.' },
      { kind: 'paragraph', lead: 'Spell Absorption.', text: 'You absorb it.' },
      { kind: 'paragraph', lead: 'The Fates.', text: 'Reality unravels.' },
    ]);
  });

  it('joins consecutive dash and star items into one list', () => {
    expect(toBlocks(['Benefits:', '- One.', '* Two.', 'After.'])).toEqual([
      { kind: 'paragraph', lead: null, text: 'Benefits:' },
      { kind: 'list', items: ['One.', 'Two.'] },
      { kind: 'paragraph', lead: null, text: 'After.' },
    ]);
  });

  it('reads a table, skipping the separator and taking a "(table)" caption', () => {
    expect(toBlocks(['Potions of Healing (table)', '| Potion | HP |', '|---|---|', '| Healing | 2d4 + 2 |'])).toEqual([
      { kind: 'table', caption: 'Potions of Healing', header: ['Potion', 'HP'], rows: [['Healing', '2d4 + 2']] },
    ]);
  });

  it('takes a heading or a short title line before a table as its caption', () => {
    expect(toBlocks(['##### Wind', '| Stage | Condition |', '|---|---|', '| 1 | Calm |'])[0]).toMatchObject({
      caption: 'Wind',
    });
    expect(toBlocks(['Cube of Force Faces', '| Face | Charges |', '| 1 | 1 |'])[0]).toMatchObject({
      caption: 'Cube of Force Faces',
    });
    expect(toBlocks(['As shown below.', '| A |', '| 1 |'])).toEqual([
      { kind: 'paragraph', lead: null, text: 'As shown below.' },
      { kind: 'table', caption: null, header: ['A'], rows: [['1']] },
    ]);
  });

  it('fits rows to the header: pads short rows and merges extra cells into the last', () => {
    expect(toBlocks(['| A | B |', '| 1', '| 1 | 2 | 3 |'])).toEqual([
      {
        kind: 'table',
        caption: null,
        header: ['A', 'B'],
        rows: [
          ['1', ''],
          ['1', '2 | 3'],
        ],
      },
    ]);
  });

  it('keeps a heading that is not followed by a table as a paragraph', () => {
    expect(toBlocks(['##### Precipitation', 'Text.'])).toEqual([
      { kind: 'paragraph', lead: null, text: 'Precipitation' },
      { kind: 'paragraph', lead: null, text: 'Text.' },
    ]);
  });
});

describe('patchBlocks', () => {
  const blocks: TextBlock[] = [
    { kind: 'paragraph', lead: 'dl0.', text: 'It can move across.' },
    { kind: 'list', items: ['a dl0 die', 'nothing'] },
    { kind: 'table', caption: null, header: ['dl0'], rows: [['1dl0']] },
  ];

  it('replaces a phrase in paragraphs, list items and table cells, and leaves leads alone', () => {
    expect(patchBlocks(blocks, [['dl0', 'd10']])).toEqual([
      { kind: 'paragraph', lead: 'dl0.', text: 'It can move across.' },
      { kind: 'list', items: ['a d10 die', 'nothing'] },
      { kind: 'table', caption: null, header: ['d10'], rows: [['1d10']] },
    ]);
  });

  it('refuses a phrase that is not in the text', () => {
    expect(() => patchBlocks(blocks, [['If can move', 'It can move']])).toThrow(
      'Text patch "If can move" matches nothing.',
    );
  });
});
