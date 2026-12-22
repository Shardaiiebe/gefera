import { describe, expect, it } from 'vitest';
import { newCharacter, type Character, type HitPoints } from '@/domain/character';
import { parseName } from '@/domain/name';
import { applyDamage, applyHealing, applyHitPoints, canApplyHitPoints, damage, heal, withMaxHitPoints } from './hitPoints';

describe('applyDamage', () => {
  it.each<[string, HitPoints, number, HitPoints]>([
    ['lowers current HP', { current: 20, max: 30, temporary: 0 }, 7, { current: 13, max: 30, temporary: 0 }],
    ['stops at 0', { current: 5, max: 30, temporary: 0 }, 9, { current: 0, max: 30, temporary: 0 }],
    ['takes temporary HP first', { current: 20, max: 30, temporary: 5 }, 3, { current: 20, max: 30, temporary: 2 }],
    [
      'takes the rest from current HP',
      { current: 20, max: 30, temporary: 5 },
      8,
      { current: 17, max: 30, temporary: 0 },
    ],
    [
      'uses up temporary HP exactly',
      { current: 20, max: 30, temporary: 5 },
      5,
      { current: 20, max: 30, temporary: 0 },
    ],
    ['empties both', { current: 4, max: 30, temporary: 5 }, 50, { current: 0, max: 30, temporary: 0 }],
  ])('%s', (_label, hitPoints, amount, expected) => {
    expect(applyDamage(hitPoints, amount)).toEqual(expected);
  });
});

describe('applyHealing', () => {
  it.each<[string, HitPoints, number, HitPoints]>([
    ['raises current HP', { current: 10, max: 30, temporary: 0 }, 7, { current: 17, max: 30, temporary: 0 }],
    ['stops at max', { current: 25, max: 30, temporary: 0 }, 10, { current: 30, max: 30, temporary: 0 }],
    ['leaves temporary HP alone', { current: 10, max: 30, temporary: 4 }, 5, { current: 15, max: 30, temporary: 4 }],
    [
      'keeps a current HP above a lowered max',
      { current: 35, max: 30, temporary: 0 },
      5,
      { current: 35, max: 30, temporary: 0 },
    ],
  ])('%s', (_label, hitPoints, amount, expected) => {
    expect(applyHealing(hitPoints, amount)).toEqual(expected);
  });
});

describe('applyHitPoints', () => {
  const hitPoints: HitPoints = { current: 10, max: 30, temporary: 2 };

  it('damages or heals by direction', () => {
    expect(applyHitPoints(hitPoints, 'damage', 5)).toEqual(applyDamage(hitPoints, 5));
    expect(applyHitPoints(hitPoints, 'heal', 5)).toEqual(applyHealing(hitPoints, 5));
  });
});

describe('withMaxHitPoints', () => {
  it.each<[string, HitPoints, number, HitPoints]>([
    ['heals by the gain when the max rises', { current: 20, max: 20, temporary: 0 }, 40, { current: 40, max: 40, temporary: 0 }],
    ['keeps the damage taken when the max rises', { current: 15, max: 20, temporary: 2 }, 40, { current: 35, max: 40, temporary: 2 }],
    ['holds current HP to a lowered max', { current: 35, max: 40, temporary: 0 }, 20, { current: 20, max: 20, temporary: 0 }],
    ['leaves current HP below a lowered max', { current: 5, max: 40, temporary: 0 }, 20, { current: 5, max: 20, temporary: 0 }],
    ['holds a current HP above its own max to the max', { current: 50, max: 40, temporary: 0 }, 40, { current: 40, max: 40, temporary: 0 }],
    ['changes nothing at the same max', { current: 7, max: 20, temporary: 1 }, 20, { current: 7, max: 20, temporary: 1 }],
  ])('%s', (_label, hitPoints, max, expected) => {
    expect(withMaxHitPoints(hitPoints, max)).toEqual(expected);
  });

  it('applies a gain once when the result is read again', () => {
    const written = withMaxHitPoints({ current: 15, max: 20, temporary: 0 }, 40);
    expect(withMaxHitPoints(written, 40)).toEqual({ current: 35, max: 40, temporary: 0 });
  });
});

describe('canApplyHitPoints', () => {
  it.each<[string, HitPoints, boolean, boolean]>([
    ['allows both in between', { current: 10, max: 30, temporary: 0 }, true, true],
    ['allows no healing at max', { current: 30, max: 30, temporary: 0 }, true, false],
    ['allows no damage at 0 without temporary HP', { current: 0, max: 30, temporary: 0 }, false, true],
    ['allows damage to temporary HP at 0', { current: 0, max: 30, temporary: 3 }, true, true],
    ['allows no healing above a lowered max', { current: 35, max: 30, temporary: 0 }, true, false],
  ])('%s', (_label, hitPoints, damage, heal) => {
    expect(canApplyHitPoints(hitPoints, 'damage')).toBe(damage);
    expect(canApplyHitPoints(hitPoints, 'heal')).toBe(heal);
  });
});

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const concentrating: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 20, max: 30, temporary: 10 },
  concentration: 'Bless',
};

describe('damage', () => {
  it('lowers HP and gives the concentration DC for the whole damage, temporary HP included', () => {
    expect(damage(concentrating, 24)).toEqual({
      character: { ...concentrating, hitPoints: { current: 6, max: 30, temporary: 0 } },
      concentrationDc: 12,
    });
  });

  it('gives DC 10 for a small hit taken by temporary HP', () => {
    expect(damage(concentrating, 3).concentrationDc).toBe(10);
  });

  it('ends concentration at 0 HP without a DC', () => {
    expect(damage(concentrating, 40)).toEqual({
      character: { ...concentrating, hitPoints: { current: 0, max: 30, temporary: 0 }, concentration: null },
      concentrationDc: null,
    });
  });

  it('gives no DC without concentration', () => {
    expect(damage({ ...concentrating, concentration: null }, 5).concentrationDc).toBeNull();
  });
});

describe('heal', () => {
  it('heals and clears death saves', () => {
    const dying = { ...concentrating, hitPoints: { current: 0, max: 30, temporary: 0 }, deathSaves: { successes: 2, failures: 1 } };

    expect(heal(dying, 1)).toEqual({
      ...dying,
      hitPoints: { current: 1, max: 30, temporary: 0 },
      deathSaves: { successes: 0, failures: 0 },
    });
  });

  it('heals no higher than the maximum', () => {
    expect(heal(concentrating, 50).hitPoints.current).toBe(30);
  });
});
