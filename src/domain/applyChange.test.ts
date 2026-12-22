import { describe, expect, it } from 'vitest';
import { applyChange } from './applyChange';
import { newCharacter, type Character, type CharacterChange } from './character';
import { parseName } from './name';
import { playStateOf, type Resource, type Spell } from './play';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}
const base = newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 });

describe('applyChange', () => {
  it.each<[string, CharacterChange, (result: Character) => unknown, unknown]>([
    ['name', { field: 'name', value: parsed.name }, (c) => c.name, 'Veylan'],
    ['race', { field: 'race', value: 'Elf' }, (c) => c.race, 'Elf'],
    [
      'classes',
      { field: 'classes', value: [{ name: 'Cleric', level: 4 }] },
      (c) => c.classes,
      [{ name: 'Cleric', level: 4 }],
    ],
    ['abilityScore', { field: 'abilityScore', ability: 'wis', value: 18 }, (c) => c.abilityScores.wis, 18],
    [
      'saveProficiency',
      { field: 'saveProficiency', ability: 'cha', value: true },
      (c) => c.saveProficiencies.cha,
      true,
    ],
    ['skill', { field: 'skill', skill: 'perception', value: 'expertise' }, (c) => c.skills.perception, 'expertise'],
    ['hitPoints', { field: 'hitPoints', part: 'max', value: 31 }, (c) => c.hitPoints.max, 31],
    ['armorClass', { field: 'armorClass', value: 16 }, (c) => c.armorClass, 16],
    ['speed', { field: 'speed', value: 25 }, (c) => c.speed, 25],
    ['attunementLimit', { field: 'attunementLimit', value: 4 }, (c) => c.attunementLimit, 4],
    [
      'coins',
      { field: 'coins', coin: 'gp', value: 120 },
      (c) => c.coins,
      { cp: 0, sp: 0, ep: 0, gp: 120, pp: 0 },
    ],
    [
      'tools',
      { field: 'tools', value: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }] },
      (c) => c.proficiencies.tools,
      [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
    ],
    [
      'proficiencyList',
      { field: 'proficiencyList', list: 'languages', value: ['Common', 'Elvish'] },
      (c) => c.proficiencies.languages,
      ['Common', 'Elvish'],
    ],
  ])('applies %s', (_label, change, read, expected) => {
    expect(read(applyChange(base, change))).toEqual(expected);
  });

  it('leaves the other values and the input untouched', () => {
    const result = applyChange(base, { field: 'abilityScore', ability: 'str', value: 8 });
    expect(result.abilityScores).toEqual({ ...base.abilityScores, str: 8 });
    expect(base.abilityScores.str).toBe(10);
    expect(result.skills).toBe(base.skills);
  });
});

describe('applyChange on proficiencies', () => {
  it('copies the given tools and keeps the other lists', () => {
    const tools = [{ name: 'Herbalism kit', proficiency: 'proficient' as const, ability: null }];
    const result = applyChange(base, { field: 'tools', value: tools });

    expect(result.proficiencies.tools).not.toBe(tools);
    expect(result.proficiencies.tools[0]).not.toBe(tools[0]);
    expect(result.proficiencies.languages).toBe(base.proficiencies.languages);
    expect(base.proficiencies.tools).toEqual([]);
  });

  it('replaces only the named list', () => {
    const value = ['Light armor', 'Shields'];
    const result = applyChange(base, { field: 'proficiencyList', list: 'armor', value });

    expect(result.proficiencies).toEqual({ ...base.proficiencies, armor: ['Light armor', 'Shields'] });
    expect(result.proficiencies.armor).not.toBe(value);
  });
});

const spell = (id: string, level: number): Spell => ({
  id,
  name: `Spell ${id}`,
  level,
  prepared: false,
  alwaysPrepared: false,
  concentration: false,
  ritual: false,
  notes: '',
  libraryRef: null,
  source: null,
  countsFor: null,
});

const channel: Resource = {
  id: 'r1',
  name: 'Channel Divinity',
  max: 2,
  used: 2,
  pool: false,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
};

const played: Character = {
  ...base,
  hitPoints: { current: 0, max: 30, temporary: 0 },
  spells: [spell('s1', 1), spell('s2', 0)],
  spellSlots: base.spellSlots.map((slot, index) => (index === 0 ? { max: 4, used: 3 } : slot)),
  pactSlots: { count: 2, level: 3, used: 2 },
  resources: [channel],
  hitDice: { ...base.hitDice, d8: { max: 5, used: 4 } },
  deathSaves: { successes: 1, failures: 2 },
};

