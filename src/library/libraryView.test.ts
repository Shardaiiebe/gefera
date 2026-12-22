import { describe, expect, it } from 'vitest';
import {
  ENTRY_TYPES,
  libraryEntriesOf,
  PHB_PACK_ID,
  packHeaderOf,
  type EntryType,
  type InstalledPack,
  type LibraryEntry,
  type LibraryEntryOf,
  type PackFile,
} from '@/domain/pack';
import type { Recovery } from '@/domain/play';
import { homebrewItem, testCreature, testHomebrewPack, testPack } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import {
  coreProblem,
  entryFacts,
  entryRuleName,
  entrySummary,
  entryTitle,
  filterTypes,
  GEAR_TYPES,
  isWeaponEntry,
  matchingName,
  namedPacks,
  nameLookup,
  narrowedEntries,
  ofPack,
  packChoices,
  packName,
  pickerNarrows,
  pinnedFirst,
  proficiencySummary,
  rulesOnIn,
  shownInCampaign,
  shownPack,
  sortedOfTypes,
  sourceText,
  upperFirst,
  withoutNames,
  type PickerNarrow,
} from './libraryView';

const t = i18n.t;

const pack = testPack('test-book');
const entries = libraryEntriesOf(pack);
const nameOf = nameLookup(entries);

function entryOf<T extends LibraryEntry['type']>(type: T, from: readonly LibraryEntry[] = entries): LibraryEntryOf<T> {
  const found = from.find((entry): entry is LibraryEntryOf<T> => entry.type === type);
  if (found === undefined) {
    throw new Error(`No ${type} entry`);
  }
  return found;
}

function withEntries(patch: Partial<PackFile['entries']>): LibraryEntry[] {
  return libraryEntriesOf({ ...testPack('test-book'), entries: { ...testPack('test-book').entries, ...patch } });
}

const names = (list: readonly LibraryEntry[]) => list.map((entry) => entry.entry.name);

describe('filterTypes', () => {
  it('gives every allowed type for All, races with subraces, and one type otherwise', () => {
    expect(filterTypes('all', ENTRY_TYPES)).toEqual(ENTRY_TYPES);
    expect(filterTypes('all', GEAR_TYPES)).toEqual(GEAR_TYPES);
    expect(filterTypes('race', ENTRY_TYPES)).toEqual(['race', 'subrace']);
    expect(filterTypes('magic-item', GEAR_TYPES)).toEqual(['magic-item']);
    expect(filterTypes('reference', ENTRY_TYPES)).toEqual(['reference']);
  });
});

describe('sortedOfTypes and matchingName', () => {
  const searchEntries = (list: readonly LibraryEntry[], query: string, types: readonly EntryType[]) =>
    matchingName(sortedOfTypes(list, types), query);

  it('finds names containing the query in any case, sorted by name', () => {
    expect(names(searchEntries(entries, '  ELF ', ENTRY_TYPES))).toEqual(['Elf', 'High Elf']);
    expect(names(searchEntries(entries, 'fire', ENTRY_TYPES))).toEqual(['Fireball', 'Wand of Fireballs']);
  });

  it('keeps only the given types', () => {
    expect(names(searchEntries(entries, '', GEAR_TYPES))).toEqual(["Thieves' Tools", 'Arrows', 'Wand of Fireballs'].sort());
    expect(names(searchEntries(entries, 'fire', ['spell']))).toEqual(['Fireball']);
  });

  it('gives everything for an empty query and orders equal names by id', () => {
    const both = [...libraryEntriesOf(testPack('b-pack')), ...libraryEntriesOf(testPack('a-pack'))];

    const found = searchEntries(both, '', ['spell']);

    expect(found.map((entry) => entry.id)).toEqual(['a-pack:spell:fireball', 'b-pack:spell:fireball']);
    expect(searchEntries(entries, '', ENTRY_TYPES)).toHaveLength(entries.length);
  });

  it('finds nothing when no name matches', () => {
    expect(searchEntries(entries, 'wish', ENTRY_TYPES)).toEqual([]);
  });

  it('also finds a subclass by its printed full name', () => {
    expect(names(searchEntries(entries, 'the champ', ENTRY_TYPES))).toEqual(['Champion']);
    expect(names(searchEntries(entries, 'champion', ENTRY_TYPES))).toEqual(['Champion']);
  });
});

