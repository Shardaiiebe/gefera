import { describe, expect, it } from 'vitest';
import { newCharacter } from '@/domain/character';
import { i18n } from '@/i18n/i18n';
import { testLibrary, testName } from '@/rules/testLibrary';
import { changedSinceLevelUp, chainTarget, canLevelUp, withAddedXp, xpStatus } from './levelling';
import { averageText, countText, dialogTitle, levelledUpAtText, prerequisitesText, refusalText, stepPickCount, summaryRowText, xpText } from './levelUpText';

const t = i18n.t;
const library = testLibrary();

describe('xpStatus', () => {
  it('says a level up is due once the XP reach the next level', () => {
    expect(xpStatus(2700, 3)).toEqual({ xp: 2700, next: 2700, nextLevel: 4, due: true });
    expect(xpStatus(2700, 4)).toEqual({ xp: 2700, next: 6500, nextLevel: 5, due: false });
    expect(xpStatus(400000, 20)).toEqual({ xp: 400000, next: null, nextLevel: 21, due: false });
  });

  it('reads as the XP and what the next level needs', () => {
    expect(xpText(xpStatus(2700, 4), t)).toBe('2,700 XP · 6,500 for level 5');
    expect(xpText(xpStatus(355000, 20), t)).toBe('355,000 XP');
  });

  it('adds XP up to the limit', () => {
    expect(withAddedXp(2600, 100)).toBe(2700);
    expect(withAddedXp(999_000, 5000)).toBe(999_999);
  });
});

describe('levelling', () => {
  it('stops at level 20', () => {
    expect(canLevelUp(19)).toBe(true);
    expect(canLevelUp(20)).toBe(false);
  });

  it('chains level-ups until the starting level is reached', () => {
    expect(chainTarget(4, 1)).toBe(4);
    expect(chainTarget(4, 3)).toBe(4);
    expect(chainTarget(4, 4)).toBeNull();
    expect(chainTarget(null, 1)).toBeNull();
  });

  it('knows whether the character changed after its last level-up', () => {
    const snapshot = { level: 2, at: 50, before: newCharacter({ id: 'c', campaignId: 'k', name: testName('Veylan'), now: 1 }) };
    expect(changedSinceLevelUp({ updatedAt: 50, lastLevelUp: null })).toBe(false);
    expect(changedSinceLevelUp({ updatedAt: 50, lastLevelUp: snapshot })).toBe(false);
    expect(changedSinceLevelUp({ updatedAt: 51, lastLevelUp: snapshot })).toBe(true);
    expect(changedSinceLevelUp({ updatedAt: 49, lastLevelUp: snapshot })).toBe(true);
  });
});

