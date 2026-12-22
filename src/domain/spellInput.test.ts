import { describe, expect, it } from 'vitest';
import { PLAY_LIMITS, type Spell } from './play';
import {
  blankSpellForm,
  canAddSpell,
  firstSpellIssue,
  holdsSpell,
  parseSpellForm,
  SPELL_LEVEL_CHOICES,
  spellFormFrom,
  withoutSpell,
  withoutSpellIssue,
  withSpell,
} from './spellInput';

const bless: Spell = {
  id: 'bless',
  name: 'Bless',
  level: 1,
  prepared: true,
  alwaysPrepared: false,
  concentration: true,
  ritual: false,
  notes: 'Three creatures',
  libraryRef: null,
  source: null,
  countsFor: null,
};

describe('parseSpellForm', () => {
  it('turns a filled form into a spell with the given id, trimmed', () => {
    expect(
      parseSpellForm({ ...spellFormFrom(bless), name: '  Bless ', notes: ' Three creatures  ' }, bless),
    ).toEqual({ ok: true, spell: bless });
  });

  it('keeps every flag and the level', () => {
    const form = {
      ...blankSpellForm(),
      name: 'Detect magic',
      level: 1,
      prepared: false,
      alwaysPrepared: true,
      concentration: true,
      ritual: true,
    };

    expect(parseSpellForm(form, { id: 'd', libraryRef: null, source: null })).toEqual({
      ok: true,
      spell: {
        id: 'd',
        name: 'Detect magic',
        level: 1,
        prepared: false,
        alwaysPrepared: true,
        concentration: true,
        ritual: true,
        notes: '',
        libraryRef: null,
        source: null,
        countsFor: null,
      },
    });
  });

  it('carries the class a spell counts for, from the spell and as changed in the form', () => {
    const counted: Spell = { ...bless, countsFor: 'srd-5.1:class:cleric' };
    expect(spellFormFrom(counted).countsFor).toBe('srd-5.1:class:cleric');
    expect(parseSpellForm({ ...spellFormFrom(counted), countsFor: 'srd-5.1:class:druid' }, counted)).toEqual({
      ok: true,
      spell: { ...counted, countsFor: 'srd-5.1:class:druid' },
    });
  });

  it('saves a spell that is not prepared without a class it counts for', () => {
    const counted: Spell = { ...bless, prepared: true, countsFor: 'srd-5.1:class:cleric' };
    expect(parseSpellForm({ ...spellFormFrom(counted), prepared: false }, counted)).toEqual({
      ok: true,
      spell: { ...counted, prepared: false, countsFor: null },
    });
  });

  it('keeps the class a spell from the rules counts for when it is saved unprepared', () => {
    const book: Spell = { ...bless, source: 'wizard#spellsKnown', countsFor: 'srd-5.1:class:cleric' };
    expect(parseSpellForm({ ...spellFormFrom(book), prepared: false }, book)).toEqual({
      ok: true,
      spell: { ...book, prepared: false },
    });
  });

  it('keeps the library link of the spell being edited', () => {
    const libraryRef = { packId: 'srd-5.1', entryId: 'srd-5.1:spell:bless' };
    const linked: Spell = { ...bless, libraryRef };

    expect(parseSpellForm({ ...spellFormFrom(linked), notes: 'Changed' }, linked)).toEqual({
      ok: true,
      spell: { ...linked, notes: 'Changed' },
    });
  });

  it('needs a name', () => {
    expect(parseSpellForm({ ...blankSpellForm(), name: '   ' }, { id: 'x', libraryRef: null, source: null })).toEqual({
      ok: false,
      issues: { name: { kind: 'empty' } },
    });
  });

  it('refuses a name or notes that are too long', () => {
    const result = parseSpellForm(
      {
        ...blankSpellForm(),
        name: 'a'.repeat(PLAY_LIMITS.spellNameMaxLength + 1),
        notes: 'b'.repeat(PLAY_LIMITS.spellNotesMaxLength + 1),
      },
      { id: 'x', libraryRef: null, source: null },
    );

    expect(result).toEqual({
      ok: false,
      issues: {
        name: { kind: 'tooLong', max: PLAY_LIMITS.spellNameMaxLength },
        notes: { kind: 'tooLong', max: PLAY_LIMITS.spellNotesMaxLength },
      },
    });
  });

  it('accepts a name and notes at the limit', () => {
    const result = parseSpellForm(
      {
        ...blankSpellForm(),
        name: 'a'.repeat(PLAY_LIMITS.spellNameMaxLength),
        notes: 'b'.repeat(PLAY_LIMITS.spellNotesMaxLength),
      },
      { id: 'x', libraryRef: null, source: null },
    );

    expect(result.ok).toBe(true);
  });
});

