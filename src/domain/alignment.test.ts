import { describe, expect, it } from 'vitest';
import { ALIGNMENT_TEXT, ALIGNMENTS, alignmentChoice, otherToKeep, savedOnOther } from './alignment';

describe('ALIGNMENTS', () => {
  it('runs lawful to chaotic along each row and good to evil down the rows, stored by their book names', () => {
    expect(ALIGNMENTS.map((alignment) => ALIGNMENT_TEXT[alignment])).toEqual([
      'Lawful good',
      'Neutral good',
      'Chaotic good',
      'Lawful neutral',
      'Neutral',
      'Chaotic neutral',
      'Lawful evil',
      'Neutral evil',
      'Chaotic evil',
    ]);
  });
});

describe('alignmentChoice', () => {
  it('reads an empty field as no choice', () => {
    expect(alignmentChoice('')).toEqual({ kind: 'none' });
    expect(alignmentChoice('   ')).toEqual({ kind: 'none' });
  });

  it('reads every stored grid value as that choice', () => {
    for (const alignment of ALIGNMENTS) {
      expect(alignmentChoice(ALIGNMENT_TEXT[alignment])).toEqual({ kind: 'grid', alignment });
    }
  });

  it('matches text typed before the grid, ignoring case and spaces, and true neutral as Neutral', () => {
    expect(alignmentChoice('chaotic  GOOD ')).toEqual({ kind: 'grid', alignment: 'chaoticGood' });
    expect(alignmentChoice('True neutral')).toEqual({ kind: 'grid', alignment: 'neutral' });
  });

  it('keeps anything else as other text, as stored', () => {
    expect(alignmentChoice('Unaligned')).toEqual({ kind: 'other', text: 'Unaligned' });
    expect(alignmentChoice('Lawful-ish good')).toEqual({ kind: 'other', text: 'Lawful-ish good' });
    expect(alignmentChoice('LG')).toEqual({ kind: 'other', text: 'LG' });
  });
});

describe('otherToKeep', () => {
  it('keeps text that stays under Other and drops grid names and empty text', () => {
    expect(otherToKeep('Unaligned')).toBe('Unaligned');
    expect(otherToKeep('lawful good')).toBe('');
    expect(otherToKeep('')).toBe('');
  });
});

describe('savedOnOther', () => {
  it('brings the kept Other text back when Other is picked from a grid choice', () => {
    expect(savedOnOther('Lawful good', 'Unaligned')).toBe('Unaligned');
    expect(savedOnOther('Lawful good', '')).toBe('');
  });

  it('saves nothing when the field is empty or already other text', () => {
    expect(savedOnOther('', 'Unaligned')).toBeNull();
    expect(savedOnOther('Unaligned', 'Unaligned')).toBeNull();
  });
});
