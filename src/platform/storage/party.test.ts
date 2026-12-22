import { afterEach, describe, expect, it, vi } from 'vitest';
import { newPartyMember, type PartyMemberFields } from '@/domain/party';
import { createCampaign } from './campaigns';
import { db } from './db';
import { createNote } from './notes';
import {
  adjustPartyMemberHitPoints,
  createPartyMember,
  deletePartyMember,
  editPartyMember,
  setPartyMemberConditions,
  watchCampaignParty,
  watchParty,
  watchPartyMember,
} from './party';
import { readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

function nameOnly(name: string): PartyMemberFields {
  return { name: validName(name), className: '', player: '', hitPoints: { current: null, max: null }, armorClass: null };
}

const filled: PartyMemberFields = {
  name: validName('Brom'),
  className: 'Fighter',
  player: 'Sam',
  hitPoints: { current: 30, max: 44 },
  armorClass: 18,
};

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const member = await createPartyMember(campaign.id, nameOnly('Brom'));
  return { campaign, member };
}

describe('createPartyMember', () => {
  it('stores a member with unknown stats', async () => {
    const { campaign, member } = await setUp();

    expect(member).toEqual(
      newPartyMember({ id: member.id, campaignId: campaign.id, name: validName('Brom'), now: 1_000 }),
    );
    expect(await db.partyMembers.get(member.id)).toEqual(member);
  });

  it('stores every field it is given', async () => {
    const { campaign } = await setUp();

    const member = await createPartyMember(campaign.id, filled);

    expect(member).toEqual({
      ...newPartyMember({ id: member.id, campaignId: campaign.id, name: validName('Brom'), now: 1_000 }),
      ...filled,
    });
    expect(await db.partyMembers.get(member.id)).toEqual(member);
  });

  it('rejects a campaign that does not exist and invalid fields', async () => {
    const { campaign } = await setUp();

    await expect(createPartyMember('missing', nameOnly('Brom'))).rejects.toThrow('Campaign missing does not exist.');
    await expect(createPartyMember(campaign.id, { ...filled, armorClass: 100 })).rejects.toThrow(
      'Invalid party member.',
    );
    expect(await db.partyMembers.count()).toBe(1);
  });
});

describe('editPartyMember', () => {
  it('writes all fields at once with the updated time', async () => {
    const { member } = await setUp();
    vi.setSystemTime(5_000);

    await editPartyMember(member.id, filled);

    expect(await db.partyMembers.get(member.id)).toEqual({ ...member, ...filled, updatedAt: 5_000 });
  });

  it('writes nothing when nothing changed', async () => {
    const { member } = await setUp();
    vi.setSystemTime(5_000);

    await editPartyMember(member.id, nameOnly('Brom'));

    expect(await db.partyMembers.get(member.id)).toEqual(member);
  });

  it('refuses invalid fields and an unknown id', async () => {
    const { member } = await setUp();

    await expect(editPartyMember(member.id, { ...filled, player: 'Sam ' })).rejects.toThrow('Invalid party member.');
    await expect(editPartyMember('missing', filled)).rejects.toThrow('Party member missing does not exist.');
    expect(await db.partyMembers.get(member.id)).toEqual(member);
  });
});

describe('adjustPartyMemberHitPoints', () => {
  it('counts each amount from the value saved before it', async () => {
    const { member } = await setUp();
    await editPartyMember(member.id, filled);
    vi.setSystemTime(5_000);

    await Promise.all([
      adjustPartyMemberHitPoints(member.id, 'damage', 12),
      adjustPartyMemberHitPoints(member.id, 'damage', 25),
      adjustPartyMemberHitPoints(member.id, 'heal', 20),
    ]);

    expect(await db.partyMembers.get(member.id)).toEqual({
      ...member,
      ...filled,
      hitPoints: { current: 20, max: 44 },
      updatedAt: 5_000,
    });
  });

  it('writes nothing when the HP cannot move that way', async () => {
    const { member } = await setUp();
    await editPartyMember(member.id, { ...filled, hitPoints: { current: 44, max: 44 } });
    const full = await db.partyMembers.get(member.id);
    vi.setSystemTime(5_000);

    await adjustPartyMemberHitPoints(member.id, 'heal', 1);

    expect(await db.partyMembers.get(member.id)).toEqual(full);
  });

  it('rejects an unknown id', async () => {
    await expect(adjustPartyMemberHitPoints('missing', 'heal', 1)).rejects.toThrow('Party member missing does not exist.');
  });
});

describe('setPartyMemberConditions', () => {
  it('stores the conditions in list order with the updated time', async () => {
    const { member } = await setUp();
    vi.setSystemTime(5_000);

    await setPartyMemberConditions(member.id, ['prone', 'blinded']);

    expect(await db.partyMembers.get(member.id)).toEqual({
      ...member,
      conditions: ['blinded', 'prone'],
      updatedAt: 5_000,
    });
  });

  it('writes nothing when the conditions did not change', async () => {
    const { member } = await setUp();
    await setPartyMemberConditions(member.id, ['prone', 'blinded']);
    const saved = await db.partyMembers.get(member.id);
    vi.setSystemTime(5_000);

    await setPartyMemberConditions(member.id, ['blinded', 'prone']);

    expect(await db.partyMembers.get(member.id)).toEqual(saved);
  });

  it('rejects an unknown id', async () => {
    await expect(setPartyMemberConditions('missing', [])).rejects.toThrow('Party member missing does not exist.');
  });
});

describe('deletePartyMember', () => {
  it('deletes the member and the notes about it', async () => {
    const { campaign, member } = await setUp();
    const other = await createPartyMember(campaign.id, nameOnly('Ilse'));
    await createNote(campaign.id, { kind: 'partyMember', id: member.id }, '', 'Owes us gold');
    const kept = await createNote(campaign.id, { kind: 'partyMember', id: other.id }, '', 'Healer');

    await deletePartyMember(member.id);

    expect(await db.partyMembers.toArray()).toEqual([other]);
    expect(await db.notes.toArray()).toEqual([kept]);
  });
});

describe('watchParty, watchCampaignParty and watchPartyMember', () => {
  it('list the members of a campaign oldest first and give one with its campaign', async () => {
    const { campaign, member } = await setUp();
    vi.setSystemTime(500);
    const older = await createPartyMember(campaign.id, nameOnly('Ilse'));
    const otherCampaign = await createCampaign(validName('Other'));
    await createPartyMember(otherCampaign.id, nameOnly('Stranger'));

    expect(await readOnce(watchParty(campaign.id))).toEqual([older, member]);
    expect(await readOnce(watchCampaignParty(campaign.id))).toEqual({ campaign, members: [older, member] });
    expect(await readOnce(watchPartyMember(member.id))).toEqual({ member, campaign });
  });

  it('give undefined for a missing campaign or member', async () => {
    expect(await readOnce(watchCampaignParty('missing'))).toBeUndefined();
    expect(await readOnce(watchPartyMember('missing'))).toBeUndefined();
  });
});
