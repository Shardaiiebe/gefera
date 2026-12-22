import { describe, expect, it } from 'vitest';
import type { CharacterClass } from './character';
import type { DraftClass } from './draft';
import {
  addClass,
  canAddClass,
  changeClass,
  nextProficiency,
  parseClassLevelField,
  parseMethodScoreField,
  parseNameField,
  parseOptionalNameField,
  parseOptionalNumberField,
  parseBonusField,
  parsePointBuyBudgetField,
  parseNumberField,
  parseTextField,
  parseWeightField,
  removeClass,
} from './characterInput';

const wizard: CharacterClass = { name: 'Wizard', level: 12 };
const cleric: CharacterClass = { name: 'Cleric', level: 8 };

describe('parseNumberField', () => {
  it('returns the value in range', () => {
    expect(parseNumberField('14', { min: 1, max: 30 })).toEqual({ ok: true, value: 14 });
  });

  it('returns a range issue otherwise', () => {
    const issue = { kind: 'range', min: 1, max: 30 };
    expect(parseNumberField('31', { min: 1, max: 30 })).toEqual({ ok: false, issue });
    expect(parseNumberField('', { min: 1, max: 30 })).toEqual({ ok: false, issue });
  });
});

describe('parseBonusField', () => {
  it('takes a bonus with or without its plus sign, and a minus', () => {
    expect(parseBonusField('+2', { min: -20, max: 40 })).toEqual({ ok: true, value: 2 });
    expect(parseBonusField(' 2 ', { min: -20, max: 40 })).toEqual({ ok: true, value: 2 });
    expect(parseBonusField('-1', { min: -20, max: 40 })).toEqual({ ok: true, value: -1 });
  });

  it('returns a range issue for a lone or doubled sign', () => {
    const issue = { kind: 'range', min: -20, max: 40 };
    expect(parseBonusField('+', { min: -20, max: 40 })).toEqual({ ok: false, issue });
    expect(parseBonusField('++2', { min: -20, max: 40 })).toEqual({ ok: false, issue });
    expect(parseBonusField('+-2', { min: -20, max: 40 })).toEqual({ ok: false, issue });
  });
});

describe('parseWeightField', () => {
  it('returns hundredths of a pound', () => {
    expect(parseWeightField('0.05')).toEqual({ ok: true, value: 5 });
    expect(parseWeightField('12.5')).toEqual({ ok: true, value: 1_250 });
  });

  it('returns a range issue in pounds otherwise', () => {
    const issue = { kind: 'range', min: 0, max: 9_999.99 };
    expect(parseWeightField('10000')).toEqual({ ok: false, issue });
    expect(parseWeightField('1.234')).toEqual({ ok: false, issue });
    expect(parseWeightField('')).toEqual({ ok: false, issue });
  });
});

describe('parseNameField', () => {
  it('trims a valid name', () => {
    expect(parseNameField('  Veylan ')).toEqual({ ok: true, value: 'Veylan' });
  });

  it('reports empty and too long names', () => {
    expect(parseNameField('  ')).toEqual({ ok: false, issue: { kind: 'empty' } });
    expect(parseNameField('a'.repeat(101))).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });
});

describe('parseTextField', () => {
  it('trims and allows empty text', () => {
    expect(parseTextField('  Half-elf ', 100)).toEqual({ ok: true, value: 'Half-elf' });
    expect(parseTextField('   ', 100)).toEqual({ ok: true, value: '' });
  });

  it('accepts the maximum length and rejects one more', () => {
    expect(parseTextField('a'.repeat(100), 100).ok).toBe(true);
    expect(parseTextField('a'.repeat(101), 100)).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });

  it('measures the length after trimming', () => {
    expect(parseTextField(` ${'a'.repeat(100)} `, 100).ok).toBe(true);
  });
});

