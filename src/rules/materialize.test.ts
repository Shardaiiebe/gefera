import { describe, expect, it } from 'vitest';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { libraryOf } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSpellId } from '@/domain/listSpells';
import { libraryEntriesOf } from '@/domain/pack';
import type { Resource, Spell } from '@/domain/play';
import { coreRules, refIn } from '@/levelup/testRules';
import { preparedSpellIds } from '@/spells/spellSets';
import { materialize, materializeWithSheet } from './materialize';
import { withBookSpell, withoutBookSpell } from './spellbook';
import { ref, TEST_FEATS_RULE_ID, testItem, testLibrary, testName, testRulesPack, veylan, veylanItems } from './testLibrary';

const library = testLibrary();
const items = veylanItems(library);

const channelDivinity = `${ref('feature', 'channel-divinity').entryId}#channel-divinity`;

const handSpell: Spell = {
  id: 'hand',
  name: 'Bless',
  level: 1,
  prepared: true,
  alwaysPrepared: false,
  concentration: true,
  ritual: false,
  notes: 'By hand',
  libraryRef: ref('spell', 'bless'),
  source: null,
  countsFor: null,
};

const handResource: Resource = {
  id: 'luck',
  name: 'Luck',
  max: 3,
  used: 1,
  pool: false,
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
  source: null,
};

