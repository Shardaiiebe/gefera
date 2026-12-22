import type { Character } from '@/domain/character';
import type { ActionLine } from './derive';
import { applyRegain, type LineRegain } from './regain';
import { resourceLeft } from './resources';

export interface InitiativeMoment {
  name: string;
  regain: Extract<LineRegain, { kind: 'resource' }>;
}

export interface AppliedMoment {
  name: string;
  resource: string;
  amount: number;
}

// The lines that give uses back when the character rolls initiative: held, with their `when` met, not off in a state.
export function initiativeMoments(actions: readonly ActionLine[]): InitiativeMoment[] {
  return actions.flatMap(({ name, regain, unheld, needs, offIn }) =>
    regain?.kind === 'resource' && regain.onInitiative && !unheld && needs === null && offIn === null ? [{ name, regain }] : [],
  );
}

// Each moment whose resource is held with none left gives its uses back, in order.
export function applyInitiativeMoments(
  character: Character,
  moments: readonly InitiativeMoment[],
): { character: Character; applied: AppliedMoment[] } {
  return moments.reduce<{ character: Character; applied: AppliedMoment[] }>(
    (done, { name, regain }) => {
      const before = done.character.resources.find((resource) => resource.id === regain.resource);
      if (before === undefined || before.max <= 0 || resourceLeft(before) > 0) {
        return done;
      }
      const result = applyRegain(done.character, [], regain, null);
      if (!result.ok) {
        return done;
      }
      const after = result.character.resources.find((resource) => resource.id === regain.resource);
      const amount = before.used - (after?.used ?? before.used);
      return { character: result.character, applied: [...done.applied, { name, resource: before.name, amount }] };
    },
    { character, applied: [] },
  );
}
