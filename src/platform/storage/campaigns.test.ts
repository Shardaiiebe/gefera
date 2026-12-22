import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Campaign } from '@/domain/campaign';
import { PHB_PACK_ID } from '@/domain/pack';
import { testPack } from '@/domain/testPacks';
import { createAlly, setAllyAside } from './allies';
import {
  createCampaign,
  deleteCampaign,
  renameCampaign,
  setCampaignLevelling,
  setCampaignOptionalRule,
  setCampaignPack,
  setCampaignRollEachDart,
  watchCampaigns,
  watchCampaignWithCharacters,
} from './campaigns';
import { addCompanion } from './companions';
import { db } from './db';
import { createDraft } from './drafts';
import { createItem } from './items';
import { createNote } from './notes';
import { installPack } from './packs';
import { createPartyMember } from './party';
import { createPlace } from './places';
import { allyFields, companionFields, createCharacter, readOnce, validName } from './testHelpers';

function readList(): Promise<readonly Campaign[]> {
  return readOnce(watchCampaigns());
}

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

describe('createCampaign', () => {
  it('stores the name with no packs, the Feats rule on and equal created and updated times', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);

    const created = await createCampaign(validName('The Salt Road'));

    expect(created).toEqual({
      id: created.id,
      name: 'The Salt Road',
      packIds: [],
      optionalRules: ['srd-5.1:rule:feats'],
      levelling: 'milestone',
      rollEachDart: false,
      createdAt: 1_000,
      updatedAt: 1_000,
    });
    expect(await db.campaigns.get(created.id)).toEqual(created);
  });

  it('switches the PHB on when it is installed, and no other pack', async () => {
    await installPack(testPack('test-book'), null);
    expect((await createCampaign(validName('Before'))).packIds).toEqual([]);

    await installPack(testPack(PHB_PACK_ID), null);
    expect((await createCampaign(validName('After'))).packIds).toEqual([PHB_PACK_ID]);
  });

  it('gives each campaign its own id', async () => {
    const first = await createCampaign(validName('One'));
    const second = await createCampaign(validName('Two'));

    expect(first.id).not.toBe(second.id);
  });
});

describe('watchCampaigns', () => {
  it('lists campaigns oldest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(3_000);
    await createCampaign(validName('Newest'));
    vi.setSystemTime(1_000);
    await createCampaign(validName('Oldest'));
    vi.setSystemTime(2_000);
    await createCampaign(validName('Middle'));

    expect((await readList()).map((campaign) => campaign.name)).toEqual(['Oldest', 'Middle', 'Newest']);
  });

  it('keeps a stable order for equal creation times', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    for (const name of ['A', 'B', 'C', 'D', 'E']) {
      await createCampaign(validName(name));
    }

    const first = (await readList()).map((campaign) => campaign.id);
    const second = (await readList()).map((campaign) => campaign.id);

    expect(first).toHaveLength(5);
    expect(second).toEqual(first);
    expect(first).toEqual(first.toSorted());
  });

  it('emits the current list and again after a change', async () => {
    const existing = await createCampaign(validName('Existing'));
    const values: (readonly Campaign[])[] = [];
    const errors: unknown[] = [];
    const subscription = watchCampaigns().subscribe({
      next: (value) => {
        values.push(value);
      },
      error: (error) => {
        errors.push(error);
      },
    });

    await vi.waitFor(() => {
      expect(values).toEqual([[existing]]);
    });
    const added = await createCampaign(validName('Added'));
    await vi.waitFor(() => {
      expect(values.at(-1)).toEqual([existing, added]);
    });
    subscription.unsubscribe();

    expect(errors).toEqual([]);
  });

  it('reports a database that cannot be opened', async () => {
    const failure = new DOMException('Out of space', 'QuotaExceededError');
    db.close({ disableAutoOpen: false });
    const openSpy = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw failure;
    });
    let subscription: { unsubscribe(): void } | undefined;
    try {
      const outcome = new Promise<unknown>((resolve) => {
        subscription = watchCampaigns().subscribe({
          next: () => {
            resolve('value');
          },
          error: resolve,
        });
      });
      const timeout = new Promise<string>((resolve) => {
        setTimeout(() => {
          resolve('timeout');
        }, 2_000);
      });

      expect(await Promise.race([outcome, timeout])).toMatchObject({ name: 'QuotaExceededError', inner: failure });
    } finally {
      subscription?.unsubscribe();
      openSpy.mockRestore();
    }
  });
});

