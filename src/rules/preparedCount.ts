import type { Spellcasting } from '@/domain/effects';
import { listSlugOf } from '@/domain/listSpells';
import type { Spell } from '@/domain/play';

// SRD 5.1, Cleric, Druid and Wizard: ability modifier + class level; Paladin: Charisma modifier + half the paladin
// level, rounded down. Always at least one spell. Always-prepared spells don't count against it.
export function preparedCount(
  prepares: Spellcasting['prepares'],
  abilityModifier: number,
  classLevel: number,
): number | null {
  switch (prepares) {
    case null:
      return null;
    case 'abilityPlusLevel':
      return Math.max(1, abilityModifier + classLevel);
    case 'abilityPlusHalfLevel':
      return Math.max(1, abilityModifier + Math.floor(classLevel / 2));
  }
}

export interface PreparingClass {
  key: string;
  max: number;
}

// `upTo`: the highest spell level the class prepares. `book`: the ids of its spellbook's spells, null for a class that
// prepares from its whole list.
export interface PreparingLine {
  key: string;
  upTo: number;
  ownSource: string;
  book: ReadonlySet<string> | null;
}

// PHB p. 164: each class prepares as if single-classed, so only up to its own highest level. PHB p. 114: a wizard
// prepares only from its spellbook, so it takes its book's spells, and a spell the player added by hand only when no
// whole-list class can prepare it (they may keep their book by hand). A spell in the book stays on the other classes'
// lists, so a whole-list class can prepare it too. `onList`: whether the line's list has the spell.
export function preparingLines<T extends PreparingLine>(
  lines: readonly T[],
  spell: Pick<Spell, 'id' | 'source' | 'level'>,
  onList: (line: T) => boolean,
): T[] {
  const able = lines.filter((line) => spell.level <= line.upTo && onList(line));
  const own = (line: T) => spell.source === line.ownSource;
  const inBook = lines.some((line) => line.book !== null && (own(line) || line.book.has(spell.id)));
  const fromList = able.filter((line) => line.book === null && (spell.source === null || inBook || own(line)));
  const byHand = spell.source === null && listSlugOf(spell.id) === null && fromList.length === 0;
  return able.filter((line) => (line.book === null ? fromList.includes(line) : own(line) || line.book.has(spell.id) || byHand));
}

// `classes`: the preparing classes that can prepare the spell (`preparingLines`). `countsFor`: the class the player
// picked, else the class whose spellbook holds the spell, or null.
export interface PreparedCandidate {
  id: string;
  classes: readonly string[];
  countsFor: string | null;
}

// PHB p. 164, Multiclassing: each class prepares its own spells, so a prepared spell counts for one class. A spell one
// class can prepare counts there, a picked class holds when it can prepare the spell; any other shared spell goes to
// the class with the most room left (ties to the earlier class), so once every class is full it counts for the first.
// Returns the class per spell id; a spell no class can prepare is left out.
export function assignPrepared(
  classes: readonly PreparingClass[],
  candidates: readonly PreparedCandidate[],
): Map<string, string> {
  const have = new Map(classes.map((cls) => [cls.key, 0]));
  const assigned = new Map<string, string>();
  const assign = (id: string, key: string) => {
    assigned.set(id, key);
    have.set(key, (have.get(key) ?? 0) + 1);
  };
  const eligible = (candidate: PreparedCandidate) => classes.filter((cls) => candidate.classes.includes(cls.key));
  const shared: { id: string; classes: PreparingClass[] }[] = [];
  for (const candidate of candidates) {
    const on = eligible(candidate);
    const picked = on.find((cls) => cls.key === candidate.countsFor);
    const fixed = on.length === 1 ? on[0] : picked;
    if (fixed !== undefined) {
      assign(candidate.id, fixed.key);
    } else if (on.length > 1) {
      shared.push({ id: candidate.id, classes: on });
    }
  }
  const room = (cls: PreparingClass) => Math.max(0, cls.max - (have.get(cls.key) ?? 0));
  for (const { id, classes: on } of shared) {
    const [first, ...rest] = on;
    if (first !== undefined) {
      assign(id, rest.reduce((best, cls) => (room(cls) > room(best) ? cls : best), first).key);
    }
  }
  return assigned;
}
