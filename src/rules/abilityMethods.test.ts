import { describe, expect, it } from 'vitest';
import {
  budgetFits,
  freeArrayValues,
  keepFittingScores,
  pointCost,
  pointsLeft,
  pointsSpent,
  scoreRefusal,
  scoresFit,
  type AbilityRules,
} from './abilityMethods';

const none = { str: null, dex: null, con: null, int: null, wis: null, cha: null };
const manual: AbilityRules = { abilityMethod: 'manual', pointBuyBudget: 27 };
const array: AbilityRules = { abilityMethod: 'standardArray', pointBuyBudget: 27 };
const pointBuy: AbilityRules = { abilityMethod: 'pointBuy', pointBuyBudget: 27 };

describe('pointCost', () => {
  it.each([
    [8, 0],
    [9, 1],
    [10, 2],
    [11, 3],
    [12, 4],
    [13, 5],
    [14, 7],
    [15, 9],
  ])('costs %s points for a score of %s', (score, cost) => {
    expect(pointCost(score)).toBe(cost);
  });

  it.each([7, 16, 1, 30, 12.5])('has no cost for %s', (score) => {
    expect(pointCost(score)).toBeNull();
  });
});

describe('pointsSpent and pointsLeft', () => {
  it('count only the scores that are set', () => {
    const scores = { ...none, str: 15, dex: 14, wis: 8 };
    expect(pointsSpent(scores)).toBe(16);
    expect(pointsLeft(scores, 27)).toBe(11);
  });

  it('spend the whole budget on 15, 15, 15, 8, 8, 8', () => {
    const scores = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 };
    expect(pointsLeft(scores, 27)).toBe(0);
  });

  it('start with the whole budget', () => {
    expect(pointsSpent(none)).toBe(0);
    expect(pointsLeft(none, 30)).toBe(30);
  });
});

describe('freeArrayValues', () => {
  it('lists every value at first, highest first', () => {
    expect(freeArrayValues(none)).toEqual([15, 14, 13, 12, 10, 8]);
  });

  it('leaves out the values in use', () => {
    expect(freeArrayValues({ ...none, dex: 15, wis: 10 })).toEqual([14, 13, 12, 8]);
  });

  it('is empty once every value is used', () => {
    expect(freeArrayValues({ str: 8, dex: 15, con: 13, int: 10, wis: 14, cha: 12 })).toEqual([]);
  });
});

describe('scoreRefusal', () => {
  it('accepts any score when entered by hand', () => {
    expect(scoreRefusal(manual, { ...none, dex: 15 }, 'str', 15)).toBeNull();
    expect(scoreRefusal(manual, none, 'str', 30)).toBeNull();
  });

  it('accepts a free array value', () => {
    expect(scoreRefusal(array, { ...none, dex: 15 }, 'str', 14)).toBeNull();
  });

  it('refuses a value that is not in the array', () => {
    expect(scoreRefusal(array, none, 'str', 11)).toEqual({ kind: 'notInArray', values: [15, 14, 13, 12, 10, 8] });
  });

  it('refuses an array value used by another ability', () => {
    expect(scoreRefusal(array, { ...none, dex: 15 }, 'str', 15)).toEqual({ kind: 'arrayValueUsed', value: 15 });
  });

  it('accepts the value the ability already has', () => {
    expect(scoreRefusal(array, { ...none, str: 15 }, 'str', 15)).toBeNull();
    expect(scoreRefusal(array, { ...none, str: 15 }, 'str', 14)).toBeNull();
  });

  it('accepts a point-buy score that fits the points left', () => {
    const scores = { ...none, str: 15, dex: 15 };
    expect(scoreRefusal(pointBuy, scores, 'con', 15)).toBeNull();
  });

  it('refuses a point-buy score over the budget', () => {
    const scores = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: null };
    expect(scoreRefusal(pointBuy, scores, 'cha', 9)).toEqual({ kind: 'pointBudget' });
    expect(scoreRefusal(pointBuy, scores, 'cha', 8)).toBeNull();
  });

  it('counts the points freed by the score it replaces', () => {
    const scores = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 };
    expect(scoreRefusal(pointBuy, scores, 'str', 14)).toBeNull();
    expect(scoreRefusal(pointBuy, { ...scores, str: 14 }, 'str', 15)).toBeNull();
  });

  it('follows a changed budget', () => {
    expect(scoreRefusal({ ...pointBuy, pointBuyBudget: 8 }, { ...none, str: 14 }, 'dex', 10)).toEqual({
      kind: 'pointBudget',
    });
    expect(scoreRefusal({ ...pointBuy, pointBuyBudget: 0 }, none, 'dex', 8)).toBeNull();
  });

  it.each([7, 16, 3])('refuses the point-buy score %s as out of range', (score) => {
    expect(scoreRefusal(pointBuy, none, 'str', score)).toEqual({ kind: 'range', min: 8, max: 15 });
  });
});

describe('keepFittingScores', () => {
  const rolled = { str: 15, dex: 17, con: 15, int: 10, wis: 8, cha: 15 };

  it('keeps every score when entered by hand', () => {
    expect(keepFittingScores(manual, rolled)).toEqual(rolled);
  });

  it('keeps the first use of each array value and clears the rest', () => {
    expect(keepFittingScores(array, rolled)).toEqual({ str: 15, dex: null, con: null, int: 10, wis: 8, cha: null });
  });

  it('keeps point-buy scores in ability order until the budget runs out', () => {
    expect(keepFittingScores(pointBuy, rolled)).toEqual({ str: 15, dex: null, con: 15, int: 10, wis: 8, cha: null });
  });

  it('keeps empty scores empty', () => {
    expect(keepFittingScores(pointBuy, none)).toEqual(none);
  });
});

describe('scoresFit', () => {
  it('fits any scores when entered by hand', () => {
    expect(scoresFit(manual, { str: 30, dex: 30, con: 30, int: 30, wis: 30, cha: 30 })).toBe(true);
  });

  it('fits a standard array with empty scores', () => {
    expect(scoresFit(array, { ...none, str: 15, cha: 8 })).toBe(true);
  });

  it('does not fit a repeated array value or a value outside it', () => {
    expect(scoresFit(array, { ...none, str: 15, cha: 15 })).toBe(false);
    expect(scoresFit(array, { ...none, str: 16 })).toBe(false);
  });

  it('fits point buy up to the budget', () => {
    expect(scoresFit(pointBuy, { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 })).toBe(true);
    expect(scoresFit(pointBuy, { str: 15, dex: 15, con: 15, int: 9, wis: 8, cha: 8 })).toBe(false);
  });

  it('does not fit a point-buy score out of range', () => {
    expect(scoresFit(pointBuy, { ...none, str: 7 })).toBe(false);
  });
});

describe('budgetFits', () => {
  const scores = { ...none, str: 15, dex: 14 };

  it('fits a budget at or above the points spent', () => {
    expect(budgetFits(scores, 16)).toBe(true);
    expect(budgetFits(scores, 99)).toBe(true);
  });

  it('does not fit a budget below the points spent', () => {
    expect(budgetFits(scores, 15)).toBe(false);
  });
});