describe('watchCampaigns without IndexedDB', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports the missing database', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const error = vi.fn();

    const subscription = watchCampaigns().subscribe({ next: vi.fn(), error });
    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith(expect.any(Error));
    });
    subscription.unsubscribe();
  });
});

describe('renameCampaign', () => {
  it('changes the name and updated time and keeps the created time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const created = await createCampaign(validName('Old name'));
    vi.setSystemTime(5_000);

    await renameCampaign(created.id, validName('New name'));

    expect(await db.campaigns.get(created.id)).toEqual({
      ...created,
      name: 'New name',
      updatedAt: 5_000,
    });
  });

  it('accepts a rename that changes nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const created = await createCampaign(validName('Same'));

    await renameCampaign(created.id, validName('Same'));

    expect(await db.campaigns.get(created.id)).toEqual(created);
  });

  it('rejects an unknown id', async () => {
    await expect(renameCampaign('missing', validName('Name'))).rejects.toThrow('Campaign missing does not exist.');
    expect(await db.campaigns.count()).toBe(0);
  });
});

describe('setCampaignPack', () => {
  it('switches a pack on and off and changes the updated time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('The Salt Road'));
    vi.setSystemTime(2_000);

    await setCampaignPack(campaign.id, 'test-book', true);
    expect(await db.campaigns.get(campaign.id)).toEqual({ ...campaign, packIds: ['test-book'], updatedAt: 2_000 });

    vi.setSystemTime(3_000);
    await setCampaignPack(campaign.id, 'test-book', false);
    expect(await db.campaigns.get(campaign.id)).toEqual({ ...campaign, packIds: [], updatedAt: 3_000 });
  });

  it('writes nothing when the pack is already in that state', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('The Salt Road'));
    vi.setSystemTime(2_000);

    await setCampaignPack(campaign.id, 'test-book', false);

    expect(await db.campaigns.get(campaign.id)).toEqual(campaign);
  });

  it('switches homebrew packs like other packs', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));

    await setCampaignPack(campaign.id, 'homebrew', true);
    await setCampaignPack(campaign.id, 'homebrew-ours', true);
    await setCampaignPack(campaign.id, 'homebrew', false);

    expect((await db.campaigns.get(campaign.id))?.packIds).toEqual(['homebrew-ours']);
  });

  it('refuses an invalid pack id and an unknown campaign', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));

    await expect(setCampaignPack(campaign.id, 'Not An Id', true)).rejects.toThrow('Invalid campaign.');
    await expect(setCampaignPack('missing', 'test-book', true)).rejects.toThrow('does not exist');
    expect(await db.campaigns.get(campaign.id)).toEqual(campaign);
  });
});

describe('setCampaignOptionalRule', () => {
  it('switches a rule on and off and changes the updated time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('The Salt Road'));
    vi.setSystemTime(2_000);

    await setCampaignOptionalRule(campaign.id, 'test-book:rule:own-origin', true);
    expect(await db.campaigns.get(campaign.id)).toEqual({
      ...campaign,
      optionalRules: ['srd-5.1:rule:feats', 'test-book:rule:own-origin'],
      updatedAt: 2_000,
    });

    vi.setSystemTime(3_000);
    await setCampaignOptionalRule(campaign.id, 'test-book:rule:own-origin', false);
    expect(await db.campaigns.get(campaign.id)).toEqual({ ...campaign, updatedAt: 3_000 });
  });

  it('switches the core Feats rule off and on again', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));

    await setCampaignOptionalRule(campaign.id, 'srd-5.1:rule:feats', false);
    expect((await db.campaigns.get(campaign.id))?.optionalRules).toEqual([]);
    await setCampaignOptionalRule(campaign.id, 'srd-5.1:rule:feats', true);
    expect((await db.campaigns.get(campaign.id))?.optionalRules).toEqual(['srd-5.1:rule:feats']);
  });

  it('refuses an id that is not a rule id', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));

    await expect(setCampaignOptionalRule(campaign.id, 'test-book:feat:watchful', true)).rejects.toThrow('Invalid campaign.');
  });
});

