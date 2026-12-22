import type { Companion, CompanionPatch } from '@/domain/companion';
import type { CreatureData } from '@/domain/creature';
import { slugOfId } from '@/domain/library';
import type { LibraryEntry, LibraryEntryOf } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import type { CompanionGrant } from './companionGrants';
import { followsSpellLevel } from './creatureNumbers';
import type { LineBringsUp } from './derive';

// The summons grant of a held spell, which casting it brings up.
export function summonsGrantOf(spell: Pick<Spell, 'libraryRef'>, grants: readonly CompanionGrant[]): CompanionGrant | null {
  const ref = spell.libraryRef;
  return ref === null ? null : (grants.find((grant) => grant.spellLevel !== null && grant.source.id === ref.entryId) ?? null);
}

// The grant an action line brings up, when the sheet holds it.
export function lineGrantOf(key: string | null, grants: readonly CompanionGrant[]): CompanionGrant | null {
  return key === null ? null : (grants.find((grant) => grant.key === key) ?? null);
}

export type BringUpBlock = { kind: 'needsSpell'; name: string } | { kind: 'nothing' };

// Why a line's Use has nothing to bring up: the sheet holds no grant for its companion. A spell's summons needs the
// spell, named from the library, or from the character's row of it when the library lacks the entry or the row is in
// `lapsed`. A row whose entry is in the library without that summons has nothing to bring up.
export function bringUpBlock(
  bringsUp: LineBringsUp | null,
  grants: readonly CompanionGrant[],
  entries: readonly LibraryEntry[],
  spells: readonly Pick<Spell, 'id' | 'name' | 'libraryRef'>[],
  lapsed: ReadonlySet<string>,
): BringUpBlock | null {
  if (bringsUp === null || lineGrantOf(bringsUp.key, grants) !== null) {
    return null;
  }
  const { key, reference } = bringsUp;
  if (key === null) {
    const slug = reference.slice(0, reference.indexOf('#'));
    const row = spells.find((spell) => spell.libraryRef !== null && slugOfId(spell.libraryRef.entryId) === slug);
    const entryId = row?.libraryRef?.entryId;
    const inLibrary = entries.some((entry) => entry.id === entryId);
    return row === undefined || (inLibrary && !lapsed.has(row.id)) ? { kind: 'nothing' } : { kind: 'needsSpell', name: row.name };
  }
  const at = key.lastIndexOf('#');
  const entry = entries.find((candidate) => candidate.id === key.slice(0, at));
  return entry?.type === 'spell' && entry.entry.summons?.id === key.slice(at + 1) ? { kind: 'needsSpell', name: entry.entry.name } : { kind: 'nothing' };
}

export type BringUpPlan = { kind: 'restore'; companion: Companion } | { kind: 'add'; only: LibraryEntryOf<'creature'> | null } | { kind: 'none' };

// The companion of the grant that is out comes back, else the one dismissed last. Without one a creature is added:
// `only` when exactly one fits and it asks for nothing, such as a type or the cast level.
export function bringUpPlan(
  grant: Pick<CompanionGrant, 'key'>,
  companions: readonly Companion[],
  fitting: readonly LibraryEntryOf<'creature'>[],
  asks: (entry: LibraryEntryOf<'creature'>) => boolean,
): BringUpPlan {
  const own = companions.filter((companion) => companion.grant === grant.key);
  const lastDismissed = own.reduce<Companion | undefined>(
    (last, companion) => (last === undefined || companion.updatedAt > last.updatedAt ? companion : last),
    undefined,
  );
  const back = own.find((companion) => !companion.setAside) ?? lastDismissed;
  if (back !== undefined) {
    return { kind: 'restore', companion: back };
  }
  const [only] = fitting;
  if (only === undefined) {
    return { kind: 'none' };
  }
  return { kind: 'add', only: fitting.length === 1 && !asks(only) ? only : null };
}

// A line that spends a slot and brings up a spell's summons casts it at the spent slot's level, never below the spell's
// own. Any other line casts nothing.
export function lineCastLevel(grant: Pick<CompanionGrant, 'spellLevel'> | null, slotLevel: number | null): number | null {
  return grant === null || grant.spellLevel === null || slotLevel === null ? null : Math.max(slotLevel, grant.spellLevel);
}

// Without a cast, as on a line without a slot, a summons whose creature follows the spell level asks the level it was
// cast at.
export function asksCastLevel(grant: Pick<CompanionGrant, 'spellLevel'>, castLevel: number | null, creature: CreatureData): boolean {
  return grant.spellLevel !== null && castLevel === null && followsSpellLevel(creature);
}

export function followedCastLevel(creature: CreatureData, castLevel: number | null): number | null {
  return castLevel !== null && followsSpellLevel(creature) ? castLevel : null;
}

// Back at full hit points against `max`, the maximum it has now, at the cast level when its creature follows it. A line
// that casts nothing (`castLevel` null) leaves its companion at the level it has.
export function restoredPatch(companion: Pick<Companion, 'creature'>, max: number, castLevel: number | null): CompanionPatch {
  const level = followedCastLevel(companion.creature, castLevel);
  return { setAside: false, hitPoints: { current: max, max, temporary: 0 }, ...(level === null ? {} : { castLevel: level }) };
}

// What Undo of a cast or a line's Use does to the companion it brought up: a new one goes, a restored one gets its
// record from before. `written` is the updated time the save wrote.
export type CompanionUndoPart = { kind: 'remove'; id: string; written: number } | { kind: 'put'; before: Companion; written: number };

// A companion changed or deleted since the save is left as it is.
export function companionUndoApplies(stored: Pick<Companion, 'updatedAt'> | undefined, part: CompanionUndoPart): boolean {
  return stored !== undefined && stored.updatedAt === part.written;
}

// The state companions out before a play action, which Undo puts back when the action's save deleted them with their
// state.
export function stateCompanionsOf(companions: readonly Companion[]): Companion[] {
  return companions.filter((companion) => companion.state !== null);
}

export function deletedCompanions(kept: readonly Companion[], stored: ReadonlySet<string>): Companion[] {
  return kept.filter((companion) => !stored.has(companion.id));
}
