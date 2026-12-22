import { afterEach, describe, expect, it, vi } from 'vitest';
import { newAlly } from '@/domain/ally';
import {
  adjustAllyHitPoints,
  createAlly,
  deleteAlly,
  editAlly,
  setAllyAside,
  setAllyConditions,
  setAllyHitPoints,
  watchAlly,
} from './allies';
import { createCampaign } from './campaigns';
import { db } from './db';
import { allyFields, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const ally = await createAlly(campaign.id, allyFields('Wolf'));
  vi.setSystemTime(5_000);
  return { campaign, ally };
}

describe('createAlly', () => {
  it('stores the ally at full HP', async () => {
    const { campaign, ally } = await setUp();

    expect(ally).toEqual(newAlly({ id: ally.id, campaignId: campaign.id, fields: allyFields('Wolf'), now: 1_000 }));
    expect(await db.allies.get(ally.id)).toEqual(ally);
  });

  it('rejects a campaign that does not exist and invalid fields', async () => {
    const { campaign } = await setUp();

    await expect(createAlly('missing', allyFields('Wolf'))).rejects.toThrow('Campaign missing does not exist.');
    await expect(createAlly(campaign.id, { ...allyFields('Wolf'), maxHitPoints: 0 })).rejects.toThrow('Invalid ally.');
    await expect(createAlly(campaign.id, { ...allyFields('Wolf'), speed: ' 30 ft.' })).rejects.toThrow('Invalid ally.');
    expect(await db.allies.count()).toBe(1);
  });
});

describe('editAlly', () => {
  it('writes all fields at once with the updated time and keeps the play values', async () => {
    const { ally } = await setUp();
    await adjustAllyHitPoints(ally.id, 'damage', 4);
    const fields = { ...allyFields('Dire wolf'), maxHitPoints: 37, armorClass: 14, attacks: [], about: 'Big.' };

    await editAlly(ally.id, fields);

    expect(await db.allies.get(ally.id)).toEqual({
      ...ally,
      name: 'Dire wolf',
      hitPoints: { current: 7, max: 37, temporary: 0 },
      armorClass: 14,
      attacks: [],
      about: 'Big.',
      updatedAt: 5_000,
    });
  });

  it('writes nothing when nothing changed', async () => {
    const { ally } = await setUp();

    await editAlly(ally.id, allyFields('Wolf'));

    expect(await db.allies.get(ally.id)).toEqual(ally);
  });

  it('rejects an unknown id and invalid fields', async () => {
    const { ally } = await setUp();

    await expect(editAlly('missing', allyFields('Wolf'))).rejects.toThrow('Ally missing does not exist.');
    await expect(editAlly(ally.id, { ...allyFields('Wolf'), initiativeBonus: 21 })).rejects.toThrow('Invalid ally.');
    expect(await db.allies.get(ally.id)).toEqual(ally);
  });
});

describe('adjustAllyHitPoints', () => {
  it('damages and heals from the stored value', async () => {
    const { ally } = await setUp();

    await Promise.all([adjustAllyHitPoints(ally.id, 'damage', 3), adjustAllyHitPoints(ally.id, 'damage', 4)]);
    expect((await db.allies.get(ally.id))?.hitPoints).toEqual({ current: 4, max: 11, temporary: 0 });

    await adjustAllyHitPoints(ally.id, 'heal', 20);
    expect(await db.allies.get(ally.id)).toEqual({ ...ally, updatedAt: 5_000 });
  });

  it('writes nothing when HP cannot move that way', async () => {
    const { ally } = await setUp();

    await adjustAllyHitPoints(ally.id, 'heal', 5);

    expect(await db.allies.get(ally.id)).toEqual(ally);
  });

  it('rejects an unknown id', async () => {
    await expect(adjustAllyHitPoints('missing', 'heal', 1)).rejects.toThrow('Ally missing does not exist.');
  });
});

