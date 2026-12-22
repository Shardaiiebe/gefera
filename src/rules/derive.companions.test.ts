import { describe, expect, it } from 'vitest';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf, type FeatureEntry } from '@/domain/pack';
import { derive, type AutomatedCharacter } from './derive';
import { companionPack } from './testCompanions';
import { ref, TEST_FEATS_RULE_ID, TEST_PACK_ID, testItem, veylan, veylanBuild } from './testLibrary';

const library = libraryOf(libraryEntriesOf(companionPack()), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const hero: AutomatedCharacter = { ...veylan(), build: veylanBuild() };
const cloak = testItem(library, 'shadow-cloak', 'veylan', true);
const duplicate = `${ref('feature', 'tide-channel-divinity-riptide').entryId}#riptide`;
const herdBond = ref('feature', 'herd-bond').entryId;
const companion = `${herdBond}#companion`;
const familiar = `${ref('spell', 'find-familiar').entryId}#familiar`;
const form = `${ref('feature', 'wild-shape').entryId}#wild-shape`;
const bondSource = { id: herdBond, name: 'Herd Bond', level: null };
const chainSource = { id: ref('feature', 'chain').entryId, name: 'Chain', level: null };
const groveSource = { id: ref('feature', 'grove').entryId, name: 'Grove', level: null };

const sheetWith = (states: string[] = [], items = [cloak]) => derive({ ...hero, states }, library, items);

describe('companion grants', () => {
  it("keys a feature's grant by the entry and id, named after the feature, at the class level and class", () => {
    expect(sheetWith().companionGrants).toContainEqual({
      key: companion,
      name: 'Herd Bond',
      role: 'companion',
      creatures: { types: ['beast'], maxChallenge: ['1/2'], maxSize: 'large' },
      source: bondSource,
      level: 4,
      classId: ref('class', 'cleric').entryId,
      state: null,
    });
  });

  it("keys a magic item's grant by the item, bound to its state with whether it holds", () => {
    const key = `item:${cloak.id}#shadow`;
    const off = sheetWith();
    expect(off.companionGrants.find((grant) => grant.key === key)).toEqual({
      key,
      name: 'Shadow',
      role: 'summon',
      creatures: { slugs: ['loose-shadow'] },
      source: { id: cloak.id, name: 'Shadow cloak', level: null },
      level: 4,
      classId: null,
      state: { key: duplicate, name: 'Riptide', active: false },
    });
    expect(sheetWith([duplicate]).companionGrants.find((grant) => grant.key === key)?.state?.active).toBe(true);
    expect(sheetWith([], []).companionGrants.map((grant) => grant.key)).toEqual([companion]);
  });

  it('leaves out a companion bound to a state no entry declares, with a warning', () => {
    const sheet = sheetWith();
    expect(sheet.companionGrants.map((grant) => grant.name)).toEqual(['Herd Bond', 'Shadow']);
    expect(sheet.warnings).toContainEqual({ kind: 'missingState', reference: 'nothing#gone', owner: null, source: { id: cloak.id, name: 'Shadow cloak', level: null } });
  });
});

describe('creature rules', () => {
  it('resolves "#id" to the own entry, evaluates a minimum of hit points at the source level and holds the from level', () => {
    expect(sheetWith().creatureRules.filter((rule) => rule.on === companion)).toEqual([
      { on: companion, rule: { rule: 'proficiencyBonus', to: ['armorClass', 'attacks', 'saves'] }, source: bondSource },
      // 3 hit points a level at cleric 4.
      { on: companion, rule: { rule: 'minHitPoints', value: 12 }, source: bondSource },
      { on: companion, rule: { rule: 'attacksPerAction', count: 2 }, source: groveSource },
    ]);
  });

  it('resolves "<slug>#<id>" to a spell summons and a form, and skips a rule on nothing', () => {
    const sheet = sheetWith();
    expect(sheet.creatureRules.filter((rule) => rule.on === familiar)).toEqual([
      { on: familiar, rule: { rule: 'widen', creatures: { slugs: ['imp'] } }, source: chainSource },
      { on: familiar, rule: { rule: 'reactionAttack' }, source: chainSource },
    ]);
    expect(sheet.creatureRules.filter((rule) => rule.on === form)).toEqual([
      { on: form, rule: { rule: 'noAttacks' }, source: { id: ref('feature', 'wild-shape').entryId, name: 'Wild Shape', level: null } },
      { on: form, rule: { rule: 'widen', creatures: { maxChallenge: ['1/2'] } }, source: groveSource },
    ]);
    expect(sheet.creatureRules).toHaveLength(7);
  });
});

describe('lines that bring a companion up', () => {
  const pack = companionPack();
  const withLine = <T extends { id: string; effects: Effect[] }>(entries: T[], id: string, line: Effect): T[] =>
    entries.map((entry) => (entry.id === id ? { ...entry, effects: [...entry.effects, line] } : entry));
  pack.entries.features = withLine(pack.entries.features, herdBond, { kind: 'action', type: 'action', name: 'Revive', slot: 1, bringsUp: '#companion' });
  pack.entries.features = withLine(pack.entries.features, chainSource.id, { kind: 'action', type: 'bonus', name: 'Call familiar', bringsUp: 'find-familiar#familiar' });
  pack.entries.features = withLine(pack.entries.features, chainSource.id, { kind: 'action', type: 'bonus', name: 'Call steed', slot: 2, bringsUp: 'find-steed#steed' });
  pack.entries.magicItems = withLine(pack.entries.magicItems, ref('magic-item', 'shadow-cloak').entryId, {
    kind: 'action',
    type: 'action',
    name: 'Call shadow',
    slot: 3,
    bringsUp: '#shadow',
  });
  const lined = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);

  it("resolves the companion as its grant is keyed: an entry's, an item's or a spell's summons, with the slot", () => {
    const sheet = derive(hero, lined, [testItem(lined, 'shadow-cloak', 'veylan', true)]);
    const lineOf = (name: string) => sheet.actions.find((line) => line.name === name);
    expect(lineOf('Revive')).toMatchObject({ bringsUp: { key: companion, reference: '#companion' }, slot: 1 });
    expect(lineOf('Call familiar')).toMatchObject({ bringsUp: { key: familiar, reference: 'find-familiar#familiar' }, slot: null });
    expect(lineOf('Call shadow')).toMatchObject({ bringsUp: { key: `item:${cloak.id}#shadow`, reference: '#shadow' }, slot: 3 });
    expect(sheet.actions.filter((line) => line.bringsUp === null && line.slot === null)).toHaveLength(sheet.actions.length - 4);
  });

  it('keeps the reference of a companion the library has no entry for, without a key', () => {
    const sheet = derive(hero, lined, []);
    expect(sheet.actions.find((line) => line.name === 'Call steed')).toMatchObject({ bringsUp: { key: null, reference: 'find-steed#steed' }, slot: 2 });
  });

  it("resolves a replaced feature's companion to the grant of the feature that replaces it", () => {
    const optional = `${TEST_PACK_ID}:rule:optional-features`;
    const primalBond = ref('feature', 'primal-bond').entryId;
    const bond = pack.entries.features.find((feature) => feature.id === herdBond);
    if (bond === undefined) {
      throw new Error('The companion pack holds Herd Bond.');
    }
    const primal: FeatureEntry = {
      ...bond,
      id: primalBond,
      name: 'Primal Bond',
      rule: optional,
      replaces: ['Herd Bond'],
      effects: [{ kind: 'companion', id: 'companion', name: 'Primal Bond', role: 'companion', creatures: { slugs: ['wolf'] } }],
    };
    const features = withLine([...pack.entries.features, primal], groveSource.id, { kind: 'action', type: 'bonus', name: 'Fury', bringsUp: 'herd-bond#companion' });
    const replacing = libraryOf(libraryEntriesOf({ ...pack, entries: { ...pack.entries, features } }), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID, optional]);
    const sheet = derive(hero, replacing, []);
    expect(sheet.companionGrants.map((grant) => grant.key)).toEqual([`${primalBond}#companion`]);
    expect(sheet.actions.find((line) => line.name === 'Fury')?.bringsUp).toEqual({ key: `${primalBond}#companion`, reference: 'herd-bond#companion' });
  });
});

