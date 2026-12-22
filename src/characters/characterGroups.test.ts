import { describe, expect, it } from 'vitest';
import { newCompanion } from '@/domain/companion';
import type { CompanionRole } from '@/domain/creature';
import { testCreature } from '@/domain/testPacks';
import { isSameOption, listedCompanion, splitArchived, switchOptions, type SwitchCurrent } from './characterGroups';

const veylan = { id: 'a', name: 'Veylan', archived: false };
const brann = { id: 'b', name: 'Brann', archived: true };
const cora = { id: 'c', name: 'Cora', archived: false };
const wolf = { id: 'w', name: 'Wolf', setAside: false };
const hawk = { id: 'h', name: 'Hawk', setAside: true };
const owl = { id: 'o', characterId: 'a', name: 'Owl', role: 'familiar' as const, setAside: false };
const pip = { id: 'p', characterId: 'a', name: 'Pip', role: 'familiar' as const, setAside: true };
const shadow = { id: 's', characterId: 'b', name: 'Shadow', role: 'summon' as const, setAside: false };
const bat = { id: 't', characterId: 'c', name: 'Bat', role: 'companion' as const, setAside: false };

function character(entry: { id: string; name: string; archived: boolean }): SwitchCurrent {
  return { kind: 'character', id: entry.id, name: entry.name, hidden: entry.archived };
}

function ally(entry: { id: string; name: string; setAside: boolean }): SwitchCurrent {
  return { kind: 'ally', id: entry.id, name: entry.name, hidden: entry.setAside };
}

describe('splitArchived', () => {
  it('splits by the archived flag and keeps the order', () => {
    expect(splitArchived([veylan, brann, cora])).toEqual({ active: [veylan, cora], archived: [brann] });
  });

  it('returns two empty lists for no characters', () => {
    expect(splitArchived([])).toEqual({ active: [], archived: [] });
  });
});

describe('switchOptions', () => {
  it('lists the characters that are not archived, in order', () => {
    expect(switchOptions([veylan, brann, cora], [], [], character(veylan))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'character', id: 'c', name: 'Cora' },
    ]);
  });

  it('lists the allies after the characters and leaves out set-aside ones', () => {
    expect(switchOptions([veylan, brann], [hawk, wolf], [], character(veylan))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'ally', id: 'w', name: 'Wolf' },
    ]);
  });

  it('uses the current character name over the listed one', () => {
    expect(switchOptions([veylan, cora], [], [], { ...character(veylan), name: 'Veylan the Bold' })).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan the Bold' },
      { kind: 'character', id: 'c', name: 'Cora' },
    ]);
  });

  it('uses the current ally name over the listed one', () => {
    expect(switchOptions([veylan], [wolf], [], { ...ally(wolf), name: 'Dire wolf' })).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'ally', id: 'w', name: 'Dire wolf' },
    ]);
  });

  it('matches the current page by kind as well as id', () => {
    const twin = { id: 'a', name: 'Twin', setAside: false };

    expect(switchOptions([veylan], [twin], [], { ...character(veylan), name: 'Veylan the Bold' })).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan the Bold' },
      { kind: 'ally', id: 'a', name: 'Twin' },
    ]);
  });

  it('leaves out the current character when it is archived', () => {
    expect(switchOptions([veylan, brann, cora], [], [], character(brann))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'character', id: 'c', name: 'Cora' },
    ]);
  });

  it('leaves out the current ally when it is set aside', () => {
    expect(switchOptions([veylan], [hawk, wolf], [], ally(hawk))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'ally', id: 'w', name: 'Wolf' },
    ]);
  });

  it('follows the current flag over the listed one', () => {
    expect(switchOptions([veylan, cora], [], [], { ...character(veylan), hidden: true })).toEqual([
      { kind: 'character', id: 'c', name: 'Cora' },
    ]);
    expect(switchOptions([veylan], [wolf], [], { ...ally(wolf), hidden: true })).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
    ]);
  });

  it('shows only the current page while the lists are empty', () => {
    expect(switchOptions([], [], [], character(veylan))).toEqual([{ kind: 'character', id: 'a', name: 'Veylan' }]);
    expect(switchOptions([], [], [], ally(wolf))).toEqual([{ kind: 'ally', id: 'w', name: 'Wolf' }]);
  });

  it('shows the hidden current page when nobody else is left', () => {
    expect(switchOptions([brann], [], [], character(brann))).toEqual([{ kind: 'character', id: 'b', name: 'Brann' }]);
    expect(switchOptions([brann], [hawk], [], ally(hawk))).toEqual([{ kind: 'ally', id: 'h', name: 'Hawk' }]);
  });
});

