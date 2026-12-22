import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPANION_LIMITS, newCompanion, type Companion } from '@/domain/companion';
import { testCreature } from '@/domain/testPacks';
import { createCampaign } from './campaigns';
import {
  addCompanion,
  addGrantedCompanion,
  applyCompanionHitPoints,
  bringBackCompanion,
  changeCompanionForm,
  deleteCompanion,
  deleteCompanionsOf,
  listCompanions,
  renameCompanion,
  restoreCompanion,
  setCompanionAside,
  setCompanionConditions,
  setCompanionHitPoints,
  updateCompanion,
  watchCompanion,
  watchCompanions,
} from './companions';
import { db } from './db';
import { companionFields, createCharacter, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const owner = await createCharacter(campaign.id, validName('Veylan'));
  const companion = await addCompanion(owner.id, companionFields());
  vi.setSystemTime(5_000);
  return { campaign, owner, companion };
}

describe('addCompanion', () => {
  it('stores the companion under its owner and campaign at full HP', async () => {
    const { owner, companion } = await setUp();

    expect(companion).toEqual(newCompanion({ id: companion.id, owner, fields: companionFields(), now: 1_000 }));
    expect(companion).toMatchObject({ characterId: owner.id, campaignId: owner.campaignId, hitPoints: { current: 11, max: 11, temporary: 0 } });
    expect(await db.companions.get(companion.id)).toEqual(companion);
  });

  it('rejects an owner that does not exist and invalid fields', async () => {
    const { owner } = await setUp();

    await expect(addCompanion('missing', companionFields())).rejects.toThrow('Character missing does not exist.');
    await expect(addCompanion(owner.id, { ...companionFields(), maxHitPoints: 1_000 })).rejects.toThrow('Invalid companion.');
    await expect(addCompanion(owner.id, { ...companionFields(), castLevel: 10 })).rejects.toThrow('Invalid companion.');
    await expect(addCompanion(owner.id, { ...companionFields(), grant: 'no-companion-id' })).rejects.toThrow('Invalid companion.');
    await expect(
      addCompanion(owner.id, { ...companionFields(), libraryRef: { packId: 'srd-5.1', entryId: 'srd-5.1:creature:imp' } }),
    ).rejects.toThrow('Invalid companion.');
    expect(await db.companions.count()).toBe(1);
  });
});

describe('addGrantedCompanion', () => {
  it('adds a companion of a grant once, again after the first is dismissed, and any number by hand', async () => {
    const { owner, companion } = await setUp();
    const fields = { ...companionFields(), grant: 'srd-5.1:spell:find-familiar#familiar' };

    const added = await addGrantedCompanion(owner.id, fields);
    expect(added).toMatchObject({ ok: true, companion: { grant: fields.grant, role: 'familiar', hitPoints: { current: 11, max: 11, temporary: 0 } } });
    expect(await addGrantedCompanion(owner.id, fields)).toEqual({ ok: false, reason: 'oneAtATime' });
    expect(await addGrantedCompanion(owner.id, companionFields())).toEqual({ ok: false, reason: 'oneAtATime' });
    await setCompanionAside(companion.id);
    expect((await addGrantedCompanion(owner.id, companionFields())).ok).toBe(true);
    expect(await addGrantedCompanion(owner.id, { ...fields, grant: null, role: 'companion' })).toMatchObject({ ok: true, companion: { grant: null, role: 'companion' } });
    expect((await addGrantedCompanion(owner.id, { ...fields, grant: null, role: 'companion' })).ok).toBe(true);
    expect(await db.companions.count()).toBe(5);
  });

  it('refuses the companion past the limit, dismissed ones counted', async () => {
    const { owner } = await setUp();
    const byHand = { ...companionFields(), grant: null };
    await db.companions.bulkAdd(
      Array.from({ length: COMPANION_LIMITS.perCharacter - 2 }, (_, index) =>
        newCompanion({ id: `co${String(index)}`, owner, fields: byHand, now: 2_000 + index }),
      ),
    );
    const last = await addGrantedCompanion(owner.id, byHand);
    expect(last.ok).toBe(true);
    if (last.ok) {
      await setCompanionAside(last.companion.id);
    }

    expect(await addGrantedCompanion(owner.id, byHand)).toEqual({ ok: false, reason: 'tooMany' });
    expect(await db.companions.count()).toBe(COMPANION_LIMITS.perCharacter);
    await expect(addGrantedCompanion('missing', byHand)).rejects.toThrow('Character missing does not exist.');
  });

  it('refuses a state companion once the owner no longer holds its state', async () => {
    const { owner } = await setUp();
    const state = 'test-extras:feature:tide-channel-divinity-riptide#riptide';
    const fields = { ...companionFields(), grant: 'test-extras:feature:tide-channel-divinity-riptide#shadow', role: 'summon' as const, state };

    expect(await addGrantedCompanion(owner.id, fields)).toEqual({ ok: false, reason: 'stateEnded' });
    await db.characters.update(owner.id, { states: [state] });
    expect(await addGrantedCompanion(owner.id, fields)).toMatchObject({ ok: true, companion: { state } });
    expect(await db.companions.count()).toBe(2);
  });
});