describe('deleteCampaign', () => {
  it('removes the campaign', async () => {
    const kept = await createCampaign(validName('Kept'));
    const removed = await createCampaign(validName('Removed'));

    await deleteCampaign(removed.id);

    expect(await db.campaigns.get(removed.id)).toBeUndefined();
    expect(await db.campaigns.toArray()).toEqual([kept]);
  });

  it('removes its characters and keeps those of other campaigns', async () => {
    const a = await createCampaign(validName('A'));
    const b = await createCampaign(validName('B'));
    await createCharacter(a.id, validName('A one'));
    await createCharacter(a.id, validName('A two'));
    const kept = await createCharacter(b.id, validName('B one'));

    await deleteCampaign(a.id);

    expect(await db.campaigns.toArray()).toEqual([b]);
    expect(await db.characters.toArray()).toEqual([kept]);
  });

  it('removes its drafts and keeps those of other campaigns', async () => {
    const a = await createCampaign(validName('A'));
    const b = await createCampaign(validName('B'));
    await createDraft(a.id);
    await createDraft(a.id);
    const kept = await createDraft(b.id);

    await deleteCampaign(a.id);

    expect(await db.drafts.toArray()).toEqual([kept]);
  });
});

describe('deleteCampaign with inventory, places, party and notes', () => {
  async function fill(campaignId: string) {
    const character = await createCharacter(campaignId, validName('Hero'));
    const place = await createPlace(campaignId, validName('Inn'));
    const member = await createPartyMember(campaignId, {
      name: validName('Brom'),
      className: '',
      player: '',
      hitPoints: { current: null, max: null },
      armorClass: null,
    });
    const item = await createItem(
      { kind: 'place', id: place.id },
      {
        name: validName('Barrel'),
        quantity: 1,
        weightHundredths: 0,
        value: { amount: 0, coin: 'gp' },
        notes: '',
        needsAttunement: false,
        isContainer: false,
        contentsWeightless: false,
      },
    );
    await createNote(campaignId, { kind: 'campaign' }, '', 'Plot');
    await createNote(campaignId, { kind: 'character', id: character.id }, '', 'Hero note');
    const ally = await createAlly(campaignId, allyFields('Wolf'));
    const companion = await addCompanion(character.id, companionFields());
    return { place, member, item, ally, companion };
  }

  it('removes every record of the campaign and keeps those of other campaigns', async () => {
    const a = await createCampaign(validName('A'));
    const b = await createCampaign(validName('B'));
    await fill(a.id);
    const kept = await fill(b.id);

    await deleteCampaign(a.id);

    expect(await db.places.toArray()).toEqual([kept.place]);
    expect(await db.partyMembers.toArray()).toEqual([kept.member]);
    expect(await db.allies.toArray()).toEqual([kept.ally]);
    expect(await db.companions.toArray()).toEqual([kept.companion]);
    expect(await db.items.toArray()).toEqual([kept.item.ok ? kept.item.item : undefined]);
    expect((await db.notes.toArray()).every((note) => note.campaignId === b.id)).toBe(true);
    expect(await db.notes.count()).toBe(2);
    expect((await db.characters.toArray()).map((character) => character.campaignId)).toEqual([b.id]);
  });
});

