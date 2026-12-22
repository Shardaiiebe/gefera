import { afterEach, describe, expect, it, vi } from 'vitest';
import { gearFromEntry, itemFieldsFromEntry } from '@/domain/libraryCopy';
import { libraryRefOf, type LibraryEntryOf } from '@/domain/pack';
import { testLibrary } from '@/rules/testLibrary';
import { createCampaign } from './campaigns';
import { archiveCharacter } from './characters';
import { db } from './db';
import { createItem, equipItem } from './items';
import { createCharacter, validName } from './testHelpers';

const library = testLibrary();

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

function entry(slug: string): LibraryEntryOf<'item'> {
  const found = library.bySlug('item', slug);
  if (found === undefined) {
    throw new Error(`No test item ${slug}.`);
  }
  return found;
}

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const hero = await createCharacter(campaign.id, validName('Veylan'));
  const holder = { kind: 'character', id: hero.id } as const;
  const rapier = await createItem(holder, itemFieldsFromEntry(entry('rapier')), libraryRefOf(entry('rapier')), gearFromEntry(entry('rapier')));
  const rope = await createItem(holder, itemFieldsFromEntry(entry('rope')), libraryRefOf(entry('rope')), gearFromEntry(entry('rope')));
  if (!rapier.ok || !rope.ok) {
    throw new Error('Items should be created.');
  }
  return { hero, rapier: rapier.item, rope: rope.item };
}

describe('equipItem', () => {
  it('equips and unequips a weapon held by the character and stores the time', async () => {
    const { rapier } = await setUp();
    expect(rapier.gear?.weapon?.class).toBe('martial');
    vi.setSystemTime(2_000);

    expect(await equipItem(rapier.id, true)).toEqual({ ok: true });
    expect(await db.items.get(rapier.id)).toMatchObject({ equipped: true, updatedAt: 2_000 });
    expect(await equipItem(rapier.id, true)).toEqual({ ok: true });
    expect(await equipItem(rapier.id, false)).toEqual({ ok: true });
    expect(await db.items.get(rapier.id)).toMatchObject({ equipped: false });
  });

  it('refuses plain gear, an item in a container and an archived character', async () => {
    const { hero, rapier, rope } = await setUp();
    expect(await equipItem(rope.id, true)).toEqual({ ok: false, reason: 'notEquippable' });
    const box = await createItem({ kind: 'character', id: hero.id }, { ...itemFieldsFromEntry(entry('rope')), name: validName('Box'), isContainer: true });
    if (!box.ok) {
      throw new Error('Box should be created.');
    }
    await db.items.put({ ...rapier, holder: { kind: 'container', id: box.item.id } });
    expect(await equipItem(rapier.id, true)).toEqual({ ok: false, reason: 'notCarried' });
    await db.items.put(rapier);
    await archiveCharacter(hero.id);
    expect(await equipItem(rapier.id, true)).toEqual({ ok: false, reason: 'archived' });
    expect(await db.items.get(rapier.id)).toMatchObject({ equipped: false });
  });

  it('rejects an unknown item', async () => {
    await expect(equipItem('missing', true)).rejects.toThrow('Item missing does not exist.');
  });
});
