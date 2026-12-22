import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import { materialize } from '@/rules/materialize';
import { ref, testItem, testLibrary, testName, veylan } from '@/rules/testLibrary';
import { updateCharacter } from './characters';
import { db } from './db';

const library = testLibrary();

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(5_000);
  await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
  const character = materialize(veylan(), library, []);
  await db.characters.add(character);
  await db.items.add(testItem(library, 'leather-armor', character.id, true));
  return character;
}

describe('updateCharacter with the library', () => {
  it('re-derives an automated character from its build and the items it holds', async () => {
    const character = await setUp();
    expect(character.armorClass).toBe(13);

    await updateCharacter(character.id, { field: 'override', value: { key: 'speed', value: 35 } }, library);

    const stored = await db.characters.get(character.id);
    expect(stored).toMatchObject({ speed: 35, armorClass: 14, overrides: { speed: 35 }, updatedAt: 5_000 });
  });

  it('keeps the stored numbers when no library is given', async () => {
    const character = await setUp();

    await updateCharacter(character.id, { field: 'override', value: { key: 'speed', value: 35 } });

    expect(await db.characters.get(character.id)).toMatchObject({ speed: 30, armorClass: 13, overrides: { speed: 35 } });
  });

  it('refuses a build change while the library lacks content the build names, and lets play through', async () => {
    const character = await setUp();
    const withoutFeats = testLibrary([]);

    await expect(updateCharacter(character.id, { field: 'override', value: { key: 'speed', value: 35 } }, withoutFeats)).rejects.toThrow(
      'Content this build needs is not in the library. Import or switch on its pack or rule to change the build.',
    );
    expect(await db.characters.get(character.id)).toEqual(character);

    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 7 }, withoutFeats);
    expect(await db.characters.get(character.id)).toEqual({ ...character, coins: { ...character.coins, gp: 7 }, updatedAt: 5_000 });
  });

  it('refuses a level-up past level 20 and writes nothing', async () => {
    const character = await setUp();
    const twenty = { ...character, build: character.build === null ? null : { ...character.build, classes: character.build.classes.map((cls) => ({ ...cls, levels: Array.from({ length: 20 }, (_, index) => ({ characterLevel: index + 1, hitPoints: { kind: 'average' as const }, improvement: null })) })) } };
    await db.characters.put(twenty);
    const levelUp = { class: ref('class', 'cleric'), subclass: null, hitPoints: { kind: 'average' as const }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } };

    await expect(updateCharacter(character.id, { field: 'levelUp', value: levelUp, at: 1 }, library)).rejects.toThrow('Invalid character change.');
    expect(await db.characters.get(character.id)).toEqual(twenty);
  });

  it('stamps a level-up with its own time, so a later change shows on the stamp', async () => {
    const character = await setUp();
    const levelUp = { class: ref('class', 'cleric'), subclass: null, hitPoints: { kind: 'average' as const }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } };

    await updateCharacter(character.id, { field: 'levelUp', value: levelUp, at: 4_000 }, library);
    expect(await db.characters.get(character.id)).toMatchObject({ updatedAt: 4_000, lastLevelUp: { at: 4_000, level: 5 } });

    await updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 7 }, library);
    expect(await db.characters.get(character.id)).toMatchObject({ updatedAt: 5_000 });
  });
});
