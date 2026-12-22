import { isStorableCharacter, isStorableDraft, isStorableItem } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import {
  applyDraftChange,
  emptyDraftBuild,
  finishDraft,
  newDraft,
  type Draft,
  type DraftChange,
  type FinishResult,
} from '@/domain/draft';
import { newId } from '@/domain/id';
import type { Library } from '@/domain/library';
import { db } from './db';
import { live } from './live';
import type { Subscribable } from './subscribable';

export interface DraftWithCampaign {
  draft: Draft;
  campaign: Campaign;
}

export function watchDraft(id: string): Subscribable<DraftWithCampaign | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.drafts, async () => {
      const draft = await db.drafts.get(id);
      const campaign = draft === undefined ? undefined : await db.campaigns.get(draft.campaignId);
      return draft === undefined || campaign === undefined ? undefined : { draft, campaign };
    }),
  );
}

export async function createDraft(campaignId: string): Promise<Draft> {
  return db.transaction('rw', db.campaigns, db.drafts, async () => {
    if ((await db.campaigns.get(campaignId)) === undefined) {
      throw new Error(`Campaign ${campaignId} does not exist.`);
    }
    // New drafts fill in from the rules (design 3.3).
    const draft = { ...newDraft({ id: newId(), campaignId, now: Date.now() }), build: emptyDraftBuild() };
    await db.drafts.add(draft);
    return draft;
  });
}

export async function changeDraft(id: string, change: DraftChange): Promise<void> {
  await db.transaction('rw', db.drafts, async () => {
    const draft = await db.drafts.get(id);
    if (draft === undefined) {
      throw new Error(`Draft ${id} does not exist.`);
    }
    const changed = { ...applyDraftChange(draft, change), updatedAt: Date.now() };
    if (!isStorableDraft(changed)) {
      throw new Error('Invalid draft.');
    }
    await db.drafts.put(changed);
  });
}

export async function deleteDraft(id: string): Promise<void> {
  await db.drafts.delete(id);
}

// An automated draft needs the library to finish; a manual one does not.
export function finishCharacter(draftId: string, library: Library | null = null): Promise<FinishResult> {
  return db.transaction('rw', db.drafts, db.characters, db.items, async () => {
    const draft = await db.drafts.get(draftId);
    if (draft === undefined) {
      throw new Error(`Draft ${draftId} does not exist.`);
    }
    const result = finishDraft(draft, library, Date.now(), newId);
    if (result.ok) {
      if (!isStorableCharacter(result.character)) {
        throw new Error('Invalid character.');
      }
      if (!result.items.every(isStorableItem)) {
        throw new Error('Invalid starting item.');
      }
      // A taken id makes add throw, which aborts the transaction and keeps the draft.
      await db.characters.add(result.character);
      await db.items.bulkAdd(result.items);
      await db.drafts.delete(draftId);
    }
    return result;
  });
}
