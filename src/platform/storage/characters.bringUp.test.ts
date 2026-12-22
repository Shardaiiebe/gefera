import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '@/domain/character';
import { COMPANION_LIMITS, type Companion } from '@/domain/companion';
import { libraryOf } from '@/domain/library';
import { playStateOf } from '@/domain/play';
import { restoredPatch } from '@/rules/bringUp';
import { createCampaign } from './campaigns';
import { writeBringingUp, undoBringingUp } from './characters';
import { addCompanion, setCompanionAside, setCompanionConditions, setCompanionHitPoints } from './companions';
import { db } from './db';
import { companionFields, createCharacter, validName } from './testHelpers';

const library = libraryOf([], []);
const GRANT = 'srd-5.1:spell:find-familiar#familiar';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const owner = await createCharacter(campaign.id, validName('Veylan'));
  vi.setSystemTime(5_000);
  return owner;
}

const concentrating = (owner: Character) => ({ field: 'play', value: playStateOf({ ...owner, concentration: 'Find Familiar' }) }) as const;
const before = (owner: Character) => ({ field: 'play', value: playStateOf(owner) }) as const;
const fields = () => ({ ...companionFields(), grant: GRANT });

async function stored(id: string): Promise<Character | undefined> {
  return db.characters.get(id);
}

async function hurt(id: string) {
  await setCompanionHitPoints(id, 'current', 4, 11);
  await setCompanionHitPoints(id, 'temporary', 3, 11);
  await setCompanionConditions(id, ['poisoned'], 1);
}

describe('writeBringingUp', () => {
  it('saves the cast and adds a new companion, whose undo removes it', async () => {
    const owner = await setUp();

    const result = await writeBringingUp(owner.id, concentrating(owner), library, { kind: 'add', fields: fields() });

    const [added] = await db.companions.toArray();
    expect(added).toMatchObject({ grant: GRANT, hitPoints: { current: 11, max: 11, temporary: 0 }, updatedAt: 5_000 });
    expect(result).toEqual({ ok: true, undo: { kind: 'remove', id: added?.id, written: 5_000 } });
    expect((await stored(owner.id))?.concentration).toBe('Find Familiar');
  });

  it('brings a dismissed companion back at full hit points with its conditions, whose undo puts it back as it was', async () => {
    const owner = await setUp();
    const companion = await addCompanion(owner.id, fields());
    await hurt(companion.id);
    await setCompanionAside(companion.id);
    const dismissed = await db.companions.get(companion.id);
    vi.setSystemTime(9_000);

    const result = await writeBringingUp(owner.id, concentrating(owner), library, {
      kind: 'restore',
      id: companion.id,
      patch: (current) => restoredPatch(current, 11, 1),
    });

    expect(await db.companions.get(companion.id)).toMatchObject({
      setAside: false,
      hitPoints: { current: 11, max: 11, temporary: 0 },
      conditions: ['poisoned'],
      exhaustion: 1,
      updatedAt: 9_000,
    });
    expect(result).toEqual({ ok: true, undo: { kind: 'put', before: dismissed, written: 9_000 } });
  });

  it('has nothing to undo for a companion already out at full hit points', async () => {
    const owner = await setUp();
    const companion = await addCompanion(owner.id, fields());

    const result = await writeBringingUp(owner.id, concentrating(owner), library, {
      kind: 'restore',
      id: companion.id,
      patch: (current) => restoredPatch(current, 11, 1),
    });

    expect(result).toEqual({ ok: true, undo: null });
    expect((await stored(owner.id))?.concentration).toBe('Find Familiar');
  });

  it('saves nothing when the companion is refused: past the limit, or another of its grant out', async () => {
    const owner = await setUp();
    const companions: Companion[] = [];
    for (let count = 0; count < COMPANION_LIMITS.perCharacter; count += 1) {
      companions.push(await addCompanion(owner.id, { ...fields(), grant: null }));
    }

    expect(await writeBringingUp(owner.id, concentrating(owner), library, { kind: 'add', fields: fields() })).toEqual({ ok: false, reason: 'tooMany' });
    expect((await stored(owner.id))?.concentration).toBeNull();
    expect(await db.companions.count()).toBe(COMPANION_LIMITS.perCharacter);

    await db.companions.bulkDelete(companions.map((companion) => companion.id));
    const out = await addCompanion(owner.id, fields());
    const dismissed = await addCompanion(owner.id, fields());
    await setCompanionAside(dismissed.id);
    const restore = { kind: 'restore', id: dismissed.id, patch: (current: Companion) => restoredPatch(current, 11, 1) } as const;
    expect(await writeBringingUp(owner.id, concentrating(owner), library, restore)).toEqual({ ok: false, reason: 'oneAtATime' });
    expect((await stored(owner.id))?.concentration).toBeNull();
    expect(await db.companions.get(out.id)).toEqual(out);
  });

  it('rejects a missing character with nothing added', async () => {
    const owner = await setUp();

    await expect(writeBringingUp('missing', concentrating(owner), library, { kind: 'add', fields: fields() })).rejects.toThrow(
      'Character missing does not exist.',
    );
    expect(await db.companions.count()).toBe(0);
  });
});

describe('undoBringingUp', () => {
  it('takes back the cast and removes the companion it added', async () => {
    const owner = await setUp();
    const result = await writeBringingUp(owner.id, concentrating(owner), library, { kind: 'add', fields: fields() });
    if (!result.ok || result.undo === null) {
      throw new Error('Added.');
    }

    await undoBringingUp(owner.id, before(owner), result.undo, [], library);

    expect((await stored(owner.id))?.concentration).toBeNull();
    expect(await db.companions.count()).toBe(0);
  });

  it('puts a restored companion back as it was', async () => {
    const owner = await setUp();
    const companion = await addCompanion(owner.id, fields());
    await hurt(companion.id);
    await setCompanionAside(companion.id);
    const dismissed = await db.companions.get(companion.id);
    vi.setSystemTime(9_000);
    const result = await writeBringingUp(owner.id, concentrating(owner), library, {
      kind: 'restore',
      id: companion.id,
      patch: (current) => restoredPatch(current, 11, 1),
    });
    if (!result.ok || result.undo === null) {
      throw new Error('Restored.');
    }

    await undoBringingUp(owner.id, before(owner), result.undo, []);

    expect(await db.companions.get(companion.id)).toEqual(dismissed);
    expect((await stored(owner.id))?.concentration).toBeNull();
  });

  it('only takes back the cast when the companion changed or went since', async () => {
    const owner = await setUp();
    const result = await writeBringingUp(owner.id, concentrating(owner), library, { kind: 'add', fields: fields() });
    if (!result.ok || result.undo?.kind !== 'remove') {
      throw new Error('Added.');
    }
    vi.setSystemTime(9_000);
    await setCompanionHitPoints(result.undo.id, 'current', 4, 11);
    const changed = await db.companions.get(result.undo.id);

    await undoBringingUp(owner.id, before(owner), result.undo, [], library);

    expect((await stored(owner.id))?.concentration).toBeNull();
    expect(await db.companions.get(result.undo.id)).toEqual(changed);

    await db.companions.clear();
    await undoBringingUp(owner.id, before(owner), result.undo, [], library);
    expect(await db.companions.count()).toBe(0);
  });
});
