import { describe, expect, it } from 'vitest';
import type { MissingField } from '@/domain/draft';
import { i18n } from '@/i18n/i18n';
import { ref, testLibrary } from '@/rules/testLibrary';
import type { OpenChoice } from '@/rules/derive';
import {
  armorClassFormula,
  backgroundGearText,
  bonusPartText,
  choiceTitle,
  equipmentOptionText,
  equipmentPieceText,
  hitPointsFormula,
  methodStatusText,
  notInLibraryText,
  optionLabelText,
  partStatusText,
  pickCountText,
  startingGoldText,
  stillToDoText,
} from './creationText';

const t = i18n.t;

describe('partStatusText', () => {
  it('says when a part is done or not started', () => {
    expect(partStatusText({ status: 'done' }, t)).toBe('Done');
    expect(partStatusText({ status: 'notStarted' }, t)).toBe('Not started');
    expect(partStatusText({ status: 'unavailable' }, t)).toBe('Not in the library');
  });

  it('counts the open and extra picks of a part', () => {
    expect(partStatusText({ status: 'choices', open: 1, over: 0 }, t)).toBe('1 choice open');
    expect(partStatusText({ status: 'choices', open: 2, over: 1 }, t)).toBe('2 choices open, 1 too many');
    expect(partStatusText({ status: 'choices', open: 0, over: 3 }, t)).toBe('3 too many');
  });

  it('lists the missing abilities by name', () => {
    expect(partStatusText({ status: 'missing', missing: ['dex', 'wis'] }, t)).toBe('Missing: Dexterity, Wisdom');
  });

  it('names every missing field', () => {
    const fields: MissingField[] = ['name', 'race', 'className', 'classLevel', 'save', 'maxHitPoints', 'armorClass', 'speed', 'spells'];
    expect(partStatusText({ status: 'missing', missing: fields }, t)).toBe(
      'Missing: Name, Race, Class name, Level, Save proficiency, Max HP, Armour class, Speed, Spells',
    );
  });
});

describe('methodStatusText', () => {
  const none = { str: null, dex: null, con: null, int: null, wis: null, cha: null };

  it('says nothing for scores entered by hand', () => {
    expect(methodStatusText({ abilityMethod: 'manual', pointBuyBudget: 27, abilityScores: none }, t)).toBe('');
  });

  it('shows the points left of the budget', () => {
    const abilityScores = { ...none, str: 15, dex: 14 };
    expect(methodStatusText({ abilityMethod: 'pointBuy', pointBuyBudget: 30, abilityScores }, t)).toBe(
      'Points left: 14 of 30',
    );
  });

  it('lists the array values still free', () => {
    const abilityScores = { ...none, str: 15, wis: 10 };
    expect(methodStatusText({ abilityMethod: 'standardArray', pointBuyBudget: 27, abilityScores }, t)).toBe(
      'Still free: 14, 13, 12, 8',
    );
  });

  it('says when every array value is used', () => {
    const abilityScores = { str: 8, dex: 15, con: 13, int: 10, wis: 14, cha: 12 };
    expect(methodStatusText({ abilityMethod: 'standardArray', pointBuyBudget: 27, abilityScores }, t)).toBe(
      'Every value is used.',
    );
  });
});

describe('stillToDoText', () => {
  it('names one part', () => {
    expect(stillToDoText(['classes'], t)).toBe('Still to do: Classes');
  });

  it('keeps parts with commas apart', () => {
    expect(stillToDoText(['basics', 'combat'], t)).toBe('Still to do: Name and race · HP, AC and speed');
  });

  it('names the parts whose picks the library lacks', () => {
    expect(notInLibraryText(['class', 'spells'], t)).toBe('Not in the library: Class · Spells');
  });
});