describe('coreProblem', () => {
  it('reports a failed core pack load as the core rules not loading', () => {
    const error = new Error('Failed to fetch');

    expect(coreProblem({ coreFailure: { error } })).toEqual({ error, messageKey: 'errors.coreNotLoaded' });
  });

  it('gives no problem when the core rules loaded', () => {
    expect(coreProblem({ coreFailure: null })).toBeNull();
  });
});

describe('shownInCampaign', () => {
  const tied = (id: string, rule: string | null): LibraryEntry => {
    const spell = entryOf('spell');
    return { ...spell, id, entry: { ...spell.entry, id, rule } };
  };
  const library = [
    tied('test-book:spell:plain', null),
    tied('test-book:spell:own', 'test-book:rule:flanking'),
    tied('test-book:spell:feats', 'srd-5.1:rule:feats'),
    tied('test-book:spell:second', 'test-book-two:rule:multiclassing'),
    tied('test-book:spell:other', 'test-book-three:rule:other'),
  ];
  const shownIds = (campaign: { packIds: string[]; optionalRules: string[] }) =>
    shownInCampaign(library, campaign).map((entry) => entry.id);

  it('hides every entry tied to a rule that is off', () => {
    expect(shownIds({ packIds: ['test-book', 'test-book-three'], optionalRules: [] })).toEqual(['test-book:spell:plain']);
  });

  it('shows an entry while its rule is on, a core rule with no pack switched on and a pack rule with its pack on', () => {
    const optionalRules = ['srd-5.1:rule:feats', 'test-book-two:rule:multiclassing'];
    expect(shownIds({ packIds: [], optionalRules })).toEqual(['test-book:spell:plain', 'test-book:spell:feats']);
    expect(shownIds({ packIds: ['test-book-two'], optionalRules })).toEqual(['test-book:spell:plain', 'test-book:spell:feats', 'test-book:spell:second']);
  });

  it('shows an entry tied to a pack rule only while that pack is on too', () => {
    const rules = ['test-book:rule:flanking', 'test-book-three:rule:other'];

    expect(shownIds({ packIds: ['test-book'], optionalRules: rules })).toEqual(['test-book:spell:plain', 'test-book:spell:own']);
    expect(shownIds({ packIds: ['test-book', 'test-book-three'], optionalRules: rules })).toEqual([
      'test-book:spell:plain',
      'test-book:spell:own',
      'test-book:spell:other',
    ]);
  });

  it('shows a feat while its rule is off, for a choice that grants one', () => {
    const feat = entryOf('feat');
    const tiedFeat = { ...feat, entry: { ...feat.entry, rule: 'srd-5.1:rule:feats' } };

    expect(shownInCampaign([...library, tiedFeat], { packIds: [], optionalRules: [] }).map((entry) => entry.id)).toEqual([
      'test-book:spell:plain',
      feat.id,
    ]);
  });
});

describe('rulesOnIn', () => {
  it('keeps the core rules and the rules of packs that are on, and drops those of packs switched off', () => {
    const optionalRules = ['srd-5.1:rule:feats', 'test-book:rule:own-origin', 'test-book-three:rule:other'];

    expect(rulesOnIn({ packIds: ['test-book-three'], optionalRules })).toEqual(['srd-5.1:rule:feats', 'test-book-three:rule:other']);
    expect(rulesOnIn({ packIds: ['test-book', 'test-book-three'], optionalRules })).toEqual(optionalRules);
  });
});

describe('entryTitle', () => {
  it('gives a subclass its printed full name and every other entry its name', () => {
    expect(entryTitle(entryOf('subclass'))).toBe('The Champion');
    expect(entryTitle(entryOf('class'))).toBe('Fighter');
  });
});

describe('entryRuleName', () => {
  const headers = [packHeaderOf(testPack('test-book'))];

  it('names the rule an entry belongs to from the pack that declares it', () => {
    const spell = entryOf('spell');
    expect(entryRuleName({ ...spell, entry: { ...spell.entry, rule: 'test-book:rule:flanking' } }, headers)).toBe(
      'Flanking',
    );
  });

  it('falls back to the rule slug when no loaded pack declares it, and gives null without a rule', () => {
    const spell = entryOf('spell');
    expect(entryRuleName({ ...spell, entry: { ...spell.entry, rule: 'srd-5.1:rule:feats' } }, headers)).toBe('Feats');
    expect(entryRuleName(spell, headers)).toBeNull();
  });
});

