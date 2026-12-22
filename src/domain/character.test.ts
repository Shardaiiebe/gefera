import { describe, expect, it } from 'vitest';
import { ABILITIES } from '@/rules/abilities';
import { totalLevel } from '@/rules/level';
import { SKILL_IDS } from '@/rules/skills';
import {
  CHARACTER_LIMITS,
  isWholeInRange,
  lacksCountsFor,
  lacksExtraSlots,
  lacksFormHitPoints,
  lacksPlayFields,
  lacksRecentForms,
  lacksStatePicks,
  lacksStates,
  lacksToolAbility,
  newCharacter,
  upgradeCharacterV1,
  upgradeCharacterV2,
  upgradeCharacterV3,
  upgradeCharacterV6,
  upgradeCharacterV7,
  upgradeCharacterV8,
  upgradeCharacterV9,
  upgradeCharacterV10,
  upgradeCharacterV11,
  upgradeProficienciesV1,
  type CharacterV3,
  type Proficiencies,
  type ProficienciesV1,
  type CharacterV1,
  type CharacterV2,
  type Range,
} from './character';
import { parseName } from './name';
import type { Spell } from './play';

const NO_PLAY = {
  spells: [],
  spellSlots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
  pactSlots: { count: 0, level: 1, used: 0 },
  resources: [],
  hitDice: { d6: { max: 0, used: 0 }, d8: { max: 0, used: 0 }, d10: { max: 0, used: 0 }, d12: { max: 0, used: 0 } },
  deathSaves: { successes: 0, failures: 0 },
  conditions: [],
  exhaustion: 0,
  concentration: null,
  states: [],
  statePicks: {},
  extraSlots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  formHitPoints: null,
  recentForms: [],
};

function within(value: number, range: Range): boolean {
  return value >= range.min && value <= range.max;
}

const name = parseName('Veylan');
if (!name.ok) {
  throw new Error('Invalid test name');
}

describe('newCharacter', () => {
  const character = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1_000 });

  it('fills in the defaults', () => {
    expect(character).toEqual({
      id: 'c1',
      campaignId: 'k1',
      name: 'Veylan',
      race: '',
      classes: [{ name: '', level: 1 }],
      abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      saveProficiencies: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
      skills: Object.fromEntries(SKILL_IDS.map((skill) => [skill, 'none'])),
      hitPoints: { current: 1, max: 1, temporary: 0 },
      armorClass: 10,
      speed: 30,
      archived: false,
      proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
      attunementLimit: 3,
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      ...NO_PLAY,
      build: null,
      overrides: {
        maxHitPoints: null,
        armorClass: null,
        speed: null,
        initiative: null,
        abilityScores: {},
        saveProficiencies: {},
        skills: {},
        spellSlots: {},
        resources: {},
        spellAttack: {},
        spellDc: {},
      },
      xp: 0,
      details: {
        alignment: '',
        personalityTraits: '',
        ideals: '',
        bonds: '',
        flaws: '',
        age: '',
        height: '',
        weight: '',
        eyes: '',
        skin: '',
        hair: '',
        deity: '',
        backstory: '',
      },
      spellSets: [],
      lastLevelUp: null,
      createdAt: 1_000,
      updatedAt: 1_000,
    });
  });

  it('has a value for every ability and every skill', () => {
    expect(Object.keys(character.abilityScores)).toEqual([...ABILITIES]);
    expect(Object.keys(character.saveProficiencies)).toEqual([...ABILITIES]);
    expect(Object.keys(character.skills)).toEqual([...SKILL_IDS]);
  });

  it('stays within the limits', () => {
    expect(totalLevel(character.classes)).toBeLessThanOrEqual(CHARACTER_LIMITS.totalLevelMax);
    expect(character.classes.every((entry) => within(entry.level, CHARACTER_LIMITS.classLevel))).toBe(true);
    expect(ABILITIES.every((ability) => within(character.abilityScores[ability], CHARACTER_LIMITS.abilityScore))).toBe(
      true,
    );
    expect(within(character.hitPoints.current, CHARACTER_LIMITS.hitPoints.current)).toBe(true);
    expect(within(character.hitPoints.max, CHARACTER_LIMITS.hitPoints.max)).toBe(true);
    expect(within(character.hitPoints.temporary, CHARACTER_LIMITS.hitPoints.temporary)).toBe(true);
    expect(within(character.armorClass, CHARACTER_LIMITS.armorClass)).toBe(true);
    expect(within(character.speed, CHARACTER_LIMITS.speed)).toBe(true);
    expect(within(character.attunementLimit, CHARACTER_LIMITS.attunementLimit)).toBe(true);
  });

  it('gives each character its own nested objects', () => {
    const other = newCharacter({ id: 'c2', campaignId: 'k1', name: name.name, now: 1_000 });
    expect(other.abilityScores).not.toBe(character.abilityScores);
    expect(other.classes).not.toBe(character.classes);
    expect(other.proficiencies).not.toBe(character.proficiencies);
    expect(other.proficiencies.tools).not.toBe(character.proficiencies.tools);
    expect(other.proficiencies.languages).not.toBe(character.proficiencies.languages);
    expect(other.proficiencies.armor).not.toBe(character.proficiencies.armor);
    expect(other.proficiencies.weapons).not.toBe(character.proficiencies.weapons);
    expect(other.coins).not.toBe(character.coins);
    expect(other.spellSlots).not.toBe(character.spellSlots);
    expect(other.spellSlots[0]).not.toBe(character.spellSlots[0]);
    expect(other.hitDice.d8).not.toBe(character.hitDice.d8);
    expect(other.resources).not.toBe(character.resources);
    expect(other.deathSaves).not.toBe(character.deathSaves);
  });
});

