import { describe, expect, it } from 'vitest';
import { actionGroups } from '@/actions/actionsView';
import { newBuild, newCharacter, type BuildLevel } from '@/domain/character';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import type { AutomatedCharacter } from './derive';
import { materializeWithSheet } from './materialize';
import { testName } from './testLibrary';

const t = i18n.t;
const rules = coreRules();

function levels(from: number, count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: from + index,
    hitPoints: from + index === 1 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

describe('Second Wind in the SRD pack', () => {
  it('heals 1d10 plus the fighter level, not the character level, as its row says', () => {
    const character: AutomatedCharacter = {
      ...newCharacter({ id: 'fighter', campaignId: 'k1', name: testName('Fighter'), now: 1 }),
      build: {
        ...newBuild({ str: 16, dex: 14, con: 14, int: 10, wis: 14, cha: 8 }),
        race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
        classes: [
          { class: refIn(rules, 'class', 'fighter'), subclass: null, levels: levels(1, 3), spellsKnown: [] },
          { class: refIn(rules, 'class', 'druid'), subclass: null, levels: levels(4, 2), spellsKnown: [] },
        ],
      },
    };
    const { character: stored, sheet } = materializeWithSheet(character, rules.library, []);
    if (sheet === null) {
      throw new Error('The fighter is filled in from the rules.');
    }
    expect(sheet.actions.find((line) => line.name === 'Second Wind')).toMatchObject({
      type: 'bonus',
      heal: { dice: '1d10', flat: 3, perSlotLevel: false },
      notes: [],
    });
    const row = actionGroups(sheet, stored.resources, t)
      .flatMap((group) => group.rows)
      .find((each) => each.name === 'Second Wind');
    expect(row?.details).toEqual(['Hit points regained: 1d10 + 3']);
  });
});