describe('upperFirst', () => {
  it('capitalises the first letter only', () => {
    expect(upperFirst('rare wand')).toBe('Rare wand');
    expect(upperFirst('')).toBe('');
  });
});

describe('packName', () => {
  const installed: InstalledPack[] = [{ ...testPack('test-book'), name: 'Test Book', entryCount: 13, importedAt: 1 }];
  const headers = [packHeaderOf({ ...testPack('srd-5.1'), name: 'SRD 5.1' }), ...installed];

  it('names the bundled and installed packs by their header, and falls back to the id', () => {
    expect(packName('srd-5.1', headers, t)).toBe('SRD 5.1');
    expect(packName('test-book', headers, t)).toBe('Test Book');
    expect(packName('gone', headers, t)).toBe('gone');
  });

  it('names a homebrew pack by its own name, and one that is gone as Homebrew', () => {
    const packs = namedPacks({ packs: headers, homebrewPacks: [testHomebrewPack('homebrew-mine', 'My Brew')] });
    expect(packName('homebrew-mine', packs, t)).toBe('My Brew');
    expect(packName('homebrew', packs, t)).toBe('Homebrew');
    expect(packName('homebrew-gone', packs, t)).toBe('Homebrew');
  });
});

describe('the pack filter', () => {
  const library = {
    packs: [
      { ...packHeaderOf(testPack('zed')), name: 'Zed' },
      { ...packHeaderOf(testPack('alpha')), name: 'Alpha' },
      packHeaderOf({ ...testPack(PHB_PACK_ID), name: 'Main book' }),
      packHeaderOf({ ...testPack('srd-5.1'), name: 'SRD 5.1' }),
    ],
    homebrewPacks: [testHomebrewPack('homebrew-b', 'Brew'), testHomebrewPack('homebrew-a', 'Ale')],
  };

  it('offers the core pack, imported packs by name, the PHB among them, then homebrew packs by name', () => {
    expect(packChoices(library, t)).toEqual([
      { id: 'srd-5.1', name: 'SRD 5.1' },
      { id: 'alpha', name: 'Alpha' },
      { id: PHB_PACK_ID, name: 'Main book' },
      { id: 'zed', name: 'Zed' },
      { id: 'homebrew-a', name: 'Ale · Homebrew' },
      { id: 'homebrew-b', name: 'Brew · Homebrew' },
    ]);
  });

  it('falls back to all packs when the chosen pack is gone', () => {
    const choices = packChoices(library, t);
    expect(shownPack('zed', choices)).toBe('zed');
    expect(shownPack('removed', choices)).toBeNull();
    expect(shownPack(null, choices)).toBeNull();
  });

  it('keeps only the entries of the chosen pack, or all of them', () => {
    const entries = [...libraryEntriesOf(testPack('zed')), homebrewItem('lantern', 1, {}, 'homebrew-a')];
    expect(ofPack(entries, null)).toBe(entries);
    expect(ofPack(entries, 'homebrew-a')).toEqual([homebrewItem('lantern', 1, {}, 'homebrew-a')]);
    expect(ofPack(entries, 'zed')).toHaveLength(14);
    expect(ofPack(entries, 'alpha')).toEqual([]);
  });
});

describe('nameLookup', () => {
  it('prefers the entry in the same pack, then any pack, then the slug written as words', () => {
    const lookup = nameLookup([
      ...withEntries({ classes: [{ ...entryOf('class').entry, name: 'Fighter (Test Book)' }] }),
      ...libraryEntriesOf(testPack('srd-5.1')),
    ]);

    expect(lookup('test-book', 'class', 'fighter')).toBe('Fighter (Test Book)');
    expect(lookup('srd-5.1', 'class', 'fighter')).toBe('Fighter');
    expect(lookup('other', 'race', 'elf')).toBe('Elf');
    expect(lookup('test-book', 'class', 'wizard')).toBe('Wizard');
    expect(lookup('test-book', 'subrace', 'mistvale-elf')).toBe('Mistvale elf');
  });

  it('finds a name only when an entry has it', () => {
    expect(nameOf.found('test-book', 'tool', 'thieves-tools')).toBe("Thieves' Tools");
    expect(nameOf.found('other', 'tool', 'thieves-tools')).toBe("Thieves' Tools");
    expect(nameOf.found('test-book', 'tool', 'smiths-tools')).toBeNull();
  });
});