describe('watchCampaignWithCharacters', () => {
  it('gives the campaign with only its own characters, oldest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('A'));
    const other = await createCampaign(validName('B'));
    vi.setSystemTime(3_000);
    const newest = await createCharacter(campaign.id, validName('Newest'));
    vi.setSystemTime(2_000);
    const oldest = await createCharacter(campaign.id, validName('Oldest'));
    await createCharacter(other.id, validName('Elsewhere'));

    expect(await readOnce(watchCampaignWithCharacters(campaign.id))).toEqual({
      campaign,
      characters: [oldest, newest],
      drafts: [],
      allies: [],
      companions: [],
    });
  });

  it('gives the campaign with only its own drafts, oldest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('A'));
    const other = await createCampaign(validName('B'));
    vi.setSystemTime(3_000);
    const newest = await createDraft(campaign.id);
    vi.setSystemTime(2_000);
    const oldest = await createDraft(campaign.id);
    await createDraft(other.id);

    expect(await readOnce(watchCampaignWithCharacters(campaign.id))).toEqual({
      campaign,
      characters: [],
      drafts: [oldest, newest],
      allies: [],
      companions: [],
    });
  });

  it('gives the campaign with only its own allies, oldest first, set aside or not', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('A'));
    const other = await createCampaign(validName('B'));
    vi.setSystemTime(3_000);
    const newest = await createAlly(campaign.id, allyFields('Newest'));
    vi.setSystemTime(2_000);
    const oldest = await createAlly(campaign.id, allyFields('Oldest'));
    await createAlly(other.id, allyFields('Elsewhere'));
    await setAllyAside(oldest.id, true);

    expect(await readOnce(watchCampaignWithCharacters(campaign.id))).toEqual({
      campaign,
      characters: [],
      drafts: [],
      allies: [{ ...oldest, setAside: true }, newest],
      companions: [],
    });
  });

  it('gives the campaign with only its own companions, oldest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('A'));
    const other = await createCampaign(validName('B'));
    const owner = await createCharacter(campaign.id, validName('Owner'));
    const stranger = await createCharacter(other.id, validName('Stranger'));
    vi.setSystemTime(3_000);
    const newest = await addCompanion(owner.id, companionFields());
    vi.setSystemTime(2_000);
    const oldest = await addCompanion(owner.id, { ...companionFields(), grant: null });
    await addCompanion(stranger.id, companionFields());

    expect(await readOnce(watchCampaignWithCharacters(campaign.id))).toEqual({
      campaign,
      characters: [owner],
      drafts: [],
      allies: [],
      companions: [oldest, newest],
    });
  });

  it('gives an empty list for a campaign without characters', async () => {
    const campaign = await createCampaign(validName('Empty'));

    expect(await readOnce(watchCampaignWithCharacters(campaign.id))).toEqual({ campaign, characters: [], drafts: [], allies: [], companions: [] });
  });

  it.each(['missing', ''])('gives undefined for the unknown id "%s"', async (id) => {
    await createCampaign(validName('Other'));

    expect(await readOnce(watchCampaignWithCharacters(id))).toBeUndefined();
  });

  it('emits undefined once the campaign is deleted', async () => {
    const campaign = await createCampaign(validName('Doomed'));
    const values: unknown[] = [];
    const subscription = watchCampaignWithCharacters(campaign.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(values).toEqual([{ campaign, characters: [], drafts: [], allies: [], companions: [] }]);
    });
    await deleteCampaign(campaign.id);
    await vi.waitFor(() => {
      expect(values.at(-1)).toBeUndefined();
      expect(values).toHaveLength(2);
    });
    subscription.unsubscribe();
  });
});

describe('setCampaignLevelling', () => {
  it('switches a campaign to XP and back, with a new updated time only when it changes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('Campaign'));
    vi.setSystemTime(2_000);

    await setCampaignLevelling(campaign.id, 'xp');
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ levelling: 'xp', updatedAt: 2_000 });

    vi.setSystemTime(3_000);
    await setCampaignLevelling(campaign.id, 'xp');
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ levelling: 'xp', updatedAt: 2_000 });

    await setCampaignLevelling(campaign.id, 'milestone');
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ levelling: 'milestone', updatedAt: 3_000 });
  });

  it('rejects an unknown campaign', async () => {
    await expect(setCampaignLevelling('missing', 'xp')).rejects.toThrow('Campaign missing does not exist.');
  });
});

describe('setCampaignRollEachDart', () => {
  it('switches a campaign to a roll per dart and back, with a new updated time only when it changes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('Campaign'));
    vi.setSystemTime(2_000);

    await setCampaignRollEachDart(campaign.id, true);
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ rollEachDart: true, updatedAt: 2_000 });

    vi.setSystemTime(3_000);
    await setCampaignRollEachDart(campaign.id, true);
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ rollEachDart: true, updatedAt: 2_000 });

    await setCampaignRollEachDart(campaign.id, false);
    expect(await db.campaigns.get(campaign.id)).toMatchObject({ rollEachDart: false, updatedAt: 3_000 });
  });

  it('rejects an unknown campaign', async () => {
    await expect(setCampaignRollEachDart('missing', true)).rejects.toThrow('Campaign missing does not exist.');
  });
});