describe('parseClassLevelField', () => {
  it('accepts a level that makes the total exactly 20', () => {
    expect(parseClassLevelField([wizard, cleric], 1, '8', parseNumberField)).toEqual({ ok: true, value: 8 });
    expect(parseClassLevelField([wizard, cleric], 0, '12', parseNumberField)).toEqual({ ok: true, value: 12 });
  });

  it('rejects a level that makes the total 21', () => {
    expect(parseClassLevelField([wizard, cleric], 1, '9', parseNumberField)).toEqual({
      ok: false,
      issue: { kind: 'totalLevel', max: 20 },
    });
  });

  it('checks the single-level range first', () => {
    expect(parseClassLevelField([wizard], 0, '21', parseNumberField)).toEqual({
      ok: false,
      issue: { kind: 'range', min: 1, max: 20 },
    });
    expect(parseClassLevelField([wizard], 0, '0', parseNumberField).ok).toBe(false);
  });

  it('accepts level 20 for a single class', () => {
    expect(parseClassLevelField([{ name: '', level: 1 }], 0, '20', parseNumberField)).toEqual({ ok: true, value: 20 });
  });
});

describe('canAddClass and addClass', () => {
  it('allows adding a row below total level 20', () => {
    const classes = [wizard, { name: 'Cleric', level: 7 }];
    expect(canAddClass(classes)).toBe(true);
    expect(addClass(classes, 1)).toEqual([wizard, { name: 'Cleric', level: 7 }, { name: '', level: 1 }]);
  });

  it('blocks adding a row at total level 20', () => {
    expect(canAddClass([wizard, cleric])).toBe(false);
    expect(addClass([wizard, cleric], 1)).toEqual([wizard, cleric]);
  });
});

describe('removeClass', () => {
  it('removes the row at the index', () => {
    expect(removeClass([wizard, cleric], 0)).toEqual([cleric]);
  });

  it('keeps the last row', () => {
    expect(removeClass([wizard], 0)).toEqual([wizard]);
  });
});

describe('changeClass', () => {
  it('patches one row without touching the input', () => {
    const classes = [wizard, cleric];
    expect(changeClass(classes, 1, { level: 3 })).toEqual([wizard, { name: 'Cleric', level: 3 }]);
    expect(classes[1]).toEqual(cleric);
  });
});

describe('nextProficiency', () => {
  it('cycles none, proficient, expertise, none', () => {
    expect(nextProficiency('none')).toBe('proficient');
    expect(nextProficiency('proficient')).toBe('expertise');
    expect(nextProficiency('expertise')).toBe('none');
  });
});

describe('parseOptionalNumberField', () => {
  it('clears to null on empty text', () => {
    expect(parseOptionalNumberField('', { min: 1, max: 30 })).toEqual({ ok: true, value: null });
    expect(parseOptionalNumberField('  ', { min: 1, max: 30 })).toEqual({ ok: true, value: null });
  });

  it('otherwise parses like parseNumberField', () => {
    expect(parseOptionalNumberField('14', { min: 1, max: 30 })).toEqual({ ok: true, value: 14 });
    expect(parseOptionalNumberField('0', { min: 1, max: 30 })).toEqual({
      ok: false,
      issue: { kind: 'range', min: 1, max: 30 },
    });
  });
});

describe('parseOptionalNameField', () => {
  it('clears to an empty name on empty text', () => {
    expect(parseOptionalNameField('  ')).toEqual({ ok: true, value: '' });
  });

  it('otherwise parses like parseNameField', () => {
    expect(parseOptionalNameField(' Veylan ')).toEqual({ ok: true, value: 'Veylan' });
    expect(parseOptionalNameField('a'.repeat(101))).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });
});

