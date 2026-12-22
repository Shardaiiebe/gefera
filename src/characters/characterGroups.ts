import { companionName } from '@/companions/companionView';
import type { Companion } from '@/domain/companion';
import type { CompanionRole } from '@/domain/creature';

interface Listed {
  id: string;
  name: string;
  archived: boolean;
}

interface ListedAlly {
  id: string;
  name: string;
  setAside: boolean;
}

interface ListedCompanion {
  id: string;
  characterId: string;
  name: string;
  role: CompanionRole;
  setAside: boolean;
}

export type SwitchKind = 'character' | 'ally' | 'companion';

export interface SwitchOption {
  kind: SwitchKind;
  id: string;
  name: string;
  // A companion's role, its tag in the list.
  role?: CompanionRole;
}

// Hidden: an archived character, a set-aside ally, a dismissed companion or one of an archived character.
export interface SwitchCurrent extends SwitchOption {
  hidden: boolean;
}

export function splitArchived<T extends Pick<Listed, 'archived'>>(
  characters: readonly T[],
): { active: T[]; archived: T[] } {
  return {
    active: characters.filter((character) => !character.archived),
    archived: characters.filter((character) => character.archived),
  };
}

export function listedCompanion(companion: Pick<Companion, 'id' | 'characterId' | 'nickname' | 'creature' | 'role' | 'setAside'>): ListedCompanion {
  return { id: companion.id, characterId: companion.characterId, name: companionName(companion), role: companion.role, setAside: companion.setAside };
}

export function isSameOption(a: SwitchOption, b: SwitchOption): boolean {
  return a.kind === b.kind && a.id === b.id;
}

function optionOf({ kind, id, name, role }: SwitchCurrent): SwitchOption {
  return role === undefined ? { kind, id, name } : { kind, id, name, role };
}

// The current page's own name wins, so a rename shows before the list catches up. Each character is followed by its
// companions.
export function switchOptions(
  characters: readonly Listed[],
  allies: readonly ListedAlly[],
  companions: readonly ListedCompanion[],
  current: SwitchCurrent,
): SwitchOption[] {
  const shownOf = (entry: SwitchCurrent) => (isSameOption(entry, current) ? current : entry);
  const entries: SwitchCurrent[] = [
    ...characters.flatMap(({ id, name, archived }) => {
      const owner = shownOf({ kind: 'character', id, name, hidden: archived });
      return [
        owner,
        ...companions
          .filter((companion) => companion.characterId === id)
          .map((companion) => ({
            kind: 'companion' as const,
            id: companion.id,
            name: companion.name,
            role: companion.role,
            hidden: companion.setAside || owner.hidden,
          })),
      ];
    }),
    ...allies.map(({ id, name, setAside }) => ({ kind: 'ally' as const, id, name, hidden: setAside })),
  ];
  const options = entries.flatMap((entry) => {
    const shown = shownOf(entry);
    return shown.hidden ? [] : [optionOf(shown)];
  });
  return options.length === 0 ? [optionOf(current)] : options;
}