describe('entrySummary', () => {
  const summary = (entry: LibraryEntry) => entrySummary(entry, t, nameOf);

  it('words a spell by level and school', () => {
    expect(summary(entryOf('spell'))).toBe('Level 3 evocation');
    const cantrip = withEntries({ spells: [{ ...entryOf('spell').entry, level: 0, school: 'conjuration' }] });
    expect(summary(entryOf('spell', cantrip))).toBe('Conjuration cantrip');
  });

  it('words an item by category, bundle, value and weight, leaving out what is missing', () => {
    expect(summary(entryOf('item'))).toBe('Ammunition, bundle of 20, 1 gp, 1 lb');
    const longsword = withEntries({
      items: [
        {
          ...entryOf('item').entry,
          category: 'weapon',
          bundle: 1,
          value: { amount: 15, coin: 'gp' },
          weightHundredths: 300,
        },
      ],
    });
    expect(summary(entryOf('item', longsword))).toBe('Weapon, 15 gp, 3 lb');
    const bare = withEntries({ items: [{ ...entryOf('item').entry, bundle: 1, value: null, weightHundredths: null }] });
    expect(summary(entryOf('item', bare))).toBe('Ammunition');
  });

  it('words a magic item by rarity and kind', () => {
    expect(summary(entryOf('magic-item'))).toBe('Rare wand');
    expect(summary(entryOf('magic-item', [homebrewItem('lantern', 1)]))).toBe('Uncommon wondrous item');
    expect(summary(entryOf('magic-item', [homebrewItem('lantern', 1, { rarity: 'very-rare', kind: 'armor' })]))).toBe(
      'Very rare armour',
    );
    expect(summary(entryOf('magic-item', [homebrewItem('lantern', 1, { rarity: 'varies', kind: 'potion' })]))).toBe(
      'Potion, rarity varies',
    );
  });

  it('words a tool by category, value and weight', () => {
    expect(summary(entryOf('tool'))).toBe('Tool, 25 gp, 1 lb');
  });

  it('words the other kinds, naming the class, race or owner they belong to', () => {
    expect(summary(entryOf('class'))).toBe('Class, hit die d10');
    expect(summary(entryOf('subclass'))).toBe('Fighter subclass');
    expect(summary(entryOf('race'))).toBe('Race');
    expect(summary(entryOf('subrace'))).toBe('Elf subrace');
    expect(summary(entryOf('background'))).toBe('Background');
    expect(summary(entryOf('feat'))).toBe('Feat');
    expect(summary(entryOf('feature'))).toBe('Fighter feature, level 1');
    const anyLevel = withEntries({ features: [{ ...entryOf('feature').entry, level: null }] });
    expect(summary(entryOf('feature', anyLevel))).toBe('Fighter feature');
    expect(summary(entryOf('language'))).toBe('Standard language');
  });

  it('words a creature by size, type and challenge', () => {
    expect(summary(entryOf('creature'))).toBe('Medium beast, challenge 1/4');
    const swarm = withEntries({ creatures: [{ ...entryOf('creature').entry, swarm: 'tiny', challenge: '1/2' }] });
    expect(summary(entryOf('creature', swarm))).toBe('Medium swarm of tiny beasts, challenge 1/2');
    const defender = withEntries({ creatures: [{ ...entryOf('creature').entry, creatureType: 'construct', challenge: null }] });
    expect(summary(entryOf('creature', defender))).toBe('Medium construct');
  });

  it('words a reference by what it is about when that is in the library', () => {
    const reference = entryOf('reference');
    expect(summary(reference)).toBe("About Thieves' Tools");
    const about = (value: LibraryEntryOf<'reference'>['entry']['about']) =>
      summary({ ...reference, entry: { ...reference.entry, about: value } });
    expect(about(null)).toBe('Reference');
    expect(about({ type: 'tool', slug: 'smiths-tools' })).toBe('Reference');
  });
});

