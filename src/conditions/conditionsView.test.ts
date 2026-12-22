import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import {
  afterRemoval,
  chipExplanation,
  chipIcon,
  chipName,
  conditionChips,
  conditionName,
  EXHAUSTION_LEVELS,
  exhaustionOptionText,
  exhaustionText,
  focusAfterRemoval,
  offersRemoveAll,
  parseExhaustion,
  reminderText,
} from './conditionsView';

const t = i18n.t;

describe('conditionName', () => {
  it('names a condition in UK spelling', () => {
    expect(conditionName('poisoned', t)).toBe('Poisoned');
    expect(conditionName('paralyzed', t)).toBe('Paralysed');
  });
});

describe('EXHAUSTION_LEVELS', () => {
  it('runs from 0 to 6', () => {
    expect(EXHAUSTION_LEVELS).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('exhaustionText', () => {
  it('says the level, and Dead at 6', () => {
    expect(exhaustionText(2, t)).toBe('Exhaustion 2');
    expect(exhaustionText(6, t)).toBe('Exhaustion 6 · Dead');
  });
});

describe('exhaustionOptionText', () => {
  it('says None at 0, the level above it and Dead at 6', () => {
    expect(exhaustionOptionText(0, t)).toBe('None');
    expect(exhaustionOptionText(1, t)).toBe('Level 1');
    expect(exhaustionOptionText(6, t)).toBe('Level 6 · Dead');
  });
});

describe('parseExhaustion', () => {
  it('reads a level from 0 to 6', () => {
    expect(parseExhaustion('0')).toBe(0);
    expect(parseExhaustion('6')).toBe(6);
  });

  it.each(['', ' ', '7', '-1', '2.5', 'two'])('refuses %j', (value) => {
    expect(parseExhaustion(value)).toBeNull();
  });
});

describe('reminderText', () => {
  it('says the save DC', () => {
    expect(reminderText(11, t)).toBe('Concentration save DC 11');
  });
});

describe('conditionChips', () => {
  it('ends in exhaustion while it has a level', () => {
    expect(conditionChips(['blinded', 'prone'], 2)).toEqual(['blinded', 'prone', 'exhaustion']);
    expect(conditionChips(['prone'], 0)).toEqual(['prone']);
  });
});

describe('chipName and chipIcon', () => {
  it('names a condition, or exhaustion with its level', () => {
    expect(chipName('paralyzed', 0, t)).toBe('Paralysed');
    expect(chipName('exhaustion', 6, t)).toBe('Exhaustion 6 · Dead');
  });

  it("takes the condition's game icon", () => {
    expect(chipIcon('prone')).toBe('condition.prone');
    expect(chipIcon('exhaustion')).toBe('condition.exhaustion');
  });
});

describe('chipExplanation', () => {
  it('explains a condition', () => {
    expect(chipExplanation('poisoned', 0, t)).toBe('You have disadvantage on attack rolls and ability checks.');
  });

  it('explains the effects of the current exhaustion level and those below it', () => {
    expect(chipExplanation('exhaustion', 1, t)).toBe('You have disadvantage on ability checks.');
    expect(chipExplanation('exhaustion', 3, t)).toBe(
      'You have disadvantage on ability checks, attack rolls and saving throws. Your speed is halved.',
    );
    expect(chipExplanation('exhaustion', 6, t)).toBe('You die.');
  });
});

describe('focusAfterRemoval', () => {
  it('moves to the next chip, else the one before', () => {
    expect(focusAfterRemoval(['blinded', 'poisoned', 'prone'], 0, 'poisoned', 'one')).toBe('prone');
    expect(focusAfterRemoval(['blinded', 'poisoned', 'prone'], 0, 'prone', 'one')).toBe('poisoned');
    expect(focusAfterRemoval(['blinded', 'prone'], 1, 'prone', 'one')).toBe('exhaustion');
  });

  it('stays on exhaustion while a level is left, else moves to the chip before', () => {
    expect(focusAfterRemoval(['prone'], 2, 'exhaustion', 'one')).toBe('exhaustion');
    expect(focusAfterRemoval(['prone'], 1, 'exhaustion', 'one')).toBe('prone');
    expect(focusAfterRemoval([], 1, 'exhaustion', 'one')).toBeNull();
  });

  it('leaves exhaustion when all of it goes', () => {
    expect(focusAfterRemoval(['prone'], 4, 'exhaustion', 'all')).toBe('prone');
    expect(focusAfterRemoval([], 4, 'exhaustion', 'all')).toBeNull();
  });

  it('is null when no chip is left or the condition was not there', () => {
    expect(focusAfterRemoval(['prone'], 0, 'prone', 'one')).toBeNull();
    expect(focusAfterRemoval(['prone'], 0, 'blinded', 'one')).toBeNull();
  });
});

describe('afterRemoval', () => {
  it('takes a condition off and keeps exhaustion', () => {
    expect(afterRemoval(['blinded', 'prone'], 3, 'blinded', 'one')).toEqual({ conditions: ['prone'], exhaustion: 3 });
    expect(afterRemoval(['blinded', 'prone'], 3, 'prone', 'all')).toEqual({ conditions: ['blinded'], exhaustion: 3 });
  });

  it('lowers exhaustion by one level, or clears it', () => {
    expect(afterRemoval(['prone'], 3, 'exhaustion', 'one')).toEqual({ conditions: ['prone'], exhaustion: 2 });
    expect(afterRemoval(['prone'], 3, 'exhaustion', 'all')).toEqual({ conditions: ['prone'], exhaustion: 0 });
    expect(afterRemoval([], 1, 'exhaustion', 'one')).toEqual({ conditions: [], exhaustion: 0 });
  });
});

describe('offersRemoveAll', () => {
  it('is only for exhaustion above level 1', () => {
    expect(offersRemoveAll('exhaustion', 2)).toBe(true);
    expect(offersRemoveAll('exhaustion', 1)).toBe(false);
    expect(offersRemoveAll('prone', 3)).toBe(false);
  });
});