describe('upgradeCharacterV3', () => {
  const base = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const v3: CharacterV3 = {
    id: base.id,
    campaignId: base.campaignId,
    name: base.name,
    race: 'Half-elf',
    classes: [{ name: 'Cleric', level: 5 }],
    abilityScores: base.abilityScores,
    saveProficiencies: base.saveProficiencies,
    skills: base.skills,
    hitPoints: { current: 20, max: 38, temporary: 2 },
    armorClass: 16,
    speed: 30,
    archived: true,
    proficiencies: base.proficiencies,
    attunementLimit: 4,
    coins: { ...base.coins, gp: 9 },
    createdAt: 1_000,
    updatedAt: 2_000,
  };

  it('adds empty play fields and keeps everything else', () => {
    expect(upgradeCharacterV3(v3)).toEqual({ ...v3, ...NO_PLAY });
  });

  it('keeps play fields a row already has', () => {
    const row = { ...v3, exhaustion: 2, conditions: ['prone' as const] };

    expect(upgradeCharacterV3(row)).toEqual({ ...v3, ...NO_PLAY, exhaustion: 2, conditions: ['prone'] });
  });

  it('tells whether a row lacks any play field', () => {
    expect(lacksPlayFields(v3)).toBe(true);
    expect(lacksPlayFields({ ...v3, ...NO_PLAY, concentration: undefined })).toBe(false);
    expect(lacksPlayFields(upgradeCharacterV3(v3))).toBe(false);
    expect(lacksPlayFields({ ...v3, ...NO_PLAY, spells: undefined })).toBe(false);
    const withoutHitDice = Object.fromEntries(
      Object.entries(upgradeCharacterV3(v3)).filter(([key]) => key !== 'hitDice'),
    );
    expect(lacksPlayFields(withoutHitDice)).toBe(true);
  });
});

