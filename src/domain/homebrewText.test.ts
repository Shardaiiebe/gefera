import { describe, expect, it } from 'vitest';
import { blocksFromText, plainLine, textFromBlocks } from './homebrewText';
import type { TextBlock } from './pack';
import { isStorableHomebrewEntry } from './packSchema';
import { homebrewItem } from './testPacks';

describe('blocksFromText', () => {
  it('gives no blocks for empty or blank text', () => {
    expect(blocksFromText('')).toEqual([]);
    expect(blocksFromText(' \n\n  \n')).toEqual([]);
  });

  it('splits blocks at blank lines and keeps the line breaks inside a paragraph', () => {
    expect(blocksFromText('The staff glows.\nIt hums softly.\n\nIt weighs little.')).toEqual([
      { kind: 'paragraph', lead: null, text: 'The staff glows.\nIt hums softly.' },
      { kind: 'paragraph', lead: null, text: 'It weighs little.' },
    ]);
  });

  it('makes a list of a block whose every line starts with a dash and a space', () => {
    expect(blocksFromText('- Fire\n- Ice\n\n- Smoke\nNot a list line')).toEqual([
      { kind: 'list', items: ['Fire', 'Ice'] },
      { kind: 'paragraph', lead: null, text: '- Smoke\nNot a list line' },
    ]);
  });

  it('trims each line, treats lines of spaces as blank, and reads Windows line breaks', () => {
    expect(blocksFromText('  One  \r\n   \r\n -  Two \r\n- Three')).toEqual([
      { kind: 'paragraph', lead: null, text: 'One' },
      { kind: 'list', items: ['Two', 'Three'] },
    ]);
  });

  it('keeps a lone dash as paragraph text', () => {
    expect(blocksFromText('-')).toEqual([{ kind: 'paragraph', lead: null, text: '-' }]);
  });

  it('turns tabs into spaces and drops other control characters', () => {
    expect(blocksFromText('a\tb\u0000\n\t\u0007\n-\tc\n\n- d\u001b\n- \te')).toEqual([
      { kind: 'paragraph', lead: null, text: 'a b' },
      { kind: 'list', items: ['c'] },
      { kind: 'list', items: ['d', 'e'] },
    ]);
  });

  it('splits lines at vertical tabs, form feeds and Unicode line separators', () => {
    expect(blocksFromText('a\vb\fc\u0085d\u2028e\u2029f')).toEqual([
      { kind: 'paragraph', lead: null, text: 'a\nb\nc\nd\ne\nf' },
    ]);
    expect(blocksFromText('\fc\vd')).toEqual([{ kind: 'paragraph', lead: null, text: 'c\nd' }]);
  });

  it.each([
    'a\tb',
    ' One \n\n\n  Two\t\nThree ',
    '\t- a\n-\tb\n- \u0000',
    'a\u0007\n\u0000\nb\r\n\r\n\fc\vd',
    '- \n-\n- x',
    '\u0085  line ',
  ])('gives blocks a pack accepts for %j', (text) => {
    expect(isStorableHomebrewEntry(homebrewItem('lantern', 1, { text: blocksFromText(text) }))).toBe(true);
  });
});

describe('plainLine', () => {
  it('turns tabs into spaces, drops other control characters and trims', () => {
    expect(plainLine('\ta\tb\u0000c\n\u007f ')).toBe('a bc');
    expect(plainLine('\t\u0007')).toBe('');
  });

  it('turns vertical tabs, form feeds and next-line characters into spaces', () => {
    expect(plainLine('one\u0085two')).toBe('one two');
    expect(plainLine('c\vd\fe')).toBe('c d e');
  });
});

describe('textFromBlocks', () => {
  it('writes paragraphs and lists with a blank line between blocks', () => {
    expect(
      textFromBlocks([
        { kind: 'paragraph', lead: null, text: 'One\nTwo' },
        { kind: 'list', items: ['Fire', 'Ice'] },
      ]),
    ).toBe('One\nTwo\n\n- Fire\n- Ice');
  });

  it('puts a lead before its paragraph and a table row on each line', () => {
    expect(
      textFromBlocks([
        { kind: 'paragraph', lead: 'Glow.', text: 'It sheds light.' },
        { kind: 'table', caption: 'Uses', header: ['d6', 'Effect'], rows: [['1', 'Sparks']] },
      ]),
    ).toBe('Glow. It sheds light.\n\nd6 | Effect\n1 | Sparks');
  });
});

describe('round trip', () => {
  it.each([
    '',
    'One line.',
    'The staff glows.\nIt hums softly.\n\nIt weighs little.',
    '- Fire\n- Ice\n\nA paragraph after the list.\n\n- Smoke',
  ])('keeps editor text %j as it is', (text) => {
    expect(textFromBlocks(blocksFromText(text))).toBe(text);
  });

  it('keeps paragraphs and lists as they are', () => {
    const blocks: TextBlock[] = [
      { kind: 'list', items: ['Fire', 'Ice'] },
      { kind: 'paragraph', lead: null, text: 'One\nTwo' },
      { kind: 'paragraph', lead: null, text: 'Three' },
    ];

    expect(blocksFromText(textFromBlocks(blocks))).toEqual(blocks);
  });
});
