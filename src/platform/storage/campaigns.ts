import type { Ally } from '@/domain/ally';
import { isStorableCampaign } from '@/domain/backup';
import { newCampaign, withLevelling, withOptionalRule, withPack, withRollEachDart, type Campaign, type Levelling } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { Draft } from '@/domain/draft';
import { newId } from '@/domain/id';
import type { Name } from '@/domain/name';
import { db } from './db';
import { live } from './live';
import { ofCampaign } from './queries';
import type { Subscribable } from './subscribable';

export interface CampaignWithCharacters {
  campaign: Campaign;
  characters: readonly Character[];
  drafts: readonly Draft[];
  allies: readonly Ally[];
  companions: readonly Companion[];
}

export function watchCampaigns(): Subscribable<readonly Campaign[]> {
  return live(() => db.campaigns.orderBy('createdAt').toArray());
}

export function watchCampaignWithCharacters(id: string): Subscribable<CampaignWithCharacters | undefined> {
  return live(() =>
    db.transaction('r', [db.campaigns, db.characters, db.drafts, db.allies, db.companions], async () => {
      const campaign = await db.campaigns.get(id);
      if (campaign === undefined) {
        return undefined;
      }
      return {
        campaign,
        characters: await ofCampaign(db.characters, id).toArray(),
        drafts: await ofCampaign(db.drafts, id).toArray(),
        allies: await ofCampaign(db.allies, id).toArray(),
        companions: await ofCampaign(db.companions, id).toArray(),
      };
    }),
  );
}

export function createCampaign(name: Name): Promise<Campaign> {
  return db.transaction('rw', db.campaigns, db.packs, async () => {
    const installedPackIds = await db.packs.toCollection().primaryKeys();
    const campaign = newCampaign({ id: newId(), name, now: Date.now(), installedPackIds });
    await db.campaigns.add(campaign);
    return campaign;
  });
}

export async function renameCampaign(id: string, name: Name): Promise<void> {
  await db.transaction('rw', db.campaigns, async () => {
    const campaign = await db.campaigns.get(id);
    if (campaign === undefined) {
      throw new Error(`Campaign ${id} does not exist.`);
    }
    await db.campaigns.put({ ...campaign, name, updatedAt: Date.now() });
  });
}

async function changeCampaign(id: string, change: (campaign: Campaign, now: number) => Campaign): Promise<void> {
  await db.transaction('rw', db.campaigns, async () => {
    const campaign = await db.campaigns.get(id);
    if (campaign === undefined) {
      throw new Error(`Campaign ${id} does not exist.`);
    }
    const changed = change(campaign, Date.now());
    if (changed === campaign) {
      return;
    }
    if (!isStorableCampaign(changed)) {
      throw new Error('Invalid campaign.');
    }
    await db.campaigns.put(changed);
  });
}

export function setCampaignPack(id: string, packId: string, on: boolean): Promise<void> {
  return changeCampaign(id, (campaign, now) => withPack(campaign, packId, on, now));
}

export function setCampaignOptionalRule(id: string, ruleId: string, on: boolean): Promise<void> {
  return changeCampaign(id, (campaign, now) => withOptionalRule(campaign, ruleId, on, now));
}

export function setCampaignLevelling(id: string, levelling: Levelling): Promise<void> {
  return changeCampaign(id, (campaign, now) => withLevelling(campaign, levelling, now));
}

export function setCampaignRollEachDart(id: string, rollEachDart: boolean): Promise<void> {
  return changeCampaign(id, (campaign, now) => withRollEachDart(campaign, rollEachDart, now));
}

export async function deleteCampaign(id: string): Promise<void> {
  const tables = [db.campaigns, db.characters, db.drafts, db.items, db.places, db.partyMembers, db.notes, db.allies, db.companions];
  await db.transaction('rw', tables, async () => {
    await ofCampaign(db.allies, id).delete();
    await ofCampaign(db.companions, id).delete();
    await ofCampaign(db.characters, id).delete();
    await ofCampaign(db.drafts, id).delete();
    await db.items.where('campaignId').equals(id).delete();
    await ofCampaign(db.places, id).delete();
    await ofCampaign(db.partyMembers, id).delete();
    await ofCampaign(db.notes, id).delete();
    await db.campaigns.delete(id);
  });
}
