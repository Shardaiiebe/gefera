import { describe, expect, it } from 'vitest';
import { emptyPlayFields } from '@/domain/play';
import { deathSaveOff, hitDiceLeft, hitDiceLines, hitDiceMaxRange } from './playView';

const hitDice = { ...emptyPlayFields().hitDice, d8: { max: 4, used: 1 }, d12: { max: 2, used: 2 } };

describe('hitDiceLines', () => {
  it('lists the dice in use, smallest first', () => {
    expect(hitDiceLines(hitDice)).toEqual([
      { die: 'd8', left: 3, max: 4 },
      { die: 'd12', left: 0, max: 2 },
    ]);
    expect(hitDiceLines(emptyPlayFields().hitDice)).toEqual([]);
  });
});

describe('hitDiceLeft', () => {
  it('counts the dice left over every size', () => {
    expect(hitDiceLeft(hitDice)).toBe(3);
    expect(hitDiceLeft({ ...hitDice, d8: { max: 4, used: 4 } })).toBe(0);
    expect(hitDiceLeft(emptyPlayFields().hitDice)).toBe(0);
  });
});

describe('hitDiceMaxRange', () => {
  it('leaves room for the other dice within 20 in total', () => {
    expect(hitDiceMaxRange(hitDice, 'd8')).toEqual({ min: 0, max: 18 });
    expect(hitDiceMaxRange(hitDice, 'd6')).toEqual({ min: 0, max: 14 });
    expect(hitDiceMaxRange(emptyPlayFields().hitDice, 'd10')).toEqual({ min: 0, max: 20 });
  });
});

describe('deathSaveOff', () => {
  it('turns Success off once stable or dead and Failure off once dead', () => {
    expect(deathSaveOff({ successes: 2, failures: 2 }, 'success')).toBe(false);
    expect(deathSaveOff({ successes: 3, failures: 0 }, 'success')).toBe(true);
    expect(deathSaveOff({ successes: 3, failures: 0 }, 'failure')).toBe(false);
    expect(deathSaveOff({ successes: 0, failures: 3 }, 'success')).toBe(true);
    expect(deathSaveOff({ successes: 0, failures: 3 }, 'failure')).toBe(true);
  });
});