const weaponEntries = withEntries({
  items: [
    {
      ...entryOf('item').entry,
      category: 'weapon',
      bundle: 1,
      weapon: {
        class: 'martial',
        range: 'melee',
        damage: { dice: '1d8', type: 'piercing' },
        versatile: null,
        properties: ['finesse'],
        reach: null,
        bonus: 0,
        base: null,
      },
    },
  ],
});

describe('proficiencySummary', () => {
  const summary = (entry: LibraryEntry) => proficiencySummary(entry, t, nameOf);

  it('words a tool by category and usual ability, leaving out a missing ability', () => {
    expect(summary(entryOf('tool'))).toBe('Tool · Dexterity');
    const kit = withEntries({ tools: [{ ...entryOf('tool').entry, category: 'artisan', ability: null }] });
    expect(summary(entryOf('tool', kit))).toBe("Artisan's tools");
  });

  it('words a language by its kind', () => {
    expect(summary(entryOf('language'))).toBe('Standard');
    const exotic = withEntries({ languages: [{ ...entryOf('language').entry, kind: 'exotic' }] });
    expect(summary(entryOf('language', exotic))).toBe('Exotic');
  });

  it('words a weapon by its class and other items like the library does', () => {
    expect(summary(entryOf('item', weaponEntries))).toBe('Martial weapon');
    expect(summary(entryOf('item'))).toBe('Ammunition, bundle of 20, 1 gp, 1 lb');
  });

  it('words other kinds like the library does', () => {
    expect(summary(entryOf('spell'))).toBe('Level 3 evocation');
  });
});

describe('isWeaponEntry', () => {
  it('keeps items that are weapons and leaves out other items and magic weapons', () => {
    expect(isWeaponEntry(entryOf('item', weaponEntries))).toBe(true);
    expect(isWeaponEntry(entryOf('item'))).toBe(false);
    expect(isWeaponEntry(entryOf('magic-item'))).toBe(false);
  });
});

describe('withoutNames', () => {
  it('leaves out entries whose name is taken, ignoring case and outer spaces', () => {
    const left = names(withoutNames(entries, ["  thieves' TOOLS ", 'fireball']));
    expect(left).not.toContain("Thieves' Tools");
    expect(left).not.toContain('Fireball');
    expect(left).toContain('Common');
    expect(left).toHaveLength(entries.length - 2);
  });

  it('keeps every entry when nothing is taken or only blanks are', () => {
    expect(withoutNames(entries, [])).toEqual(entries);
    expect(withoutNames(entries, ['', '  '])).toEqual(entries);
  });
});

describe('pinnedFirst', () => {
  const creatures = withEntries({
    creatures: [testCreature('test-book', 'ape', { name: 'Ape' }), testCreature('test-book', 'bat', { name: 'Bat' }), testCreature('test-book', 'cat', { name: 'Cat' })],
  }).filter((entry) => entry.type === 'creature');

  it('puts the pinned entries first in the order of their slugs, each once, the rest as they come', () => {
    const { pinned, rest } = pinnedFirst(creatures, ['cat', 'wolf', 'ape']);
    expect(names(pinned)).toEqual(['Cat', 'Ape']);
    expect(names(rest)).toEqual(['Bat']);
  });

  it('pins nothing when no slug is among the entries', () => {
    expect(pinnedFirst(creatures, [])).toEqual({ pinned: [], rest: creatures });
    expect(pinnedFirst(creatures, ['wolf'])).toEqual({ pinned: [], rest: creatures });
  });

  it('groups what a search leaves the same way', () => {
    const { pinned, rest } = pinnedFirst(matchingName(creatures, 'a'), ['cat', 'bat']);
    expect([names(pinned), names(rest)]).toEqual([['Cat', 'Bat'], ['Ape']]);
    const searched = pinnedFirst(matchingName(creatures, 'ap'), ['cat', 'bat']);
    expect([names(searched.pinned), names(searched.rest)]).toEqual([[], ['Ape']]);
  });
});

