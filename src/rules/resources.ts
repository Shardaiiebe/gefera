import type { Character } from '@/domain/character';
import type { EnteredAmounts, PlayResult, RecoverAmount, Resource, RestEvent } from '@/domain/play';

function withResource(character: Character, id: string, change: (resource: Resource) => Resource): Character {
  if (!character.resources.some((resource) => resource.id === id)) {
    throw new Error(`Resource ${id} does not exist.`);
  }
  return {
    ...character,
    resources: character.resources.map((resource) => (resource.id === id ? change(resource) : resource)),
  };
}

export function resourceLeft(resource: Resource): number {
  return resource.max - resource.used;
}

function isPositiveWholeNumber(amount: number): boolean {
  return Number.isInteger(amount) && amount > 0;
}

export function spendResource(
  character: Character,
  id: string,
  amount: number,
): PlayResult<'notEnough' | 'invalidAmount'> {
  const resource = character.resources.find((entry) => entry.id === id);
  if (resource === undefined) {
    throw new Error(`Resource ${id} does not exist.`);
  }
  if (!isPositiveWholeNumber(amount)) {
    return { ok: false, reason: 'invalidAmount' };
  }
  if (amount > resourceLeft(resource)) {
    return { ok: false, reason: 'notEnough' };
  }
  return { ok: true, character: withResource(character, id, (entry) => ({ ...entry, used: entry.used + amount })) };
}

// Spends every cost at once, or none when one of them is short.
export function spendCosts(
  character: Character,
  costs: readonly { id: string; amount: number }[],
): PlayResult<'notEnough' | 'invalidAmount'> {
  let spent = character;
  for (const { id, amount } of costs) {
    const result = spendResource(spent, id, amount);
    if (!result.ok) {
      return result;
    }
    spent = result.character;
  }
  return { ok: true, character: spent };
}

export function recoverByHand(character: Character, id: string, amount: number | 'all'): PlayResult<'invalidAmount'> {
  if (amount !== 'all' && !isPositiveWholeNumber(amount)) {
    return { ok: false, reason: 'invalidAmount' };
  }
  return {
    ok: true,
    character: withResource(character, id, (resource) => ({
      ...resource,
      used: amount === 'all' ? 0 : Math.max(0, resource.used - amount),
    })),
  };
}

// A long rest also counts as a short rest and as dawn; a long-rest resource can give some back on a short rest.
export function recoveryOn(resource: Resource, event: RestEvent): RecoverAmount | null {
  const { recovery } = resource;
  switch (event) {
    case 'longRest':
      return recovery.on === 'manual' ? null : recovery.amount;
    case 'shortRest':
      if (recovery.on === 'shortRest') {
        return recovery.amount;
      }
      return recovery.on === 'longRest' && recovery.onShortRest !== null
        ? { kind: 'fixed', amount: recovery.onShortRest }
        : null;
    case 'dawn':
      return recovery.on === 'dawn' ? recovery.amount : null;
  }
}

export function amountsNeeded(character: Character, event: RestEvent): Resource[] {
  return character.resources.filter((resource) => resource.used > 0 && recoveryOn(resource, event)?.kind === 'entered');
}

function recovered(resource: Resource, amount: RecoverAmount, entered: EnteredAmounts): number {
  switch (amount.kind) {
    case 'all':
      return resource.used;
    case 'fixed':
      return amount.amount;
    case 'entered':
      return Math.max(0, entered[resource.id] ?? 0);
  }
}

export function recoverResources(resources: readonly Resource[], event: RestEvent, entered: EnteredAmounts): Resource[] {
  return resources.map((resource) => {
    const amount = recoveryOn(resource, event);
    if (amount === null || resource.used === 0) {
      return resource;
    }
    return { ...resource, used: Math.max(0, resource.used - recovered(resource, amount, entered)) };
  });
}
