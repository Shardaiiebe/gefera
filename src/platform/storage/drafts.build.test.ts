import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import { emptyDraftBuild, newDraft, type Draft } from '@/domain/draft';
import { formatUuidV4 } from '@/domain/id';
import { NAME_MAX_LENGTH } from '@/domain/name';
import { ref, testItem, testLibrary, testName, VEYLAN_SCORES } from '@/rules/testLibrary';
import { db } from './db';
import { finishCharacter } from './drafts';

const library = testLibrary();

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await db.delete({ disableAutoOpen: false });
});

async function setUp(): Promise<Draft> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(9_000);
  await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
  const draft: Draft = {
    ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }),
    name: 'Brom',
    abilityScores: { ...VEYLAN_SCORES },
    build: {
      ...emptyDraftBuild(),
      race: { race: ref('race', 'elf'), subrace: null, label: null },
      background: ref('background', 'dockhand'),
      classes: [{ class: ref('class', 'brawler'), subclass: null, levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: [] }],
      equipmentChoices: { 'equipment-1': 1 },
    },
  };
  await db.drafts.add(draft);
  return draft;
}

describe('finishCharacter with a build', () => {
  it('writes the character and its starting items together and removes the draft', async () => {
    const draft = await setUp();

    const result = await finishCharacter(draft.id, library);

    expect(result.ok).toBe(true);
    expect(await db.drafts.count()).toBe(0);
    expect(await db.characters.get(draft.id)).toMatchObject({ name: 'Brom', race: 'Elf', classes: [{ name: 'Brawler', level: 1 }], coins: { gp: 10 } });
    expect((await db.items.where('campaignId').equals('k1').toArray()).map((item) => item.name).sort()).toEqual(
      ['Pouch', 'Crossbow bolts', 'Crossbow, light', 'Rope', 'Dagger', 'Tarred gloves'].sort(),
    );
  });

  it('needs the library for an automated draft and keeps the draft when it is missing', async () => {
    const draft = await setUp();

    await expect(finishCharacter(draft.id)).rejects.toThrow('needs the library');

    expect(await db.drafts.get(draft.id)).toEqual(draft);
    expect(await db.characters.count()).toBe(0);
    expect(await db.items.count()).toBe(0);
  });

  it('writes nothing and keeps the draft when a starting item cannot be added', async () => {
    const draft = await setUp();
    let counter = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      counter += 1;
      if (array instanceof Uint8Array) {
        array.fill(counter);
      }
      return array;
    });
    const taken = testItem(library, 'dagger', 'someone-else', false, { id: formatUuidV4(new Uint8Array(16).fill(1)) });
    await db.items.add(taken);

    await expect(finishCharacter(draft.id, library)).rejects.toMatchObject({ name: 'BulkError' });

    expect(await db.drafts.get(draft.id)).toEqual(draft);
    expect(await db.characters.count()).toBe(0);
    expect(await db.items.toArray()).toEqual([taken]);
  });

  it('refuses a character that does not pass the storage checks and keeps the draft', async () => {
    const draft = await setUp();
    const named = { ...draft, name: 'B'.repeat(NAME_MAX_LENGTH + 1) };
    await db.drafts.put(named);

    await expect(finishCharacter(draft.id, library)).rejects.toThrow('Invalid character.');

    expect(await db.drafts.get(draft.id)).toEqual(named);
    expect(await db.characters.count()).toBe(0);
    expect(await db.items.count()).toBe(0);
  });
});