describe('pickerNarrows and narrowedEntries', () => {
  const spells: PickerNarrow = { label: 'All types', keep: (entry) => entry.type === 'spell' };
  const fire: PickerNarrow = { label: 'All names', keep: (entry) => entry.entry.name.includes('Fire') };

  it('turns no narrow, one narrow or a list into a list in the order given', () => {
    expect(pickerNarrows(undefined)).toEqual([]);
    expect(pickerNarrows(spells)).toEqual([spells]);
    expect(pickerNarrows([fire, spells])).toEqual([fire, spells]);
    expect(pickerNarrows([])).toEqual([]);
  });

  it('keeps only entries every narrow with its switch off keeps', () => {
    expect(names(narrowedEntries(entries, [spells, fire], []))).toEqual(['Fireball']);
    expect(names(narrowedEntries(entries, [spells, fire], [false, false]))).toEqual(['Fireball']);
  });

  it('drops a narrow once its switch is on', () => {
    expect(names(narrowedEntries(entries, [spells, fire], [true, false])).sort()).toEqual(['Fireball', 'Wand of Fireballs']);
    expect(narrowedEntries(entries, [spells, fire], [false, true])).toEqual(entries.filter(spells.keep));
  });

  it('keeps every entry with all switches on or no narrows', () => {
    expect(narrowedEntries(entries, [spells, fire], [true, true])).toEqual(entries);
    expect(narrowedEntries(entries, [], [])).toEqual(entries);
  });
});

describe('entryFacts', () => {
  const facts = (entry: LibraryEntry) => entryFacts(entry, t, nameOf);
  const own = { label: 'Source', value: 'Made for tests' };

  it('lists a spell’s casting facts before the entry’s own facts', () => {
    expect(facts(entryOf('spell'))).toEqual([
      { label: 'Casting time', value: '1 action' },
      { label: 'Range', value: '150 feet' },
      { label: 'Components', value: 'V, S, M' },
      { label: 'Material', value: 'A tiny ball of bat guano and sulfur' },
      { label: 'Duration', value: 'Instantaneous' },
      { label: 'Classes', value: 'Sorcerer, Wizard' },
      own,
    ]);
  });

  it('marks concentration and rituals, and leaves out empty components', () => {
    const spell = withEntries({
      spells: [
        {
          ...entryOf('spell').entry,
          components: { verbal: false, somatic: false, material: null },
          concentration: true,
          ritual: true,
          classes: ['fighter'],
        },
      ],
    });

    expect(facts(entryOf('spell', spell))).toEqual([
      { label: 'Casting time', value: '1 action' },
      { label: 'Range', value: '150 feet' },
      { label: 'Duration', value: 'Instantaneous' },
      { label: 'Concentration', value: 'Yes' },
      { label: 'Ritual', value: 'Yes' },
      { label: 'Classes', value: 'Fighter' },
      own,
    ]);
  });

  it('lists cost, weight and bundle for an item and a tool', () => {
    expect(facts(entryOf('item'))).toEqual([
      { label: 'Cost', value: '1 gp' },
      { label: 'Weight', value: '1 lb' },
      { label: 'Bundle', value: '20' },
      own,
    ]);
    expect(facts(entryOf('tool'))).toEqual([
      { label: 'Ability', value: 'Dexterity' },
      { label: 'Cost', value: '25 gp' },
      { label: 'Weight', value: '1 lb' },
      own,
    ]);
  });

  it('lists attunement, charges and weight for a magic item', () => {
    expect(facts(entryOf('magic-item'))).toEqual([
      { label: 'Attunement', value: 'Needed, by a spellcaster' },
      { label: 'Charges', value: '7, some back at dawn' },
      own,
    ]);
    expect(facts(entryOf('magic-item', [homebrewItem('lantern', 1)]))).toEqual([
      { label: 'Attunement', value: 'Needed' },
      { label: 'Weight', value: '2 lb' },
      own,
    ]);
  });

  it('words charges by how many come back and when', () => {
    const charges = (recovery: Recovery) =>
      facts(entryOf('magic-item', [homebrewItem('lantern', 1, { charges: { max: 3, recovery } })])).find(
        (item) => item.label === 'Charges',
      )?.value;

    expect(charges({ on: 'dawn', amount: { kind: 'entered' } })).toBe('3, some back at dawn');
    expect(charges({ on: 'dawn', amount: { kind: 'fixed', amount: 2 } })).toBe('3, 2 back at dawn');
    expect(charges({ on: 'shortRest', amount: { kind: 'all' } })).toBe('3, all back after a short rest');
    expect(charges({ on: 'longRest', amount: { kind: 'all' }, onShortRest: null })).toBe(
      '3, all back after a long rest',
    );
    expect(charges({ on: 'longRest', amount: { kind: 'fixed', amount: 2 }, onShortRest: 1 })).toBe(
      '3, 2 back after a long rest, 1 back after a short rest',
    );
    expect(charges({ on: 'manual' })).toBe('3');
  });

  it('lists the facts of classes, backgrounds, feats and languages', () => {
    expect(facts(entryOf('class'))).toEqual([
      { label: 'Hit die', value: 'd10' },
      { label: 'Subclass type', value: 'Martial Archetype' },
      own,
    ]);
    expect(facts(entryOf('background'))).toEqual([
      { label: 'Equipment', value: 'Holy symbol, Stick of incense ×5' },
      { label: 'Coins', value: '15 gp' },
      own,
    ]);
    expect(facts(entryOf('feat'))).toEqual([{ label: 'Prerequisite', value: 'Strength 13 or higher' }, own]);
    expect(facts(entryOf('language'))).toEqual([
      { label: 'Script', value: 'Common' },
      { label: 'Spoken by', value: 'Humans' },
      own,
    ]);
    expect(facts(entryOf('race'))).toEqual([own]);
    expect(facts(entryOf('reference'))).toEqual([own]);
  });

  it('leaves out a language’s script and speakers when it has none', () => {
    const language = entryOf('language');
    const withEntry = (patch: Partial<typeof language.entry>) => ({ ...language, entry: { ...language.entry, ...patch } });
    expect(facts(withEntry({ script: null, speakers: '' }))).toEqual([own]);
    expect(facts(withEntry({ script: null }))).toEqual([{ label: 'Spoken by', value: 'Humans' }, own]);
    expect(facts(withEntry({ speakers: '' }))).toEqual([{ label: 'Script', value: 'Common' }, own]);
  });

  it('leaves out the made-up Equipment line when the background prints its own', () => {
    const printed = { label: 'Equipment', value: 'A holy symbol, 5 sticks of incense' };
    const background = entryOf('background');
    const withPrinted = { ...background, entry: { ...background.entry, facts: [own, printed] } };

    expect(facts(withPrinted)).toEqual([{ label: 'Coins', value: '15 gp' }, own, printed]);
  });
});

