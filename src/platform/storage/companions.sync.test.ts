import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import { COMPANION_LIMITS, newCompanion, type Companion } from '@/domain/companion';
import type { Item, ItemFields } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf } from '@/domain/pack';
import { playStateOf } from '@/domain/play';
import { stateCompanionsOf } from '@/rules/bringUp';
import { materialize } from '@/rules/materialize';
import { longRest } from '@/rules/rests';
import { companionPack } from '@/rules/testCompanions';
import { TEST_FEATS_RULE_ID, TEST_PACK_ID, testItem, testName, veylan } from '@/rules/testLibrary';
import { undoPlayChange, updateCharacter } from './characters';
import { addCompanion, applyCompanionHitPoints, renameCompanion, setCompanionConditions, setCompanionHitPoints } from './companions';
import { db } from './db';
import { attuneItem, deleteItem, equipItem, moveItem, undoItemSwitch, updateItemFields } from './items';
import { createPlace } from './places';
import { companionFields } from './testHelpers';

const library = libraryOf(libraryEntriesOf(companionPack()), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const ring = testItem(library, 'echo-ring', 'veylan', true, { attuned: true });
const shield = testItem(library, 'shield', 'veylan', true);
const braced = `item:${ring.id}#braced`;
const echoGrant = `item:${ring.id}#echo`;
const wolf = library.bySlug('creature', 'wolf');
if (wolf === undefined) {
  throw new Error('The test rules hold a wolf.');
}

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp(states = [braced]): Promise<Character> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(5_000);
  await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
  const character = materialize({ ...veylan(), states }, library, [ring, shield]);
  await db.characters.add(character);
  await db.items.bulkAdd([ring, shield]);
  return character;
}

async function stored(id: string): Promise<Character> {
  const character = await db.characters.get(id);
  if (character === undefined) {
    throw new Error(`No character ${id}.`);
  }
  return character;
}

// Any save with the library brings the echo up.
async function bringUp(character: Character) {
  await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 1 }, library);
  const companions = await db.companions.toArray();
  const [echo] = companions;
  if (echo === undefined || companions.length !== 1) {
    throw new Error('One echo.');
  }
  return echo;
}

// Hurt, poisoned and named, as a sheet's undo would have kept it.
async function marked(echo: Companion): Promise<Companion> {
  await applyCompanionHitPoints(echo.id, 'damage', 8, 11, { library });
  await setCompanionConditions(echo.id, ['poisoned'], 1);
  await renameCompanion(echo.id, testName('Pip'));
  const kept = await db.companions.get(echo.id);
  if (kept === undefined) {
    throw new Error('The echo is kept.');
  }
  return kept;
}

function fieldsOf(item: Item): ItemFields {
  const { quantity, weightHundredths, value, notes, needsAttunement, isContainer, contentsWeightless } = item;
  return { name: testName(item.name), quantity, weightHundredths, value, notes, needsAttunement, isContainer, contentsWeightless };
}

