import { describe, expect, it } from 'vitest';
import { applyChange, type ChangeContext } from '@/domain/applyChange';
import { newBuild, newCharacter, type Build, type BuildLevel, type Character, type SpellSet } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf, type EntryType, type LibraryRef } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { levelUpPlan, newLevelUpDraft } from '@/levelup/levelUpPlan';
import { derive, type DerivedSpell } from './derive';
import { materialize, regrantedIds } from './materialize';
import { ref, TEST_FEATS_RULE_ID, testItem, testName, testRulesPack } from './testLibrary';

const mossfoot = ref('subrace', 'deep-mossfoot');
const briars = ref('subclass', 'oath-of-briars');
const briarSpells = ref('feature', 'briar-spells');
const thornLore = ref('feature', 'thorn-lore');
const amulet = ref('magic-item', 'thorn-amulet');
const thornRing = ref('magic-item', 'thorn-ring');
const clericId = ref('class', 'cleric').entryId;

function cloneOf<T extends { id: string }>(entries: readonly T[], type: EntryType, slug: string): T {
  const id = ref(type, slug).entryId;
  const entry = entries.find((each) => each.id === id);
  if (entry === undefined) {
    throw new Error(`No ${type} ${slug} in the test pack.`);
  }
  return structuredClone(entry);
}

const thornlashKnown: Effect = { kind: 'spells', ability: 'wis', spells: [{ spell: 'thornlash', prepared: 'known' }] };

// Deep Mossfoot (a subrace) and two attuned items grant Thornlash; Oath of Briars gets it as always prepared at level 3.
// Oath of Briars grants Briarbind as known; the cleric's Thorn Lore grants it again at level 3, ahead of the subclass.
function briarRules() {
  const pack = testRulesPack();
  const { entries } = pack;
  entries.spells.push(
    { ...cloneOf(entries.spells, 'spell', 'bless'), id: ref('spell', 'thornlash').entryId, name: 'Thornlash', classes: ['cleric'] },
    { ...cloneOf(entries.spells, 'spell', 'bless'), id: ref('spell', 'briarbind').entryId, name: 'Briarbind', classes: ['cleric'] },
  );
  entries.subraces.push({ ...cloneOf(entries.subraces, 'subrace', 'high-elf'), id: mossfoot.entryId, name: 'Deep Mossfoot', effects: [thornlashKnown] });
  entries.subclasses.push({
    ...cloneOf(entries.subclasses, 'subclass', 'tide'),
    id: briars.entryId,
    name: 'Oath of Briars',
    title: 'Oath',
    effects: [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'briarbind', prepared: 'known' }] }],
  });
  entries.features.push(
    {
      ...cloneOf(entries.features, 'feature', 'spellcasting'),
      id: briarSpells.entryId,
      name: 'Briar Spells',
      owner: { type: 'subclass', slug: 'oath-of-briars' },
      level: 3,
      effects: [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'thornlash', prepared: 'always' }] }],
    },
    {
      ...cloneOf(entries.features, 'feature', 'spellcasting'),
      id: thornLore.entryId,
      name: 'Thorn Lore',
      owner: { type: 'class', slug: 'cleric' },
      level: 3,
      effects: [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'briarbind', prepared: 'known' }] }],
    },
  );
  entries.magicItems.push(
    { ...cloneOf(entries.magicItems, 'magic-item', 'ring-of-protection'), id: amulet.entryId, name: 'Thorn Amulet', effects: [thornlashKnown] },
    { ...cloneOf(entries.magicItems, 'magic-item', 'ring-of-protection'), id: thornRing.entryId, name: 'Thorn Ring', effects: [thornlashKnown] },
  );
  const all = libraryEntriesOf(pack);
  return { entries: all, library: libraryOf(all, [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]) };
}

const rules = briarRules();
const { library } = rules;
const context: ChangeContext = { library, items: [] };

