import { describe, expect, it } from 'vitest';
import { BUILD_LIMITS, newBuild, type Build, type BuildClass } from '@/domain/character';
import { bookCopyable, bookFree, bookFull, otherSchoolsLeft, schoolFits, withBookSpell, withoutBookSpell } from './spellbook';

const WIZARD = { start: 6, perLevel: 2 };
const RUNEGUARD = { only: ['abjuration' as const, 'divination' as const], anyAt: [3, 9, 15] };

function classOf(entryId: string, spellsKnown: string[]): BuildClass {
  return { class: { packId: 'srd-5.1', entryId }, subclass: null, levels: [], spellsKnown };
}

function buildOf(...classes: BuildClass[]): Build {
  return { ...newBuild({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }), classes };
}

describe('bookFree', () => {
  it('gives six spells at 1st level and two at each level after (SRD 5.1 p. 52-53)', () => {
    expect(bookFree(WIZARD, 1, 1)).toBe(6);
    expect(bookFree(WIZARD, 1, 2)).toBe(8);
    expect(bookFree(WIZARD, 1, 20)).toBe(44);
  });

  it('counts from the level the class starts casting', () => {
    expect(bookFree(WIZARD, 3, 2)).toBe(0);
    expect(bookFree(WIZARD, 3, 3)).toBe(6);
    expect(bookFree(WIZARD, 3, 4)).toBe(8);
  });
});

describe('withBookSpell', () => {
  const wizard = 'srd-5.1:class:wizard';
  const cleric = 'srd-5.1:class:cleric';

  it("adds the spell to that class's book once and leaves another class alone", () => {
    const build = buildOf(classOf(cleric, ['guidance']), classOf(wizard, ['shield']));
    const copied = withBookSpell(withBookSpell(build, wizard, 'identify'), wizard, 'identify');
    expect(copied.classes.map((held) => held.spellsKnown)).toEqual([['guidance'], ['shield', 'identify']]);
  });

  it('stops at the limit of known spells a build can hold', () => {
    const full = Array.from({ length: BUILD_LIMITS.spellsKnownMax }, (_, index) => `spell-${String(index)}`);
    const build = buildOf(classOf(wizard, full));
    expect(bookFull(full)).toBe(true);
    expect(bookFull(full.slice(1))).toBe(false);
    expect(withBookSpell(build, wizard, 'identify')).toEqual(build);
  });
});

describe('withoutBookSpell', () => {
  const wizard = 'srd-5.1:class:wizard';
  const cleric = 'srd-5.1:class:cleric';

  it("takes the spell out of that class's book only", () => {
    const build = buildOf(classOf(cleric, ['guidance', 'shield']), classOf(wizard, ['fire-bolt', 'shield', 'identify']));
    expect(withoutBookSpell(build, wizard, 'shield').classes.map((held) => held.spellsKnown)).toEqual([
      ['guidance', 'shield'],
      ['fire-bolt', 'identify'],
    ]);
    expect(withoutBookSpell(build, wizard, 'sleep')).toEqual(build);
  });
});

describe('bookCopyable', () => {
  const book = { maxLevel: 2, known: ['shield'], held: ['shield', 'misty-step'] };

  it('takes a spell of 1st level up to the highest the class can prepare (SRD 5.1 p. 54)', () => {
    expect(bookCopyable(book, 1, 'identify')).toBe(true);
    expect(bookCopyable(book, 2, 'mirror-image')).toBe(true);
    expect(bookCopyable(book, 0, 'light')).toBe(false);
    expect(bookCopyable(book, 3, 'fireball')).toBe(false);
  });

  it('leaves out a spell the book holds or the sheet has from another source', () => {
    expect(bookCopyable(book, 1, 'shield')).toBe(false);
    expect(bookCopyable(book, 2, 'misty-step')).toBe(false);
  });
});

describe('otherSchoolsLeft', () => {
  it('allows one spell from any school per any-school level reached, less those known', () => {
    expect(otherSchoolsLeft(RUNEGUARD, 2, [])).toBe(0);
    expect(otherSchoolsLeft(RUNEGUARD, 3, ['abjuration', 'divination'])).toBe(1);
    expect(otherSchoolsLeft(RUNEGUARD, 3, ['abjuration', 'enchantment'])).toBe(0);
    expect(otherSchoolsLeft(RUNEGUARD, 8, ['enchantment', 'illusion'])).toBe(-1);
    expect(otherSchoolsLeft(RUNEGUARD, 15, ['enchantment', 'illusion'])).toBe(1);
  });
});

describe('schoolFits', () => {
  it('lets any school through while one from any school is left, then only the listed ones', () => {
    expect(schoolFits(null, 0, 'necromancy')).toBe(true);
    expect(schoolFits(RUNEGUARD, 1, 'necromancy')).toBe(true);
    expect(schoolFits(RUNEGUARD, 0, 'necromancy')).toBe(false);
    expect(schoolFits(RUNEGUARD, -1, 'divination')).toBe(true);
  });
});