describe('switchOptions with companions', () => {
  it('lists each companion after its owner with its role, before the allies', () => {
    expect(switchOptions([veylan, cora], [wolf], [owl, bat], character(veylan))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'companion', id: 'o', name: 'Owl', role: 'familiar' },
      { kind: 'character', id: 'c', name: 'Cora' },
      { kind: 'companion', id: 't', name: 'Bat', role: 'companion' },
      { kind: 'ally', id: 'w', name: 'Wolf' },
    ]);
  });

  it('leaves out dismissed companions and those of archived characters', () => {
    expect(switchOptions([veylan, brann], [], [owl, pip, shadow], character(veylan))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'companion', id: 'o', name: 'Owl', role: 'familiar' },
    ]);
  });

  it('hides the companions of the current character when it is archived', () => {
    expect(switchOptions([veylan, cora], [], [owl], { ...character(veylan), hidden: true })).toEqual([
      { kind: 'character', id: 'c', name: 'Cora' },
    ]);
  });

  it('uses the current companion name and flag over the listed ones', () => {
    const current: SwitchCurrent = { kind: 'companion', id: 'o', name: 'Hoot', role: 'familiar', hidden: false };
    expect(switchOptions([veylan], [], [owl], current)).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'companion', id: 'o', name: 'Hoot', role: 'familiar' },
    ]);
    expect(switchOptions([veylan], [], [owl], { ...current, hidden: true })).toEqual([{ kind: 'character', id: 'a', name: 'Veylan' }]);
  });

  it('shows the hidden current companion when nobody else is left', () => {
    expect(switchOptions([brann], [], [shadow], { kind: 'companion', id: 's', name: 'Shadow', role: 'summon', hidden: true })).toEqual([
      { kind: 'companion', id: 's', name: 'Shadow', role: 'summon' },
    ]);
  });

  it('tags each stored companion with its stored role, not only the open page', () => {
    const creature = testCreature('srd-5.1', 'wolf');
    const stored = (id: string, role: CompanionRole) =>
      listedCompanion(
        newCompanion({
          id,
          owner: { id: 'a', campaignId: 'k1' },
          fields: {
            grant: null,
            role,
            state: null,
            nickname: null,
            creature,
            libraryRef: { packId: 'srd-5.1', entryId: creature.id },
            castLevel: null,
            creatureType: null,
            maxHitPoints: 11,
          },
          now: 1,
        }),
      );

    expect(stored('f', 'familiar')).toEqual({ id: 'f', characterId: 'a', name: 'Wolf', role: 'familiar', setAside: false });
    expect(switchOptions([veylan], [], [stored('f', 'familiar'), stored('m', 'companion'), stored('h', 'steed'), stored('s', 'summon')], character(veylan))).toEqual([
      { kind: 'character', id: 'a', name: 'Veylan' },
      { kind: 'companion', id: 'f', name: 'Wolf', role: 'familiar' },
      { kind: 'companion', id: 'm', name: 'Wolf', role: 'companion' },
      { kind: 'companion', id: 'h', name: 'Wolf', role: 'steed' },
      { kind: 'companion', id: 's', name: 'Wolf', role: 'summon' },
    ]);
  });
});

describe('isSameOption', () => {
  it('needs the same kind and id', () => {
    expect(isSameOption({ kind: 'ally', id: 'a', name: 'A' }, { kind: 'ally', id: 'a', name: 'B' })).toBe(true);
    expect(isSameOption({ kind: 'ally', id: 'a', name: 'A' }, { kind: 'character', id: 'a', name: 'A' })).toBe(false);
    expect(isSameOption({ kind: 'ally', id: 'a', name: 'A' }, { kind: 'ally', id: 'b', name: 'A' })).toBe(false);
  });
});