describe('level-up text', () => {
  it('titles the dialog by level, with the target in a chain', () => {
    expect(dialogTitle(5, null, t)).toBe('Level 5');
    expect(dialogTitle(2, 4, t)).toBe('Level 2 of 4');
  });

  it('works out the average hit points with Constitution', () => {
    const step = { kind: 'hitPoints' as const, id: 'hitPoints' as const, die: 'd8' as const, average: 5 };
    expect(averageText({ ...step, constitution: 1 }, t)).toBe('Average: 5 + 1 Constitution = 6');
    expect(averageText({ ...step, constitution: -1 }, t)).toBe('Average: 5 − 1 Constitution = 4');
    expect(averageText({ ...step, constitution: 0 }, t)).toBe('Average: 5 = 5');
  });

  it('says why a step cannot go on', () => {
    expect(refusalText({ kind: 'roll', max: 8 }, library, t)).toBe('Enter a number from 1 to 8.');
    expect(refusalText({ kind: 'different' }, library, t)).toBe('Pick two different scores.');
    expect(refusalText({ kind: 'overCap' }, library, t)).toBe("A score can't go above 20.");
  });

  it('names a homebrew pick the library lacks as a name after a colon and in lower case within a sentence', () => {
    const choice = {
      key: 'k',
      source: { id: 's', name: 'Adept', level: null },
      classId: null,
      spec: { type: 'feat' as const, from: 'any' as const },
      count: 1,
      picked: ['3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c'],
      wasted: [],
      invalid: [],
      options: null,
      classSpells: null,
    };
    expect(summaryRowText({ kind: 'choice', choice }, library, t)).toBe('Adept: A homebrew entry');
    expect(summaryRowText({ kind: 'swap', choice, out: '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c', in: 'watchful' }, library, t)).toMatch(/^Adept: A homebrew entry → /);
    expect(refusalText({ kind: 'replace', choice, pick: '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c' }, library, t)).toBe('Replace a homebrew entry.');
  });

  it('names the multiclass prerequisites', () => {
    expect(prerequisitesText([[{ ability: 'str', min: 13 }], [{ ability: 'dex', min: 13 }]], t)).toBe('Strength 13 or Dexterity 13');
    expect(prerequisitesText([[{ ability: 'str', min: 13 }, { ability: 'cha', min: 13 }]], t)).toBe('Strength 13 and Charisma 13');
  });

  it('writes each summary row', () => {
    const text = (row: Parameters<typeof summaryRowText>[0]) => summaryRowText(row, library, t);
    expect(text({ kind: 'maxHitPoints', from: 27, to: 33 })).toBe('+6 Max HP, 27 → 33');
    expect(text({ kind: 'features', names: ['Destroy Undead'] })).toBe('New: Destroy Undead');
    expect(text({ kind: 'spells', names: ['Blink', 'Dispel Magic'] })).toBe('Spells: Blink, Dispel Magic');
    expect(text({ kind: 'slots', slots: [{ level: 3, count: 2 }] })).toBe('Spell slots: level 3 × 2');
    expect(text({ kind: 'cantrips', name: 'Cleric', from: 3, to: 4 })).toBe('Cleric cantrips known: 3 → 4');
    expect(text({ kind: 'improvement', bonuses: [{ ability: 'wis', bonus: 1 }, { ability: 'con', bonus: 1 }] })).toBe(
      'Ability scores: Wisdom +1, Constitution +1',
    );
    expect(text({ kind: 'feat', name: 'Gift of the Deep' })).toBe('Feat: Gift of the Deep');
    expect(
      text({
        kind: 'choice',
        choice: { key: 'k', source: { id: 's', name: 'Gift of the Deep', level: null }, classId: null, spec: { type: 'ability', from: ['wis'], bonus: 1, distinct: false }, count: 1, picked: ['wis'], wasted: [], invalid: [], options: null, classSpells: null },
      }),
    ).toBe('Gift of the Deep: Wisdom');
    expect(
      text({
        kind: 'choice',
        choice: {
          key: 'k',
          source: { id: 's', name: 'Sturdy', level: null },
          classId: null,
          spec: { type: 'feature', from: ['sturdy-str', 'sturdy-con'] },
          count: 1,
          picked: ['sturdy-con'],
          wasted: [],
          invalid: [],
          options: null,
          classSpells: null,
        },
      }),
    ).toBe('Sturdy: Constitution');
    expect(text({ kind: 'proficiencyBonus', value: 3 })).toBe('Proficiency bonus +3');
    expect(text({ kind: 'prepare' })).toBe('Prepare spells on the Spells tab.');
  });

  it('counts only the picks the spells step asks for', () => {
    const count = (line: { have: number; max: number }, picked: number) => countText(stepPickCount(line, picked), t);
    expect(count({ have: 3, max: 4 }, 0)).toBe('0 of 1 picked');
    expect(count({ have: 4, max: 4 }, 1)).toBe('1 of 1 picked');
    expect(count({ have: 2, max: 5 }, 0)).toBe('0 of 3 picked');
    expect(count({ have: 4, max: 5 }, 2)).toBe('2 of 3 picked');
    expect(count({ have: 6, max: 4 }, 3)).toBe('2 too many');
  });

  it('dates the last level-up', () => {
    expect(levelledUpAtText(Date.UTC(2026, 11, 6, 12), t)).toMatch(/^Levelled up on .*2026.*\.$/);
  });
});
