import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCharacter, type Character, type CharacterChange } from '@/domain/character';
import type { Holder, Item } from '@/domain/inventory';
import { playStateOf, type Resource, type Spell } from '@/domain/play';
import { createCampaign } from './campaigns';
import {
  archiveCharacter,
  deleteCharacter,
  restoreCharacter,
  updateCharacter,
  watchCharacter,
} from './characters';
import { addCompanion } from './companions';
import { db } from './db';
import { createItem } from './items';
import { createNote } from './notes';
import { createPlace } from './places';
import { companionFields, createCharacter, readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

describe('watchCharacter', () => {
  it('gives the character with its campaign', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));

    expect(await readOnce(watchCharacter(character.id))).toEqual({ character, campaign });
  });

  it.each(['missing', ''])('gives undefined for the unknown id "%s"', async (id) => {
    expect(await readOnce(watchCharacter(id))).toBeUndefined();
  });

  it('emits again after a change and undefined after a delete', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));
    const values: unknown[] = [];
    const subscription = watchCharacter(character.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(values).toHaveLength(1);
    });
    await updateCharacter(character.id, { field: 'speed', value: 25 });
    await vi.waitFor(() => {
      expect(values.at(-1)).toMatchObject({ character: { speed: 25 } });
    });
    await deleteCharacter(character.id);
    await vi.waitFor(() => {
      expect(values).toHaveLength(3);
      expect(values.at(-1)).toBeUndefined();
    });
    subscription.unsubscribe();
  });
});

async function addItem(holder: Holder, name: string, isContainer = false): Promise<Item> {
  const result = await createItem(holder, {
    name: validName(name),
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    isContainer,
    contentsWeightless: false,
  });
  if (!result.ok) {
    throw new Error(`Could not create ${name}`);
  }
  return result.item;
}

describe('deleteCharacter', () => {
  it('deletes the items it holds, their contents and the notes about it and those items', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const removed = await createCharacter(campaign.id, validName('Removed'));
    const kept = await createCharacter(campaign.id, validName('Kept'));
    const inn = await createPlace(campaign.id, validName('Inn'));
    const bag = await addItem({ kind: 'character', id: removed.id }, 'Bag', true);
    const rope = await addItem({ kind: 'container', id: bag.id }, 'Rope');
    const keptItems = [
      await addItem({ kind: 'character', id: kept.id }, 'Shield'),
      await addItem({ kind: 'place', id: inn.id }, 'Barrel'),
    ];
    await createNote(campaign.id, { kind: 'character', id: removed.id }, '', 'Gone');
    await createNote(campaign.id, { kind: 'item', id: rope.id }, '', 'Frayed');
    const keptNotes = [
      await createNote(campaign.id, { kind: 'character', id: kept.id }, '', 'Still here'),
      await createNote(campaign.id, { kind: 'item', id: keptItems[0]?.id ?? '' }, '', 'Dented'),
    ];

    await deleteCharacter(removed.id);

    expect(await db.characters.toArray()).toEqual([kept]);
    expect((await db.items.toArray()).map((item) => item.id).sort()).toEqual(keptItems.map((item) => item.id).sort());
    expect((await db.notes.toArray()).map((note) => note.id).sort()).toEqual(keptNotes.map((note) => note.id).sort());
  });

  it('deletes its companions and keeps those of other characters', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const removed = await createCharacter(campaign.id, validName('Removed'));
    const kept = await createCharacter(campaign.id, validName('Kept'));
    await addCompanion(removed.id, companionFields());
    await addCompanion(removed.id, { ...companionFields(), grant: null });
    const keptCompanion = await addCompanion(kept.id, companionFields());

    await deleteCharacter(removed.id);

    expect(await db.companions.toArray()).toEqual([keptCompanion]);
  });

  it('removes only that character', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const kept = await createCharacter(campaign.id, validName('Kept'));
    const removed = await createCharacter(campaign.id, validName('Removed'));

    await deleteCharacter(removed.id);

    expect(await db.characters.toArray()).toEqual([kept]);
    expect(await db.campaigns.count()).toBe(1);
  });
});

