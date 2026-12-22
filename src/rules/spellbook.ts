import { BUILD_LIMITS, type Build } from '@/domain/character';
import type { Spellbook, SpellSchools } from '@/domain/effects';
import type { SpellSchool } from '@/domain/pack';

// SRD 5.1 Wizard: six spells in the book at 1st level, two more "each time you gain a wizard level".
export function bookFree(book: Spellbook, startsAt: number, level: number): number {
  return level < startsAt ? 0 : book.start + book.perLevel * (level - startsAt);
}

// The build's list of known spells holds the book, so it caps how many spells a book can take.
export function bookFull(known: readonly string[]): boolean {
  return known.length >= BUILD_LIMITS.spellsKnownMax;
}

// SRD 5.1 "Your Spellbook": a found spell of 1st level or higher, of a level the class can prepare, that the book and
// the sheet's other sources don't hold yet.
export function bookCopyable(
  book: { maxLevel: number; known: readonly string[]; held: readonly string[] },
  level: number,
  slug: string,
): boolean {
  return level >= 1 && level <= book.maxLevel && !book.known.includes(slug) && !book.held.includes(slug);
}

// A spell copied into the class's book ("Your Spellbook", SRD 5.1 p. 54): one more known spell, outside the free picks.
export function withBookSpell(build: Build, classEntryId: string, slug: string): Build {
  return {
    ...build,
    classes: build.classes.map((held) =>
      held.class.entryId !== classEntryId || held.spellsKnown.includes(slug) || bookFull(held.spellsKnown)
        ? held
        : { ...held, spellsKnown: [...held.spellsKnown, slug] },
    ),
  };
}

// A spell taken out of the class's book: a lost book is rebuilt from the prepared spells (PHB p. 114, "Replacing the
// Book"), or a spell was copied by mistake.
export function withoutBookSpell(build: Build, classEntryId: string, slug: string): Build {
  return {
    ...build,
    classes: build.classes.map((held) =>
      held.class.entryId === classEntryId ? { ...held, spellsKnown: held.spellsKnown.filter((known) => known !== slug) } : held,
    ),
  };
}

// How many more spells of 1st level and up may come from outside the schools: one for each `anyAt` level reached, less
// the ones known (PHB p. 75: Eldritch Knight; p. 98: Arcane Trickster). Below zero is over.
export function otherSchoolsLeft(schools: SpellSchools, level: number, known: readonly SpellSchool[]): number {
  const reached = schools.anyAt.filter((at) => at <= level).length;
  return reached - known.filter((school) => !schools.only.includes(school)).length;
}

// The pickers narrow to the schools once no spell from another school is left; the All spells switch shows the rest.
export function schoolFits(schools: SpellSchools | null, left: number, school: SpellSchool): boolean {
  return schools === null || left > 0 || schools.only.includes(school);
}