describe('sourceText', () => {
  it('names the pack, the book and the page when known', () => {
    expect(sourceText(entryOf('spell'), [], t)).toBe('test-book · Test Book, page 3');
    const noPage = withEntries({ races: [{ ...entryOf('race').entry, source: { book: 'Test Book', page: null } }] });
    expect(sourceText(entryOf('race', noPage), [], t)).toBe('test-book · Test Book');
  });

  it('names the book once when it has the pack’s name', () => {
    const packs = [packHeaderOf({ ...testPack('test-book'), name: 'Test Book' })];
    expect(sourceText(entryOf('spell'), packs, t)).toBe('Test Book, page 3');
    const noPage = withEntries({ races: [{ ...entryOf('race').entry, source: { book: 'Test Book', page: null } }] });
    expect(sourceText(entryOf('race', noPage), packs, t)).toBe('Test Book');
  });

  it('names a homebrew entry by its own pack', () => {
    const source = { book: 'Homebrew', page: null };
    const packs = [testHomebrewPack(), testHomebrewPack('homebrew-mine', 'My Brew')];
    expect(sourceText(homebrewItem('lantern', 1, { source }, 'homebrew-mine'), packs, t)).toBe('My Brew');
    expect(sourceText(homebrewItem('lantern', 1, { source }), packs, t)).toBe('Homebrew');
  });

  it('keeps the Homebrew book of an entry in an imported pack', () => {
    const exported = withEntries({ races: [{ ...entryOf('race').entry, source: { book: 'Homebrew', page: null } }] });
    expect(sourceText(entryOf('race', exported), [], t)).toBe('test-book · Homebrew');
  });
});