describe('changeCompanionForm, renameCompanion and setCompanionConditions', () => {
  it('changes the creature at its full hit points with no uses spent, keeping the conditions', async () => {
    const { companion } = await setUp();
    await renameCompanion(companion.id, validName('Grey'));
    await setCompanionConditions(companion.id, ['prone', 'blinded'], 2);
    await updateCompanion(companion.id, () => ({ hitPoints: { current: 4, max: 11, temporary: 2 }, actionUses: { Howl: 1 } }));
    const imp = testCreature('srd-5.1', 'imp', { name: 'Imp' });
    const ref = { packId: 'srd-5.1', entryId: imp.id };
    vi.setSystemTime(6_000);

    await changeCompanionForm(companion.id, imp, ref, 'fey', 10);

    expect(await db.companions.get(companion.id)).toEqual({
      ...companion,
      nickname: 'Grey',
      formNames: [{ form: companion.creature.id, name: 'Grey' }],
      conditions: ['blinded', 'prone'],
      exhaustion: 2,
      creature: imp,
      libraryRef: ref,
      creatureType: 'fey',
      hitPoints: { current: 10, max: 10, temporary: 0 },
      actionUses: {},
      updatedAt: 6_000,
    });

    await changeCompanionForm(companion.id, companion.creature, companion.libraryRef, null, 11, 3);
    expect(await db.companions.get(companion.id)).toMatchObject({ creature: companion.creature, role: 'familiar', creatureType: null, castLevel: 3, hitPoints: { current: 11, max: 11, temporary: 0 } });
  });

  it('names each form on its own, and brings its name back with it', async () => {
    const { companion } = await setUp();
    const owl = testCreature('srd-5.1', 'owl', { name: 'Owl' });
    const crab = testCreature('srd-5.1', 'crab', { name: 'Crab' });
    const toOwl = () => changeCompanionForm(companion.id, owl, { packId: 'srd-5.1', entryId: owl.id }, null, 1);
    const toCrab = () => changeCompanionForm(companion.id, crab, { packId: 'srd-5.1', entryId: crab.id }, null, 2);
    const nickname = async () => (await db.companions.get(companion.id))?.nickname;
    await toOwl();
    await renameCompanion(companion.id, validName('Hoothoot'));

    expect(await nickname()).toBe('Hoothoot');
    await toCrab();
    expect(await nickname()).toBe('Hoothoot');
    await renameCompanion(companion.id, validName('Mr.Crabs'));
    expect(await nickname()).toBe('Mr.Crabs');
    await toOwl();
    expect(await nickname()).toBe('Hoothoot');
    await toCrab();
    expect(await nickname()).toBe('Mr.Crabs');

    await renameCompanion(companion.id, null);
    await toOwl();
    await toCrab();
    expect(await nickname()).toBeNull();
  });

  it('keeps the name and the other forms when only the type changes', async () => {
    const { companion } = await setUp();
    const imp = testCreature('srd-5.1', 'imp', { name: 'Imp' });
    await renameCompanion(companion.id, validName('Grey'));
    await changeCompanionForm(companion.id, imp, { packId: 'srd-5.1', entryId: imp.id }, null, 10);
    await renameCompanion(companion.id, validName('Pip'));
    const before = await db.companions.get(companion.id);

    await changeCompanionForm(companion.id, imp, { packId: 'srd-5.1', entryId: imp.id }, 'fey', 10);

    expect(await db.companions.get(companion.id)).toMatchObject({ nickname: 'Pip', formNames: before?.formNames, creatureType: 'fey' });
    expect(before?.formNames).toEqual([{ form: companion.creature.id, name: 'Grey' }]);
  });

  it('renames and clears the nickname of the current form only, and sets the conditions in list order', async () => {
    const { companion } = await setUp();

    await renameCompanion(companion.id, validName('Grey'));
    expect(await db.companions.get(companion.id)).toMatchObject({ nickname: 'Grey', formNames: [] });
    await renameCompanion(companion.id, null);
    expect((await db.companions.get(companion.id))?.nickname).toBeNull();

    await setCompanionConditions(companion.id, ['stunned', 'charmed'], 1);
    expect(await db.companions.get(companion.id)).toMatchObject({ conditions: ['charmed', 'stunned'], exhaustion: 1 });
    await setCompanionConditions(companion.id, [], 0);
    expect(await db.companions.get(companion.id)).toMatchObject({ conditions: [], exhaustion: 0 });
  });
});

