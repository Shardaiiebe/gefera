import { afterEach, describe, expect, it } from 'vitest';
import { CHARACTER_FILE_FORMAT, CHARACTER_FILE_VERSION, parseCharacterFile, serializeCharacterFile } from '@/domain/characterFile';
import { characterShareData } from '@/domain/characterShare';
import type { Holder, ItemFields } from '@/domain/inventory';
import { HOMEBREW_PACKS_MAX } from '@/domain/pack';
import { EMBER_PACK_ID, emberWand, FILE_IDS, testCharacterFile } from '@/domain/testCharacterFile';
import { homebrewItem, testCreature, testHomebrewPack } from '@/domain/testPacks';
import { createCampaign } from './campaigns';
import { archiveCharacter } from './characters';
import { importCharacter, planCharacterImport, readCharacterForShare } from './characterShare';
import { addCompanion, setCompanionAside } from './companions';
import { db } from './db';
import { createItem } from './items';
import { createNote } from './notes';
import { createHomebrewPack } from './packs';
import { createPlace } from './places';
import { companionFields, createCharacter, validName } from './testHelpers';

afterEach(async () => {
  await db.delete({ disableAutoOpen: false });
});

function fields(name: string, isContainer = false): ItemFields {
  return {
    name: validName(name),
    quantity: 1,
    weightHundredths: 100,
    value: { amount: 1, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    isContainer,
    contentsWeightless: false,
  };
}

async function item(holder: Holder, name: string, isContainer = false) {
  const created = await createItem(holder, fields(name, isContainer));
  if (!created.ok) {
    throw new Error(`Could not create ${name}.`);
  }
  return created.item;
}

async function setUp() {
  const campaign = await createCampaign(validName('Campaign'));
  const hero = await createCharacter(campaign.id, validName('Veylan'));
  const friend = await createCharacter(campaign.id, validName('Brom'));
  const inn = await createPlace(campaign.id, validName('Inn'));
  const backpack = await item({ kind: 'character', id: hero.id }, 'Backpack', true);
  const rope = await item({ kind: 'container', id: backpack.id }, 'Rope');
  const torch = await item({ kind: 'character', id: hero.id }, 'Torch');
  const lamp = await item({ kind: 'place', id: inn.id }, 'Lamp');
  const chest = await item({ kind: 'place', id: inn.id }, 'Chest', true);
  await item({ kind: 'container', id: chest.id }, 'Gold');
  const axe = await item({ kind: 'character', id: friend.id }, 'Axe');
  const about = (kind: 'character' | 'item' | 'place', id: string, text: string) => createNote(campaign.id, { kind, id }, '', text);
  const notes = {
    hero: await about('character', hero.id, 'About Veylan'),
    rope: await about('item', rope.id, 'About the rope'),
    backpack: await about('item', backpack.id, 'About the backpack'),
  };
  await about('character', friend.id, 'About Brom');
  await about('item', axe.id, 'About the axe');
  await about('item', lamp.id, 'About the lamp');
  await about('place', inn.id, 'About the inn');
  await createNote(campaign.id, { kind: 'campaign' }, '', 'About the campaign');
  return { campaign, hero, backpack, rope, torch, notes };
}

describe('readCharacterForShare', () => {
  it('reads the character with its items, container contents included, and the notes about them', async () => {
    const { campaign, hero, backpack, rope, torch, notes } = await setUp();
    const read = await readCharacterForShare(hero.id);
    expect(read.character).toEqual(hero);
    expect(read.campaign.id).toBe(campaign.id);
    expect(read.items.map((held) => held.id).sort()).toEqual([backpack.id, rope.id, torch.id].sort());
    expect(read.notes.map((note) => note.id).sort()).toEqual([notes.hero.id, notes.rope.id, notes.backpack.id].sort());
  });

  it('reads the homebrew of the packs the campaign has on', async () => {
    const { campaign, hero } = await setUp();
    const on = await createHomebrewPack(validName('Ember Brew'));
    const off = await createHomebrewPack(validName('Other Brew'));
    const lantern = homebrewItem('lantern', 1, {}, on.id);
    await db.homebrewEntries.bulkAdd([lantern, homebrewItem('lantern', 1, {}, off.id)]);
    await db.campaigns.update(campaign.id, { packIds: [on.id] });
    const read = await readCharacterForShare(hero.id);
    expect(read.homebrew).toEqual([lantern]);
    expect(read.homebrewPacks.map((pack) => pack.id).sort()).toEqual([on.id, off.id].sort());
  });

  it('gives an archived character a file that reads back, with notes about contained items and homebrew of an off pack', async () => {
    const { campaign, hero, rope, torch, notes } = await setUp();
    const off = await createHomebrewPack(validName('Ember Brew'));
    const lantern = homebrewItem('lantern', 1, {}, off.id);
    await db.homebrewEntries.bulkAdd([lantern, homebrewItem('candle', 1, {}, off.id)]);
    await db.items.update(torch.id, { libraryRef: { packId: off.id, entryId: lantern.id } });
    await archiveCharacter(hero.id);
    const data = characterShareData(await readCharacterForShare(hero.id), true);
    expect(parseCharacterFile(serializeCharacterFile(data, 9))).toEqual({
      ok: true,
      file: { format: CHARACTER_FILE_FORMAT, version: CHARACTER_FILE_VERSION, exportedAt: 9, ...data },
    });
    expect(campaign.packIds).not.toContain(off.id);
    expect(data.character.archived).toBe(true);
    expect(data.items.find((item) => item.id === rope.id)?.holder.kind).toBe('container');
    expect(data.notes.map((note) => note.id)).toContain(notes.rope.id);
    expect(data.homebrew).toEqual([lantern]);
    expect(data.homebrewPacks).toEqual([off]);
  });

  it('reads every companion of the character, dismissed ones too, and the homebrew creature one is from an off pack', async () => {
    const { campaign, hero } = await setUp();
    const off = await createHomebrewPack(validName('Ember Brew'));
    const creature = testCreature(off.id, 'ember-shade');
    const shade = { id: creature.id, packId: off.id, type: 'creature' as const, entry: creature, createdAt: 1, updatedAt: 2 };
    await db.homebrewEntries.bulkAdd([shade, homebrewItem('candle', 1, {}, off.id)]);
    const out = await addCompanion(hero.id, { ...companionFields(), creature, libraryRef: { packId: off.id, entryId: creature.id } });
    const dismissed = await addCompanion(hero.id, companionFields());
    await setCompanionAside(dismissed.id);
    await addCompanion((await createCharacter(campaign.id, validName('Hesk'))).id, companionFields());
    const read = await readCharacterForShare(hero.id);
    expect(read.companions.map((companion) => [companion.id, companion.setAside]).sort()).toEqual(
      [
        [out.id, false],
        [dismissed.id, true],
      ].sort(),
    );
    const data = characterShareData(read, false);
    expect(data.companions).toEqual(read.companions);
    expect(data.homebrew).toEqual([shade]);
    expect(data.homebrewPacks).toEqual([off]);
    expect(parseCharacterFile(serializeCharacterFile(data, 9))).toEqual({
      ok: true,
      file: { format: CHARACTER_FILE_FORMAT, version: CHARACTER_FILE_VERSION, exportedAt: 9, ...data },
    });
  });

  it('refuses a character that does not exist', async () => {
    await expect(readCharacterForShare('missing')).rejects.toThrow('Character missing or its campaign does not exist.');
  });
});

// Per table, each row with its primary key; both lists come in key order.
async function allRows() {
  const tables = await Promise.all(
    db.tables.map(async (table) => {
      const keys: unknown[] = await table.toCollection().primaryKeys();
      const rows: unknown[] = await table.toArray();
      return [table.name, rows.map((row, index) => [keys[index], row] as const)] as const;
    }),
  );
  return new Map(tables);
}

async function imported(campaignId: string) {
  const result = await importCharacter(testCharacterFile(), campaignId);
  if (!result.ok) {
    throw new Error(`The import was refused: ${result.reason}.`);
  }
  return result.character;
}

describe('importCharacter', () => {
  it('adds the character, its items and notes, and its homebrew', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    const character = await imported(campaign.id);
    expect(await db.characters.toArray()).toEqual([character]);
    expect(character).toMatchObject({ campaignId: campaign.id, name: 'Veylan', archived: false });
    const items = await db.items.toArray();
    expect(items).toHaveLength(4);
    expect(items.every((item) => item.campaignId === campaign.id)).toBe(true);
    expect(items.filter((item) => item.holder.kind === 'character' && item.holder.id === character.id)).toHaveLength(3);
    expect((await db.notes.toArray()).map((note) => note.about.kind).sort()).toEqual(['character', 'item']);
    expect(await db.homebrewPacks.toArray()).toEqual(testCharacterFile().homebrewPacks);
    expect(await db.homebrewEntries.toArray()).toEqual(expect.arrayContaining(testCharacterFile().homebrew));
    expect(await db.homebrewEntries.count()).toBe(2);
    expect((await db.campaigns.get(campaign.id))?.packIds).toEqual(campaign.packIds);
  });

  it('adds the companions with new ids, owned by the new character, the cloak in their grant and state, the rest kept', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    const character = await imported(campaign.id);
    const cloak = (await db.items.toArray()).find((item) => item.name === 'Ember Cloak');
    if (cloak === undefined) {
      throw new Error('The cloak comes in.');
    }
    const companions = (await db.companions.toArray()).sort((a, b) => a.createdAt - b.createdAt);
    const file = testCharacterFile();
    expect(companions.map((companion) => [companion.characterId, companion.campaignId, companion.grant, companion.state])).toEqual([
      [character.id, campaign.id, `item:${cloak.id}#shadow`, `item:${cloak.id}#wings`],
      [character.id, campaign.id, null, null],
    ]);
    const ids = companions.map((companion) => companion.id);
    expect(ids).not.toContain(FILE_IDS.shadow);
    expect(ids).not.toContain(FILE_IDS.wolf);
    expect(companions.map(({ hitPoints, setAside, createdAt }) => [hitPoints, setAside, createdAt])).toEqual(
      file.companions.map(({ hitPoints, setAside, createdAt }) => [hitPoints, setAside, createdAt]),
    );
  });

  it('leaves every row already here as it was', async () => {
    const { campaign } = await setUp();
    await createCampaign(validName('Other campaign'));
    await db.homebrewPacks.add(testHomebrewPack(EMBER_PACK_ID, 'Our Brew', 7));
    await db.homebrewEntries.add(homebrewItem('ember-wand', 99, { name: 'Our wand' }, EMBER_PACK_ID));
    const before = await allRows();
    await imported(campaign.id);
    const after = await allRows();
    for (const [table, rows] of before) {
      const keys = new Set(rows.map(([key]) => key));
      const kept = (after.get(table) ?? []).filter(([key]) => keys.has(key));
      expect(kept, table).toEqual(rows);
    }
    expect((await db.homebrewEntries.get(emberWand.id))?.entry.name).toBe('Our wand');
  });

  it('gives two characters with no shared ids when the same file comes in twice', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    await imported(campaign.id);
    await imported(campaign.id);
    expect(await db.characters.count()).toBe(2);
    expect(await db.items.count()).toBe(8);
    expect(await db.notes.count()).toBe(4);
    expect(await db.companions.count()).toBe(4);
    expect(await db.homebrewEntries.count()).toBe(2);
  });

  it('writes nothing when a record cannot be stored', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    const before = await allRows();
    const file = testCharacterFile();
    const badNotes = file.notes.map((note) => ({ ...note, title: ' padded ' }));
    await expect(importCharacter({ ...file, notes: badNotes }, campaign.id)).rejects.toThrow('cannot be stored');
    expect(await allRows()).toEqual(before);
  });

  it('writes nothing when a companion cannot be stored', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    const before = await allRows();
    const file = testCharacterFile();
    const badCompanions = file.companions.map((companion, index) => (index === 1 ? { ...companion, exhaustion: 99 } : companion));
    await expect(importCharacter({ ...file, companions: badCompanions }, campaign.id)).rejects.toThrow('cannot be stored');
    expect(await allRows()).toEqual(before);
  });

  it('writes nothing when a write fails halfway', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    const before = await allRows();
    const file = testCharacterFile();
    const [first] = file.items;
    if (first === undefined) {
      throw new Error('The file has items.');
    }
    await expect(importCharacter({ ...file, items: [...file.items, first] }, campaign.id)).rejects.toThrow();
    expect(await allRows()).toEqual(before);
  });

  it('refuses past the pack limit and writes nothing', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    await db.homebrewPacks.bulkAdd(
      Array.from({ length: HOMEBREW_PACKS_MAX }, (_, index) => testHomebrewPack(`homebrew-${String(index)}`, `Brew ${String(index)}`)),
    );
    const before = await allRows();
    expect(await importCharacter(testCharacterFile(), campaign.id)).toEqual({ ok: false, reason: 'packLimit' });
    expect(await allRows()).toEqual(before);
  });

  it('refuses a campaign that is gone', async () => {
    await expect(importCharacter(testCharacterFile(), 'missing')).rejects.toThrow('Campaign missing does not exist.');
  });
});

describe('planCharacterImport', () => {
  it('reads the device: names taken, packs installed, homebrew here', async () => {
    const campaign = await createCampaign(validName('The Salt Road'));
    await createCharacter(campaign.id, validName('Veylan'));
    await db.homebrewPacks.add(testHomebrewPack('homebrew-mine', 'Ember Brew'));
    const plan = await planCharacterImport(testCharacterFile(), campaign.id);
    expect(plan.facts).toMatchObject({
      campaignName: 'The Salt Road',
      newPacks: [{ name: 'Ember Brew 2', entries: 2 }],
      nameTaken: true,
    });
    expect(await db.characters.count()).toBe(1);
  });
});