const bless: Spell = {
  id: 's1',
  name: 'Bless',
  level: 1,
  prepared: false,
  alwaysPrepared: false,
  concentration: true,
  ritual: false,
  notes: '',
  libraryRef: null,
  source: null,
  countsFor: null,
};

const ki: Resource = {
  id: 'ki',
  name: 'Ki',
  max: 4,
  used: 0,
  pool: true,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
};

function blank(): Character {
  return newCharacter({ id: 'x', campaignId: 'x', name: validName('Blank'), now: 1 });
}

describe('updateCharacter', () => {
  async function setUp(): Promise<Character> {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));
    vi.setSystemTime(5_000);
    return character;
  }

  const cases: [string, CharacterChange, (character: Character) => Character][] = [
    ['name', { field: 'name', value: validName('Renamed') }, (c) => ({ ...c, name: 'Renamed' })],
    ['race', { field: 'race', value: 'Half-elf' }, (c) => ({ ...c, race: 'Half-elf' })],
    [
      'classes',
      {
        field: 'classes',
        value: [
          { name: 'Cleric', level: 3 },
          { name: 'Rogue', level: 1 },
        ],
      },
      (c) => ({
        ...c,
        classes: [
          { name: 'Cleric', level: 3 },
          { name: 'Rogue', level: 1 },
        ],
      }),
    ],
    [
      'an ability score',
      { field: 'abilityScore', ability: 'wis', value: 16 },
      (c) => ({ ...c, abilityScores: { ...c.abilityScores, wis: 16 } }),
    ],
    [
      'a save proficiency',
      { field: 'saveProficiency', ability: 'cha', value: true },
      (c) => ({ ...c, saveProficiencies: { ...c.saveProficiencies, cha: true } }),
    ],
    [
      'a skill',
      { field: 'skill', skill: 'sleight-of-hand', value: 'expertise' },
      (c) => ({ ...c, skills: { ...c.skills, 'sleight-of-hand': 'expertise' } }),
    ],
    [
      'hit points',
      { field: 'hitPoints', part: 'temporary', value: 5 },
      (c) => ({ ...c, hitPoints: { ...c.hitPoints, temporary: 5 } }),
    ],
    ['armor class', { field: 'armorClass', value: 16 }, (c) => ({ ...c, armorClass: 16 })],
    ['speed', { field: 'speed', value: 25 }, (c) => ({ ...c, speed: 25 })],
    [
      'tools',
      { field: 'tools', value: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }] },
      (c) => ({
        ...c,
        proficiencies: { ...c.proficiencies, tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }] },
      }),
    ],
    [
      'a proficiency list',
      { field: 'proficiencyList', list: 'languages', value: ['Common', 'Elvish'] },
      (c) => ({ ...c, proficiencies: { ...c.proficiencies, languages: ['Common', 'Elvish'] } }),
    ],
    ['the attunement limit', { field: 'attunementLimit', value: 5 }, (c) => ({ ...c, attunementLimit: 5 })],
    ['coins', { field: 'coins', coin: 'pp', value: 7 }, (c) => ({ ...c, coins: { ...c.coins, pp: 7 } })],
    ['spells', { field: 'spells', value: [bless] }, (c) => ({ ...c, spells: [bless] })],
    [
      'a slot maximum',
      { field: 'spellSlotMax', level: 9, value: 1 },
      (c) => ({ ...c, spellSlots: [...c.spellSlots.slice(0, 8), { max: 1, used: 0 }] }),
    ],
    [
      'pact slots',
      { field: 'pactSlots', count: 2, level: 5 },
      (c) => ({ ...c, pactSlots: { count: 2, level: 5, used: 0 } }),
    ],
    ['resources', { field: 'resources', value: [ki] }, (c) => ({ ...c, resources: [ki] })],
    [
      'a hit dice maximum',
      { field: 'hitDiceMax', die: 'd10', value: 3 },
      (c) => ({ ...c, hitDice: { ...c.hitDice, d10: { max: 3, used: 0 } } }),
    ],
    [
      'play values',
      { field: 'play', value: { ...playStateOf(blank()), conditions: ['prone'], exhaustion: 2 } },
      (c) => ({ ...c, conditions: ['prone'], exhaustion: 2 }),
    ],
  ];

  it.each(cases)('writes only %s and the updated time', async (_label, change, expected) => {
    const character = await setUp();

    await updateCharacter(character.id, change);

    expect(await db.characters.get(character.id)).toEqual({ ...expected(character), updatedAt: 5_000 });
  });

  it('keeps the classes it was given apart from the stored ones', async () => {
    const character = await setUp();
    const classes = [{ name: 'Cleric', level: 4 }];

    await updateCharacter(character.id, { field: 'classes', value: classes });
    classes[0] = { name: 'Changed', level: 1 };

    expect((await db.characters.get(character.id))?.classes).toEqual([{ name: 'Cleric', level: 4 }]);
  });

  it('accepts a change that matches what is stored', async () => {
    const character = await setUp();
    await updateCharacter(character.id, { field: 'speed', value: 25 });

    await expect(updateCharacter(character.id, { field: 'speed', value: 25 })).resolves.toBeUndefined();
  });

  it.each<[string, CharacterChange]>([
    ['an attunement limit over the maximum', { field: 'attunementLimit', value: 21 }],
    ['a negative attunement limit', { field: 'attunementLimit', value: -1 }],
    ['a coin amount over the maximum', { field: 'coins', coin: 'gp', value: 1_000_000 }],
    ['a coin amount that is not whole', { field: 'coins', coin: 'gp', value: 1.5 }],
    ['an ability score of 31', { field: 'abilityScore', ability: 'str', value: 31 }],
    ['a total level of 21', { field: 'classes', value: [{ name: 'Cleric', level: 21 }] }],
    ['a slot maximum of 10', { field: 'spellSlotMax', level: 1, value: 10 }],
    ['pact slots of level 6', { field: 'pactSlots', count: 1, level: 6 }],
    ['21 hit dice in all', { field: 'hitDiceMax', die: 'd12', value: 21 }],
    ['a resource without a name', { field: 'resources', value: [{ ...ki, name: '' }] }],
    ['two spells with one id', { field: 'spells', value: [bless, bless] }],
    ['exhaustion 7', { field: 'play', value: { ...playStateOf(blank()), exhaustion: 7 } }],
    ['an empty concentration', { field: 'play', value: { ...playStateOf(blank()), concentration: ' ' } }],
  ])('rejects %s and writes nothing', async (_label, change) => {
    const character = await setUp();

    await expect(updateCharacter(character.id, change)).rejects.toThrow('Invalid character change.');
    expect(await db.characters.get(character.id)).toEqual(character);
  });

  it('builds each change on the stored value, so quick changes all count', async () => {
    const character = await setUp();
    await updateCharacter(character.id, { field: 'resources', value: [ki] });

    await Promise.all([
      updateCharacter(character.id, { field: 'coins', coin: 'gp', value: 5 }),
      updateCharacter(character.id, { field: 'play', value: { ...playStateOf(blank()), resourcesUsed: { ki: 3 } } }),
      updateCharacter(character.id, { field: 'spellSlotMax', level: 2, value: 3 }),
    ]);

    const stored = await db.characters.get(character.id);
    expect(stored?.coins.gp).toBe(5);
    expect(stored?.resources[0]?.used).toBe(3);
    expect(stored?.spellSlots[1]).toEqual({ max: 3, used: 0 });
  });

  it('stores a played character in full and reads it back', async () => {
    const character = await setUp();
    await updateCharacter(character.id, { field: 'spells', value: [bless] });
    await updateCharacter(character.id, { field: 'spellSlotMax', level: 1, value: 3 });
    await updateCharacter(character.id, { field: 'pactSlots', count: 2, level: 3 });
    await updateCharacter(character.id, { field: 'resources', value: [ki] });
    await updateCharacter(character.id, { field: 'hitDiceMax', die: 'd8', value: 4 });
    await updateCharacter(character.id, { field: 'hitPoints', part: 'max', value: 20 });
    await updateCharacter(character.id, { field: 'spellPrepared', spellId: 's1', value: true });
    const state = {
      ...playStateOf(blank()),
      hitPoints: { current: 0, temporary: 0 },
      slotsUsed: [2, 0, 0, 0, 0, 0, 0, 0, 0],
      pactSlotsUsed: 1,
      resourcesUsed: { ki: 2 },
      hitDiceUsed: { d6: 0, d8: 3, d10: 0, d12: 0 },
      deathSaves: { successes: 1, failures: 2 },
      conditions: ['unconscious' as const],
      exhaustion: 1,
      concentration: 'Bless',
    };
    await updateCharacter(character.id, { field: 'play', value: state });

    expect(await readOnce(watchCharacter(character.id))).toMatchObject({
      character: {
        hitPoints: { current: 0, max: 20, temporary: 0 },
        spells: [{ ...bless, prepared: true }],
        spellSlots: [{ max: 3, used: 2 }, ...character.spellSlots.slice(1)],
        pactSlots: { count: 2, level: 3, used: 1 },
        resources: [{ ...ki, used: 2 }],
        hitDice: { ...character.hitDice, d8: { max: 4, used: 3 } },
        deathSaves: { successes: 1, failures: 2 },
        conditions: ['unconscious'],
        exhaustion: 1,
        concentration: null,
        updatedAt: 5_000,
      },
    });
  });

  it('clears death saves instead of storing them with hit points left', async () => {
    const character = await setUp();

    await updateCharacter(character.id, {
      field: 'play',
      value: { ...playStateOf(character), deathSaves: { successes: 2, failures: 0 } },
    });

    expect((await db.characters.get(character.id))?.deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it('rejects an unknown id', async () => {
    await expect(updateCharacter('missing', { field: 'speed', value: 25 })).rejects.toThrow(
      'Character missing does not exist.',
    );
    expect(await db.characters.count()).toBe(0);
  });
});

describe('archiveCharacter and restoreCharacter', () => {
  it('keep the items of the character', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));
    const rope = await addItem({ kind: 'character', id: character.id }, 'Rope');

    await archiveCharacter(character.id);

    expect(await db.items.toArray()).toEqual([rope]);
  });

  it('keep the companions of the character as they are', async () => {
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));
    const companion = await addCompanion(character.id, companionFields());

    await archiveCharacter(character.id);
    expect(await db.companions.toArray()).toEqual([companion]);
    await restoreCharacter(character.id);
    expect(await db.companions.toArray()).toEqual([companion]);
  });

  it('set the flag and the updated time and keep everything else', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('Campaign'));
    const character = await createCharacter(campaign.id, validName('Veylan'));

    vi.setSystemTime(5_000);
    await archiveCharacter(character.id);
    expect(await db.characters.get(character.id)).toEqual({ ...character, archived: true, updatedAt: 5_000 });

    vi.setSystemTime(6_000);
    await restoreCharacter(character.id);
    expect(await db.characters.get(character.id)).toEqual({ ...character, archived: false, updatedAt: 6_000 });
  });

  it.each([
    ['archive', archiveCharacter],
    ['restore', restoreCharacter],
  ])('%s rejects an unknown id', async (_label, action) => {
    await expect(action('missing')).rejects.toThrow('Character missing does not exist.');
    expect(await db.characters.count()).toBe(0);
  });
});
