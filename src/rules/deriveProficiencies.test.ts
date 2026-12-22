import { describe, expect, it } from 'vitest';
import type { Proficiencies } from '@/domain/character';
import { weaponGroupsToAdd } from '@/domain/proficiencyInput';
import { derive } from './derive';
import { grantedKeys, heldWeaponKeys, lapsedGrantOf, sourcedLists, withoutLostGrants, type ListGrants } from './deriveProficiencies';
import { materialize } from './materialize';
import { ref, testLibrary, veylan } from './testLibrary';

const source = { id: 'test-options:feature:ranger-far-wanderer', name: 'Far Wanderer', level: 1 };
const grant = <T>(key: string, value: T) => ({ key, value, source });
const none: ListGrants = { tools: [], languages: [], armor: [], weapons: [] };

describe('withoutLostGrants', () => {
  const stored: Proficiencies = {
    tools: [
      { name: "Thieves' tools", proficiency: 'proficient', ability: 'dex' },
      { name: 'Lute', proficiency: 'proficient', ability: 'cha' },
    ],
    languages: ['Draconic', 'Elvish', 'Gnomish'],
    armor: ['Light armour', 'Shields'],
    weapons: ['Longswords'],
  };

  it('drops the names only the old grants gave and keeps the rest', () => {
    const before: ListGrants = {
      tools: [grant('tool:thieves-tools', { name: "Thieves' tools", proficiency: 'proficient', ability: 'dex' })],
      languages: [grant('language:draconic', 'Draconic'), grant('language:elvish', 'Elvish')],
      armor: [grant('armor:light', 'Light armour')],
      weapons: [grant('weapon:longsword', 'Longsword')],
    };
    const after: ListGrants = { ...none, languages: [grant('language:elvish', 'elvish')] };
    expect(withoutLostGrants(stored, before, after)).toEqual({
      tools: [{ name: 'Lute', proficiency: 'proficient', ability: 'cha' }],
      languages: ['Elvish', 'Gnomish'],
      armor: ['Shields'],
      weapons: [],
    });
  });

  it('keeps everything when the grants only grow', () => {
    const before: ListGrants = { ...none, languages: [grant('language:draconic', 'Draconic')] };
    const after: ListGrants = { ...before, languages: [...before.languages, grant('language:elvish', 'Elvish')] };
    expect(withoutLostGrants(stored, before, after)).toEqual(stored);
  });
});

describe('grantedKeys', () => {
  it("keeps the entries the rules give, by key or name, and leaves out the player's own", () => {
    const source = { id: 'srd:class:fighter', name: 'Fighter', level: 1 };
    expect(
      grantedKeys([
        { name: 'Martial weapons', key: 'weapon:martial', source },
        { name: 'Whip', key: null, source },
        { name: 'Simple weapons', key: null, source: null },
      ]),
    ).toEqual(['weapon:martial', 'Whip']);
  });
});

describe('lapsedGrantOf', () => {
  const lapsed: ListGrants = {
    ...none,
    tools: [grant('tool:lute', { name: 'Lute', proficiency: 'proficient', ability: 'cha' })],
    armor: [grant('armor:heavy', 'Heavy armour')],
  };

  it('names the lapsed entry whose grant hides a stored name, matched as the list matches it', () => {
    expect(lapsedGrantOf(lapsed, 'armor', 'heavy armor')).toEqual(source);
    expect(lapsedGrantOf(lapsed, 'tools', ' lute ')).toEqual(source);
    expect(lapsedGrantOf(lapsed, 'armor', 'Shields')).toBeNull();
    expect(lapsedGrantOf(lapsed, 'languages', 'Heavy armour')).toBeNull();
  });

  it('agrees with the list, which leaves out the stored names it names', () => {
    const stored: Proficiencies = { tools: [], languages: [], armor: ['Heavy armor', 'Shields'], weapons: [] };
    const shown = sourcedLists(none, stored, new Set(), lapsed).armor.map((entry) => entry.name);
    expect(shown).toEqual(['Shields']);
    expect(stored.armor.filter((name) => lapsedGrantOf(lapsed, 'armor', name) === null)).toEqual(shown);
  });
});

describe('heldWeaponKeys', () => {
  it('counts the weapons a lapsed pick would grant, so their group is not offered to add', () => {
    const fighter = { id: 'srd:class:fighter', name: 'Fighter', level: 1 };
    const weapons = [
      { name: 'Simple weapons', key: 'weapon:simple', source: fighter },
      { name: 'Whip', key: null, source: null },
    ];
    const lapsed: ListGrants = { ...none, weapons: [grant('weapon:martial', 'Martial weapons')] };
    expect(heldWeaponKeys(weapons, lapsed)).toEqual(['weapon:simple', 'weapon:martial']);
    expect(weaponGroupsToAdd(heldWeaponKeys(weapons, lapsed))).toEqual([]);
    expect(weaponGroupsToAdd(heldWeaponKeys(weapons, none))).toEqual(['martial']);
  });
});

describe('a picked language or tool the library lacks', () => {
  const homebrew = '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c';
  const library = testLibrary();
  const base = veylan();
  const { build } = base;
  if (build === null) {
    throw new Error('Veylan is filled in from the rules.');
  }
  const picked = {
    ...build,
    picks: {
      ...build.picks,
      [`${ref('feature', 'extra-language').entryId}#language`]: [homebrew],
      [`${ref('background', 'dockhand').entryId}#gaming-set`]: [homebrew],
    },
  };
  const character = {
    ...base,
    build: picked,
    proficiencies: {
      ...base.proficiencies,
      tools: [...base.proficiencies.tools, { name: 'Sky dice', proficiency: 'proficient' as const, ability: null }],
      languages: ['Sky Cant'],
    },
  };

  it('shows the name the stored list kept, never its id, and keeps its key', () => {
    const sheet = derive({ ...character, build: picked }, library, []);
    expect(sheet.proficiencies.languages.map((entry) => entry.name)).toEqual(['Common', 'Elvish', 'Sky Cant']);
    expect(sheet.proficiencies.tools.map((entry) => entry.name)).toEqual(["Navigator's tools", 'Disguise kit', 'Sky dice']);
  });

  it('never writes its id into the stored lists', () => {
    const stored = materialize(character, library, []).proficiencies;
    expect(stored.languages).toEqual(['Common', 'Elvish', 'Sky Cant']);
    expect(stored.tools.map((tool) => tool.name)).toEqual(["Navigator's tools", 'Disguise kit', 'Sky dice']);
  });

  it('lists no removed grant it cannot name', () => {
    const removed = { ...character, build: { ...picked, removed: [`language:${homebrew}`, 'language:elvish'] } };
    expect(derive({ ...removed, build: removed.build }, library, []).removedProficiencies.map((entry) => entry.key)).toEqual(['language:elvish']);
  });
});