describe('materialize', () => {
  it('is the identity for a manual character', () => {
    const manual = newCharacter({ id: 'm', campaignId: 'k1', name: testName('Manual'), now: 1 });
    expect(materialize(manual, library, [])).toBe(manual);
    expect(materializeWithSheet(manual, library, []).sheet).toBeNull();
    expect(materialize({ ...manual, states: ['x#raging'] }, library, []).states).toEqual(['x#raging']);
  });

  it('keeps the states the sheet declares and drops the rest', () => {
    const raging = `${ref('feature', 'rage').entryId}#raging`;
    expect(materialize({ ...veylan(), states: ['gone#raging', raging] }, library, items).states).toEqual([]);
    const brom: Character = {
      ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
      build: {
        ...newBuild({ str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }),
        classes: [{ class: ref('class', 'brawler'), subclass: null, levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: [] }],
      },
      states: [raging, 'gone#raging'],
    };
    expect(materialize(brom, library, []).states).toEqual([raging]);
  });

  it('keeps hand-made rows, what was spent, the prepared marks, the notes and the class a spell counts for', () => {
    const counted = { ...handSpell, countsFor: ref('class', 'cleric').entryId };
    const first = materialize({ ...veylan(), spells: [counted], resources: [handResource] }, library, items);
    const played: Character = {
      ...first,
      hitPoints: { ...first.hitPoints, current: 20 },
      spells: first.spells.map((spell) => (spell.name === 'Blur' ? { ...spell, prepared: false, notes: 'Later', countsFor: 'x:class:a' } : spell)),
      resources: first.resources.map((resource) => (resource.id === channelDivinity ? { ...resource, used: 1 } : resource)),
      spellSlots: first.spellSlots.map((slot, index) => (index === 0 ? { ...slot, used: 2 } : slot)),
    };

    const again = materialize(played, library, items);

    expect(again.spells[0]).toEqual(counted);
    expect(again.resources[0]).toEqual(handResource);
    expect(again.spells.find((spell) => spell.name === 'Blur')).toMatchObject({ prepared: false, notes: 'Later', countsFor: 'x:class:a', source: expect.any(String) as string });
    expect(again.resources.find((resource) => resource.id === channelDivinity)?.used).toBe(1);
    expect(again.spellSlots[0]).toEqual({ max: 4, used: 2 });
    expect(again.hitPoints.current).toBe(20);
    expect(materialize(again, library, items)).toEqual(again);
  });

  it('drops sourced rows that are no longer derived and clamps what is used to the new maximum', () => {
    const first = materialize(veylan(), library, items);
    const spent = {
      ...first,
      resources: first.resources.map((resource) => (resource.id === channelDivinity ? { ...resource, used: 1 } : resource)),
      spellSlots: first.spellSlots.map((slot, index) => (index === 0 ? { ...slot, used: 4 } : slot)),
      extraSlots: [1, 0, 0, 1, 0, 0, 0, 0, 0],
      hitPoints: { ...first.hitPoints, current: 27 },
    };
    const build = spent.build;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const levelOne = { ...spent, build: { ...build, classes: build.classes.map((cls) => ({ ...cls, levels: cls.levels.slice(0, 1) })) } };

    const lower = materialize(levelOne, library, items);

    expect(lower.resources.map((resource) => resource.name)).toEqual([]);
    expect(lower.spells.map((spell) => spell.name)).toEqual(['Guidance', 'Spare the Dying', 'Thaumaturgy', 'Brine Spark', 'Entangle', 'Silent Image', 'Mage Hand']);
    expect(lower.spellSlots[0]).toEqual({ max: 2, used: 2 });
    expect(lower.extraSlots).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0]);
    expect(lower.hitPoints).toEqual({ current: 9, max: 9, temporary: 0 });
    expect(lower.classes).toEqual([{ name: 'Cleric', level: 1 }]);
    expect(lower.abilityScores.wis).toBe(16);
  });

  it('leaves the stored values as they are when a build entry is missing from the library', () => {
    const first = materialize(veylan(), library, items);
    const played = { ...first, hitPoints: { ...first.hitPoints, current: 20 } };
    const build = played.build;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const gone = { packId: 'gone', entryId: 'gone:class:cleric' };
    const missing: Character = { ...played, build: { ...build, classes: build.classes.map((cls) => ({ ...cls, class: gone })) } };

    const result = materializeWithSheet(missing, library, items);

    expect(result.character).toBe(missing);
    expect(result.sheet?.warnings).toContainEqual({ kind: 'missingEntry', ref: gone });
    const lostItem = testItem(library, 'ring-of-protection', 'veylan', true, { attuned: true, libraryRef: { packId: 'gone', entryId: 'gone:magic-item:ring' } });
    const withLostItem = { ...played, armorClass: 9 };
    expect(materialize(withLostItem, library, [...items, lostItem])).toBe(withLostItem);
  });

  it('keeps a known spell and its note while the spell is missing from the library, and is as before once it is back', () => {
    const toll = `${ref('class', 'cleric').entryId}#spellsKnown:brine-spark`;
    const first = materialize(veylan(), library, items);
    const noted: Character = { ...first, spells: first.spells.map((spell) => (spell.id === toll ? { ...spell, notes: 'Bell' } : spell)) };
    const withoutToll = libraryOf(
      libraryEntriesOf(testRulesPack()).filter((entry) => entry.id !== ref('spell', 'brine-spark').entryId),
      [TEST_FEATS_RULE_ID],
    );
    const hurt: Character = { ...noted, hitPoints: { ...noted.hitPoints, current: 20 } };

    const result = materializeWithSheet(hurt, withoutToll, items);

    expect(result.character).toBe(hurt);
    expect(result.sheet?.warnings).toContainEqual(expect.objectContaining({ kind: 'missingSlug', type: 'spell', slug: 'brine-spark' }));
    const back = materialize(result.character, library, items);
    expect(back).toEqual(hurt);
    expect(back.spells.find((spell) => spell.id === toll)).toMatchObject({ name: 'Brine Spark', notes: 'Bell' });
  });

  it('starts an equipped charged item at the charges it had used before', () => {
    const wand = testItem(library, 'wand-of-sparks', 'veylan', true, { chargesUsed: 3 });
    const stored = materialize(veylan(), library, [...items, wand]);
    expect(stored.resources.find((resource) => resource.id === `item:${wand.id}`)).toMatchObject({ max: 7, used: 3, source: `item:${wand.id}` });
  });

  describe('a list spell and a spellbook', () => {
    const rules = coreRules();
    const context = { library: rules.library, items: [] };
    const wizardId = refIn(rules, 'class', 'wizard').entryId;
    const clericId = refIn(rules, 'class', 'cleric').entryId;
    const levels = (from: number, count: number): BuildLevel[] =>
      Array.from({ length: count }, (_, index) => ({ characterLevel: from + index, hitPoints: from + index === 1 ? { kind: 'max' } : { kind: 'average' }, improvement: null }));
    // A cleric 3 with Wisdom 16 and a wizard 3 with Intelligence 16 each prepare 6.
    const caster = (spells: Spell[]): Character =>
      materialize(
        {
          ...newCharacter({ id: 'c', campaignId: 'k', name: testName('Caster'), now: 1 }),
          build: {
            ...newBuild({ str: 10, dex: 14, con: 14, int: 16, wis: 16, cha: 10 }),
            race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
            classes: [
              { class: refIn(rules, 'class', 'cleric'), subclass: null, levels: levels(1, 3), spellsKnown: [] },
              { class: refIn(rules, 'class', 'wizard'), subclass: null, levels: levels(4, 3), spellsKnown: [] },
            ],
          },
          spells,
        },
        rules.library,
        [],
      );
    const entry = rules.library.bySlug('spell', 'detect-magic');
    if (entry === undefined) {
      throw new Error('No spell detect-magic.');
    }
    const buildOf = (character: Character) => {
      if (character.build === null) {
        throw new Error('The caster is filled in from the rules.');
      }
      return character.build;
    };
    const counts = (character: Character) => materializeWithSheet(character, rules.library, []).sheet?.spellcasting.map((line) => line.prepared);
    const rowsOf = (character: Character) =>
      character.spells
        .filter((spell) => spell.libraryRef?.entryId === entry.id)
        .map(({ id, source, prepared, notes, countsFor }) => [id, source !== null, prepared, notes, countsFor]);
    const copied = (character: Character) => {
      const after = applyChange(character, { field: 'build', value: withBookSpell(buildOf(character), wizardId, 'detect-magic') }, context);
      expect(counts(after)).toEqual(counts(character));
      return after;
    };
    const removed = (character: Character) => applyChange(character, { field: 'build', value: withoutBookSpell(buildOf(character), wizardId, 'detect-magic') }, context);
    const listed = spellFromEntry(entry, listSpellId('detect-magic'));
    const bookId = `${wizardId}#spellsKnown:detect-magic`;

    it('keeps a list spell prepared and counted for its class when it is copied into the book, and only its notes when it was not prepared', () => {
      expect(rowsOf(copied(caster([listed])))).toEqual([[bookId, true, true, '', clericId]]);
      expect(rowsOf(copied(caster([{ ...listed, prepared: false, notes: 'Before the vault' }])))).toEqual([[bookId, true, false, 'Before the vault', null]]);
    });

    it('keeps a book spell that counted for the cleric prepared as a list copy when it leaves the book, and drops one that counted for the wizard', () => {
      const start = caster([{ ...listed, notes: 'Before the vault' }]);
      const after = removed(copied(start));
      expect(rowsOf(after)).toEqual([[listed.id, false, true, 'Before the vault', clericId]]);
      expect(counts(after)).toEqual(counts(start));
      expect(materialize(after, rules.library, [])).toEqual(after);
      const inBook = copied(caster([listed]));
      const forWizard = { ...inBook, spells: inBook.spells.map((spell) => (spell.id === bookId ? { ...spell, countsFor: null } : spell)) };
      expect(counts(forWizard)).toEqual([
        { have: 0, max: 6 },
        { have: 1, max: 6 },
      ]);
      expect(rowsOf(removed(forWizard))).toEqual([]);
    });

    const prepare = (character: Character, setId: string) => applyChange(character, { field: 'prepareSet', setId }, context);

    it('keeps the class a book spell counted for while a set leaves it unprepared, so the next set counts it there again', () => {
      const morning = { id: 'morning', name: 'Morning', spellIds: [listed.id] };
      const evening = { id: 'evening', name: 'Evening', spellIds: [listSpellId('bless')] };
      const start = { ...caster([listed]), spellSets: [morning, evening] };
      const inBook = copied(start);
      const unprepared = prepare(inBook, 'evening');
      expect(rowsOf(unprepared)).toEqual([[bookId, true, false, '', clericId]]);
      const again = prepare(unprepared, 'morning');
      expect(rowsOf(again)).toEqual([[bookId, true, true, '', clericId]]);
      expect(counts(again)).toEqual(counts(start));
    });

    it('moves a set from the book row it names to the list copy that takes its place, so the set still prepares the spell', () => {
      const inBook = copied(caster([listed]));
      const saved = { ...inBook, spellSets: [{ id: 'morning', name: 'Morning', spellIds: preparedSpellIds(inBook.spells) }] };
      expect(saved.spellSets[0]?.spellIds).toEqual([bookId]);
      const after = removed(saved);
      expect(after.spellSets).toEqual([{ id: 'morning', name: 'Morning', spellIds: [listed.id] }]);
      const prepared = prepare(after, 'morning');
      expect(rowsOf(prepared)).toEqual([[listed.id, false, true, '', clericId]]);
      expect(counts(prepared)).toEqual(counts(inBook));
    });

    it('moves a set from an unprepared book row that counted for the cleric to its list spell, so the set prepares it for the cleric', () => {
      const evening = { id: 'evening', name: 'Evening', spellIds: [listSpellId('bless')] };
      const inBook = copied({ ...caster([listed]), spellSets: [evening] });
      const morning = { id: 'morning', name: 'Morning', spellIds: preparedSpellIds(inBook.spells) };
      const unprepared = prepare({ ...inBook, spellSets: [morning, evening] }, 'evening');
      expect(rowsOf(unprepared)).toEqual([[bookId, true, false, '', clericId]]);
      const after = removed(unprepared);
      expect(rowsOf(after)).toEqual([]);
      expect(after.spellSets).toEqual([{ ...morning, spellIds: [listed.id] }, evening]);
      expect(materialize(after, rules.library, [])).toEqual(after);
      const prepared = prepare(after, 'morning');
      expect(rowsOf(prepared)).toEqual([[listed.id, false, true, '', null]]);
      expect(materializeWithSheet(prepared, rules.library, []).sheet?.preparedFor.get(listed.id)).toBe(clericId);
      expect(counts(prepared)).toEqual(counts(inBook));
    });

    it('leaves a set naming an unprepared book row that counted for the wizard to drop it when it leaves the book', () => {
      const evening = { id: 'evening', name: 'Evening', spellIds: [listSpellId('bless')] };
      const morning = { id: 'morning', name: 'Morning', spellIds: [bookId] };
      const inBook = copied({ ...caster([listed]), spellSets: [morning, evening] });
      const forWizard = { ...inBook, spells: inBook.spells.map((spell) => (spell.id === bookId ? { ...spell, countsFor: null } : spell)) };
      const unprepared = prepare(forWizard, 'evening');
      expect(rowsOf(unprepared)).toEqual([[bookId, true, false, '', null]]);
      const after = removed(unprepared);
      expect(rowsOf(after)).toEqual([]);
      expect(after.spellSets).toEqual([morning, evening]);
      const prepared = prepare(after, 'morning');
      expect(rowsOf(prepared)).toEqual([]);
      expect(prepared.spellSets).toEqual([{ ...morning, spellIds: [] }, evening]);
    });

    it('stores a list copy kept for its notes only once when the book row leaves the book, prepared for the class the book row counted for', () => {
      const inBook = copied(caster([{ ...listed, notes: 'Before the vault' }]));
      const kept = { ...listed, prepared: false, notes: 'Again' };
      const morning = { id: 'morning', name: 'Morning', spellIds: [bookId, listed.id] };
      const both = materialize({ ...inBook, spells: [...inBook.spells, kept], spellSets: [morning] }, rules.library, []);
      expect(rowsOf(both)).toEqual([
        [bookId, true, true, 'Before the vault', clericId],
        [listed.id, false, false, 'Again', null],
      ]);
      const after = removed(both);
      expect(rowsOf(after)).toEqual([[listed.id, false, true, 'Again', clericId]]);
      expect(after.spellSets).toEqual([{ ...morning, spellIds: [listed.id] }]);
      expect(counts(after)).toEqual(counts(inBook));
      expect(materialize(after, rules.library, [])).toEqual(after);
      const prepared = { ...both, spells: both.spells.map((spell) => (spell.id === listed.id ? { ...spell, prepared: true } : spell)) };
      expect(rowsOf(removed(prepared))).toEqual([[listed.id, false, true, 'Again', null]]);
    });
  });
});