describe('upgradeCharacterV6', () => {
  const { states, statePicks, lastLevelUp, ...stored } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const before = { ...stored, name: name.name };

  it('puts a character and its level-up snapshot in no state, and keeps everything else', () => {
    expect(states).toEqual([]);
    expect(statePicks).toEqual({});
    expect(lastLevelUp).toBeNull();
    expect(upgradeCharacterV6({ ...stored, lastLevelUp: null })).toEqual({ ...stored, states: [], lastLevelUp: null });
    expect(upgradeCharacterV6({ ...stored, lastLevelUp: { before, level: 3, at: 9 } })).toEqual({
      ...stored,
      states: [],
      lastLevelUp: { before: { ...before, states: [] }, level: 3, at: 9 },
    });
  });

  it('keeps the states a row already has, and tells whether a row lacks them', () => {
    const row = { ...stored, lastLevelUp: null, states: ['x#raging'] };
    expect(upgradeCharacterV6(row)).toEqual(row);
    expect(lacksStates(stored)).toBe(true);
    expect(lacksStates(row)).toBe(false);
  });
});

describe('upgradeCharacterV7', () => {
  const { statePicks, lastLevelUp, ...stored } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const before = { ...stored, name: name.name };

  it('gives a character and its level-up snapshot no state picks, and keeps everything else', () => {
    expect(statePicks).toEqual({});
    expect(lastLevelUp).toBeNull();
    expect(upgradeCharacterV7({ ...stored, lastLevelUp: null })).toEqual({ ...stored, statePicks: {}, lastLevelUp: null });
    expect(upgradeCharacterV7({ ...stored, lastLevelUp: { before, level: 3, at: 9 } })).toEqual({
      ...stored,
      statePicks: {},
      lastLevelUp: { before: { ...before, statePicks: {} }, level: 3, at: 9 },
    });
  });

  it('keeps the picks a row already has, and tells whether a row lacks them', () => {
    const row = { ...stored, lastLevelUp: null, states: ['x#form'], statePicks: { 'x#form': 'x-form-bite' } };
    expect(upgradeCharacterV7(row)).toEqual(row);
    expect(lacksStatePicks(stored)).toBe(true);
    expect(lacksStatePicks(row)).toBe(false);
  });
});

describe('upgradeCharacterV8', () => {
  const { lastLevelUp, ...before } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const bless: Spell = {
    id: 's1',
    name: 'Bless',
    level: 1,
    prepared: true,
    alwaysPrepared: false,
    concentration: true,
    ritual: false,
    notes: '',
    libraryRef: null,
    source: null,
    countsFor: null,
  };
  const { countsFor, ...storedBless } = bless;
  const cure: Spell = { ...bless, id: 's2', name: 'Cure Wounds', countsFor: 'srd-5.1:class:cleric' };

  it('leaves the class of every spell to the rules, in the level-up snapshot too, and keeps everything else', () => {
    expect(countsFor).toBeNull();
    expect(lastLevelUp).toBeNull();
    const snapshot = { before: { ...before, spells: [storedBless] }, level: 3, at: 9 };
    expect(upgradeCharacterV8({ ...before, spells: [storedBless], lastLevelUp: snapshot })).toEqual({
      ...before,
      spells: [bless],
      lastLevelUp: { ...snapshot, before: { ...before, spells: [bless] } },
    });
  });

  it('keeps the class a spell already counts for, so the upgrade can run twice', () => {
    const upgraded = upgradeCharacterV8({ ...before, spells: [storedBless, cure], lastLevelUp: null });
    expect(upgraded).toEqual({ ...before, spells: [bless, cure], lastLevelUp: null });
    expect(upgradeCharacterV8(upgraded)).toEqual(upgraded);
  });

  it('keeps a character without spells as it is', () => {
    expect(upgradeCharacterV8({ ...before, lastLevelUp: null })).toEqual({ ...before, lastLevelUp: null });
  });

  it('tells whether a row or its level-up snapshot has a spell without the class it counts for', () => {
    const snapshot = { before: { ...before, spells: [storedBless] }, level: 3, at: 9 };
    expect(lacksCountsFor({ spells: [], lastLevelUp: null })).toBe(false);
    expect(lacksCountsFor({ spells: [cure, storedBless], lastLevelUp: null })).toBe(true);
    expect(lacksCountsFor({ spells: [bless, cure], lastLevelUp: null })).toBe(false);
    expect(lacksCountsFor({ spells: [bless], lastLevelUp: snapshot })).toBe(true);
    expect(lacksCountsFor({ spells: [bless], lastLevelUp: { ...snapshot, before: { ...before, spells: [cure] } } })).toBe(false);
  });
});

