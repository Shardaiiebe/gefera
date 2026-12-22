import { describe, expect, it } from 'vitest';
import {
  addsSpell,
  isPlainListCopy,
  listSlugOf,
  listSpellId,
  preparedAs,
  returnsToList,
  withListSpell,
  withPrepared,
  withSavedSpell,
} from './listSpells';
import { PLAY_LIMITS, type Spell } from './play';

const spell = (id: string, patch: Partial<Spell> = {}): Spell => ({
  id,
  name: id,
  level: 1,
  prepared: true,
  alwaysPrepared: false,
  concentration: false,
  ritual: false,
  notes: '',
  libraryRef: { packId: 'srd-5.1', entryId: `srd-5.1:spell:${listSlugOf(id) ?? id}` },
  source: null,
  countsFor: null,
  ...patch,
});

const listed: ReadonlySet<string> = new Set(['bless']);
const unlisted: ReadonlySet<string> = new Set();

describe('list spell ids', () => {
  it('turns a slug into a list id and back, and finds no slug in any other id', () => {
    expect(listSpellId('bless')).toBe('list:bless');
    expect(listSlugOf('list:bless')).toBe('bless');
    expect(listSlugOf('6f1c2a7e-uuid')).toBeNull();
    expect(listSlugOf('cleric#spellsKnown:bless')).toBeNull();
  });
});

describe('isPlainListCopy', () => {
  it('holds for a list spell with nothing of the player besides its Prepared mark and the class it counts for', () => {
    expect(isPlainListCopy(spell('list:bless'))).toBe(true);
    expect(isPlainListCopy(spell('list:bless', { prepared: false }))).toBe(true);
    expect(isPlainListCopy(spell('list:bless', { countsFor: 'srd-5.1:class:cleric' }))).toBe(true);
  });

  it('fails for a noted list spell and any other row', () => {
    expect(isPlainListCopy(spell('list:bless', { notes: 'Three allies' }))).toBe(false);
    expect(isPlainListCopy(spell('list:bless', { alwaysPrepared: true }))).toBe(false);
    expect(isPlainListCopy(spell('list:bless', { source: 'x#1' }))).toBe(false);
    expect(isPlainListCopy(spell('bless'))).toBe(false);
  });
});

describe('returnsToList', () => {
  it('holds for an unprepared plain list copy while a list still has its slug', () => {
    expect(returnsToList(spell('list:bless', { prepared: false }), listed)).toBe(true);
    expect(returnsToList(spell('list:bless', { prepared: false }), unlisted)).toBe(false);
    expect(returnsToList(spell('list:bless'), listed)).toBe(false);
    expect(returnsToList(spell('list:bless', { prepared: false, notes: 'Kept' }), listed)).toBe(false);
    expect(returnsToList(spell('bless', { prepared: false }), listed)).toBe(false);
  });
});

describe('preparedAs', () => {
  it('sets the Prepared mark and drops the class an unprepared spell counted for', () => {
    const counted = spell('list:bless', { countsFor: 'srd-5.1:class:cleric' });
    expect(preparedAs(counted, true)).toEqual(counted);
    expect(preparedAs(counted, false)).toEqual(spell('list:bless', { prepared: false }));
  });

  it('keeps the class a rules row counts for, as a spellbook spell without one counts for the book', () => {
    const book = spell('wizard#spellsKnown:bless', { source: 'wizard#spellsKnown', countsFor: 'srd-5.1:class:cleric' });
    expect(preparedAs(book, false)).toEqual({ ...book, prepared: false });
  });
});

