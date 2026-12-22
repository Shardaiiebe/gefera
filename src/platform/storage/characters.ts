import type { UpdateSpec } from 'dexie';
import { applyChangeWithSheet } from '@/domain/applyChange';
import type { Campaign } from '@/domain/campaign';
import { changedAt, type Character, type CharacterChange } from '@/domain/character';
import type { Companion, CompanionFields, CompanionPatch } from '@/domain/companion';
import type { Library } from '@/domain/library';
import { isAllowedWithoutContent } from '@/domain/sheetLock';
import { companionUndoApplies, type CompanionUndoPart } from '@/rules/bringUp';
import { derive, hasMissingContent } from '@/rules/derive';
import { deleteCompanionsOf, putBroughtBack, putGrantedCompanion, type AddRefusal } from './companions';
import { putBackStateCompanions, putCompanion } from './companionSync';
import { db } from './db';
import { deleteItemsHeldBy, itemsHeldBy, putRederived } from './items';
import { live } from './live';
import { deleteNotesAbout } from './notes';
import type { Subscribable } from './subscribable';

export interface CharacterWithCampaign {
  character: Character;
  campaign: Campaign;
}

export function watchCharacter(id: string): Subscribable<CharacterWithCampaign | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.characters, async () => {
      const character = await db.characters.get(id);
      const campaign = character === undefined ? undefined : await db.campaigns.get(character.campaignId);
      return character === undefined || campaign === undefined ? undefined : { character, campaign };
    }),
  );
}

export async function deleteCharacter(id: string): Promise<void> {
  await db.transaction('rw', [db.characters, db.items, db.notes, db.companions], async () => {
    await deleteItemsHeldBy({ kind: 'character', id });
    await deleteCompanionsOf(id);
    await deleteNotesAbout('character', [id]);
    await db.characters.delete(id);
  });
}

// Reads the character inside the transaction, so quick taps each build on the value the one before saved. With the
// library, an automated character's numbers follow its build; without it the stored values stay. Runs in a
// transaction over characters, items and companions.
async function writeChange(id: string, change: CharacterChange, library: Library | undefined): Promise<void> {
  const character = await db.characters.get(id);
  if (character === undefined) {
    throw new Error(`Character ${id} does not exist.`);
  }
  const context = library === undefined ? undefined : { library, items: await itemsHeldBy({ kind: 'character', id }) };
  const { build } = character;
  if (
    context !== undefined &&
    build !== null &&
    !isAllowedWithoutContent(change) &&
    hasMissingContent(derive({ ...character, build }, context.library, context.items).warnings)
  ) {
    throw new Error('Content this build needs is not in the library. Import or switch on its pack or rule to change the build.');
  }
  const applied = applyChangeWithSheet(character, change, context);
  await putRederived(character, applied.character, changedAt(change, Date.now()), context === undefined ? undefined : { ...context, sheet: applied.sheet });
}

export async function updateCharacter(id: string, change: CharacterChange, library?: Library): Promise<void> {
  await db.transaction('rw', db.characters, db.items, db.companions, () => writeChange(id, change, library));
}

// The companion a cast or a line brings up: one of its grant back with the patch, or a new one.
export type BringUp = { kind: 'restore'; id: string; patch: (current: Companion) => CompanionPatch } | { kind: 'add'; fields: CompanionFields };

export type BringingUpResult = { ok: true; undo: CompanionUndoPart | null } | { ok: false; reason: AddRefusal };

class BringUpRefused extends Error {
  constructor(readonly reason: AddRefusal) {
    super(`Bringing the companion up was refused: ${reason}.`);
  }
}

// The play change and its companion are saved together or not at all: a refusal throws inside the transaction, which
// aborts it. The companion is written after the character, whose save only syncs state companions.
export async function writeBringingUp(characterId: string, change: CharacterChange, library: Library, bringUp: BringUp): Promise<BringingUpResult> {
  try {
    return await db.transaction('rw', db.characters, db.items, db.companions, async (): Promise<BringingUpResult> => {
      await writeChange(characterId, change, library);
      const now = Date.now();
      if (bringUp.kind === 'add') {
        const added = await putGrantedCompanion(characterId, bringUp.fields, now);
        if (!added.ok) {
          throw new BringUpRefused(added.reason);
        }
        return { ok: true, undo: { kind: 'remove', id: added.companion.id, written: added.companion.updatedAt } };
      }
      const back = await putBroughtBack(bringUp.id, bringUp.patch, now);
      if (!back.ok) {
        throw new BringUpRefused(back.reason);
      }
      return { ok: true, undo: back.written === null ? null : { kind: 'put', before: back.before, written: back.written.updatedAt } };
    });
  } catch (error) {
    if (error instanceof BringUpRefused) {
      return { ok: false, reason: error.reason };
    }
    throw error;
  }
}

// Undo of a play change. `kept`: the state companions out before it, of which those its save deleted come back as
// they were.
export async function undoPlayChange(characterId: string, before: CharacterChange, kept: readonly Companion[], library?: Library): Promise<void> {
  await db.transaction('rw', db.characters, db.items, db.companions, async () => {
    await putBackStateCompanions(kept);
    await writeChange(characterId, before, library);
  });
}

export async function undoBringingUp(
  characterId: string,
  before: CharacterChange,
  part: CompanionUndoPart,
  kept: readonly Companion[],
  library?: Library,
): Promise<void> {
  await db.transaction('rw', db.characters, db.items, db.companions, async () => {
    await putBackStateCompanions(kept);
    await writeChange(characterId, before, library);
    const id = part.kind === 'remove' ? part.id : part.before.id;
    if (!companionUndoApplies(await db.companions.get(id), part)) {
      return;
    }
    if (part.kind === 'remove') {
      await db.companions.delete(id);
    } else {
      await putCompanion(part.before);
    }
  });
}

export function archiveCharacter(id: string): Promise<void> {
  return writeCharacter(id, { archived: true, updatedAt: Date.now() });
}

export function restoreCharacter(id: string): Promise<void> {
  return writeCharacter(id, { archived: false, updatedAt: Date.now() });
}

async function writeCharacter(id: string, spec: UpdateSpec<Character>): Promise<void> {
  await db.transaction('rw', db.characters, async () => {
    const updated = await db.characters.update(id, spec);
    // Dexie also counts 0 when the stored values already match, so only a missing record is an error.
    if (updated === 0 && (await db.characters.get(id)) === undefined) {
      throw new Error(`Character ${id} does not exist.`);
    }
  });
}
