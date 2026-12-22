import { describe, expect, it } from 'vitest';
import { isProficientWithWeapon, type WeaponIdentity } from '@/rules/proficiencyMatch';
import type { ToolProficiency } from './character';
import {
  addEntryRow,
  BLANK_TOOL,
  canAddEntryRow,
  changeEntryRow,
  entryRowsFrom,
  listEntries,
  parseExtraEntry,
  parseProficiencyEntry,
  removeEntryRow,
  toolEntries,
  WEAPON_GROUP_ENTRIES,
  weaponGroupsToAdd,
} from './proficiencyInput';

const thieves: ToolProficiency = { name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' };

describe('parseProficiencyEntry', () => {
  it('trims the entry and allows a blank one', () => {
    expect(parseProficiencyEntry('  Elvish ')).toEqual({ ok: true, value: 'Elvish' });
    expect(parseProficiencyEntry('   ')).toEqual({ ok: true, value: '' });
  });

  it('accepts 100 characters and rejects 101', () => {
    expect(parseProficiencyEntry('a'.repeat(100)).ok).toBe(true);
    expect(parseProficiencyEntry('a'.repeat(101))).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });
});

describe('parseExtraEntry', () => {
  const lapsed = (name: string) => (name === 'Heavy armour' ? 'Plated Training' : null);

  it('refuses a name a pick that is not working grants, naming the pick', () => {
    expect(parseExtraEntry(' Heavy armour ', lapsed)).toEqual({ ok: false, issue: { kind: 'lapsedGrant', name: 'Heavy armour', source: 'Plated Training' } });
  });

  it('takes any other name, and keeps the length check', () => {
    expect(parseExtraEntry('Shields', lapsed)).toEqual({ ok: true, value: 'Shields' });
    expect(parseExtraEntry('a'.repeat(101), lapsed)).toEqual({ ok: false, issue: { kind: 'tooLong', max: 100 } });
  });
});

describe('entryRowsFrom', () => {
  it('gives every entry its own key and continues after them', () => {
    expect(entryRowsFrom(['Common', 'Elvish'])).toEqual({
      rows: [
        { key: 0, value: 'Common' },
        { key: 1, value: 'Elvish' },
      ],
      nextKey: 2,
    });
  });
});

describe('addEntryRow', () => {
  it('adds a blank row with a new key', () => {
    expect(addEntryRow(entryRowsFrom(['Common']), '')).toEqual({
      rows: [
        { key: 0, value: 'Common' },
        { key: 1, value: '' },
      ],
      nextKey: 2,
    });
  });

  it('never reuses a key after a removal', () => {
    const state = addEntryRow(removeEntryRow(entryRowsFrom(['Common', 'Elvish']), 1), '');
    expect(state.rows.map((row) => row.key)).toEqual([0, 2]);
  });

  it('stops at 50 rows', () => {
    const full = entryRowsFrom(Array.from({ length: 50 }, (_, index) => `Language ${String(index)}`));
    expect(canAddEntryRow(full)).toBe(false);
    expect(addEntryRow(full, '')).toBe(full);
    expect(canAddEntryRow(entryRowsFrom(full.rows.slice(1).map((row) => row.value)))).toBe(true);
  });

  it('counts blank rows towards the limit', () => {
    let state = entryRowsFrom<string>([]);
    for (let count = 0; count < 60; count += 1) {
      state = addEntryRow(state, '');
    }
    expect(state.rows).toHaveLength(50);
  });
});

describe('removeEntryRow', () => {
  it('removes only the row with that key', () => {
    expect(removeEntryRow(entryRowsFrom(['Common', 'Common', 'Elvish']), 1).rows).toEqual([
      { key: 0, value: 'Common' },
      { key: 2, value: 'Elvish' },
    ]);
  });
});

describe('changeEntryRow', () => {
  it('changes only the row with that key', () => {
    expect(changeEntryRow(entryRowsFrom(['Common', 'Elvish']), 1, () => 'Dwarvish').rows).toEqual([
      { key: 0, value: 'Common' },
      { key: 1, value: 'Dwarvish' },
    ]);
  });

  it('edits from the row as it is now', () => {
    const state = changeEntryRow(entryRowsFrom([thieves]), 0, (tool) => ({ ...tool, name: 'Tinker' }));
    expect(state.rows[0]?.value).toEqual({ name: 'Tinker', proficiency: 'expertise', ability: 'dex' });
  });
});

describe('listEntries', () => {
  it('leaves out blank rows and keeps duplicates in order', () => {
    const state = addEntryRow(entryRowsFrom(['Common', 'Elvish', 'Common']), '');
    expect(listEntries(changeEntryRow(state, 1, () => ''))).toEqual(['Common', 'Common']);
  });
});

describe('toolEntries', () => {
  it('leaves out tools without a name and copies the rest', () => {
    const tools = [thieves];
    const state = addEntryRow<ToolProficiency>(entryRowsFrom(tools), { ...BLANK_TOOL, proficiency: 'expertise' });
    const entries = toolEntries(state);
    expect(entries).toEqual([thieves]);
    expect(entries[0]).not.toBe(thieves);
  });
});

describe('weaponGroupsToAdd', () => {
  it('offers both groups until the list holds one, however it is written', () => {
    expect(weaponGroupsToAdd([])).toEqual(['simple', 'martial']);
    expect(weaponGroupsToAdd(['Rapier', 'simple weapon'])).toEqual(['martial']);
    expect(weaponGroupsToAdd(['weapon:martial', 'Simple'])).toEqual([]);
  });

  it("leaves out a group the rules grant, by its key, next to the player's own entries", () => {
    expect(weaponGroupsToAdd(['weapon:simple', 'weapon:martial'])).toEqual([]);
    expect(weaponGroupsToAdd(['weapon:simple', 'Rapier'])).toEqual(['martial']);
  });

  it('stores a group as an entry the attack lines read as that group', () => {
    const dagger: WeaponIdentity = { name: 'Dagger', slug: 'dagger', base: null, class: 'simple' };
    const rapier: WeaponIdentity = { name: 'Rapier', slug: 'rapier', base: null, class: 'martial' };
    expect(isProficientWithWeapon(dagger, [WEAPON_GROUP_ENTRIES.simple])).toBe(true);
    expect(isProficientWithWeapon(rapier, [WEAPON_GROUP_ENTRIES.simple])).toBe(false);
    expect(isProficientWithWeapon(rapier, [WEAPON_GROUP_ENTRIES.martial])).toBe(true);
  });
});
