import { newCharacter } from './character';
import { CHARACTER_FILE_FORMAT, CHARACTER_FILE_VERSION, type CharacterFile } from './characterFile';
import { newCompanion, type Companion } from './companion';
import { newItem, type Holder, type Item } from './inventory';
import { parseName } from './name';
import { newNote } from './note';
import { homebrewEntryId, SRD_PACK_ID, type HomebrewEntry } from './pack';
import { homebrewItem, testCreature, testHomebrewPack } from './testPacks';

const uuid = (n: number) => `c0a80000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const FILE_IDS = {
  campaign: uuid(1),
  hero: uuid(2),
  wand: uuid(3),
  cloak: uuid(4),
  backpack: uuid(5),
  rope: uuid(6),
  heroNote: uuid(7),
  wandNote: uuid(8),
  spell: uuid(9),
  spellSet: uuid(10),
  shadow: uuid(12),
  wolf: uuid(13),
} as const;

export const EMBER_PACK_ID = `homebrew-${uuid(11)}`;

function name(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

function item(id: string, holder: Holder, itemName: string, patch: Partial<Item> = {}): Item {
  return {
    ...newItem({
      id,
      campaignId: FILE_IDS.campaign,
      holder,
      fields: {
        name: name(itemName),
        quantity: 1,
        weightHundredths: 100,
        value: { amount: 1, coin: 'gp' },
        notes: '',
        needsAttunement: false,
        isContainer: false,
        contentsWeightless: false,
      },
      libraryRef: null,
      now: 2,
    }),
    ...patch,
  };
}

export const emberWand: HomebrewEntry = homebrewItem(
  'ember-wand',
  1,
  { charges: { max: 7, recovery: { on: 'dawn', amount: { kind: 'entered' } } } },
  EMBER_PACK_ID,
);
export const emberCloak: HomebrewEntry = homebrewItem('ember-cloak', 1, {}, EMBER_PACK_ID);

function companion(id: string, fields: Pick<Companion, 'grant' | 'role' | 'state'>, slug: string, patch: Partial<Companion>): Companion {
  const creature = testCreature(SRD_PACK_ID, slug);
  return {
    ...newCompanion({
      id,
      owner: { id: FILE_IDS.hero, campaignId: FILE_IDS.campaign },
      fields: { ...fields, nickname: null, creature, libraryRef: { packId: SRD_PACK_ID, entryId: creature.id }, castLevel: null, creatureType: null, maxHitPoints: 11 },
      now: 5,
    }),
    ...patch,
  };
}

// The cloak's shadow, out while the cloak's wings hold, and a wolf added by hand and dismissed.
export function testCompanions(): Companion[] {
  const { cloak } = FILE_IDS;
  return [
    companion(FILE_IDS.shadow, { grant: `item:${cloak}#shadow`, role: 'summon', state: `item:${cloak}#wings` }, 'shadow', {
      hitPoints: { current: 4, max: 11, temporary: 2 },
    }),
    companion(FILE_IDS.wolf, { grant: null, role: 'companion', state: null }, 'wolf', { setAside: true, createdAt: 6, updatedAt: 7 }),
  ];
}

// A magic item with charges, a state from an item with its pick, an overridden item resource, a spell from the item
// in a spell set, notes about the character and the item, and the companions above.
export function testCharacterFile(patch: Partial<CharacterFile> = {}): CharacterFile {
  const { hero, wand, cloak, backpack, rope, spell, spellSet } = FILE_IDS;
  const onHero = { kind: 'character', id: hero } as const;
  const wingsKey = `item:${cloak}#wings`;
  const base = newCharacter({ id: hero, campaignId: FILE_IDS.campaign, name: name('Veylan'), now: 1 });
  return {
    format: CHARACTER_FILE_FORMAT,
    version: CHARACTER_FILE_VERSION,
    exportedAt: 9,
    character: {
      ...base,
      archived: true,
      resources: [
        {
          id: `item:${wand}`,
          name: 'Ember Wand',
          max: 7,
          used: 2,
          pool: false,
          recovery: { on: 'manual' },
          source: `item:${wand}`,
        },
      ],
      states: [wingsKey],
      statePicks: { [wingsKey]: 'fly' },
      concentration: 'Ember Ward',
      spells: [
        {
          id: spell,
          name: 'Ember Ward',
          level: 1,
          prepared: true,
          alwaysPrepared: false,
          concentration: true,
          ritual: false,
          notes: '',
          libraryRef: { packId: EMBER_PACK_ID, entryId: homebrewEntryId(EMBER_PACK_ID, 'spell', 'ember-ward') },
          source: `item:${wand}#spell:ember-ward`,
          countsFor: null,
        },
      ],
      spellSets: [{ id: spellSet, name: 'Daily', spellIds: [spell] }],
      overrides: { ...base.overrides, resources: { [`item:${wand}`]: 9 } },
    },
    items: [
      item(wand, onHero, 'Ember Wand', {
        needsAttunement: true,
        attuned: true,
        chargesUsed: 2,
        usesKept: { 'spell:ember-ward': 1 },
        libraryRef: { packId: EMBER_PACK_ID, entryId: emberWand.id },
      }),
      item(cloak, onHero, 'Ember Cloak', { libraryRef: { packId: EMBER_PACK_ID, entryId: emberCloak.id } }),
      item(backpack, onHero, 'Backpack', { isContainer: true }),
      item(rope, { kind: 'container', id: backpack }, 'Rope'),
    ],
    notes: [
      newNote({ id: FILE_IDS.heroNote, campaignId: FILE_IDS.campaign, about: onHero, title: '', text: 'Owes the ferryman.', now: 3 }),
      newNote({
        id: FILE_IDS.wandNote,
        campaignId: FILE_IDS.campaign,
        about: { kind: 'item', id: wand },
        title: '',
        text: 'Found in the ruins.',
        now: 4,
      }),
    ],
    companions: testCompanions(),
    homebrewPacks: [testHomebrewPack(EMBER_PACK_ID, 'Ember Brew')],
    homebrew: [emberWand, emberCloak],
    packs: [{ id: SRD_PACK_ID, name: 'SRD 5.1', version: 3 }],
    rules: [],
    ...patch,
  };
}
