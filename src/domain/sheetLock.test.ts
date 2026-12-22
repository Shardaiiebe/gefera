import { describe, expect, it } from 'vitest';
import { applyChange } from './applyChange';
import { emptyDetails, newBuild, newCharacter, type Character, type CharacterChange } from './character';
import { isPlainListCopy, listSpellId } from './listSpells';
import { parseName } from './name';
import { HIT_DICE, type Resource, type Spell } from './play';
import { canChangePlayValues, isAllowedWithoutContent, isChangeAllowed, sheetMode } from './sheetLock';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}
const blank = newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 });
const spell: Spell = {
  id: 's1',
  name: 'Bless',
  level: 1,
  prepared: false,
  alwaysPrepared: false,
  concentration: true,
  ritual: false,
  notes: '',
  libraryRef: null,
  source: null,
  countsFor: null,
};
const ki: Resource = { id: 'r1', name: 'Ki', max: 4, used: 1, pool: true, source: null, recovery: { on: 'shortRest', amount: { kind: 'all' } } };
const base: Character = {
  ...blank,
  hitPoints: { current: 0, max: 20, temporary: 0 },
  spells: [spell],
  spellSlots: blank.spellSlots.map((slot, index) => (index === 0 ? { max: 3, used: 1 } : slot)),
  pactSlots: { count: 2, level: 2, used: 1 },
  resources: [ki],
  hitDice: { ...blank.hitDice, d8: { max: 4, used: 1 } },
  deathSaves: { successes: 1, failures: 1 },
  spellSets: [{ id: 'day', name: 'Day', spellIds: ['s1'] }],
};

const BUILD_CHANGES: CharacterChange[] = [
  { field: 'name', value: parsed.name },
  { field: 'race', value: 'Elf' },
  { field: 'classes', value: [{ name: 'Cleric', level: 4 }] },
  { field: 'abilityScore', ability: 'wis', value: 18 },
  { field: 'saveProficiency', ability: 'cha', value: true },
  { field: 'skill', skill: 'perception', value: 'expertise' },
  { field: 'hitPoints', part: 'max', value: 31 },
  { field: 'armorClass', value: 16 },
  { field: 'speed', value: 25 },
  { field: 'tools', value: [{ name: "Smith's tools", proficiency: 'proficient', ability: null }] },
  { field: 'proficiencyList', list: 'weapons', value: ['Longswords'] },
  { field: 'attunementLimit', value: 4 },
  { field: 'spells', value: [{ ...spell, name: 'Bane' }] },
  { field: 'spellSlotMax', level: 1, value: 4 },
  { field: 'pactSlots', count: 3, level: 3 },
  { field: 'resources', value: [{ ...ki, max: 5 }] },
  { field: 'hitDiceMax', die: 'd8', value: 5 },
  { field: 'build', value: newBuild(blank.abilityScores) },
  { field: 'override', value: { key: 'speed', value: 20 } },
  { field: 'details', value: { ...emptyDetails(), alignment: 'Neutral' } },
  { field: 'manualToggle', value: { to: 'automated', race: null, background: null, classes: [], picks: {} } },
];

const LEVEL_CHANGES: CharacterChange[] = [
  {
    field: 'levelUp',
    value: { class: { packId: 'p', entryId: 'p:class:a' }, subclass: null, hitPoints: { kind: 'average' }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } },
    at: 1,
  },
  { field: 'undoLevelUp' },
];

