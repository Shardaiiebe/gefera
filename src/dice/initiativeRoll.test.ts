import { describe, expect, it } from 'vitest';
import { undoAfter, undoLabel } from '@/characters/undo';
import { applyChange } from '@/domain/applyChange';
import { emptyOverrides, newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { playStateOf, type Resource } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type ActionLine, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { testName } from '@/rules/testLibrary';
import { initiativeChange, momentLines, type InitiativeChange } from './initiativeRoll';

const t = i18n.t;
const rules = coreRules();

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

function newPc(): Character {
  return { ...newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Bard'), now: 1 }), overrides: emptyOverrides() };
}

function bard(level: number, used: (max: number) => number): AutomatedCharacter {
  const build = {
    ...newBuild({ str: 8, dex: 14, con: 12, int: 10, wis: 13, cha: 16 }),
    classes: [{ class: refIn(rules, 'class', 'bard'), subclass: null, levels: levels(level), spellsKnown: [] }],
  };
  const held = materialize({ ...newPc(), build }, rules.library, []);
  return {
    ...held,
    build,
    resources: held.resources.map((resource) => (resource.name === 'Bardic Inspiration' ? { ...resource, used: used(resource.max) } : resource)),
  };
}

function rolled(character: Character, actions: readonly ActionLine[]): InitiativeChange {
  const given = initiativeChange(character, actions, t);
  if (given === null) {
    throw new Error('Nothing came back.');
  }
  return given;
}

const bardicOf = (character: Character) => character.resources.find((resource) => resource.name === 'Bardic Inspiration');

describe('initiativeChange', () => {
  it('gives a bard 20 with no Bardic Inspiration left one back, as one play change named after Superior Inspiration', () => {
    const character = bard(20, (max) => max);
    const given = rolled(character, derive(character, rules.library, []).actions);
    expect(given.applied).toEqual([{ name: 'Superior Inspiration', resource: 'Bardic Inspiration', amount: 1 }]);
    expect(given.action).toEqual({ kind: 'resource', name: 'Superior Inspiration' });
    expect(bardicOf(applyChange(character, given.change))?.used).toBe((bardicOf(character)?.max ?? 0) - 1);
    const undo = undoAfter(character, given.change, given.action);
    expect(undo?.before).toEqual({ field: 'play', value: playStateOf(character) });
    expect(undo === null ? null : undoLabel(undo.action, t)).toBe('Undo Superior Inspiration');
  });

  it('gives nothing back to a bard 20 with uses left, or to a bard without Superior Inspiration', () => {
    const left = bard(20, (max) => max - 1);
    expect(initiativeChange(left, derive(left, rules.library, []).actions, t)).toBeNull();
    const low = bard(5, (max) => max);
    expect(initiativeChange(low, derive(low, rules.library, []).actions, t)).toBeNull();
  });

  it('names every line that gave something back in the undo', () => {
    const resource = (id: string, name: string, max: number): Resource => ({
      id,
      name,
      max,
      used: max,
      pool: false,
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
      source: null,
    });
    const line = (name: string, resourceId: string, amount: number): ActionLine => ({
      type: 'free',
      name,
      source: { id: 'class-1', name: 'Class', level: 20 },
      costs: [],
      unlimited: false,
      unheld: false,
      starts: null,
      bringsUp: null,
      slot: null,
      heal: null,
      creatures: null,
      regain: { kind: 'resource', resource: resourceId, amount, afterShortRest: false, onInitiative: true },
      needs: null,
      offIn: null,
      castingAbility: null,
      spellLine: null,
      notes: [],
    });
    const character = { ...newPc(), resources: [resource('bardic', 'Bardic Inspiration', 5), resource('ki', 'Ki', 20)] };
    const given = rolled(character, [line('Superior Inspiration', 'bardic', 1), line('Perfect Self', 'ki', 4)]);
    expect(undoLabel(given.action, t)).toBe('Undo Superior Inspiration and Perfect Self');
  });
});

describe('momentLines', () => {
  it('names each line, its resource and how many came back', () => {
    const applied = [
      { name: 'Superior Inspiration', resource: 'Bardic Inspiration', amount: 1 },
      { name: 'Perfect Self', resource: 'Ki', amount: 4 },
    ];
    expect(momentLines(applied, t)).toEqual(['Superior Inspiration: Bardic Inspiration 1 back.', 'Perfect Self: Ki 4 back.']);
    expect(momentLines([], t)).toEqual([]);
  });
});