describe('upgradeCharacterV9', () => {
  const { extraSlots, lastLevelUp, ...stored } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const before = { ...stored, name: name.name };

  it('gives a character and its level-up snapshot no extra slots, and keeps everything else', () => {
    expect(extraSlots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(lastLevelUp).toBeNull();
    expect(upgradeCharacterV9({ ...stored, lastLevelUp: null })).toEqual({ ...stored, extraSlots, lastLevelUp: null });
    expect(upgradeCharacterV9({ ...stored, lastLevelUp: { before, level: 3, at: 9 } })).toEqual({
      ...stored,
      extraSlots,
      lastLevelUp: { before: { ...before, extraSlots }, level: 3, at: 9 },
    });
  });

  it('keeps the extra slots a row already has, and tells whether a row lacks them', () => {
    const row = { ...stored, lastLevelUp: null, extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0] };
    expect(upgradeCharacterV9(row)).toEqual(row);
    expect(lacksExtraSlots(stored)).toBe(true);
    expect(lacksExtraSlots(row)).toBe(false);
  });
});

describe('upgradeCharacterV10', () => {
  const { formHitPoints, lastLevelUp, ...stored } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const before = { ...stored, name: name.name };

  it('puts a character and its level-up snapshot in no form, and keeps everything else', () => {
    expect(formHitPoints).toBeNull();
    expect(lastLevelUp).toBeNull();
    expect(upgradeCharacterV10({ ...stored, lastLevelUp: null })).toEqual({ ...stored, formHitPoints: null, lastLevelUp: null });
    expect(upgradeCharacterV10({ ...stored, lastLevelUp: { before, level: 3, at: 9 } })).toEqual({
      ...stored,
      formHitPoints: null,
      lastLevelUp: { before: { ...before, formHitPoints: null }, level: 3, at: 9 },
    });
  });

  it('keeps the form pool a row already has, and tells whether a row lacks it', () => {
    const row = { ...stored, lastLevelUp: null, formHitPoints: { current: 12 } };
    expect(upgradeCharacterV10(row)).toEqual(row);
    expect(lacksFormHitPoints(stored)).toBe(true);
    expect(lacksFormHitPoints(row)).toBe(false);
    expect(lacksFormHitPoints({ ...row, formHitPoints: null })).toBe(false);
  });
});

describe('upgradeCharacterV11', () => {
  const { recentForms, lastLevelUp, ...stored } = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
  const before = { ...stored, name: name.name };

  it('gives a character and its level-up snapshot no recent forms, and keeps everything else', () => {
    expect(recentForms).toEqual([]);
    expect(lastLevelUp).toBeNull();
    expect(upgradeCharacterV11({ ...stored, lastLevelUp: null })).toEqual({ ...stored, recentForms: [], lastLevelUp: null });
    expect(upgradeCharacterV11({ ...stored, lastLevelUp: { before, level: 3, at: 9 } })).toEqual({
      ...stored,
      recentForms: [],
      lastLevelUp: { before: { ...before, recentForms: [] }, level: 3, at: 9 },
    });
  });

  it('keeps the list a row already has, and tells whether a row lacks it', () => {
    const row = { ...stored, lastLevelUp: null, recentForms: ['wolf'] };
    expect(upgradeCharacterV11(row)).toEqual(row);
    expect(lacksRecentForms(stored)).toBe(true);
    expect(lacksRecentForms(row)).toBe(false);
    expect(lacksRecentForms({ ...row, recentForms: [] })).toBe(false);
  });
});

