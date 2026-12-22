import type { Character } from '@/domain/character';
import { COMPANION_LIMITS, isStorableCompanion, newCompanion, type Companion } from '@/domain/companion';
import { newId } from '@/domain/id';
import type { Item } from '@/domain/inventory';
import type { Library } from '@/domain/library';
import { libraryRefOf } from '@/domain/pack';
import { deletedCompanions } from '@/rules/bringUp';
import { companionGrants, stateCompanionSync, termContext } from '@/rules/companionGrants';
import { companionSheet } from '@/rules/companionSheet';
import { fittingCreatures } from '@/rules/creatureFilter';
import { derive, hasMissingContent, type Sheet } from '@/rules/derive';
import { db } from './db';
import { ofCharacter } from './queries';

export async function putCompanion(companion: Companion): Promise<void> {
  if (!isStorableCompanion(companion)) {
    throw new Error('Invalid companion.');
  }
  await db.companions.put(companion);
}

// Undo's state companions that are no longer stored come back as they were, before the owner's write, so its sync keeps
// those whose state holds again and brings up no second one. Runs in a transaction over companions.
export async function putBackStateCompanions(kept: readonly Companion[]): Promise<void> {
  const stored = await db.companions.bulkGet(kept.map((companion) => companion.id));
  const ids = new Set(stored.flatMap((companion) => (companion === undefined ? [] : [companion.id])));
  for (const companion of deletedCompanions(kept, ids)) {
    await putCompanion(companion);
  }
}

// The rules a character write was made with. `sheet`: the one the write derived, so the sync doesn't derive again;
// null for a manual character.
export interface RederiveRules {
  library: Library;
  items: readonly Item[];
  sheet?: Sheet | null;
}

// None without the library, for a manual character, or while content the build names is missing.
function usableRules(owner: Character, rules: RederiveRules | undefined): { library: Library; sheet: Sheet } | null {
  if (rules === undefined || owner.build === null) {
    return null;
  }
  const sheet = rules.sheet === undefined ? derive({ ...owner, build: owner.build }, rules.library, rules.items) : rules.sheet;
  return sheet === null || hasMissingContent(sheet.warnings) ? null : { library: rules.library, sheet };
}

// After the owner is saved, in the same transaction: its state companions whose state ended are deleted, and a state
// grant that holds without a companion out gets one. Without usable rules only the stored states say what holds, and
// nothing is brought up. The sheet may predate the write, so only its states the owner still holds count as active.
export async function syncStateCompanions(owner: Character, rules: RederiveRules | undefined, now: number): Promise<void> {
  const companions = await ofCharacter(db.companions, owner.id).toArray();
  const held = new Set(owner.states);
  const ruled = usableRules(owner, rules);
  const activeStates = ruled === null ? held : new Set(ruled.sheet.states.filter((state) => state.active && held.has(state.id)).map((state) => state.id));
  const { end, bringUp } = stateCompanionSync({
    companions,
    activeStates,
    grants: ruled === null ? null : companionGrants(owner, ruled.sheet, ruled.library),
    creatures: (filter, level) => (ruled === null ? null : fittingCreatures(ruled.library.entries, filter, level)),
  });
  await db.companions.bulkDelete(end);
  const room = COMPANION_LIMITS.perCharacter - companions.length + end.length;
  for (const { grant, creature } of bringUp.slice(0, Math.max(0, room))) {
    const numbers = companionSheet(creature.entry, termContext(owner, ruled?.sheet ?? null, grant, null), grant.rules, null);
    await putCompanion(
      newCompanion({
        id: newId(),
        owner,
        fields: {
          grant: grant.key,
          role: grant.role,
          state: grant.state?.key ?? null,
          nickname: null,
          creature: creature.entry,
          libraryRef: libraryRefOf(creature),
          castLevel: null,
          creatureType: null,
          maxHitPoints: numbers.maxHitPoints,
        },
        now,
      }),
    );
  }
}
