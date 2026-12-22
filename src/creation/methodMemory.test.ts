import { describe, expect, it } from 'vitest';
import type { AbilityMethod, AbilityScores } from '@/rules/abilityMethods';
import { switchMethod } from './methodMemory';

const rolled: AbilityScores = { str: 17, dex: 12, con: 16, int: 10, wis: 8, cha: 13 };
const noScores: AbilityScores = { str: null, dex: null, con: null, int: null, wis: null, cha: null };

function draftOf(abilityMethod: AbilityMethod, abilityScores: AbilityScores) {
  return { abilityMethod, pointBuyBudget: 27, abilityScores };
}

describe('switchMethod', () => {
  it('empties the scores that do not fit and remembers the ones from before', () => {
    expect(switchMethod(draftOf('manual', rolled), 'standardArray', null)).toEqual({
      scores: { str: null, dex: 12, con: null, int: 10, wis: 8, cha: 13 },
      memory: { method: 'manual', scores: rolled },
    });
  });

  it('brings the scores back when switching back to their method', () => {
    const away = switchMethod(draftOf('manual', rolled), 'standardArray', null);
    const back = switchMethod(draftOf('standardArray', away.scores), 'manual', away.memory);

    expect(back).toEqual({ scores: rolled, memory: { method: 'standardArray', scores: away.scores } });
  });

  it('keeps the memory through a switch that empties nothing', () => {
    const memory = { method: 'manual', scores: rolled } as const;
    const array = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };

    expect(switchMethod(draftOf('standardArray', array), 'pointBuy', memory)).toEqual({ scores: array, memory });
  });

  it('keeps the current scores when switching to a method other than the remembered one', () => {
    const memory = { method: 'manual', scores: rolled } as const;
    const scores = { ...noScores, str: 15, dex: 15 };

    expect(switchMethod(draftOf('pointBuy', scores), 'standardArray', memory)).toEqual({
      scores: { ...noScores, str: 15 },
      memory: { method: 'pointBuy', scores },
    });
  });

  it('fits remembered scores to the method again', () => {
    const memory = { method: 'pointBuy', scores: { ...noScores, str: 15, dex: 15, con: 15 } } as const;

    expect(switchMethod({ ...draftOf('manual', noScores), pointBuyBudget: 20 }, 'pointBuy', memory).scores).toEqual({
      ...noScores,
      str: 15,
      dex: 15,
    });
  });
});