const levelsOf = (count: number): BuildLevel[] =>
  Array.from({ length: count }, (_, index) => ({ characterLevel: index + 1, hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' }, improvement: null }));

function buildOf(levels: number, subrace: LibraryRef | null, subclass: LibraryRef | null): Build {
  return {
    ...newBuild({ str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 10 }),
    race: { race: ref('race', 'elf'), subrace, label: null },
    classes: [{ class: ref('class', 'cleric'), subclass, levels: levelsOf(levels), spellsKnown: ['guidance'] }],
  };
}

function bramble(build: Build, spells: Spell[] = [], spellSets: SpellSet[] = []): Character {
  return { ...newCharacter({ id: 'bramble', campaignId: 'k1', name: testName('Bramble'), now: 1 }), build, spells, spellSets };
}

function levelledUp(character: Character): Character {
  const { build } = character;
  if (build === null) {
    throw new Error('Bramble is automated.');
  }
  const automated = { ...character, build };
  const plan = levelUpPlan({ character: automated, before: derive(automated, library, []), draft: newLevelUpDraft(build), rules, items: [] });
  if (plan.levelUp === null) {
    throw new Error(`The level-up is incomplete: ${plan.steps.map((step) => step.kind).join(', ')}.`);
  }
  return applyChange(character, { field: 'levelUp', value: plan.levelUp, at: build.classes.reduce((sum, cls) => sum + cls.levels.length, 0) + 1 }, context);
}

const rowOf = (character: Character, name: string): Spell => {
  const [row, ...more] = character.spells.filter((spell) => spell.name === name);
  if (row === undefined || more.length > 0) {
    throw new Error(`${name} is stored ${String(more.length + (row === undefined ? 0 : 1))} times.`);
  }
  return row;
};
const withRow = (character: Character, id: string, patch: Partial<Spell>): Character => ({
  ...character,
  spells: character.spells.map((spell) => (spell.id === id ? { ...spell, ...patch } : spell)),
});

const raceThornlash = `${mossfoot.entryId}#0:thornlash`;
const oathThornlash = `${briarSpells.entryId}#0:thornlash`;
const oathBriarbind = `${briars.entryId}#0:briarbind`;
const loreBriarbind = `${thornLore.entryId}#0:briarbind`;
const dawn = (...spellIds: string[]): SpellSet => ({ id: 'dawn', name: 'Dawn', spellIds });

describe('a spell row another grant takes over', () => {
  const two = materialize(bramble(buildOf(2, mossfoot, briars)), library, []);
  const played = {
    ...withRow(withRow(two, raceThornlash, { notes: 'Lashes from below' }), oathBriarbind, { prepared: false, notes: 'Bind', countsFor: clericId }),
    spellSets: [dawn(raceThornlash, oathBriarbind)],
  };
  const three = levelledUp(played);

  it('starts with the subrace and the subclass as the owners at level 2', () => {
    expect(rowOf(two, 'Thornlash')).toMatchObject({ id: raceThornlash, source: `${mossfoot.entryId}#0`, alwaysPrepared: true });
    expect(rowOf(two, 'Briarbind')).toMatchObject({ id: oathBriarbind, alwaysPrepared: false, prepared: true });
  });

  it('keeps its notes and its place in a spell set when a level-up gives the spell to a grant ahead in source order', () => {
    expect(rowOf(three, 'Thornlash')).toMatchObject({ id: oathThornlash, source: `${briarSpells.entryId}#0`, notes: 'Lashes from below', alwaysPrepared: true });
    expect(three.spellSets).toEqual([dawn(oathThornlash, loreBriarbind)]);
    expect(three.spells.some((spell) => spell.id === raceThornlash)).toBe(false);
    expect(materialize(three, library, [])).toEqual(three);
  });

  it('keeps its Prepared mark and the class it counted for where the toggle applies', () => {
    expect(rowOf(three, 'Briarbind')).toMatchObject({ id: loreBriarbind, prepared: false, notes: 'Bind', countsFor: clericId, alwaysPrepared: false });
  });

  it('undoes the level-up exactly', () => {
    expect(applyChange(three, { field: 'undoLevelUp' }, context)).toEqual({ ...played, lastLevelUp: null });
  });

  it('gives the row back to the remaining grant when the owning grant goes', () => {
    const withoutOath = applyChange(three, { field: 'build', value: buildOf(3, mossfoot, null) }, context);
    expect(rowOf(withoutOath, 'Thornlash')).toMatchObject({ id: raceThornlash, notes: 'Lashes from below', alwaysPrepared: true });
    expect(withoutOath.spells.some((spell) => spell.name === 'Briarbind' && spell.id === loreBriarbind)).toBe(true);
    expect(withoutOath.spellSets).toEqual([dawn(raceThornlash, loreBriarbind)]);
  });

  it('drops the row when no grant is left', () => {
    const plain = applyChange(three, { field: 'build', value: buildOf(3, null, null) }, context);
    expect(plain.spells.some((spell) => spell.name === 'Thornlash')).toBe(false);
    expect(plain.spellSets).toEqual([dawn(oathThornlash, loreBriarbind)]);
  });
});

describe('a spell two attuned items grant', () => {
  const amuletThornlash = `${amulet.entryId}#0:thornlash`;
  const ringThornlash = `${thornRing.entryId}#0:thornlash`;
  const itemsWith = (amuletAttuned: boolean) => [
    testItem(library, 'thorn-amulet', 'bramble', true, { attuned: amuletAttuned }),
    testItem(library, 'thorn-ring', 'bramble', true, { attuned: true }),
  ];
  const both = materialize(bramble(buildOf(2, null, null)), library, itemsWith(true));
  const noted = { ...withRow(both, amuletThornlash, { notes: 'From the amulet' }), spellSets: [dawn(amuletThornlash)] };

  it('moves the row to the ring when the amulet is unattuned, and back when it is attuned again', () => {
    expect(rowOf(both, 'Thornlash').id).toBe(amuletThornlash);
    const ringOnly = materialize(noted, library, itemsWith(false));
    expect(rowOf(ringOnly, 'Thornlash')).toMatchObject({ id: ringThornlash, notes: 'From the amulet', alwaysPrepared: true });
    expect(ringOnly.spellSets).toEqual([dawn(ringThornlash)]);
    expect(materialize(ringOnly, library, itemsWith(false))).toEqual(ringOnly);
    const again = materialize(ringOnly, library, itemsWith(true));
    expect(rowOf(again, 'Thornlash')).toMatchObject({ id: amuletThornlash, notes: 'From the amulet' });
    expect(again.spellSets).toEqual([dawn(amuletThornlash)]);
  });
});

describe('regrantedIds', () => {
  const derivedRow = (id: string, slug: string): DerivedSpell => ({
    id,
    source: id,
    from: { id: 'x', name: 'X', level: null },
    slug,
    name: slug,
    level: 1,
    concentration: false,
    ritual: false,
    libraryRef: ref('spell', slug),
    alwaysPrepared: false,
    alwaysPreparedByClass: false,
    book: null,
    ability: null,
    freeCasts: [],
    castLevel: null,
  });
  const storedRow = (id: string, slug: string, source: string | null): Spell => ({
    id,
    name: slug,
    level: 1,
    prepared: true,
    alwaysPrepared: false,
    concentration: false,
    ritual: false,
    notes: '',
    libraryRef: ref('spell', slug),
    source,
    countsFor: null,
  });

  it('renames a sourced row to the new row of its spell, and leaves hand-made, lapsed, still-derived and already-stored rows alone', () => {
    const stored = [storedRow('a:bless', 'bless', 'a'), storedRow('hand', 'bless', null), storedRow('b:guidance', 'guidance', 'b'), storedRow('c:blink', 'blink', 'c'), storedRow('d:mage-hand', 'mage-hand', 'd'), storedRow('e:mage-hand', 'mage-hand', 'e')];
    const derived = [derivedRow('z:bless', 'bless'), derivedRow('y:guidance', 'guidance'), derivedRow('c:blink', 'blink'), derivedRow('e:mage-hand', 'mage-hand')];
    expect(regrantedIds(stored, derived, new Set(['b:guidance']))).toEqual(new Map([['a:bless', 'z:bless']]));
  });

  it('renames one row per new row', () => {
    const stored = [storedRow('a:bless', 'bless', 'a'), storedRow('b:bless', 'bless', 'b')];
    expect(regrantedIds(stored, [derivedRow('z:bless', 'bless')], new Set())).toEqual(new Map([['a:bless', 'z:bless']]));
  });
});
