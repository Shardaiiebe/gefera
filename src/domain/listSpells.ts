import type { Spell } from './play';
import { canAddSpell, holdsSpell, withoutSpell, withSpell } from './spellInput';

// A spell a class prepares from its whole list is stored only while prepared or noted, under a fixed id per slug, so a
// spell set keeps naming it after the row is gone.
export const LIST_ID_PREFIX = 'list:';

export function listSpellId(slug: string): string {
  return `${LIST_ID_PREFIX}${slug}`;
}

export function listSlugOf(id: string): string | null {
  return id.startsWith(LIST_ID_PREFIX) ? id.slice(LIST_ID_PREFIX.length) : null;
}

// A list spell that holds nothing of the player's besides its Prepared mark.
export function isPlainListCopy(spell: Spell): boolean {
  return listSlugOf(spell.id) !== null && spell.source === null && spell.notes === '' && !spell.alwaysPrepared;
}

// An unprepared plain list copy is shown from the list again, while a class's list (`listed`, by slug) still has it.
export function returnsToList(spell: Spell, listed: ReadonlySet<string>): boolean {
  const slug = listSlugOf(spell.id);
  return slug !== null && listed.has(slug) && !spell.prepared && isPlainListCopy(spell);
}

// A spell that isn't prepared counts for no class. A rules row keeps the class picked for it: a spellbook spell
// without one counts for the book's class, so clearing it would move the spell.
export function preparedAs(spell: Spell, prepared: boolean): Spell {
  return prepared || spell.source !== null ? { ...spell, prepared } : { ...spell, prepared, countsFor: null };
}

export function withPrepared(spells: readonly Spell[], id: string, prepared: boolean, listed: ReadonlySet<string>): Spell[] {
  return spells.flatMap((spell) => {
    if (spell.id !== id) {
      return [spell];
    }
    const changed = preparedAs(spell, prepared);
    return returnsToList(changed, listed) ? [] : [changed];
  });
}

// Stores a list spell as prepared; a spell already held, or a full sheet, leaves the spells as they are.
export function withListSpell(spells: readonly Spell[], spell: Spell): Spell[] {
  const slug = listSlugOf(spell.id);
  if (slug === null || holdsSpell(spells, slug) || spells.some((held) => held.id === spell.id) || !canAddSpell(spells)) {
    return [...spells];
  }
  return [...spells, { ...spell, prepared: true }];
}

export function withSavedSpell(spells: readonly Spell[], spell: Spell, listed: ReadonlySet<string>): Spell[] {
  return returnsToList(spell, listed) ? withoutSpell(spells, spell.id) : withSpell(spells, spell);
}

// Whether `withSavedSpell` stores the spell as a new row.
export function addsSpell(spells: readonly Spell[], spell: Spell, listed: ReadonlySet<string>): boolean {
  return !returnsToList(spell, listed) && !spells.some((held) => held.id === spell.id);
}