describe('withPrepared', () => {
  it('sets the Prepared mark of one spell', () => {
    expect(withPrepared([spell('a'), spell('b', { prepared: false })], 'b', true, listed).map((each) => each.prepared)).toEqual([true, true]);
    expect(withPrepared([spell('a'), spell('list:bless', { notes: 'Kept' })], 'list:bless', false, listed)).toEqual([
      spell('a'),
      spell('list:bless', { notes: 'Kept', prepared: false }),
    ]);
  });

  it('removes a plain list copy that is unprepared while a list still has it, also one counted for a picked class', () => {
    expect(withPrepared([spell('a'), spell('list:bless')], 'list:bless', false, listed)).toEqual([spell('a')]);
    expect(withPrepared([spell('list:bless', { countsFor: 'srd-5.1:class:cleric' })], 'list:bless', false, listed)).toEqual([]);
  });

  it('keeps a plain list copy unprepared, without a class it counts for, when no list has it', () => {
    expect(withPrepared([spell('list:bless', { countsFor: 'srd-5.1:class:cleric' })], 'list:bless', false, unlisted)).toEqual([
      spell('list:bless', { prepared: false }),
    ]);
  });
});

describe('withListSpell', () => {
  it('stores a list spell as prepared', () => {
    expect(withListSpell([spell('a')], spell('list:bless', { prepared: false }))).toEqual([spell('a'), spell('list:bless')]);
  });

  it('changes nothing for a spell already held, by id or by slug, or without a list id', () => {
    const held = [spell('list:bless', { prepared: false, notes: 'Kept' })];
    expect(withListSpell(held, spell('list:bless'))).toEqual(held);
    expect(withListSpell([spell('bless')], spell('list:bless'))).toEqual([spell('bless')]);
    expect(withListSpell([], spell('bless'))).toEqual([]);
  });

  it(`changes nothing once the sheet holds ${String(PLAY_LIMITS.spellsMax)} spells`, () => {
    const full = Array.from({ length: PLAY_LIMITS.spellsMax }, (_, index) => spell(`s${String(index)}`));
    expect(withListSpell(full, spell('list:bless'))).toEqual(full);
    expect(withListSpell(full.slice(1), spell('list:bless'))).toHaveLength(PLAY_LIMITS.spellsMax);
  });
});

describe('withSavedSpell', () => {
  it('stores a list spell saved prepared or with notes, and drops one saved with nothing of the player while a list has it', () => {
    const stored = [spell('row-a')];
    expect(withSavedSpell(stored, spell('list:bless'), listed)).toEqual([spell('row-a'), spell('list:bless')]);
    expect(withSavedSpell(stored, spell('list:bless', { prepared: false, notes: 'Two targets' }), listed)).toEqual([
      spell('row-a'),
      spell('list:bless', { prepared: false, notes: 'Two targets' }),
    ]);
    expect(withSavedSpell([...stored, spell('list:bless')], spell('list:bless', { prepared: false }), listed)).toEqual(stored);
    expect(withSavedSpell(stored, spell('list:bless', { prepared: false }), listed)).toEqual(stored);
  });

  it('keeps a list spell saved unprepared when no list has it', () => {
    expect(withSavedSpell([spell('list:bless')], spell('list:bless', { prepared: false }), unlisted)).toEqual([
      spell('list:bless', { prepared: false }),
    ]);
  });

  it('keeps any other spell saved unprepared', () => {
    expect(withSavedSpell([spell('row-a')], spell('row-a', { prepared: false }), listed)).toEqual([spell('row-a', { prepared: false })]);
  });
});

describe('addsSpell', () => {
  it('adds a list spell saved prepared or with notes, and nothing for one saved as it was on the list or already stored', () => {
    const stored = [spell('row-a'), spell('list:bless', { notes: 'Two targets' })];
    expect(addsSpell([spell('row-a')], spell('list:bless'), listed)).toBe(true);
    expect(addsSpell([spell('row-a')], spell('list:bless', { prepared: false, notes: 'Two targets' }), listed)).toBe(true);
    expect(addsSpell([spell('row-a')], spell('list:bless', { prepared: false }), listed)).toBe(false);
    expect(addsSpell(stored, spell('list:bless', { prepared: false }), listed)).toBe(false);
    expect(addsSpell(stored, spell('row-a', { notes: 'Mine' }), listed)).toBe(false);
    expect(addsSpell(stored, spell('row-b'), listed)).toBe(true);
  });
});