describe('choice texts', () => {
  const skills: OpenChoice = {
    key: 'k#skills',
    source: { id: 'k', name: 'Cleric', level: null },
    classId: 'k',
    spec: { type: 'skill', from: ['history', 'insight'] },
    count: 2,
    picked: ['insight'],
    wasted: [],
    invalid: [],
    options: ['history', 'insight'],
    classSpells: null,
  };

  it('says what to pick, in the singular or plural', () => {
    expect(choiceTitle(skills, t)).toBe('Pick 2 skills');
    expect(choiceTitle({ ...skills, count: 1, spec: { type: 'language', from: 'any' } }, t)).toBe('Pick 1 language');
    const cantrip = { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' } as const;
    expect(choiceTitle({ ...skills, count: 1, spec: cantrip }, t)).toBe('Pick 1 cantrip');
    expect(choiceTitle({ ...skills, count: 1, spec: { ...cantrip, from: { maxLevel: 1 } } }, t)).toBe('Pick 1 spell');
  });

  it('counts the picks and says when there are too many', () => {
    expect(pickCountText(skills, t)).toBe('1 of 2 picked');
    expect(pickCountText({ ...skills, picked: ['a', 'b', 'c'] }, t)).toBe('1 too many');
  });

  it('names an option', () => {
    expect(optionLabelText({ kind: 'skill', skill: 'sleight-of-hand' }, t)).toBe('Sleight of Hand');
    expect(optionLabelText({ kind: 'ability', ability: 'wis' }, t)).toBe('Wisdom');
    expect(optionLabelText({ kind: 'size', size: 'small' }, t)).toBe('Small');
    expect(optionLabelText({ kind: 'name', name: 'Dice set' }, t)).toBe('Dice set');
    expect(optionLabelText({ kind: 'slug', slug: 'dice-set' }, t)).toBe('Dice Set');
    expect(optionLabelText({ kind: 'slug', slug: '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c' }, t)).toBe('A homebrew entry');
  });
});

describe('equipment texts', () => {
  const library = testLibrary();

  it('names items, categories and bundles', () => {
    expect(equipmentPieceText({ kind: 'item', item: 'crossbow-bolt', quantity: 20 }, library, t)).toBe('Crossbow bolts ×20');
    expect(equipmentPieceText({ kind: 'item', item: 'unknown-thing', quantity: 1 }, library, t)).toBe('Unknown Thing');
    expect(equipmentPieceText({ kind: 'item', item: '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c', quantity: 2 }, library, t)).toBe('A homebrew entry ×2');
    expect(equipmentPieceText({ kind: 'category', weapon: 'martial', quantity: 2 }, library, t)).toBe('Any martial weapon ×2');
    expect(equipmentPieceText({ kind: 'category', weapon: 'simple', range: 'melee', quantity: 1 }, library, t)).toBe(
      'Any simple melee weapon',
    );
    expect(equipmentPieceText({ kind: 'category', category: 'holy-symbol' }, library, t)).toBe('A holy symbol');
    expect(equipmentPieceText({ kind: 'text', name: 'A lucky charm' }, library, t)).toBe('A lucky charm');
    expect(
      equipmentOptionText(
        {
          kind: 'bundle',
          items: [
            { kind: 'item', item: 'crossbow-light', quantity: 1 },
            { kind: 'item', item: 'crossbow-bolt', quantity: 20 },
          ],
        },
        library,
        t,
      ),
    ).toBe('Crossbow, light, Crossbow bolts ×20');
  });

  it('says how to roll the starting gold', () => {
    expect(startingGoldText({ dice: '5d4', times: 10 }, t)).toBe('Roll 5d4 × 10 gp.');
    expect(startingGoldText({ dice: '5d4', times: 1 }, t)).toBe('Roll 5d4 gp.');
  });

  it('lists the background gear and coins', () => {
    const dockhand = library.get(ref('background', 'dockhand'));
    if (dockhand?.type !== 'background') {
      throw new Error('No test background.');
    }
    expect(backgroundGearText(dockhand.entry, t)).toBe('Rope, Tarred gloves, Belt pouch, 10 gp');
    expect(backgroundGearText({ startingEquipment: [{ name: 'Torch', item: null, quantity: 10 }], startingCoins: { cp: 5, sp: 0, ep: 0, gp: 0, pp: 0 } }, t)).toBe(
      'Torch ×10, 5 cp',
    );
  });
});

describe('formula texts', () => {
  it('shows a bonus with its source', () => {
    expect(bonusPartText({ source: { id: 'e', name: 'Elf', level: null }, bonus: 2, key: 'e#0', movable: true })).toBe('+2 Elf');
  });

  it('shows the hit points of level 1 and any other bonus', () => {
    expect(hitPointsFormula(9, [{ level: 1, die: 'd8', gained: 9 }], 1, t)).toBe('Hit die 8, Constitution +1');
    expect(hitPointsFormula(10, [{ level: 1, die: 'd8', gained: 7 }], -1, t)).toBe('Hit die 8, Constitution -1, Other +3');
  });

  it('shows the armour class parts', () => {
    expect(
      armorClassFormula(
        [
          { kind: 'unarmored', value: 10 },
          { kind: 'ability', ability: 'dex', value: 3 },
        ],
        t,
      ),
    ).toBe('Unarmoured 10, Dexterity +3');
    expect(
      armorClassFormula(
        [
          { kind: 'armor', name: 'Leather armor', value: 11 },
          { kind: 'shield', name: 'Shield', value: 2 },
          { kind: 'formula', source: 'Unarmoured Defence', value: 10 },
          { kind: 'bonus', source: 'Defence', value: 1 },
          { kind: 'magic', name: 'Ring', value: 1 },
        ],
        t,
      ),
    ).toBe('Leather armor 11, Shield +2, Unarmoured Defence 10, Defence +1, Ring +1');
  });
});