describe('applyCompanionHitPoints and setCompanionHitPoints', () => {
  it('takes damage from temporary hit points first, heals up to the maximum and sets a part', async () => {
    const { companion } = await setUp();

    expect(await setCompanionHitPoints(companion.id, 'temporary', 3, 11)).toBe('saved');
    expect(await applyCompanionHitPoints(companion.id, 'damage', 5, 11)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 9, max: 11, temporary: 0 });
    expect(await applyCompanionHitPoints(companion.id, 'heal', 20, 11)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 11, max: 11, temporary: 0 });
    expect(await setCompanionHitPoints(companion.id, 'current', 4, 11)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 4, max: 11, temporary: 0 });
  });

  it('applies damage and healing to a current above a lowered maximum as the page shows it, at the maximum', async () => {
    const { companion } = await setUp();
    const atTwenty = () => updateCompanion(companion.id, () => ({ hitPoints: { current: 20, max: 20, temporary: 0 } }));
    await atTwenty();

    expect(await applyCompanionHitPoints(companion.id, 'damage', 4, 12)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 8, max: 12, temporary: 0 });
    await atTwenty();
    expect(await applyCompanionHitPoints(companion.id, 'heal', 3, 12)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 12, max: 12, temporary: 0 });
  });

  it('writes from the hit points gained with a raised maximum and records that maximum, so the gain counts once', async () => {
    const { companion } = await setUp();
    await updateCompanion(companion.id, () => ({ hitPoints: { current: 6, max: 11, temporary: 0 } }));

    expect(await applyCompanionHitPoints(companion.id, 'damage', 5, 31)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 21, max: 31, temporary: 0 });
    expect(await setCompanionHitPoints(companion.id, 'temporary', 2, 31)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 21, max: 31, temporary: 2 });
  });

  it('leaves a companion without a state at 0, and reports a missing one as gone', async () => {
    const { companion } = await setUp();

    expect(await applyCompanionHitPoints(companion.id, 'damage', 30, 11)).toBe('saved');
    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 0, max: 11, temporary: 0 });
    expect(await applyCompanionHitPoints(companion.id, 'damage', 3, 11)).toBe('saved');
    expect(await applyCompanionHitPoints('missing', 'damage', 3, 11)).toBe('gone');
    expect(await setCompanionHitPoints('missing', 'current', 3, 11)).toBe('gone');
  });
});

describe('bringBackCompanion', () => {
  it('brings a dismissed companion back unless another of its grant is out', async () => {
    const { owner, companion } = await setUp();
    await setCompanionAside(companion.id);
    const other = await addCompanion(owner.id, companionFields());

    expect(await bringBackCompanion(companion.id)).toEqual({ ok: false, reason: 'oneAtATime' });
    expect((await db.companions.get(companion.id))?.setAside).toBe(true);
    await deleteCompanion(other.id);
    vi.setSystemTime(7_000);
    expect(await bringBackCompanion(companion.id)).toEqual({ ok: true });
    expect(await db.companions.get(companion.id)).toEqual({ ...companion, updatedAt: 7_000 });
    await expect(bringBackCompanion('missing')).rejects.toThrow('Companion missing does not exist.');
  });
});

describe('listCompanions', () => {
  it('gives the companions of one character, oldest first, set aside or not', async () => {
    const { campaign, owner, companion } = await setUp();
    const other = await createCharacter(campaign.id, validName('Other'));
    await addCompanion(other.id, companionFields());
    vi.setSystemTime(6_000);
    const newest = await addCompanion(owner.id, { ...companionFields(), grant: null });
    await setCompanionAside(companion.id);

    expect(await listCompanions(owner.id)).toEqual([{ ...companion, setAside: true, updatedAt: 6_000 }, newest]);
    expect(await listCompanions('missing')).toEqual([]);
  });
});