describe('forms', () => {
  const pack = companionPack();
  const wildShape = ref('feature', 'wild-shape').entryId;
  pack.entries.features = pack.entries.features.map((entry) =>
    entry.id === wildShape
      ? {
          ...entry,
          effects: [
            ...entry.effects,
            { kind: 'action', type: 'action', name: 'Shift', starts: '#wild-shape' },
            { kind: 'action', type: 'action', name: 'Elemental shift', starts: '#wild-shape', creatures: { slugs: ['air-elemental'] } },
          ],
        }
      : entry,
  );
  const shifting = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);

  it("makes a state with a creature pick a form, with the pick's filter, the feature's level and the creature held", () => {
    const idle = derive(hero, shifting, []).states.find((state) => state.id === form);
    expect(idle).toMatchObject({ pick: null, form: { creatures: { types: ['beast'], maxChallenge: ['1/4'] }, level: 4, picked: null } });
    const held = derive({ ...hero, states: [form], statePicks: { [form]: 'wolf' } }, shifting, []).states.find((state) => state.id === form);
    expect(held).toMatchObject({ active: true, pick: null, form: { picked: 'wolf' } });
  });

  it("gives a line its own creatures, and none to a line without them", () => {
    const lines = derive(hero, shifting, []).actions;
    expect(lines.find((line) => line.name === 'Shift')).toMatchObject({ starts: form, creatures: null });
    expect(lines.find((line) => line.name === 'Elemental shift')).toMatchObject({ starts: form, creatures: { slugs: ['air-elemental'] } });
    expect(lines.filter((line) => line.creatures !== null)).toHaveLength(1);
  });
});
