import { describe, expect, it } from 'vitest';
import { hitDieAverage, hitDieSize, hitPointParts, maxHitPoints, type HitPointLevel } from './hitPointsPerLevel';

const cleric = (characterLevel: number, hitPoints: HitPointLevel['hitPoints']): HitPointLevel => ({
  characterLevel,
  die: 'd8',
  hitPoints,
});

describe('hitDieSize and hitDieAverage', () => {
  it.each([
    ['d6', 6, 4],
    ['d8', 8, 5],
    ['d10', 10, 6],
    ['d12', 12, 7],
  ] as const)('%s is %i, average %i', (die, size, average) => {
    expect(hitDieSize(die)).toBe(size);
    expect(hitDieAverage(die)).toBe(average);
  });
});

describe('hitPointParts', () => {
  it('takes the die maximum, the average or the roll, plus Constitution', () => {
    expect(
      hitPointParts(
        [cleric(1, { kind: 'max' }), cleric(2, { kind: 'average' }), cleric(3, { kind: 'rolled', roll: 2 })],
        1,
      ),
    ).toEqual([
      { level: 1, die: 'd8', gained: 9 },
      { level: 2, die: 'd8', gained: 6 },
      { level: 3, die: 'd8', gained: 3 },
    ]);
  });

  it('orders the parts by character level and uses each level’s own die', () => {
    const levels: HitPointLevel[] = [
      { characterLevel: 2, die: 'd6', hitPoints: { kind: 'average' } },
      { characterLevel: 1, die: 'd10', hitPoints: { kind: 'max' } },
    ];
    expect(hitPointParts(levels, 0)).toEqual([
      { level: 1, die: 'd10', gained: 10 },
      { level: 2, die: 'd6', gained: 4 },
    ]);
  });

  it('takes the die maximum at character level 1 whatever is stored', () => {
    expect(hitPointParts([cleric(1, { kind: 'average' })], 0)).toEqual([{ level: 1, die: 'd8', gained: 8 }]);
    expect(hitPointParts([cleric(1, { kind: 'rolled', roll: 3 })], 1)).toEqual([{ level: 1, die: 'd8', gained: 9 }]);
  });

  it('keeps a rolled value between 1 and the die size', () => {
    expect(hitPointParts([cleric(2, { kind: 'rolled', roll: 0 })], 0)).toEqual([{ level: 2, die: 'd8', gained: 1 }]);
    expect(hitPointParts([cleric(2, { kind: 'rolled', roll: 12 })], 0)).toEqual([{ level: 2, die: 'd8', gained: 8 }]);
    expect(hitPointParts([cleric(2, { kind: 'rolled', roll: 8 })], 0)).toEqual([{ level: 2, die: 'd8', gained: 8 }]);
  });

  it('sets no minimum per level', () => {
    expect(hitPointParts([cleric(2, { kind: 'rolled', roll: 1 })], -2)).toEqual([{ level: 2, die: 'd8', gained: -1 }]);
  });
});

describe('maxHitPoints', () => {
  it('adds the levels and the bonus', () => {
    const levels = [cleric(1, { kind: 'max' }), cleric(2, { kind: 'average' })];
    expect(maxHitPoints(levels, 1, 0)).toBe(15);
    expect(maxHitPoints(levels, 1, 2)).toBe(17);
  });

  it('applies a Constitution change to every level', () => {
    const levels = [cleric(1, { kind: 'max' }), cleric(2, { kind: 'average' }), cleric(3, { kind: 'average' })];
    expect(maxHitPoints(levels, 1, 0) - maxHitPoints(levels, 0, 0)).toBe(3);
  });

  it('stays within the stored field’s limits', () => {
    expect(maxHitPoints([{ characterLevel: 1, die: 'd6', hitPoints: { kind: 'max' } }], -6, 0)).toBe(1);
    expect(maxHitPoints([], 0, 0)).toBe(1);
    expect(maxHitPoints([cleric(1, { kind: 'max' })], 0, 5000)).toBe(999);
  });
});