describe('updateCompanion', () => {
  it('writes the patched fields with the updated time and keeps the rest', async () => {
    const { companion } = await setUp();
    const imp = { ...companion.creature, id: 'srd-5.1:creature:imp', name: 'Imp', actions: [] };

    await updateCompanion(companion.id, () => ({
      nickname: validName('Grey'),
      hitPoints: { current: 4, max: 11, temporary: 2 },
      conditions: ['prone', 'blinded'],
      exhaustion: 2,
      actionUses: { Howl: 2 },
    }));
    expect(await db.companions.get(companion.id)).toEqual({
      ...companion,
      nickname: 'Grey',
      hitPoints: { current: 4, max: 11, temporary: 2 },
      conditions: ['blinded', 'prone'],
      exhaustion: 2,
      actionUses: { Howl: 2 },
      updatedAt: 5_000,
    });

    vi.setSystemTime(6_000);
    await updateCompanion(companion.id, () => ({ creature: imp, libraryRef: { packId: 'srd-5.1', entryId: imp.id }, castLevel: 3 }));
    expect(await db.companions.get(companion.id)).toMatchObject({ creature: imp, castLevel: 3, actionUses: {}, updatedAt: 6_000 });
  });

  it('builds each update on the value the one before saved', async () => {
    const { companion } = await setUp();
    const damage = (amount: number) => (current: Companion) => ({
      hitPoints: { ...current.hitPoints, current: current.hitPoints.current - amount },
    });

    await Promise.all([updateCompanion(companion.id, damage(3)), updateCompanion(companion.id, damage(4))]);

    expect((await db.companions.get(companion.id))?.hitPoints).toEqual({ current: 4, max: 11, temporary: 0 });
  });

  it('writes nothing when nothing changed', async () => {
    const { companion } = await setUp();

    await updateCompanion(companion.id, () => ({}));
    await updateCompanion(companion.id, () => ({ hitPoints: { current: 11, max: 11, temporary: 0 }, conditions: [], nickname: null }));

    expect(await db.companions.get(companion.id)).toEqual(companion);
  });

  it('rejects an unknown id and an invalid patch', async () => {
    const { companion } = await setUp();

    await expect(updateCompanion('missing', () => ({ exhaustion: 1 }))).rejects.toThrow('Companion missing does not exist.');
    await expect(updateCompanion(companion.id, () => ({ exhaustion: 7 }))).rejects.toThrow('Invalid companion.');
    await expect(updateCompanion(companion.id, () => ({ actionUses: { Howl: 3 } }))).rejects.toThrow('Invalid companion.');
    await expect(updateCompanion(companion.id, () => ({ actionUses: { Bite: 1 } }))).rejects.toThrow('Invalid companion.');
    await expect(updateCompanion(companion.id, () => ({ nickname: ' Grey' }))).rejects.toThrow('Invalid companion.');
    await expect(
      updateCompanion(companion.id, () => ({ creature: { ...companion.creature, id: 'srd-5.1:creature:imp' } })),
    ).rejects.toThrow('Invalid companion.');
    expect(await db.companions.get(companion.id)).toEqual(companion);
  });
});

describe('setCompanionAside and restoreCompanion', () => {
  it('set and clear the flag with the updated time, and write nothing when it already matches', async () => {
    const { companion } = await setUp();

    await restoreCompanion(companion.id);
    expect(await db.companions.get(companion.id)).toEqual(companion);

    await setCompanionAside(companion.id);
    expect(await db.companions.get(companion.id)).toEqual({ ...companion, setAside: true, updatedAt: 5_000 });

    vi.setSystemTime(7_000);
    await restoreCompanion(companion.id);
    expect(await db.companions.get(companion.id)).toEqual({ ...companion, updatedAt: 7_000 });
  });

  it('reject an unknown id', async () => {
    await expect(setCompanionAside('missing')).rejects.toThrow('Companion missing does not exist.');
    await expect(restoreCompanion('missing')).rejects.toThrow('Companion missing does not exist.');
  });
});

describe('deleteCompanion and deleteCompanionsOf', () => {
  it('delete one companion, or all of one character', async () => {
    const { campaign, owner, companion } = await setUp();
    const second = await addCompanion(owner.id, companionFields());
    const other = await createCharacter(campaign.id, validName('Other'));
    const kept = await addCompanion(other.id, companionFields());

    await deleteCompanion(companion.id);
    expect(await listCompanions(owner.id)).toEqual([second]);

    await deleteCompanionsOf(owner.id);
    expect(await db.companions.toArray()).toEqual([kept]);
  });
});

describe('watchCompanions', () => {
  it('emits the list again after a change', async () => {
    const { owner, companion } = await setUp();
    const values: unknown[] = [];
    const subscription = watchCompanions(owner.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });
    await vi.waitFor(() => {
      expect(values).toEqual([[companion]]);
    });

    await deleteCompanion(companion.id);

    await vi.waitFor(() => {
      expect(values).toEqual([[companion], []]);
    });
    subscription.unsubscribe();
  });
});

describe('watchCompanion', () => {
  it('gives the companion with its owner and campaign', async () => {
    const { campaign, owner, companion } = await setUp();

    expect(await readOnce(watchCompanion(companion.id))).toEqual({ companion, owner, campaign });
  });

  it.each(['missing', ''])('gives undefined for the unknown id "%s"', async (id) => {
    expect(await readOnce(watchCompanion(id))).toBeUndefined();
  });
});