describe('upgradeCharacterV1', () => {
  it('adds archived false and empty proficiencies and keeps everything else', () => {
    const defaults = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
    const row: CharacterV1 = {
      id: 'c1',
      campaignId: 'k1',
      name: 'Veylan',
      race: 'Half-elf',
      classes: [{ name: 'Cleric', level: 5 }],
      abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 },
      saveProficiencies: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
      skills: { ...defaults.skills, insight: 'proficient' },
      hitPoints: { current: 20, max: 38, temporary: 0 },
      armorClass: 16,
      speed: 30,
      createdAt: 1_000,
      updatedAt: 2_000,
    };

    expect(upgradeCharacterV1(row)).toEqual({
      ...row,
      archived: false,
      proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
    });
  });
});

describe('upgradeCharacterV2', () => {
  it('adds an attunement limit of 3, no coins and tools without an ability and keeps everything else', () => {
    const defaults = newCharacter({ id: 'c1', campaignId: 'k1', name: name.name, now: 1 });
    const v2: CharacterV2 = {
      id: 'c1',
      campaignId: 'k1',
      name: 'Veylan',
      race: 'Half-elf',
      classes: [{ name: 'Cleric', level: 5 }],
      abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 },
      saveProficiencies: { ...defaults.saveProficiencies, wis: true },
      skills: { ...defaults.skills, insight: 'proficient' },
      hitPoints: { current: 20, max: 38, temporary: 2 },
      armorClass: 16,
      speed: 30,
      archived: true,
      proficiencies: {
        tools: [
          { name: "Thieves' tools", proficiency: 'expertise' },
          { name: 'Lute', proficiency: 'proficient' },
        ],
        languages: ['Common'],
        armor: [],
        weapons: ['Rapiers'],
      },
      createdAt: 1_000,
      updatedAt: 2_000,
    };

    expect(upgradeCharacterV2(v2)).toEqual({
      ...v2,
      proficiencies: {
        tools: [
          { name: "Thieves' tools", proficiency: 'expertise', ability: null },
          { name: 'Lute', proficiency: 'proficient', ability: null },
        ],
        languages: ['Common'],
        armor: [],
        weapons: ['Rapiers'],
      },
      attunementLimit: 3,
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    });
  });
});

describe('upgradeProficienciesV1', () => {
  const upgraded: Proficiencies = {
    tools: [
      { name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' },
      { name: 'Lute', proficiency: 'proficient', ability: null },
    ],
    languages: ['Common'],
    armor: [],
    weapons: [],
  };
  const mixed: ProficienciesV1 = {
    ...upgraded,
    tools: [...upgraded.tools, { name: 'Dice set', proficiency: 'proficient' }],
  };

  it('leaves tools that have an ability as they are', () => {
    expect(upgradeProficienciesV1(upgraded)).toEqual(upgraded);
  });

  it('gives only the tools without an ability no ability', () => {
    expect(upgradeProficienciesV1(mixed)).toEqual({
      ...upgraded,
      tools: [...upgraded.tools, { name: 'Dice set', proficiency: 'proficient', ability: null }],
    });
  });

  it('tells whether a tool lacks an ability', () => {
    expect(lacksToolAbility(upgraded)).toBe(false);
    expect(lacksToolAbility({ ...upgraded, tools: [] })).toBe(false);
    expect(lacksToolAbility(mixed)).toBe(true);
  });
});

describe('isWholeInRange', () => {
  it.each<[number, boolean]>([
    [0, true],
    [20, true],
    [-1, false],
    [21, false],
    [2.5, false],
    [Number.NaN, false],
  ])('%s in 0 to 20 is %s', (value, expected) => {
    expect(isWholeInRange(value, { min: 0, max: 20 })).toBe(expected);
  });
});