const PLAY_CHANGES: CharacterChange[] = [
  { field: 'hitPoints', part: 'current', value: 5 },
  { field: 'hitPoints', part: 'temporary', value: 3 },
  { field: 'coins', coin: 'sp', value: 40 },
  {
    field: 'play',
    value: {
      hitPoints: { current: 0, temporary: 4 },
      slotsUsed: [3, 0, 0, 0, 0, 0, 0, 0, 0],
      extraSlots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      pactSlotsUsed: 2,
      resourcesUsed: { r1: 4 },
      hitDiceUsed: { d6: 0, d8: 4, d10: 0, d12: 0 },
      deathSaves: { successes: 2, failures: 2 },
      conditions: ['poisoned'],
      exhaustion: 2,
      concentration: 'Bless',
      states: [],
      statePicks: {},
      formHitPoints: null,
      recentForms: [],
    },
  },
  { field: 'spellPrepared', spellId: 's1', value: true },
  { field: 'prepareListSpell', spell: { ...spell, id: listSpellId('bless'), libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:spell:bless' } } },
  { field: 'xp', value: 300 },
  { field: 'spellSets', value: [{ id: 'night', name: 'Night', spellIds: [] }] },
  { field: 'prepareSet', setId: 'day' },
];

function buildOf(character: Character) {
  const { hitPoints, spells, spellSlots, pactSlots, resources, hitDice, ...rest } = character;
  return {
    ...rest,
    coins: null,
    deathSaves: null,
    conditions: null,
    exhaustion: null,
    concentration: null,
    xp: null,
    spellSets: null,
    maxHitPoints: hitPoints.max,
    // A list spell is stored only while it is prepared, a play mark.
    spells: spells.filter((entry) => !isPlainListCopy(entry)).map((entry) => ({ ...entry, prepared: null })),
    slotMax: spellSlots.map((slot) => slot.max),
    pactSlots: { count: pactSlots.count, level: pactSlots.level },
    resources: resources.map((entry) => ({ ...entry, used: null })),
    hitDiceMax: HIT_DICE.map((die) => hitDice[die].max),
  };
}

describe('sheetMode', () => {
  it.each([
    [false, false, 'locked'],
    [false, true, 'editing'],
    [true, false, 'archived'],
    [true, true, 'archived'],
  ] as const)('archived %s and editing %s is %s', (archived, editing, mode) => {
    expect(sheetMode(archived, editing)).toBe(mode);
  });
});

describe('canChangePlayValues', () => {
  it.each([
    ['locked', true],
    ['editing', true],
    ['archived', false],
  ] as const)('%s allows play values: %s', (mode, allowed) => {
    expect(canChangePlayValues(mode)).toBe(allowed);
  });
});

describe('isChangeAllowed', () => {
  it.each(BUILD_CHANGES)('refuses $field while locked', (change) => {
    expect(isChangeAllowed(change, 'locked')).toBe(false);
  });

  it.each(PLAY_CHANGES)('allows $field while locked', (change) => {
    expect(isChangeAllowed(change, 'locked')).toBe(true);
  });

  // The level-up dialog is a deliberate step, so it and its undo work on a locked sheet.
  it.each(LEVEL_CHANGES)('allows $field while locked', (change) => {
    expect(isChangeAllowed(change, 'locked')).toBe(true);
  });

  it.each([...BUILD_CHANGES, ...PLAY_CHANGES, ...LEVEL_CHANGES])('allows $field while editing', (change) => {
    expect(isChangeAllowed(change, 'editing')).toBe(true);
  });

  it.each([...BUILD_CHANGES, ...PLAY_CHANGES, ...LEVEL_CHANGES])('refuses $field while archived', (change) => {
    expect(isChangeAllowed(change, 'archived')).toBe(false);
  });

  it('leaves every build value alone for each change allowed while locked', () => {
    for (const change of [...BUILD_CHANGES, ...PLAY_CHANGES]) {
      if (isChangeAllowed(change, 'locked')) {
        expect(buildOf(applyChange(base, change))).toEqual(buildOf(base));
      }
    }
  });

  it.each(BUILD_CHANGES.filter((change) => change.field !== 'name'))('changes a build value with $field', (change) => {
    expect(buildOf(applyChange(base, change))).not.toEqual(buildOf(base));
  });

  it.each(PLAY_CHANGES)('changes a play value with $field', (change) => {
    expect(applyChange(base, change)).not.toEqual(base);
  });
});

describe('isAllowedWithoutContent', () => {
  it('lets play, the name, the details and the manual switch through, and nothing of the build', () => {
    for (const change of PLAY_CHANGES) {
      expect(isAllowedWithoutContent(change)).toBe(true);
    }
    expect(isAllowedWithoutContent({ field: 'name', value: parsed.name })).toBe(true);
    expect(isAllowedWithoutContent({ field: 'details', value: emptyDetails() })).toBe(true);
    expect(isAllowedWithoutContent({ field: 'manualToggle', value: { to: 'manual' } })).toBe(true);
    expect(isAllowedWithoutContent({ field: 'build', value: newBuild(base.abilityScores) })).toBe(false);
    expect(isAllowedWithoutContent({ field: 'override', value: { key: 'armorClass', value: 12 } })).toBe(false);
    for (const change of LEVEL_CHANGES) {
      expect(isAllowedWithoutContent(change)).toBe(false);
    }
  });
});
