import { companionNumbers, companionStateName, grantOf } from '@/companions/companionView';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { Library } from '@/domain/library';
import { companionGrants } from '@/rules/companionGrants';
import type { CompanionSheet } from '@/rules/companionSheet';
import type { Sheet } from '@/rules/derive';

export interface PrintedCompanion {
  companion: Companion;
  sheet: CompanionSheet;
  notGranted: boolean;
  // The owner's state a state companion ends with.
  stateName: string | null;
}

// As the companion's own page reads it: against the owner's sheet with its stored states, so a state companion keeps
// its grant. `ownerSheet` is null for a manual owner.
export function printedCompanions(
  owner: Character,
  ownerSheet: Sheet | null,
  library: Library | null,
  companions: readonly Companion[],
): PrintedCompanion[] {
  const grants = ownerSheet === null || library === null ? [] : companionGrants(owner, ownerSheet, library);
  return companions.map((companion) => {
    const grant = grantOf(companion, grants);
    return {
      companion,
      sheet: companionNumbers(companion, owner, ownerSheet, grant).sheet,
      notGranted: companion.grant !== null && grant === null,
      stateName: companion.state === null ? null : companionStateName(companion, grant, ownerSheet?.states ?? []),
    };
  });
}