describe('blankSpellForm', () => {
  it('starts as an empty, prepared level 1 spell', () => {
    expect(blankSpellForm()).toEqual({
      name: '',
      level: 1,
      prepared: true,
      alwaysPrepared: false,
      concentration: false,
      ritual: false,
      notes: '',
      countsFor: null,
    });
  });
});

describe('SPELL_LEVEL_CHOICES', () => {
  it('runs from cantrip to level 9', () => {
    expect(SPELL_LEVEL_CHOICES).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('issues', () => {
  it('finds the first field with an issue in form order', () => {
    expect(firstSpellIssue({ notes: { kind: 'tooLong', max: 500 }, name: { kind: 'empty' } })).toBe('name');
    expect(firstSpellIssue({ notes: { kind: 'tooLong', max: 500 } })).toBe('notes');
    expect(firstSpellIssue({})).toBeUndefined();
  });

  it('drops the issue of one field', () => {
    expect(withoutSpellIssue({ name: { kind: 'empty' }, notes: { kind: 'tooLong', max: 500 } }, 'name')).toEqual({
      notes: { kind: 'tooLong', max: 500 },
    });
  });
});

describe('spell list changes', () => {
  const cure: Spell = { ...bless, id: 'cure', name: 'Cure wounds', concentration: false };

  it('adds a new spell at the end', () => {
    expect(withSpell([bless], cure)).toEqual([bless, cure]);
  });

  it('replaces a spell with the same id in place', () => {
    const renamed = { ...bless, name: 'Bless renamed' };

    expect(withSpell([bless, cure], renamed)).toEqual([renamed, cure]);
  });

  it('removes a spell by id', () => {
    expect(withoutSpell([bless, cure], 'bless')).toEqual([cure]);
  });

  it('allows adding until the limit', () => {
    const spells = Array.from({ length: PLAY_LIMITS.spellsMax - 1 }, (_, index) => ({ ...bless, id: String(index) }));

    expect(canAddSpell(spells)).toBe(true);
    expect(canAddSpell([...spells, cure])).toBe(false);
  });
});

describe('holdsSpell', () => {
  const aid: Spell = { ...bless, id: 'aid', name: 'Aid', libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:spell:aid' } };

  it('holds a spell a row links to', () => {
    expect(holdsSpell([bless, aid], 'aid')).toBe(true);
  });

  it('holds a spell the rules give', () => {
    expect(holdsSpell([{ ...aid, id: 'class:cleric:aid', alwaysPrepared: true, source: 'class:cleric' }], 'aid')).toBe(true);
  });

  it('holds the same spell from another pack', () => {
    expect(holdsSpell([{ ...aid, libraryRef: { packId: 'test-book', entryId: 'test-book:spell:aid' } }], 'aid')).toBe(true);
  });

  it('does not hold a spell only a hand-made row names', () => {
    expect(holdsSpell([{ ...bless, name: 'Aid' }], 'aid')).toBe(false);
  });

  it('does not hold a spell no row links to', () => {
    expect(holdsSpell([bless, aid], 'bless')).toBe(false);
  });
});