describe('applyChange on play build values', () => {
  it('copies the spells it was given', () => {
    const spells = [spell('s1', 3)];
    const result = applyChange(played, { field: 'spells', value: spells });

    expect(result.spells).toEqual(spells);
    expect(result.spells[0]).not.toBe(spells[0]);
  });

  it('sets a slot maximum and clamps its use', () => {
    expect(applyChange(played, { field: 'spellSlotMax', level: 1, value: 2 }).spellSlots[0]).toEqual({ max: 2, used: 2 });
    expect(applyChange(played, { field: 'spellSlotMax', level: 9, value: 1 }).spellSlots[8]).toEqual({ max: 1, used: 0 });
    expect(applyChange(played, { field: 'spellSlotMax', level: 1, value: 5 }).spellSlots[0]).toEqual({ max: 5, used: 3 });
  });

  it('sets pact slots and clamps their use', () => {
    expect(applyChange(played, { field: 'pactSlots', count: 1, level: 4 }).pactSlots).toEqual({
      count: 1,
      level: 4,
      used: 1,
    });
  });

  it('copies the resources it was given and clamps their use', () => {
    const resources = [{ ...channel, max: 1 }];
    const result = applyChange(played, { field: 'resources', value: resources });

    expect(result.resources).toEqual([{ ...channel, max: 1, used: 1 }]);
    expect(result.resources[0]?.recovery).not.toBe(channel.recovery);
  });

  it('sets a hit dice maximum and clamps its use', () => {
    expect(applyChange(played, { field: 'hitDiceMax', die: 'd8', value: 3 }).hitDice.d8).toEqual({ max: 3, used: 3 });
    expect(applyChange(played, { field: 'hitDiceMax', die: 'd10', value: 2 }).hitDice.d10).toEqual({ max: 2, used: 0 });
  });
});

describe('applyChange on play values', () => {
  it('applies a whole play state', () => {
    const state = {
      ...playStateOf(played),
      hitPoints: { current: 4, temporary: 0 },
      exhaustion: 2,
      conditions: ['prone' as const],
      concentration: 'Bless',
    };

    expect(applyChange(played, { field: 'play', value: state })).toEqual({
      ...played,
      hitPoints: { current: 4, max: 30, temporary: 0 },
      deathSaves: { successes: 0, failures: 0 },
      exhaustion: 2,
      conditions: ['prone'],
      concentration: 'Bless',
    });
  });

  it('marks a spell prepared and leaves the others', () => {
    const result = applyChange(played, { field: 'spellPrepared', spellId: 's2', value: true });

    expect(result.spells.map((entry) => entry.prepared)).toEqual([false, true]);
    expect(result.spells[0]).toBe(played.spells[0]);
  });

  it.each<[string, CharacterChange]>([
    ['hit points', { field: 'hitPoints', part: 'current', value: 1 }],
    ['a play state', { field: 'play', value: { ...playStateOf(played), hitPoints: { current: 2, temporary: 0 } } }],
  ])('clears death saves when %s bring HP above 0', (_label, change) => {
    expect(applyChange(played, change).deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it('keeps death saves while HP stays at 0', () => {
    expect(applyChange(played, { field: 'hitPoints', part: 'temporary', value: 5 }).deathSaves).toEqual({
      successes: 1,
      failures: 2,
    });
  });

  const concentrating: Character = {
    ...played,
    hitPoints: { current: 6, max: 30, temporary: 0 },
    concentration: 'Bless',
  };
  const downed = { ...playStateOf(concentrating), hitPoints: { current: 0, temporary: 0 } };

  it.each<[string, CharacterChange]>([
    ['typed current hit points', { field: 'hitPoints', part: 'current', value: 0 }],
    ['a play state', { field: 'play', value: downed }],
  ])('ends concentration when %s bring HP to 0', (_label, change) => {
    expect(applyChange(concentrating, change).concentration).toBeNull();
  });

  it.each<[string, CharacterChange]>([
    ['typed current hit points', { field: 'hitPoints', part: 'current', value: 1 }],
    ['a play state', { field: 'play', value: { ...downed, hitPoints: { current: 3, temporary: 0 } } }],
  ])('keeps concentration when %s stay above 0', (_label, change) => {
    expect(applyChange(concentrating, change).concentration).toBe('Bless');
  });
});
