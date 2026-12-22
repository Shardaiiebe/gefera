import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { newCompanion, type Companion } from '@/domain/companion';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf, type LibraryEntryOf } from '@/domain/pack';
import { testCreature } from '@/domain/testPacks';
import { ABILITIES, abilityModifier } from './abilities';
import { bringUpBlock } from './bringUp';
import { addableGrants, bringBackRefusal, companionGrants, stateCompanionSync, termContext, type CompanionGrant } from './companionGrants';
import { derive, type AutomatedCharacter } from './derive';
import { materialize } from './materialize';
import { companionPack } from './testCompanions';
import { ref, TEST_FEATS_RULE_ID, TEST_PACK_ID, testItem, testName, veylan, veylanBuild } from './testLibrary';

const library = libraryOf(libraryEntriesOf(companionPack()), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const cloak = testItem(library, 'shadow-cloak', 'veylan', true);
const build = veylanBuild();
build.classes[0]?.spellsKnown.push('find-familiar');
const stored = materialize({ ...veylan(), build }, library, [cloak]);
const hero: AutomatedCharacter = { ...stored, build };
const sheet = derive(hero, library, [cloak]);
const grants = companionGrants(hero, sheet, library);

const herdBond = ref('feature', 'herd-bond').entryId;
const findFamiliar = ref('spell', 'find-familiar').entryId;
const familiarRow = hero.spells.find((spell) => spell.libraryRef?.entryId === findFamiliar);
const bondSource = { id: herdBond, name: 'Herd Bond', level: null };
const spellSource = { id: findFamiliar, name: 'Find Familiar', level: null };
const chainSource = { id: ref('feature', 'chain').entryId, name: 'Chain', level: null };
const groveSource = { id: ref('feature', 'grove').entryId, name: 'Grove', level: null };
const clericLine = sheet.spellcasting[0];
const casting = clericLine === undefined ? null : { attack: clericLine.attack, dc: clericLine.dc };

function grantOf(key: string, patch: Partial<CompanionGrant> = {}): CompanionGrant {
  return {
    key,
    name: key,
    role: 'familiar',
    source: { id: key, name: key, level: null },
    level: 4,
    classId: null,
    state: null,
    filter: { slugs: ['wolf'] },
    rules: [],
    spellcasting: null,
    spellLevel: null,
    ...patch,
  };
}

const wolf = testCreature(TEST_PACK_ID);
const wolfEntry: LibraryEntryOf<'creature'> = { id: wolf.id, packId: TEST_PACK_ID, type: 'creature', entry: wolf };

function companionOf(id: string, grant: string | null, patch: Partial<Companion> = {}): Companion {
  return {
    ...newCompanion({
      id,
      owner: { id: 'veylan', campaignId: 'k1' },
      fields: { grant, role: 'companion', state: null, nickname: null, creature: wolf, libraryRef: { packId: TEST_PACK_ID, entryId: wolf.id }, castLevel: null, creatureType: null, maxHitPoints: 11 },
      now: 1,
    }),
    ...patch,
  };
}

describe('companionGrants', () => {
  it("reads a feature's grant with its rules and the class's casting line", () => {
    expect(grants.find((grant) => grant.key === `${herdBond}#companion`)).toEqual({
      key: `${herdBond}#companion`,
      name: 'Herd Bond',
      role: 'companion',
      source: bondSource,
      level: 4,
      classId: ref('class', 'cleric').entryId,
      state: null,
      filter: { types: ['beast'], maxChallenge: ['1/2'], maxSize: 'large' },
      rules: [
        { rule: { rule: 'proficiencyBonus', to: ['armorClass', 'attacks', 'saves'] }, source: bondSource },
        // 3 hit points a level at cleric 4.
        { rule: { rule: 'minHitPoints', value: 12 }, source: bondSource },
        { rule: { rule: 'attacksPerAction', count: 2 }, source: groveSource },
      ],
      spellcasting: casting,
      spellLevel: null,
    });
    expect(casting).not.toBeNull();
  });

  it("reads a spell's summons from its row, the widens folded into the filter and the rules after the spell's own", () => {
    expect(familiarRow).toBeDefined();
    const key = `${findFamiliar}#familiar`;
    const context = familiarRow === undefined ? undefined : sheet.spellLineContexts.get(familiarRow.id);
    expect(context).toBeDefined();
    expect(grants.find((grant) => grant.key === key)).toEqual({
      key,
      name: 'Find Familiar',
      role: 'familiar',
      source: spellSource,
      level: 4,
      classId: null,
      state: null,
      filter: { slugs: ['bat', 'cat', 'owl', 'imp'] },
      rules: [
        { rule: { rule: 'types', types: ['celestial', 'fey', 'fiend'] }, source: spellSource },
        { rule: { rule: 'noAttacks' }, source: spellSource },
        { rule: { rule: 'reactionAttack' }, source: chainSource },
      ],
      spellcasting: { attack: context?.attack, dc: context?.dc },
      spellLevel: 1,
    });
    expect(grants.map((grant) => grant.name)).toEqual(['Herd Bond', 'Shadow', 'Find Familiar']);
  });

  it('gives one grant per summons key, and none for a lapsed row', () => {
    if (familiarRow === undefined) {
      throw new Error('The familiar row is stored.');
    }
    const copied = { ...hero, spells: [...hero.spells, { ...familiarRow, id: 'copy', source: null }] };
    expect(companionGrants(copied, sheet, library).filter((grant) => grant.key.endsWith('#familiar'))).toHaveLength(1);
    const lapsed = { ...sheet, lapsedRows: { ...sheet.lapsedRows, spells: new Set([familiarRow.id]) } };
    expect(companionGrants(hero, lapsed, library).map((grant) => grant.name)).toEqual(['Herd Bond', 'Shadow']);
  });
});

describe('bringUpBlock', () => {
  const entries = libraryEntriesOf(companionPack());
  const familiarLine = { key: `${findFamiliar}#familiar`, reference: 'find-familiar#familiar' };
  const needsFamiliar = { kind: 'needsSpell', name: 'Find Familiar' };
  const none = new Set<string>();

  it("lets a line bring up a held spell's summons or a held feature's companion", () => {
    expect(bringUpBlock(familiarLine, grants, entries, hero.spells, none)).toBeNull();
    expect(bringUpBlock({ key: `${herdBond}#companion`, reference: '#companion' }, grants, entries, hero.spells, none)).toBeNull();
    expect(bringUpBlock(null, [], entries, hero.spells, none)).toBeNull();
  });

  it('names the spell a line needs when the character lacks it or its row has lapsed', () => {
    if (familiarRow === undefined) {
      throw new Error('The familiar row is stored.');
    }
    const without = { ...hero, spells: hero.spells.filter((spell) => spell.id !== familiarRow.id) };
    expect(bringUpBlock(familiarLine, companionGrants(without, sheet, library), entries, without.spells, none)).toEqual(needsFamiliar);
    const lapsed = { ...sheet, lapsedRows: { ...sheet.lapsedRows, spells: new Set([familiarRow.id]) } };
    expect(bringUpBlock(familiarLine, companionGrants(hero, lapsed, library), entries, hero.spells, lapsed.lapsedRows.spells)).toEqual(needsFamiliar);
  });

  it("names a spell the library lacks by the character's row of it, and has nothing to bring up otherwise", () => {
    if (familiarRow === undefined) {
      throw new Error('The familiar row is stored.');
    }
    expect(bringUpBlock({ key: null, reference: 'find-familiar#familiar' }, [], [], hero.spells, none)).toEqual({ kind: 'needsSpell', name: familiarRow.name });
    expect(bringUpBlock({ key: null, reference: 'find-steed#steed' }, grants, entries, hero.spells, none)).toEqual({ kind: 'nothing' });
    expect(bringUpBlock({ key: `${ref('feature', 'chain').entryId}#familiar`, reference: 'chain#familiar' }, grants, entries, hero.spells, none)).toEqual({ kind: 'nothing' });
  });

  it("has nothing to bring up from a held spell whose library entry lacks the summons, unless the spell's row has lapsed", () => {
    if (familiarRow === undefined) {
      throw new Error('The familiar row is stored.');
    }
    const renamed = { key: null, reference: 'find-familiar#old-familiar' };
    expect(bringUpBlock(renamed, grants, entries, hero.spells, none)).toEqual({ kind: 'nothing' });
    expect(bringUpBlock(renamed, grants, entries, hero.spells, new Set([familiarRow.id]))).toEqual({ kind: 'needsSpell', name: familiarRow.name });
  });
});

describe('termContext', () => {
  const bond = grants.find((grant) => grant.key === `${herdBond}#companion`);
  const modifiers = Object.fromEntries(ABILITIES.map((ability) => [ability, abilityModifier(sheet.abilityScores[ability])]));

  it("takes the grant's level and casting line with the sheet's bonus and scores", () => {
    expect(bond).toBeDefined();
    expect(termContext(hero, sheet, bond ?? null, null)).toEqual({ proficiencyBonus: 2, abilityModifiers: modifiers, level: 4, spellcasting: casting, castLevel: null });
  });

  it('reads a companion added by hand from the owner as a whole', () => {
    expect(termContext(hero, sheet, null, 3)).toEqual({ proficiencyBonus: 2, abilityModifiers: modifiers, level: sheet.level, spellcasting: casting, castLevel: 3 });
  });

  it('reads a manual owner from its stored level and scores, without a casting line', () => {
    const manual: Character = {
      ...newCharacter({ id: 'bran', campaignId: 'k1', name: testName('Bran'), now: 1 }),
      classes: [
        { name: 'Fighter', level: 3 },
        { name: 'Rogue', level: 2 },
      ],
      abilityScores: { str: 16, dex: 14, con: 12, int: 8, wis: 10, cha: 13 },
    };
    expect(termContext(manual, null, null, null)).toEqual({
      proficiencyBonus: 3,
      abilityModifiers: { str: 3, dex: 2, con: 1, int: -1, wis: 0, cha: 1 },
      level: 5,
      spellcasting: null,
      castLevel: null,
    });
    expect(termContext({ ...manual, classes: [] }, null, null, null)).toMatchObject({ proficiencyBonus: 2, level: 1 });
  });
});

describe('addableGrants', () => {
  const plain = grantOf('a#x');
  const held = grantOf('b#x', { state: { key: 's#1', name: 'One', active: true } });
  const off = grantOf('c#x', { state: { key: 's#2', name: 'Two', active: false } });

  it('leaves out a grant with a companion out and a state grant whose state is off', () => {
    expect(addableGrants([plain, held, off], [])).toEqual([plain, held]);
    expect(addableGrants([plain, held, off], [companionOf('co1', 'a#x')])).toEqual([held]);
    expect(addableGrants([plain, held, off], [companionOf('co1', 'a#x', { setAside: true }), companionOf('co2', null)])).toEqual([plain, held]);
  });
});

describe('stateCompanionSync', () => {
  const shadow = grantOf('item:i1#shadow', { state: { key: 'd#riptide', name: 'Riptide', active: true }, filter: { slugs: ['loose-shadow'] } });
  const creatures = (count: number) => () => Array.from({ length: count }, () => wolfEntry);
  const bound = companionOf('co1', 'item:i1#shadow', { state: 'd#riptide' });

  it('ends every companion whose state no longer holds, bound or not to a grant that still is', () => {
    const sync = stateCompanionSync({ companions: [bound, companionOf('co2', null), companionOf('co3', 'x#y', { state: 'x#gone' })], activeStates: new Set(), grants: [shadow], creatures: creatures(1) });
    expect(sync).toEqual({ end: ['co1', 'co3'], bringUp: [] });
  });

  it('brings a state grant up once, when exactly one creature fits', () => {
    const active = new Set(['d#riptide']);
    expect(stateCompanionSync({ companions: [], activeStates: active, grants: [shadow], creatures: creatures(1) })).toEqual({ end: [], bringUp: [{ grant: shadow, creature: wolfEntry }] });
    expect(stateCompanionSync({ companions: [bound], activeStates: active, grants: [shadow], creatures: creatures(1) })).toEqual({ end: [], bringUp: [] });
    expect(stateCompanionSync({ companions: [], activeStates: active, grants: [shadow], creatures: creatures(2) }).bringUp).toEqual([]);
    expect(stateCompanionSync({ companions: [], activeStates: active, grants: [shadow], creatures: creatures(0) }).bringUp).toEqual([]);
    expect(stateCompanionSync({ companions: [], activeStates: active, grants: [shadow], creatures: () => null }).bringUp).toEqual([]);
    expect(stateCompanionSync({ companions: [], activeStates: active, grants: null, creatures: creatures(1) }).bringUp).toEqual([]);
  });

  it('reads whether the state holds from the active states, not from the grant', () => {
    const stale = { ...shadow, state: { key: 'd#riptide', name: 'Riptide', active: false } };
    expect(stateCompanionSync({ companions: [], activeStates: new Set(['d#riptide']), grants: [stale], creatures: creatures(1) }).bringUp).toHaveLength(1);
    expect(stateCompanionSync({ companions: [bound], activeStates: new Set(), grants: [shadow], creatures: creatures(1) })).toEqual({ end: ['co1'], bringUp: [] });
  });
});

describe('bringBackRefusal', () => {
  it('refuses while another companion of the grant is out', () => {
    const aside = companionOf('co1', 'a#x', { setAside: true });
    expect(bringBackRefusal(aside, [aside, companionOf('co2', 'a#x')])).toBe('oneAtATime');
    expect(bringBackRefusal(aside, [aside, companionOf('co2', 'a#x', { setAside: true })])).toBeNull();
    expect(bringBackRefusal(aside, [aside, companionOf('co2', 'b#x')])).toBeNull();
    expect(bringBackRefusal(companionOf('co1', null, { setAside: true }), [companionOf('co2', null)])).toBeNull();
  });
});
