import { describe, expect, it } from 'vitest';
import {
  buildLevelCount,
  emptyBuildFields,
  emptyDetails,
  emptyOverrides,
  lacksBuildFields,
  newBuild,
  newCharacter,
  sameRef,
  upgradeCharacterV5,
  type CharacterV5,
} from './character';
import { parseName } from './name';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}
const NAME = parsed.name;

function v5(): CharacterV5 {
  const fresh = newCharacter({ id: 'c1', campaignId: 'k1', name: NAME, now: 1 });
  const withoutBuild = Object.fromEntries(Object.entries(fresh).filter(([key]) => !(key in emptyBuildFields()))) as CharacterV5;
  return {
    ...withoutBuild,
    spells: [{ id: 's1', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: null }],
    resources: [{ id: 'r1', name: 'Ki', max: 4, used: 1, pool: true, recovery: { on: 'shortRest', amount: { kind: 'all' } } }],
  };
}

describe('upgradeCharacterV5', () => {
  it('makes the character manual with empty overrides and details, and no source on its rows', () => {
    const row = v5();
    const upgraded = upgradeCharacterV5(row);
    expect(upgraded).toEqual({
      ...row,
      build: null,
      overrides: emptyOverrides(),
      xp: 0,
      details: emptyDetails(),
      spellSets: [],
      lastLevelUp: null,
      spells: [{ ...row.spells[0], source: null, countsFor: null }],
      resources: [{ ...row.resources[0], source: null }],
    });
    expect(lacksBuildFields(row)).toBe(true);
    expect(lacksBuildFields(upgraded)).toBe(false);
  });

  it('keeps the build fields and sources a row already has', () => {
    const row = { ...v5(), xp: 300, spellSets: [{ id: 'a', name: 'A', spellIds: [] }] };
    const sourced = { ...row, spells: row.spells.map((spell) => ({ ...spell, source: 'x#1' })) };
    expect(upgradeCharacterV5(sourced)).toMatchObject({ xp: 300, spellSets: row.spellSets, spells: [{ source: 'x#1' }], build: null });
    expect(lacksBuildFields({ ...row, build: null, overrides: emptyOverrides(), details: emptyDetails(), lastLevelUp: null })).toBe(false);
  });
});

describe('newBuild and the build helpers', () => {
  it('starts empty with the given base scores and counts levels across classes', () => {
    const build = newBuild({ str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 });
    expect(build).toEqual({
      race: null,
      background: null,
      classes: [],
      baseScores: { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 },
      abilityMethod: 'manual',
      pointBuyBudget: 27,
      abilityBonusTargets: {},
      picks: {},
      equipmentChoices: {},
      startingGold: null,
      removed: [],
    });
    expect(buildLevelCount(build)).toBe(0);
    const level = { characterLevel: 1, hitPoints: { kind: 'max' as const }, improvement: null };
    expect(
      buildLevelCount({
        classes: [
          { class: { packId: 'p', entryId: 'p:class:a' }, subclass: null, levels: [level, level], spellsKnown: [] },
          { class: { packId: 'p', entryId: 'p:class:b' }, subclass: null, levels: [level], spellsKnown: [] },
        ],
      }),
    ).toBe(3);
  });

  it('compares library references by pack and entry', () => {
    expect(sameRef({ packId: 'p', entryId: 'p:class:a' }, { packId: 'p', entryId: 'p:class:a' })).toBe(true);
    expect(sameRef({ packId: 'p', entryId: 'p:class:a' }, { packId: 'q', entryId: 'p:class:a' })).toBe(false);
  });

  it('gives every new character its own build fields', () => {
    const a = newCharacter({ id: 'a', campaignId: 'k1', name: NAME, now: 1 });
    const b = newCharacter({ id: 'b', campaignId: 'k1', name: NAME, now: 1 });
    expect(a.overrides).not.toBe(b.overrides);
    expect(a.details).not.toBe(b.details);
    expect(a.spellSets).not.toBe(b.spellSets);
  });
});