describe('a companion held in a state', () => {
  it('comes up once when the state holds, at its full hit points and bound to the state, and not again', async () => {
    const character = await setUp();
    expect(character.states).toEqual([braced]);
    expect(await db.companions.count()).toBe(0);

    const echo = await bringUp(character);
    expect(echo).toMatchObject({
      characterId: character.id,
      campaignId: 'k1',
      grant: echoGrant,
      role: 'summon',
      state: braced,
      nickname: null,
      creature: wolf.entry,
      libraryRef: { packId: TEST_PACK_ID, entryId: wolf.id },
      castLevel: null,
      creatureType: null,
      hitPoints: { current: 11, max: 11, temporary: 0 },
      setAside: false,
      createdAt: 5_000,
    });

    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 2 }, library);
    await updateCharacter(character.id, { field: 'play', value: playStateOf(await stored(character.id)) }, library);
    expect((await db.companions.toArray()).map((companion) => companion.id)).toEqual([echo.id]);
  });

  it('is not brought up while the state is off, nor without the library', async () => {
    const character = await setUp([]);
    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 1 }, library);
    expect(await db.companions.count()).toBe(0);

    await updateCharacter(character.id, { field: 'play', value: { ...playStateOf(await stored(character.id)), states: [braced] } });
    expect((await stored(character.id)).states).toEqual([braced]);
    expect(await db.companions.count()).toBe(0);
  });

  it('ends when the state is ended by hand, with or without the library', async () => {
    const character = await setUp();
    await bringUp(character);
    const play = playStateOf(await stored(character.id));

    await updateCharacter(character.id, { field: 'play', value: { ...play, states: [] } }, library);
    expect(await db.companions.count()).toBe(0);

    await updateCharacter(character.id, { field: 'play', value: play }, library);
    expect(await db.companions.count()).toBe(1);
    await updateCharacter(character.id, { field: 'play', value: { ...play, states: [] } });
    expect(await db.companions.count()).toBe(0);
  });

  it('ends while content is missing, by the stored states, and nothing comes up then', async () => {
    const character = await setUp();
    await bringUp(character);
    const bare = libraryOf([], []);
    const play = playStateOf(await stored(character.id));

    await updateCharacter(character.id, { field: 'play', value: { ...play, states: [] } }, bare);
    expect(await db.companions.count()).toBe(0);
    await updateCharacter(character.id, { field: 'play', value: play }, bare);
    expect(await db.companions.count()).toBe(0);
  });

  it('ends when the shield comes off, moves away, is deleted or stops being a shield', async () => {
    for (const write of [
      () => equipItem(shield.id, false, library),
      async () => moveItem(shield.id, { kind: 'place', id: (await createPlace('k1', testName('Inn'))).id }, 1, library),
      () => deleteItem(shield.id, library),
      () => updateItemFields(shield.id, fieldsOf(shield), null, [], library),
    ]) {
      const character = await setUp();
      await bringUp(character);

      await write();

      expect(await db.companions.count()).toBe(0);
      expect((await stored(character.id)).states).toEqual([]);
      await db.delete({ disableAutoOpen: false });
    }
  });

  it('ends when the ring is unattuned, and comes back as it was when that is undone', async () => {
    const character = await setUp();
    const echo = await marked(await bringUp(character));
    const before = await stored(character.id);

    expect(await attuneItem(ring.id, false, library)).toEqual({ ok: true });
    expect(await db.companions.count()).toBe(0);
    expect((await stored(character.id)).states).toEqual([]);

    vi.setSystemTime(6_000);
    await undoItemSwitch(character.id, { itemId: ring.id, flag: 'attuned', value: true }, playStateOf(before), [echo], library);
    expect(await db.companions.toArray()).toEqual([echo]);
    expect((await stored(character.id)).states).toEqual([braced]);
  });

  it('comes back fresh when a switch is undone without it kept', async () => {
    const character = await setUp();
    const echo = await bringUp(character);
    const before = await stored(character.id);
    await attuneItem(ring.id, false, library);

    vi.setSystemTime(6_000);
    await undoItemSwitch(character.id, { itemId: ring.id, flag: 'attuned', value: true }, playStateOf(before), [], library);
    const [again] = await db.companions.toArray();
    expect(again).toMatchObject({ grant: echoGrant, state: braced, hitPoints: { current: 11, max: 11, temporary: 0 }, createdAt: 6_000 });
    expect(again?.id).not.toBe(echo.id);
  });

  it('ends its state when damage takes it to 0, in the same save, and a second tap finds it gone', async () => {
    const character = await setUp();
    const echo = await bringUp(character);

    expect(await setCompanionHitPoints(echo.id, 'temporary', 3, 11, { library })).toBe('saved');
    expect(await applyCompanionHitPoints(echo.id, 'damage', 5, 11, { library })).toBe('saved');
    expect((await db.companions.get(echo.id))?.hitPoints).toEqual({ current: 9, max: 11, temporary: 0 });

    expect(await applyCompanionHitPoints(echo.id, 'damage', 9, 11, { library })).toBe('stateEnded');
    expect(await db.companions.count()).toBe(0);
    expect(await stored(character.id)).toMatchObject({ states: [], statePicks: {}, coins: { gp: 1 } });
    expect(await applyCompanionHitPoints(echo.id, 'damage', 9, 11, { library })).toBe('gone');
  });

  it('ends its state at 0 from a typed value too, and without the library', async () => {
    const character = await setUp();
    const echo = await bringUp(character);

    expect(await setCompanionHitPoints(echo.id, 'current', 0, 11)).toBe('stateEnded');
    expect(await db.companions.count()).toBe(0);
    expect((await stored(character.id)).states).toEqual([]);
  });

  it('is not brought up past the limit', async () => {
    const character = await setUp();
    await db.companions.bulkAdd(
      Array.from({ length: COMPANION_LIMITS.perCharacter }, (_, index) =>
        newCompanion({ id: `co${String(index)}`, owner: character, fields: { ...companionFields(), grant: null }, now: 2_000 + index }),
      ),
    );

    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 1 }, library);

    expect(await db.companions.count()).toBe(COMPANION_LIMITS.perCharacter);
    expect((await db.companions.toArray()).some((companion) => companion.grant === echoGrant)).toBe(false);
  });

  describe('Undo of a play change that ended its state', () => {
    it('puts the same companion back as it was after End, with no second one', async () => {
      const character = await setUp();
      const echo = await marked(await bringUp(character));
      expect(echo).toMatchObject({ hitPoints: { current: 3, max: 11, temporary: 0 }, conditions: ['poisoned'], exhaustion: 1 });
      const kept = stateCompanionsOf(await db.companions.toArray());
      const before = { field: 'play', value: playStateOf(await stored(character.id)) } as const;

      await updateCharacter(character.id, { field: 'play', value: { ...before.value, states: [] } }, library);
      expect(await db.companions.count()).toBe(0);

      vi.setSystemTime(6_000);
      await undoPlayChange(character.id, before, kept, library);
      expect(await db.companions.toArray()).toEqual([echo]);
      expect((await stored(character.id)).states).toEqual([braced]);

      await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 3 }, library);
      expect(await db.companions.toArray()).toEqual([echo]);
    });

    it('puts it back after a long rest ended the state, without the library too', async () => {
      for (const rules of [library, undefined]) {
        const character = await setUp();
        const echo = await marked(await bringUp(character));
        const held = await stored(character.id);
        const rested = longRest(held, {});
        if (!rested.ok) {
          throw new Error('Veylan can rest.');
        }

        await updateCharacter(character.id, { field: 'play', value: playStateOf(rested.character) }, rules);
        expect(await db.companions.count()).toBe(0);
        expect((await stored(character.id)).states).toEqual([]);

        await undoPlayChange(character.id, { field: 'play', value: playStateOf(held) }, [echo], rules);
        expect(await db.companions.toArray()).toEqual([echo]);
        expect((await stored(character.id)).states).toEqual([braced]);
        await db.delete({ disableAutoOpen: false });
      }
    });

    it('leaves a kept companion that is still stored as it is now', async () => {
      const character = await setUp();
      const echo = await bringUp(character);
      const now = await marked(echo);

      await undoPlayChange(character.id, { field: 'play', value: playStateOf(await stored(character.id)) }, [echo], library);
      expect(await db.companions.toArray()).toEqual([now]);
    });

    it('lets the sync take a kept companion away again when its state does not hold before the change', async () => {
      const character = await setUp();
      const echo = await bringUp(character);
      const ended = { ...playStateOf(await stored(character.id)), states: [] };
      await updateCharacter(character.id, { field: 'play', value: ended }, library);

      await undoPlayChange(character.id, { field: 'play', value: ended }, [echo], library);
      expect(await db.companions.count()).toBe(0);
    });
  });

  it('leaves companions added by hand alone', async () => {
    const character = await setUp();
    const byHand = await addCompanion(character.id, { ...companionFields(), grant: null });
    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 1 }, library);
    expect(await db.companions.count()).toBe(2);

    await updateCharacter(character.id, { field: 'play', value: { ...playStateOf(await stored(character.id)), states: [] } }, library);

    expect(await db.companions.toArray()).toEqual([byHand]);
  });
});
