import { applyChangeWithSheet } from '@/domain/applyChange';
import type { Campaign } from '@/domain/campaign';
import type { Character, HitPoints } from '@/domain/character';
import { COMPANION_LIMITS, namesAfterFormChange, newCompanion, withCompanionPatch, type Companion, type CompanionFields, type CompanionPatch } from '@/domain/companion';
import type { CreatureType } from '@/domain/creature';
import { newId } from '@/domain/id';
import type { Library } from '@/domain/library';
import type { Name } from '@/domain/name';
import type { CreatureEntry, LibraryRef } from '@/domain/pack';
import { playStateOf } from '@/domain/play';
import { bringBackRefusal } from '@/rules/companionGrants';
import type { Condition } from '@/rules/conditions';
import { derive } from '@/rules/derive';
import { applyHitPoints, withMaxHitPoints, type HitPointDirection } from '@/rules/hitPoints';
import { endState } from '@/rules/states';
import { putCompanion } from './companionSync';
import { db } from './db';
import { itemsHeldBy, putRederived } from './items';
import { live } from './live';
import { ofCharacter } from './queries';
import type { Subscribable } from './subscribable';

export function listCompanions(characterId: string): Promise<Companion[]> {
  return ofCharacter(db.companions, characterId).toArray();
}

async function getOwner(characterId: string): Promise<Character> {
  const owner = await db.characters.get(characterId);
  if (owner === undefined) {
    throw new Error(`Character ${characterId} does not exist.`);
  }
  return owner;
}

export function addCompanion(characterId: string, fields: CompanionFields): Promise<Companion> {
  return db.transaction('rw', db.characters, db.companions, async () => {
    const owner = await getOwner(characterId);
    const companion = newCompanion({ id: newId(), owner, fields, now: Date.now() });
    await putCompanion(companion);
    return companion;
  });
}

export type AddRefusal = 'stateEnded' | 'oneAtATime' | 'tooMany';

export type AddCompanionResult = { ok: true; companion: Companion } | { ok: false; reason: AddRefusal };

// A state companion needs its state still held, a grant has one companion out at a time, and a character at most
// `perCharacter`, dismissed ones counted. Runs in a transaction over characters and companions.
export async function putGrantedCompanion(characterId: string, fields: CompanionFields, now: number): Promise<AddCompanionResult> {
  const owner = await getOwner(characterId);
  if (fields.state !== null && !owner.states.includes(fields.state)) {
    return { ok: false, reason: 'stateEnded' };
  }
  const held = await listCompanions(characterId);
  if (fields.grant !== null && held.some((companion) => companion.grant === fields.grant && !companion.setAside)) {
    return { ok: false, reason: 'oneAtATime' };
  }
  if (held.length >= COMPANION_LIMITS.perCharacter) {
    return { ok: false, reason: 'tooMany' };
  }
  const companion = newCompanion({ id: newId(), owner, fields, now });
  await putCompanion(companion);
  return { ok: true, companion };
}

export function addGrantedCompanion(characterId: string, fields: CompanionFields): Promise<AddCompanionResult> {
  return db.transaction('rw', db.characters, db.companions, () => putGrantedCompanion(characterId, fields, Date.now()));
}

// The update runs on the companion read inside the transaction, so quick taps each build on the value the one before
// saved.
export async function updateCompanion(id: string, update: (current: Companion) => CompanionPatch): Promise<void> {
  await db.transaction('rw', db.companions, async () => {
    const companion = await db.companions.get(id);
    if (companion === undefined) {
      throw new Error(`Companion ${id} does not exist.`);
    }
    const patched = withCompanionPatch(companion, update(companion), Date.now());
    if (patched !== null) {
      await putCompanion(patched);
    }
  });
}

// The new form starts at its full hit points with no uses spent; the nickname follows the form and the conditions
// stay. The cast level stays too unless given.
export function changeCompanionForm(
  id: string,
  creature: CreatureEntry,
  ref: LibraryRef,
  creatureType: CreatureType | null,
  maxHitPoints: number,
  castLevel?: number | null,
): Promise<void> {
  return updateCompanion(id, (current) => ({
    ...namesAfterFormChange(current, creature.id),
    creature,
    libraryRef: ref,
    creatureType,
    hitPoints: { current: maxHitPoints, max: maxHitPoints, temporary: 0 },
    ...(castLevel === undefined ? {} : { castLevel }),
  }));
}

export function renameCompanion(id: string, nickname: Name | null): Promise<void> {
  return updateCompanion(id, () => ({ nickname }));
}

export function setCompanionConditions(id: string, conditions: readonly Condition[], exhaustion: number): Promise<void> {
  return updateCompanion(id, () => ({ conditions: [...conditions], exhaustion }));
}

export type HitPointsResult = 'saved' | 'stateEnded' | 'gone';

export interface CompanionOwnerRules {
  library: Library;
}