describe('setAllyHitPoints', () => {
  it('writes current or temporary HP with the updated time', async () => {
    const { ally } = await setUp();

    await setAllyHitPoints(ally.id, 'temporary', 5);
    await setAllyHitPoints(ally.id, 'current', 3);

    expect(await db.allies.get(ally.id)).toEqual({
      ...ally,
      hitPoints: { current: 3, max: 11, temporary: 5 },
      updatedAt: 5_000,
    });
  });

  it('writes nothing when the value already matches', async () => {
    const { ally } = await setUp();

    await setAllyHitPoints(ally.id, 'current', 11);

    expect(await db.allies.get(ally.id)).toEqual(ally);
  });

  it('rejects an unknown id and a value out of range', async () => {
    const { ally } = await setUp();

    await expect(setAllyHitPoints('missing', 'current', 1)).rejects.toThrow('Ally missing does not exist.');
    await expect(setAllyHitPoints(ally.id, 'temporary', 1000)).rejects.toThrow('Invalid ally.');
    expect(await db.allies.get(ally.id)).toEqual(ally);
  });
});

describe('setAllyConditions', () => {
  it('stores the conditions in list order with the updated time', async () => {
    const { ally } = await setUp();

    await setAllyConditions(ally.id, ['restrained', 'charmed']);

    expect(await db.allies.get(ally.id)).toEqual({ ...ally, conditions: ['charmed', 'restrained'], updatedAt: 5_000 });
  });

  it('writes nothing when the conditions did not change', async () => {
    const { ally } = await setUp();
    await setAllyConditions(ally.id, ['prone', 'blinded']);
    const saved = await db.allies.get(ally.id);
    vi.setSystemTime(6_000);

    await setAllyConditions(ally.id, ['blinded', 'prone']);

    expect(await db.allies.get(ally.id)).toEqual(saved);
  });

  it('rejects an unknown id', async () => {
    await expect(setAllyConditions('missing', [])).rejects.toThrow('Ally missing does not exist.');
  });
});

describe('setAllyAside', () => {
  it('sets the ally aside and back', async () => {
    const { ally } = await setUp();

    await setAllyAside(ally.id, true);
    expect(await db.allies.get(ally.id)).toEqual({ ...ally, setAside: true, updatedAt: 5_000 });

    vi.setSystemTime(6_000);
    await setAllyAside(ally.id, false);
    expect(await db.allies.get(ally.id)).toEqual({ ...ally, setAside: false, updatedAt: 6_000 });
  });

  it('writes nothing when the flag already matches', async () => {
    const { ally } = await setUp();

    await setAllyAside(ally.id, false);

    expect(await db.allies.get(ally.id)).toEqual(ally);
  });

  it('rejects an unknown id', async () => {
    await expect(setAllyAside('missing', true)).rejects.toThrow('Ally missing does not exist.');
  });
});

describe('deleteAlly', () => {
  it('removes only that ally', async () => {
    const { campaign, ally } = await setUp();
    const kept = await createAlly(campaign.id, allyFields('Hawk'));

    await deleteAlly(ally.id);

    expect(await db.allies.toArray()).toEqual([kept]);
  });
});

describe('watchAlly', () => {
  it('gives the ally with its campaign', async () => {
    const { campaign, ally } = await setUp();

    expect(await readOnce(watchAlly(ally.id))).toEqual({ ally, campaign });
  });

  it.each(['missing', ''])('gives undefined for the unknown id "%s"', async (id) => {
    expect(await readOnce(watchAlly(id))).toBeUndefined();
  });

  it('emits again after a change and undefined after a delete', async () => {
    const { ally } = await setUp();
    const values: unknown[] = [];
    const subscription = watchAlly(ally.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(values).toHaveLength(1);
    });
    await setAllyAside(ally.id, true);
    await vi.waitFor(() => {
      expect(values.at(-1)).toMatchObject({ ally: { setAside: true } });
    });
    await deleteAlly(ally.id);
    await vi.waitFor(() => {
      expect(values).toHaveLength(3);
      expect(values.at(-1)).toBeUndefined();
    });
    subscription.unsubscribe();
  });
});