describe('class rows of a draft', () => {
  const empty: DraftClass = { name: '', level: null };

  it('clears a level to null', () => {
    expect(parseClassLevelField([wizard, empty], 1, '', parseOptionalNumberField)).toEqual({ ok: true, value: null });
  });

  it('counts empty levels as 0 towards the total', () => {
    expect(parseClassLevelField([empty, empty], 0, '20', parseOptionalNumberField)).toEqual({ ok: true, value: 20 });
    expect(parseClassLevelField([wizard, empty, cleric], 1, '1', parseOptionalNumberField)).toEqual({
      ok: false,
      issue: { kind: 'totalLevel', max: 20 },
    });
  });

  it('adds a row with an empty level', () => {
    expect(addClass([empty], null)).toEqual([empty, empty]);
  });

  it('allows at most 20 rows', () => {
    const nineteen = Array.from({ length: 19 }, () => empty);
    expect(canAddClass(nineteen)).toBe(true);
    expect(canAddClass([...nineteen, empty])).toBe(false);
    expect(addClass([...nineteen, empty], null)).toHaveLength(20);
  });

  it('blocks adding a row at total level 20 even with empty rows', () => {
    expect(canAddClass([wizard, cleric, empty])).toBe(false);
  });
});

describe('parseMethodScoreField', () => {
  const none = { str: null, dex: null, con: null, int: null, wis: null, cha: null };
  const array = { abilityMethod: 'standardArray', pointBuyBudget: 27 } as const;
  const pointBuy = { abilityMethod: 'pointBuy', pointBuyBudget: 27 } as const;

  it('allows clearing a score with any method', () => {
    expect(parseMethodScoreField(' ', array, { ...none, str: 15 }, 'str')).toEqual({ ok: true, value: null });
  });

  it('keeps the range of 1 to 30 when entering scores by hand', () => {
    const manual = { abilityMethod: 'manual', pointBuyBudget: 27 } as const;
    expect(parseMethodScoreField('30', manual, none, 'str')).toEqual({ ok: true, value: 30 });
    expect(parseMethodScoreField('31', manual, none, 'str')).toEqual({
      ok: false,
      issue: { kind: 'range', min: 1, max: 30 },
    });
  });

  it('refuses a standard array value in use', () => {
    expect(parseMethodScoreField('15', array, { ...none, dex: 15 }, 'str')).toEqual({
      ok: false,
      issue: { kind: 'arrayValueUsed', value: 15 },
    });
    expect(parseMethodScoreField('14', array, { ...none, dex: 15 }, 'str')).toEqual({ ok: true, value: 14 });
  });

  it('refuses a value outside the standard array', () => {
    expect(parseMethodScoreField('9', array, none, 'str')).toEqual({
      ok: false,
      issue: { kind: 'notInArray', values: [15, 14, 13, 12, 10, 8] },
    });
  });

  it('refuses a point-buy score out of range or over the budget', () => {
    const spent = { ...none, str: 15, dex: 15, con: 15 };
    expect(parseMethodScoreField('16', pointBuy, none, 'str')).toEqual({
      ok: false,
      issue: { kind: 'range', min: 8, max: 15 },
    });
    expect(parseMethodScoreField('9', pointBuy, spent, 'int')).toEqual({ ok: false, issue: { kind: 'pointBudget' } });
    expect(parseMethodScoreField('8', pointBuy, spent, 'int')).toEqual({ ok: true, value: 8 });
  });
});

describe('parsePointBuyBudgetField', () => {
  const spent = { str: 15, dex: 14, con: null, int: null, wis: null, cha: null };

  it('accepts a budget from the points spent up to 99', () => {
    expect(parsePointBuyBudgetField('16', spent)).toEqual({ ok: true, value: 16 });
    expect(parsePointBuyBudgetField('99', spent)).toEqual({ ok: true, value: 99 });
  });

  it('refuses a budget below the points spent', () => {
    expect(parsePointBuyBudgetField('15', spent)).toEqual({ ok: false, issue: { kind: 'budgetBelowSpent' } });
  });

  it('refuses a budget out of range or empty', () => {
    const issue = { kind: 'range', min: 0, max: 99 };
    expect(parsePointBuyBudgetField('100', spent)).toEqual({ ok: false, issue });
    expect(parsePointBuyBudgetField('', spent)).toEqual({ ok: false, issue });
  });
});