// Ends the owner's state as the sheet's End does, in the same transaction; the sync of that save deletes the companion.
async function endOwnerState(companion: Companion, state: string, owner: CompanionOwnerRules | undefined, now: number): Promise<void> {
  const character = await getOwner(companion.characterId);
  const items = owner === undefined ? [] : await itemsHeldBy({ kind: 'character', id: character.id });
  const sheet = owner === undefined || character.build === null ? null : derive({ ...character, build: character.build }, owner.library, items);
  const ended = endState(character, state, sheet?.states ?? []);
  const context = owner === undefined ? undefined : { library: owner.library, items };
  const applied = applyChangeWithSheet(character, { field: 'play', value: playStateOf(ended) }, context);
  await putRederived(character, applied.character, now, context === undefined ? undefined : { ...context, sheet: applied.sheet });
}

// The change starts from the hit points as shown against `max`, the maximum the owner gives now, and the write records
// that maximum. A state companion at 0 hit points ends its state instead of being saved. A missing companion (a second
// tap after that) is reported, not an error.
function writeHitPoints(
  id: string,
  max: number,
  change: (hitPoints: HitPoints) => HitPoints,
  owner: CompanionOwnerRules | undefined,
): Promise<HitPointsResult> {
  return db.transaction('rw', db.characters, db.items, db.companions, async (): Promise<HitPointsResult> => {
    const companion = await db.companions.get(id);
    if (companion === undefined) {
      return 'gone';
    }
    const now = Date.now();
    const patched = withCompanionPatch(companion, { hitPoints: change(withMaxHitPoints(companion.hitPoints, max)) }, now);
    if (patched === null) {
      return 'saved';
    }
    if (companion.state !== null && patched.hitPoints.current === 0) {
      await endOwnerState(companion, companion.state, owner, now);
      return 'stateEnded';
    }
    await putCompanion(patched);
    return 'saved';
  });
}

export function setCompanionHitPoints(
  id: string,
  part: 'current' | 'temporary',
  value: number,
  max: number,
  owner?: CompanionOwnerRules,
): Promise<HitPointsResult> {
  return writeHitPoints(id, max, (hitPoints) => ({ ...hitPoints, [part]: value }), owner);
}

export function applyCompanionHitPoints(
  id: string,
  direction: HitPointDirection,
  amount: number,
  max: number,
  owner?: CompanionOwnerRules,
): Promise<HitPointsResult> {
  return writeHitPoints(id, max, (hitPoints) => applyHitPoints(hitPoints, direction, amount), owner);
}

export function setCompanionAside(id: string): Promise<void> {
  return updateCompanion(id, () => ({ setAside: true }));
}

export function restoreCompanion(id: string): Promise<void> {
  return updateCompanion(id, () => ({ setAside: false }));
}

export type BringBackResult = { ok: true } | { ok: false; reason: 'oneAtATime' };

export type BroughtBack = { ok: true; before: Companion; written: Companion | null } | { ok: false; reason: 'oneAtATime' };

// Unless another companion of its grant is out. `written` is null when the patch changed nothing. Runs in a transaction
// over companions.
export async function putBroughtBack(id: string, patch: (current: Companion) => CompanionPatch, now: number): Promise<BroughtBack> {
  const companion = await db.companions.get(id);
  if (companion === undefined) {
    throw new Error(`Companion ${id} does not exist.`);
  }
  const refusal = bringBackRefusal(companion, await listCompanions(companion.characterId));
  if (refusal !== null) {
    return { ok: false, reason: refusal };
  }
  const written = withCompanionPatch(companion, patch(companion), now);
  if (written !== null) {
    await putCompanion(written);
  }
  return { ok: true, before: companion, written };
}

export function bringBackCompanion(id: string): Promise<BringBackResult> {
  return db.transaction('rw', db.companions, async (): Promise<BringBackResult> => {
    const result = await putBroughtBack(id, () => ({ setAside: false }), Date.now());
    return result.ok ? { ok: true } : result;
  });
}

export async function deleteCompanion(id: string): Promise<void> {
  await db.companions.delete(id);
}

export async function deleteCompanionsOf(characterId: string): Promise<void> {
  await ofCharacter(db.companions, characterId).delete();
}

export function watchCompanions(characterId: string): Subscribable<readonly Companion[]> {
  return live(() => listCompanions(characterId));
}

export interface CompanionWithOwner {
  companion: Companion;
  owner: Character;
  campaign: Campaign;
}

export function watchCompanion(id: string): Subscribable<CompanionWithOwner | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.characters, db.companions, async () => {
      const companion = await db.companions.get(id);
      const owner = companion === undefined ? undefined : await db.characters.get(companion.characterId);
      const campaign = owner === undefined ? undefined : await db.campaigns.get(owner.campaignId);
      return companion === undefined || owner === undefined || campaign === undefined ? undefined : { companion, owner, campaign };
    }),
  );
}
