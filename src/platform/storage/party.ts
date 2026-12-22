import { isStorablePartyMember } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import { newId } from '@/domain/id';
import {
  adjustHitPoints,
  applyPartyMemberChange,
  newPartyMember,
  withPartyMemberFields,
  type PartyMember,
  type PartyMemberFields,
} from '@/domain/party';
import { inListOrder, sameConditions, type Condition } from '@/rules/conditions';
import type { HitPointDirection } from '@/rules/hitPoints';
import { db } from './db';
import { live } from './live';
import { deleteNotesAbout } from './notes';
import { ofCampaign } from './queries';
import type { Subscribable } from './subscribable';

async function getMember(id: string): Promise<PartyMember> {
  const member = await db.partyMembers.get(id);
  if (member === undefined) {
    throw new Error(`Party member ${id} does not exist.`);
  }
  return member;
}

async function putMember(member: PartyMember): Promise<void> {
  if (!isStorablePartyMember(member)) {
    throw new Error('Invalid party member.');
  }
  await db.partyMembers.put(member);
}

export function createPartyMember(campaignId: string, fields: PartyMemberFields): Promise<PartyMember> {
  return db.transaction('rw', db.campaigns, db.partyMembers, async () => {
    if ((await db.campaigns.get(campaignId)) === undefined) {
      throw new Error(`Campaign ${campaignId} does not exist.`);
    }
    const now = Date.now();
    const blank = newPartyMember({ id: newId(), campaignId, name: fields.name, now });
    const member = withPartyMemberFields(blank, fields, now) ?? blank;
    await putMember(member);
    return member;
  });
}

export async function editPartyMember(id: string, fields: PartyMemberFields): Promise<void> {
  await db.transaction('rw', db.partyMembers, async () => {
    const edited = withPartyMemberFields(await getMember(id), fields, Date.now());
    if (edited !== null) {
      await putMember(edited);
    }
  });
}

// Reads the member inside the transaction, so quick taps each count from the value the one before saved.
export async function adjustPartyMemberHitPoints(
  id: string,
  direction: HitPointDirection,
  amount: number,
): Promise<void> {
  await db.transaction('rw', db.partyMembers, async () => {
    const member = await getMember(id);
    const current = adjustHitPoints(member.hitPoints, direction, amount);
    if (current !== null) {
      await putMember(applyPartyMemberChange(member, { field: 'hitPoints', part: 'current', value: current }, Date.now()));
    }
  });
}

export async function setPartyMemberConditions(id: string, conditions: readonly Condition[]): Promise<void> {
  await db.transaction('rw', db.partyMembers, async () => {
    const member = await getMember(id);
    if (!sameConditions(member.conditions, conditions)) {
      await putMember({ ...member, conditions: inListOrder(conditions), updatedAt: Date.now() });
    }
  });
}

export async function deletePartyMember(id: string): Promise<void> {
  await db.transaction('rw', db.partyMembers, db.notes, async () => {
    await deleteNotesAbout('partyMember', [id]);
    await db.partyMembers.delete(id);
  });
}

export function watchParty(campaignId: string): Subscribable<readonly PartyMember[]> {
  return live(() => ofCampaign(db.partyMembers, campaignId).toArray());
}

export interface CampaignParty {
  campaign: Campaign;
  members: readonly PartyMember[];
}

export function watchCampaignParty(campaignId: string): Subscribable<CampaignParty | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.partyMembers, async () => {
      const campaign = await db.campaigns.get(campaignId);
      return campaign === undefined
        ? undefined
        : { campaign, members: await ofCampaign(db.partyMembers, campaignId).toArray() };
    }),
  );
}

export interface PartyMemberWithCampaign {
  member: PartyMember;
  campaign: Campaign;
}

export function watchPartyMember(id: string): Subscribable<PartyMemberWithCampaign | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.partyMembers, async () => {
      const member = await db.partyMembers.get(id);
      const campaign = member === undefined ? undefined : await db.campaigns.get(member.campaignId);
      return member === undefined || campaign === undefined ? undefined : { member, campaign };
    }),
  );
}
