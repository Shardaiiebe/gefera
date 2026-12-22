import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseName } from '@/domain/name';
import {
  FEATS_RULE_ID,
  libraryEntriesOf,
  SRD_PACK_ID,
  type EntryOf,
  type EntryType,
  type FocusKind,
  type PackFile,
} from '@/domain/pack';
import { categoryOffers, focusKindKeep } from '@/creation/draftBuild';
import { effectListsOf } from '@/domain/effects';
import { coreRulesProblems } from '@/domain/packIntegrity';
import { parsePack } from '@/domain/packSchema';
import { TEST_EXTRAS_PACK_ID, testExtrasPack } from '@/domain/testPacks';
import { MARTIAL_ARTS_NOTE } from '@/rules/attacks';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';
import { creatureFits } from '@/rules/creatureFilter';
import { TEXT_ONLY, TEXT_ONLY_RESOURCES } from './effects/textOnly';
import levelRows from './fixtures/levels.json';

// Expected values are typed from the SRD 5.1 PDF (page numbers are its pages), tool abilities from SRD 5.2.1.
function loadPack(): PackFile {
  const result = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  return result.pack;
}

const pack = loadPack();

// Read without the schema, which fills a missing subclass title with the name.
type RawPack = { entries: { subclasses: Record<string, unknown>[] } };
const rawSubclasses = (JSON.parse(readFileSync('public/packs/srd-5.1.json', 'utf8')) as RawPack).entries.subclasses;

function entry<T extends EntryType>(type: T, slug: string): EntryOf<T> {
  const found = libraryEntriesOf(pack).find((candidate) => candidate.id === `${SRD_PACK_ID}:${type}:${slug}`);
  if (found?.type !== type) {
    throw new Error(`No ${type} ${slug} in the SRD pack.`);
  }
  return found.entry;
}

function testExtrasFeatureText(slug: string): string {
  const feature = testExtrasPack().entries.features.find((candidate) => candidate.id === `${TEST_EXTRAS_PACK_ID}:feature:${slug}`);
  if (feature === undefined) {
    throw new Error(`No feature ${slug} in the test-extras pack.`);
  }
  return plainText(feature);
}

function plainText(slugEntry: { text: EntryOf<EntryType>['text'] }): string {
  return slugEntry.text
    .flatMap((block) =>
      block.kind === 'paragraph'
        ? [block.text]
        : block.kind === 'list'
          ? block.items
          : [...block.header, ...block.rows.flat()],
    )
    .join(' ');
}

describe('the SRD 5.1 pack', () => {
  it('is a valid pack with the SRD id, attribution and licence', () => {
    expect(pack.id).toBe(SRD_PACK_ID);
    expect(pack.edition).toBe('2014');
    expect(pack.licence).toEqual({ name: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/legalcode' });
    // Page 1, Legal Information.
    expect(pack.attribution).toBe(
      'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.',
    );
    expect(pack.notices).toContain('Copyright (c) [2018-2020] [Adrian Padua, Christopher Ward]');
  });

  it('declares the optional Feats rule as written (page 75)', () => {
    expect(pack.optionalRules).toEqual([
      {
        id: FEATS_RULE_ID,
        name: 'Feats',
        text: [
          {
            kind: 'paragraph',
            lead: null,
            text: "At certain levels, your class gives you the Ability Score Improvement feature. Using the optional feats rule, you can forgo taking that feature to take a feat of your choice instead. You can take each feat only once, unless the feat's description says otherwise.",
          },
        ],
      },
    ]);
  });

  it('ties every feat to the Feats rule and nothing else to a rule', () => {
    expect(entry('feat', 'grappler').rule).toBe(FEATS_RULE_ID);
    expect(
      libraryEntriesOf(pack)
        .filter((libraryEntry) => libraryEntry.entry.rule !== null)
        .map((libraryEntry) => libraryEntry.id),
    ).toEqual(['srd-5.1:feat:grappler']);
  });

  it('has every entry of the source', () => {
    expect(
      Object.fromEntries(
        Object.entries(pack.entries).map(([key, list]: [string, readonly unknown[]]) => [key, list.length]),
      ),
    ).toEqual({
      classes: 12,
      subclasses: 12,
      races: 9,
      subraces: 4,
      backgrounds: 1,
      feats: 1,
      features: 452,
      spells: 319,
      items: 202,
      magicItems: 362,
      tools: 35,
      languages: 16,
      creatures: 105,
      references: 0,
    });
  });

  it('mentions no other licence or publisher in entry text', () => {
    const text = libraryEntriesOf(pack)
      .map(({ entry: libraryEntry }) => plainText(libraryEntry))
      .join(' ');
    expect(text).not.toMatch(/Open Game|OGL|Wizards of the Coast/);
  });

  it('names every item, tool and magic item with a valid name', () => {
    const names = [...pack.entries.items, ...pack.entries.tools, ...pack.entries.magicItems].map((item) => item.name);
    expect(names.filter((name) => !parseName(name).ok)).toEqual([]);
  });

  it('has Fireball as written (page 144)', () => {
    const fireball = entry('spell', 'fireball');
    expect(fireball).toMatchObject({
      name: 'Fireball',
      level: 3,
      school: 'evocation',
      castingTime: '1 action',
      range: '150 feet',
      duration: 'Instantaneous',
      components: { verbal: true, somatic: true, material: 'A tiny ball of bat guano and sulfur.' },
      concentration: false,
      ritual: false,
    });
    expect(fireball.text[0]).toMatchObject({
      kind: 'paragraph',
      lead: null,
      text: expect.stringMatching(
        /^A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame\./,
      ) as unknown,
    });
    expect(fireball.text.at(-1)).toMatchObject({ kind: 'paragraph', lead: 'At Higher Levels.' });
  });

  it('capitalises ability names before a saving throw (Sanctuary, page 176)', () => {
    expect(plainText(entry('spell', 'sanctuary'))).toContain('must first make a Wisdom saving throw');
  });

  it('has SRD text where 5e-bits reworded a spell (Hold Monster, page 154)', () => {
    expect(plainText(entry('spell', 'hold-monster'))).toContain(
      'The target must succeed on a Wisdom saving throw or be paralyzed for the duration.',
    );
    expect(entry('spell', 'hold-monster').components.material).toBe('A small, straight piece of iron.');
  });

  it('prices and weighs gear as the equipment tables do (pages 64, 66, 69)', () => {
    expect(entry('item', 'longsword')).toMatchObject({ weightHundredths: 300, value: { amount: 15, coin: 'gp' } });
    expect(entry('item', 'chain-mail')).toMatchObject({ weightHundredths: 5_500, value: { amount: 75, coin: 'gp' } });
    expect(entry('item', 'arrow')).toMatchObject({
      category: 'ammunition',
      bundle: 20,
      weightHundredths: 100,
      value: { amount: 1, coin: 'gp' },
    });
    expect(entry('item', 'sling-bullet')).toMatchObject({
      bundle: 20,
      weightHundredths: 150,
      value: { amount: 4, coin: 'cp' },
    });
    expect(entry('item', 'crossbow-bolt')).toMatchObject({ bundle: 20, weightHundredths: 150 });
  });

  it('offers a holy symbol, an arcane focus or a druidic focus of its own kind, as the Adventuring Gear table lists them (pages 68-69)', () => {
    const offered = (category: FocusKind, allFocusItems: boolean) => {
      const piece = { kind: 'category', category } as const;
      const keep = focusKindKeep(piece);
      return libraryEntriesOf(pack)
        .filter((candidate) => categoryOffers(piece, candidate) && (allFocusItems || keep?.(candidate) === true))
        .map((candidate) => candidate.entry.name)
        .sort();
    };

    expect(offered('holy-symbol', false)).toEqual(['Amulet', 'Emblem', 'Reliquary']);
    expect(offered('arcane-focus', false)).toEqual(['Crystal', 'Orb', 'Rod', 'Staff', 'Wand']);
    expect(offered('druidic-focus', false)).toEqual(['Sprig of mistletoe', 'Totem', 'Wooden staff', 'Yew wand']);
    expect(offered('holy-symbol', true)).toHaveLength(12);
  });

  it('marks the containers of the Container Capacity table (page 69)', () => {
    expect(entry('item', 'backpack').isContainer).toBe(true);
    expect(entry('item', 'quiver').isContainer).toBe(true);
    expect(entry('item', 'bedroll').isContainer).toBe(false);
    expect(entry('magic-item', 'bag-of-holding')).toMatchObject({
      isContainer: true,
      contentsWeightless: true,
      weightHundredths: 1_500,
    });
  });

  it('gives the Wand of Fireballs its charges and attunement (page 248)', () => {
    expect(entry('magic-item', 'wand-of-fireballs')).toMatchObject({
      kind: 'wand',
      rarity: 'rare',
      attunement: { required: true, by: 'a spellcaster' },
      charges: { max: 7, recovery: { on: 'dawn', amount: { kind: 'entered' } } },
    });
  });

  it.each([
    ['staff-of-power', 20, 'dawn'],
    ['staff-of-the-magi', 50, 'dawn'],
    ['cube-of-force', 36, 'dawn'],
    ['pipes-of-haunting', 3, 'dawn'],
    ['ring-of-the-ram', 3, 'dawn'],
    ['wand-of-magic-detection', 3, 'dawn'],
    ['hammer-of-thunderbolts', 5, 'dawn'],
    ['ring-of-three-wishes', 3, 'manual'],
    ['scarab-of-protection', 12, 'manual'],
    ['gem-of-brightness', 50, 'manual'],
  ])('gives %s %i charges recovered %s (scripts/srd/resources.md)', (slug, max, on) => {
    expect(entry('magic-item', slug).charges).toMatchObject({ max, recovery: { on } });
  });

  it('recovers all of the Eyes of Charming charges at dawn (page 220)', () => {
    expect(entry('magic-item', 'eyes-of-charming').charges).toEqual({
      max: 3,
      recovery: { on: 'dawn', amount: { kind: 'all' } },
    });
  });

  it('leaves out charges that are rolled (Nine Lives Stealer, page 231)', () => {
    expect(entry('magic-item', 'nine-lives-stealer').charges).toBeNull();
  });

  it('has the 6th-level spell scroll save DC of the Spell Scroll table (page 242)', () => {
    expect(plainText(entry('magic-item', 'spell-scroll-6th'))).toContain(
      'saving throw is 17 and the attack bonus is +9',
    );
  });

  it('hangs High Elf under Elf (page 4)', () => {
    expect(entry('subrace', 'high-elf').parent).toEqual({ type: 'race', slug: 'elf' });
    expect(entry('feature', 'high-elf-cantrip').owner).toEqual({ type: 'subrace', slug: 'high-elf' });
  });

  it('gives each race its own copy of a shared trait', () => {
    expect(entry('feature', 'elf-darkvision').owner).toEqual({ type: 'race', slug: 'elf' });
    expect(entry('feature', 'dwarf-darkvision').owner).toEqual({ type: 'race', slug: 'dwarf' });
  });

  it('gives the Acolyte its equipment and 15 gp (page 61)', () => {
    const acolyte = entry('background', 'acolyte');
    expect(acolyte.startingCoins).toEqual({ cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 });
    expect(acolyte.startingEquipment.map((item) => item.name)).toEqual([
      'Holy symbol',
      'Prayer book or prayer wheel',
      'Stick of incense',
      'Vestments',
      'Clothes, common',
      'Pouch',
    ]);
  });

  it('has the Grappler feat as written (page 75)', () => {
    const grappler = entry('feat', 'grappler');
    expect(grappler.prerequisite).toBe('Strength 13 or higher');
    expect(plainText(grappler)).toContain('to hold your own in close-quarters grappling');
  });

  it('lists the Life Domain spells (page 17)', () => {
    expect(entry('subclass', 'life').text.at(-1)).toMatchObject({
      kind: 'table',
      caption: 'Life Domain Spells',
      rows: [
        ['1st', 'bless, cure wounds'],
        ['3rd', 'lesser restoration, spiritual weapon'],
        ['5th', 'beacon of hope, revivify'],
        ['7th', 'death ward, guardian of faith'],
        ['9th', 'mass cure wounds, raise dead'],
      ],
    });
  });

  it.each<[string, string, string, number]>([
    ['berserker', 'Berserker', 'Path of the Berserker', 9],
    ['lore', 'Lore', 'College of Lore', 13],
    ['life', 'Life', 'Life Domain', 17],
    ['land', 'Land', 'Circle of the Land', 21],
    ['champion', 'Champion', 'Champion', 25],
    ['open-hand', 'Open Hand', 'Way of the Open Hand', 28],
    ['devotion', 'Devotion', 'Oath of Devotion', 32],
    ['hunter', 'Hunter', 'Hunter', 37],
    ['thief', 'Thief', 'Thief', 40],
    ['draconic', 'Draconic', 'Draconic Bloodline', 44],
    ['fiend', 'Fiend', 'The Fiend', 50],
    ['evocation', 'Evocation', 'School of Evocation', 54],
  ])('gives subclass %s the short name %s and the heading %s (page %i)', (slug, name, title) => {
    expect(rawSubclasses.find((subclass) => subclass.id === `${SRD_PACK_ID}:subclass:${slug}`)).toMatchObject({
      name,
      title,
    });
  });

  it('gives tools the ability of SRD 5.2.1 (pages 92-94) and files the kits as tools (page 70)', () => {
    expect(entry('tool', 'thieves-tools')).toMatchObject({ category: 'other', ability: 'dex' });
    expect(entry('tool', 'herbalism-kit')).toMatchObject({ category: 'other', ability: 'int' });
    expect(entry('tool', 'lute')).toMatchObject({ category: 'instrument', ability: 'cha' });
  });

  it('writes tool names in sentence case as the Tools table does (page 70)', () => {
    expect(entry('tool', 'smiths-tools').name).toBe("Smith's tools");
    expect(entry('tool', 'alchemists-supplies').name).toBe("Alchemist's supplies");
    expect(entry('tool', 'cooks-utensils').name).toBe("Cook's utensils");
    expect(entry('tool', 'disguise-kit').name).toBe('Disguise kit');
    expect(entry('tool', 'dice-set').name).toBe('Dice set');
    expect(entry('tool', 'playing-card-set').name).toBe('Playing card set');
    expect(entry('tool', 'pan-flute').name).toBe('Pan flute');
    expect(entry('tool', 'thieves-tools').name).toBe("Thieves' tools");
    const sentenceCased = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    expect(pack.entries.tools.map((tool) => tool.name).filter((name) => name !== sentenceCased(name))).toEqual([]);
  });

  it("lists the Rogue's thieves' tools by their tool name (page 39)", () => {
    expect(entry('class', 'rogue').text[1]).toMatchObject({
      kind: 'list',
      items: expect.arrayContaining(["Thieves' tools"]) as unknown,
    });
  });

  it('has Common as a standard language (page 59)', () => {
    expect(entry('language', 'common')).toMatchObject({ kind: 'standard', script: 'Common', speakers: 'Humans' });
  });

  it('gives the Fighter its hit die and subclass title (page 24)', () => {
    expect(entry('class', 'fighter')).toMatchObject({ hitDie: 'd10', subclassTitle: 'Martial Archetype' });
  });

  it('prices caltrops, iron spikes, ring mail barding and the exotic saddle as the SRD does (pages 69, 71, 72)', () => {
    expect(entry('item', 'caltrops')).toMatchObject({
      bundle: 20,
      weightHundredths: 200,
      value: { amount: 1, coin: 'gp' },
    });
    expect(entry('item', 'spike-iron')).toMatchObject({
      bundle: 10,
      weightHundredths: 500,
      value: { amount: 1, coin: 'gp' },
    });
    expect(entry('item', 'barding-ring-mail')).toMatchObject({
      weightHundredths: 8_000,
      value: { amount: 120, coin: 'gp' },
    });
    expect(entry('item', 'saddle-exotic')).toMatchObject({
      weightHundredths: 4_000,
      value: { amount: 60, coin: 'gp' },
    });
  });

  it.each([
    'alms-box',
    'block-of-incense',
    'censer',
    'little-bag-of-sand',
    'small-knife',
    'string-10-feet',
    'vestments',
  ])('gives %s, which only the equipment packs name (page 70), no value and no weight', (slug) => {
    expect(entry('item', slug)).toMatchObject({ value: null, weightHundredths: null });
  });

  it('has no monk weapon property, which the Weapons table does not have (pages 65-66)', () => {
    expect(entry('item', 'quarterstaff').facts).toContainEqual({ label: 'Properties', value: 'Versatile (1d8)' });
    expect(pack.entries.items.flatMap((item) => item.facts).filter((itemFact) => /monk/i.test(itemFact.value))).toEqual(
      [],
    );
  });

  it('keeps a spell scroll when its casting is interrupted (page 242)', () => {
    const scrolls = pack.entries.magicItems.filter((item) =>
      item.id.startsWith(`${SRD_PACK_ID}:magic-item:spell-scroll`),
    );
    expect(scrolls).toHaveLength(11);
    for (const scroll of scrolls) {
      expect(plainText(scroll)).toContain('If the casting is interrupted, the scroll is not lost.');
    }
  });

  it('requires attunement for the Ring of Shooting Stars (page 237)', () => {
    expect(entry('magic-item', 'ring-of-shooting-stars').attunement).toEqual({ required: true, by: null });
  });

  it('leaves the pointer to other books out of the Roguish Archetype (page 40)', () => {
    const archetypes = pack.entries.features.filter((feature) => feature.id.includes(':feature:roguish-archetype'));
    expect(archetypes).toHaveLength(4);
    for (const archetype of archetypes) {
      expect(plainText(archetype)).toContain('such as Thief. Your archetype choice grants you features');
    }
  });

  it.each<[EntryType, string, string, number]>([
    ['feature', 'halfling-brave', 'You have advantage on saving throws against being frightened.', 4],
    ['feature', 'half-orc-relentless-endurance', "instead. You can't use this feature again", 7],
    ['feature', 'flexible-casting-converting-spell-slot', "equal to the slot's level.", 44],
    ['spell', 'blight', 'using a spell slot of 5th level or higher', 122],
    ['spell', 'compulsion', 'It can take its action before it moves.', 126],
    ['spell', 'druidcraft', 'You instantly make a flower blossom', 138],
    ['spell', 'druidcraft', 'or the faint odor of skunk.', 138],
    ['spell', 'entangle', 'in a 20-foot square starting from a point within range', 140],
    ['spell', 'find-familiar', 'you use your attack modifier for the roll', 143],
    ['spell', 'floating-disk', 'It can move across uneven terrain', 146],
    ['spell', 'hallow', 'such as orcs or trolls', 152],
    ['spell', 'hideous-laughter', 'The target has advantage on the saving throw', 154],
    ['spell', 'longstrider', 'one additional creature for each slot level above 1st', 160],
    ['spell', 'magic-circle', 'Glowing runes appear wherever the cylinder', 160],
    ['spell', 'mending', 'such as a broken chain link, two halves of a broken key, a torn cloak', 164],
    ['spell', 'mending', 'As long as the break or tear is no larger than 1 foot', 164],
    ['spell', 'moonbeam', 'the damage increases by 1d10 for each slot level above 2nd', 166],
    ['spell', 'phantasmal-killer', "At the end of each of the target's turns before the spell ends", 167],
    ['spell', 'polymorph', 'The spell has no effect on a shapechanger or a creature with 0 hit points.', 169],
    ['spell', 'spike-growth', 'is cast must make a Wisdom (Perception) check', 182],
    ['spell', 'true-polymorph', 'the transformation lasts until it is dispelled.', 188],
    ['spell', 'true-polymorph', 'This spell has no effect on a shapechanger or a creature with 0 hit points.', 188],
    ['spell', 'weird', "At the end of each of the frightened creature's turns", 192],
    ['magic-item', 'berserker-axe', 'your hit point maximum increases by 1', 211],
  ])('has the SRD wording in %s %s: "%s" (page %i)', (type, slug, text) => {
    expect(plainText(entry(type, slug))).toContain(text);
  });

  it.each<[string, 'castingTime' | 'range' | 'duration', string, number]>([
    [
      'counterspell',
      'castingTime',
      '1 reaction, which you take when you see a creature within 60 feet of you casting a spell',
      131,
    ],
    [
      'feather-fall',
      'castingTime',
      '1 reaction, which you take when you or a creature within 60 feet of you falls',
      142,
    ],
    [
      'hellish-rebuke',
      'castingTime',
      '1 reaction, which you take in response to being damaged by a creature within 60 feet of you that you can see',
      154,
    ],
    [
      'shield',
      'castingTime',
      '1 reaction, which you take when you are hit by an attack or targeted by the magic missile spell',
      179,
    ],
    ['plant-growth', 'castingTime', '1 action or 8 hours', 169],
    ['antilife-shell', 'range', 'Self (10-foot radius)', 116],
    ['antimagic-field', 'range', 'Self (10-foot-radius sphere)', 117],
    ['burning-hands', 'range', 'Self (15-foot cone)', 123],
    ['color-spray', 'range', 'Self (15-foot cone)', 125],
    ['cone-of-cold', 'range', 'Self (60-foot cone)', 127],
    ['control-weather', 'range', 'Self (5-mile radius)', 131],
    ['fear', 'range', 'Self (30-foot cone)', 142],
    ['globe-of-invulnerability', 'range', 'Self (10-foot radius)', 149],
    ['gust-of-wind', 'range', 'Self (60-foot line)', 152],
    ['lightning-bolt', 'range', 'Self (100-foot line)', 159],
    ['prismatic-spray', 'range', 'Self (60-foot cone)', 170],
    ['speak-with-plants', 'range', 'Self (30-foot radius)', 181],
    ['spirit-guardians', 'range', 'Self (15-foot radius)', 182],
    ['sunbeam', 'range', 'Self (60-foot line)', 184],
    ['thunderwave', 'range', 'Self (15-foot cube)', 187],
    ['tiny-hut', 'range', 'Self (10-foot-radius hemisphere)', 187],
    ['etherealness', 'duration', 'Up to 8 hours', 140],
    ['glyph-of-warding', 'duration', 'Until dispelled or triggered', 149],
    ['prestidigitation', 'duration', 'Up to 1 hour', 170],
    ['symbol', 'duration', 'Until dispelled or triggered', 184],
    ['thaumaturgy', 'duration', 'Up to 1 minute', 187],
  ])('gives %s the SRD %s "%s" (page %i)', (slug, field, value) => {
    expect(entry('spell', slug)[field]).toBe(value);
  });
});

describe('the SRD 5.1 spell lines', () => {
  const spell = (slug: string) => entry('spell', slug);
  const damageOf = (slug: string) => spell(slug).damage;

  it('gives a cantrip its damage by character level and its spell attack', () => {
    expect(spell('fire-bolt')).toMatchObject({
      attack: 'ranged',
      damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] },
    });
    expect(spell('shocking-grasp').attack).toBe('melee');
  });

  it('gives a save spell its ability, what a success leaves and its damage by slot level', () => {
    expect(spell('sacred-flame')).toMatchObject({
      save: { ability: 'dex', success: 'none' },
      damage: { rolls: [{ type: 'radiant', atCharacterLevel: { 1: '1d8', 5: '2d8', 11: '3d8', 17: '4d8' } }] },
    });
    // "half as much damage on a successful one."
    expect(spell('fireball')).toMatchObject({
      save: { ability: 'dex', success: 'half' },
      damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6', 4: '9d6', 5: '10d6', 6: '11d6', 7: '12d6', 8: '13d6', 9: '14d6' } }] },
    });
  });

  it('gives a save to a spell without damage, with the conditions it causes (Hold Person)', () => {
    expect(spell('hold-person')).toMatchObject({ save: { ability: 'wis', success: 'none' }, conditions: ['paralyzed'] });
    expect(spell('hold-person').damage).toBeUndefined();
    expect(spell('invisibility').conditions).toEqual(['invisible']);
    expect(spell('invisibility').save).toBeUndefined();
  });

  it('gives magic missile no attack roll and no save, 3 darts at 1st and one more per slot level, each 1d4 + 1', () => {
    const missile = spell('magic-missile');
    expect(missile.damage).toEqual({ rolls: [{ type: 'force', atSlotLevel: { 1: '1d4 + 1' } }] });
    expect(missile.count).toEqual({ noun: 'dart', atSlotLevel: { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11 } });
    expect(missile.attack).toBeUndefined();
    expect(missile.save).toBeUndefined();
  });

  it('counts eldritch blast beams by character level and scorching ray rays by slot level', () => {
    expect(spell('eldritch-blast').count).toEqual({ noun: 'beam', atCharacterLevel: { 1: 1, 5: 2, 11: 3, 17: 4 } });
    expect(spell('scorching-ray')).toMatchObject({
      attack: 'ranged',
      damage: { rolls: [{ type: 'fire', atSlotLevel: { 2: '2d6' } }] },
      count: { noun: 'ray', atSlotLevel: { 2: 3, 3: 4, 9: 10 } },
    });
    expect(pack.entries.spells.filter((each) => each.count !== undefined)).toHaveLength(3);
  });

  it('grows the damage per slot level where 5e-bits gives only the first', () => {
    expect(damageOf('phantasmal-killer')?.rolls[0]?.atSlotLevel).toEqual({ 4: '4d10', 5: '5d10', 6: '6d10', 7: '7d10', 8: '8d10', 9: '9d10' });
    expect(damageOf('disintegrate')?.rolls[0]?.atSlotLevel).toEqual({ 6: '10d6 + 40', 7: '13d6 + 40', 8: '16d6 + 40', 9: '19d6 + 40' });
    expect(damageOf('freezing-sphere')?.rolls[0]?.atSlotLevel).toEqual({ 6: '10d6', 7: '11d6', 8: '12d6', 9: '13d6' });
    expect(damageOf('wall-of-fire')?.rolls[0]?.atSlotLevel).toEqual({ 4: '5d8', 5: '6d8', 6: '7d8', 7: '8d8', 8: '9d8', 9: '10d8' });
  });

  it('keeps two damage types and the spellcasting modifier', () => {
    expect(damageOf('ice-storm')?.rolls.map((roll) => [roll.type, roll.atSlotLevel?.[4]])).toEqual([
      ['bludgeoning', '2d8'],
      ['cold', '4d6'],
    ]);
    expect(spell('spiritual-weapon')).toMatchObject({ attack: 'melee', damage: { rolls: [{ type: 'force', atSlotLevel: { 2: '1d8' }, plusModifier: true }] } });
  });

  it('corrects the attack and the save against the spell text', () => {
    expect(spell('call-lightning').save).toEqual({ ability: 'dex', success: 'half' });
    expect(spell('flaming-sphere').save).toEqual({ ability: 'dex', success: 'half' });
    expect(spell('flame-blade').attack).toBe('melee');
    expect(spell('dispel-evil-and-good')).toMatchObject({ attack: 'melee', save: { ability: 'cha' } });
    expect(spell('web').save).toEqual({ ability: 'dex', success: 'none' });
    for (const slug of ['contact-other-plane', 'magic-circle']) {
      expect([slug, spell(slug).attack, spell(slug).save]).toEqual([slug, undefined, undefined]);
    }
    expect(spell('feeblemind')).toMatchObject({ save: { ability: 'int' }, damage: { rolls: [{ type: 'psychic', atSlotLevel: { 8: '4d6' } }] } });
    expect(spell('heat-metal')).toMatchObject({ save: { ability: 'con' }, damage: { rolls: [{ type: 'fire' }] } });
    expect([spell('feeblemind').save?.success, spell('heat-metal').save?.success]).toEqual([undefined, undefined]);
    expect(spell('flame-strike')).toMatchObject({
      save: { ability: 'dex', success: 'half' },
      damage: {
        rolls: [
          { type: 'fire', atSlotLevel: { 5: '4d6' } },
          { type: 'radiant', atSlotLevel: { 5: '4d6' } },
        ],
      },
    });
  });

  it('gives the weapon riders no spell attack', () => {
    expect(spell('branding-smite')).toMatchObject({ attack: 'weapon', damage: { rolls: [{ type: 'radiant', atSlotLevel: { 2: '2d6' } }] } });
    expect(spell('divine-favor')).toMatchObject({ attack: 'weapon', damage: { rolls: [{ type: 'radiant', atSlotLevel: { 1: '1d4' } }] } });
    expect(spell('hunters-mark')).toMatchObject({ attack: 'weapon', damage: { rolls: [{ type: 'damage', atSlotLevel: { 1: '1d6' } }] } });
    expect(spell('hunters-mark').save).toBeUndefined();
  });

  it('adds the saves and the damage 5e-bits leaves out', () => {
    expect(spell('spirit-guardians')).toMatchObject({
      save: { ability: 'wis', success: 'half' },
      damage: { rolls: [{ type: 'radiant or necrotic', atSlotLevel: { 3: '3d8', 4: '4d8', 9: '9d8' } }] },
    });
    expect(spell('zone-of-truth').save).toEqual({ ability: 'cha', success: 'none' });
    expect(spell('levitate').save).toEqual({ ability: 'con', success: 'none' });
    expect(spell('true-polymorph').save).toEqual({ ability: 'wis', success: 'none' });
    expect(spell('seeming').save).toEqual({ ability: 'cha', success: 'none' });
    for (const slug of ['dominate-beast', 'dominate-person', 'dominate-monster']) {
      expect([slug, spell(slug).save]).toEqual([slug, { ability: 'wis', success: 'none' }]);
    }
    expect(spell('arcane-hand')).toMatchObject({
      attack: 'melee',
      damage: { rolls: [{ type: 'force', atSlotLevel: { 5: '4d8', 6: '6d8', 7: '8d8', 8: '10d8', 9: '12d8' } }] },
    });
    expect(spell('arcane-hand').conditions).toBeUndefined();
    expect(spell('weird')).toMatchObject({
      save: { ability: 'wis', success: 'none' },
      damage: { rolls: [{ type: 'psychic', atSlotLevel: { 9: '4d10' } }] },
      conditions: ['frightened'],
    });
  });

  it('keeps an attack and a save together, and a save of no one outcome', () => {
    expect(spell('contagion')).toMatchObject({ attack: 'melee', save: { ability: 'con' }, conditions: ['blinded', 'stunned'] });
    expect(spell('contagion').save?.success).toBeUndefined();
    expect(spell('plane-shift')).toMatchObject({ attack: 'melee', save: { ability: 'cha', success: 'none' } });
  });

  it('gives healing by slot level, the modifier and what it heals', () => {
    // "regains a number of hit points equal to 1d8 + your spellcasting ability modifier."
    expect(spell('cure-wounds').heal).toEqual({
      kind: 'hitPoints',
      atSlotLevel: { 1: '1d8', 2: '2d8', 3: '3d8', 4: '4d8', 5: '5d8', 6: '6d8', 7: '7d8', 8: '8d8', 9: '9d8' },
      plusModifier: true,
    });
    expect(spell('aid').heal).toMatchObject({ kind: 'maximum', atSlotLevel: { 2: '5', 9: '40' } });
    expect(spell('false-life').heal).toMatchObject({ kind: 'temporary', atSlotLevel: { 1: '1d4 + 4' } });
    expect(spell('heal').heal).toEqual({ kind: 'hitPoints', atSlotLevel: { 6: '70', 7: '80', 8: '90', 9: '100' } });
    expect(spell('mass-heal').heal).toBeUndefined();
    expect(pack.entries.spells.filter((each) => each.heal !== undefined)).toHaveLength(9);
  });

  it('lists the conditions of 47 spells, each named in its text', () => {
    const withConditions = pack.entries.spells.filter((each) => each.conditions !== undefined);
    expect(withConditions).toHaveLength(47);
    for (const each of withConditions) {
      const words = new Set(plainText(each).toLowerCase().split(/[^a-z]+/));
      expect([each.id, (each.conditions ?? []).filter((condition) => !words.has(condition))]).toEqual([each.id, []]);
    }
    expect(spell('symbol').conditions).toEqual(['frightened', 'incapacitated', 'stunned', 'unconscious']);
    expect(spell('command').conditions).toEqual(['prone']);
    expect(spell('calm-emotions').conditions).toBeUndefined();
  });

  it('gives no damage to spells whose numbers are no damage they deal', () => {
    for (const slug of ['sleep', 'prismatic-spray', 'dimension-door', 'fire-shield', 'cure-wounds', 'bless']) {
      expect(damageOf(slug)).toBeUndefined();
    }
    expect(pack.entries.spells.filter((each) => each.damage !== undefined)).toHaveLength(66);
    expect(pack.entries.spells.filter((each) => each.attack !== undefined)).toHaveLength(23);
    expect(pack.entries.spells.filter((each) => each.save !== undefined)).toHaveLength(102);
  });

  it('casts Fiendish Vigor’s false life at will as a 1st-level spell', () => {
    expect(entry('feature', 'eldritch-invocation-fiendish-vigor').effects).toEqual([
      { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'false-life', prepared: 'known', castLevel: 1 }] },
    ]);
  });

  it('casts every spell an invocation gives at will at its own level, and only those (page 48)', () => {
    const atWill = pack.entries.features.flatMap((feature) =>
      feature.effects.flatMap((effect) =>
        effect.kind === 'spells' ? effect.spells.flatMap((grant) => (grant.castLevel === undefined ? [] : [[feature.id.slice('srd-5.1:feature:'.length), grant.spell, grant.castLevel]])) : [],
      ),
    );
    expect(atWill.map(([feature]) => String(feature)).sort()).toEqual(
      [
        'armor-of-shadows',
        'beast-speech',
        'eldritch-sight',
        'fiendish-vigor',
        'mask-of-many-faces',
        'misty-visions',
        'ascendant-step',
        'otherworldly-leap',
        'whispers-of-the-grave',
        'chains-of-carceri',
        'master-of-myriad-forms',
        'visions-of-distant-realms',
      ]
        .map((slug) => `eldritch-invocation-${slug}`)
        .sort(),
    );
    for (const [feature, slug, castLevel] of atWill) {
      expect([feature, castLevel]).toEqual([feature, spell(String(slug)).level]);
      expect([feature, plainText(entry('feature', String(feature)))]).toEqual([feature, expect.stringMatching(/at will.*without expending a spell slot/)]);
    }
  });

  it('casts Infernal Legacy’s hellish rebuke as a 2nd-level spell', () => {
    const [grants] = entry('feature', 'tiefling-infernal-legacy').effects;
    expect(grants?.kind === 'spells' && grants.spells.map((grant) => [grant.spell, grant.freeCasts?.castLevel])).toEqual([
      ['thaumaturgy', undefined],
      ['hellish-rebuke', 2],
      ['darkness', undefined],
    ]);
  });
});

describe('the SRD 5.1 effects', () => {
  const effectsOf = (slug: string) => entry('feature', slug).effects;

  it('adds Charisma to eldritch blast and Intelligence to evocation damage', () => {
    expect(effectsOf('eldritch-invocation-agonizing-blast')).toEqual([
      { kind: 'bonus', to: 'spellDamage', spell: 'eldritch-blast', value: { kind: 'abilityModifier', ability: 'cha' } },
    ]);
    expect(effectsOf('empowered-evocation')).toEqual([
      { kind: 'bonus', to: 'spellDamage', school: 'evocation', value: { kind: 'abilityModifier', ability: 'int' } },
    ]);
  });

  it("adds 2 + the spell's level to healing spells and takes the highest healing dice (Disciple of Life, Supreme Healing)", () => {
    expect(effectsOf('disciple-of-life')).toEqual([{ kind: 'bonus', to: 'spellHealing', value: { kind: 'fixed', value: 2 }, plusSpellLevel: true }]);
    expect(effectsOf('supreme-healing')).toEqual([{ kind: 'maxHealingDice' }]);
    expect(effectsOf('blessed-healer')).toEqual([]);
  });

  const resourceIds = (type: EntryType, slug: string) =>
    effectListsOf(entry(type, slug)).flatMap((list) =>
      list.flatMap((effect) => {
        if (effect.kind === 'resource') {
          return [effect.id];
        }
        // A spell choice with free casts gives each picked spell its resource, so the id depends on the pick.
        if (effect.kind === 'choose' && effect.of.type === 'spell' && effect.of.freeCasts !== undefined) {
          return ['spell:*'];
        }
        return effect.kind === 'spells'
          ? effect.spells.flatMap((grant) => (grant.freeCasts === undefined ? [] : [`spell:${grant.spell}`]))
          : [];
      }),
    );
  type LevelRow = { level: number; class: { index: string }; subclass?: unknown; class_specific?: Record<string, unknown> };
  const column = (classIndex: string, key: string) =>
    (levelRows as LevelRow[])
      .filter((row) => row.class.index === classIndex && row.subclass === undefined)
      .sort((a, b) => a.level - b.level)
      .map((row) => row.class_specific?.[key]);

  it('reads as format 4, version 31, and its references resolve', () => {
    expect(pack.formatVersion).toBe(4);
    expect(pack.version).toBe(31);
    expect(coreRulesProblems([pack])).toEqual([]);
  });

  it('gives back slots and uses on the lines whose text regains them, without the old Slot levels notes', () => {
    const regains = libraryEntriesOf(pack).flatMap(({ id, entry }) =>
      entry.effects.flatMap((effect) => (effect.kind === 'action' && effect.regain !== undefined ? [[id, effect]] : [])),
    );
    const recovery = (id: string) => ({
      kind: 'action',
      type: 'free',
      uses: `#${id}`,
      regain: { kind: 'slots', levels: { kind: 'level', divide: 2, round: 'up' }, maxLevel: { kind: 'fixed', value: 5 }, afterShortRest: true },
    });
    const onInitiative = (resource: string, amount: number) => ({
      kind: 'action',
      type: 'free',
      regain: { kind: 'resource', resource, amount, onInitiative: 'noneLeft' },
    });
    expect(regains).toEqual([
      ['srd-5.1:feature:superior-inspiration', onInitiative('bardic-inspiration-d6#bardic-inspiration', 1)],
      ['srd-5.1:feature:natural-recovery', recovery('natural-recovery')],
      ['srd-5.1:feature:perfect-self', onInitiative('ki#ki', 4)],
      [
        'srd-5.1:feature:flexible-casting-creating-spell-slots',
        {
          kind: 'action',
          type: 'bonus',
          regain: { kind: 'slots', count: 1, price: { resource: 'font-of-magic#sorcery-points', perLevel: [2, 3, 5, 6, 7] } },
        },
      ],
      [
        'srd-5.1:feature:flexible-casting-converting-spell-slot',
        { kind: 'action', type: 'bonus', regain: { kind: 'fromSlot', resource: 'font-of-magic#sorcery-points' } },
      ],
      [
        'srd-5.1:feature:eldritch-master',
        { kind: 'action', type: 'action', uses: '#eldritch-master', regain: { kind: 'slots', of: 'pact', all: true } },
      ],
      ['srd-5.1:feature:arcane-recovery', recovery('arcane-recovery')],
      [
        'srd-5.1:magic-item:pearl-of-power',
        { kind: 'action', type: 'action', uses: '#daily', regain: { kind: 'slots', count: 1, maxLevel: { kind: 'fixed', value: 3 } } },
      ],
    ]);
    for (const slug of ['natural-recovery', 'arcane-recovery']) {
      expect(effectsOf(slug).filter((effect) => effect.kind === 'note')).toEqual([]);
    }
  });

  it('binds the rage benefits, Frenzy and Mindless Rage to the raging state, which ends on unconscious, and Dragon Wings to its own (pages 8-9, 45)', () => {
    const whileRaging = { state: '#raging', when: 'noHeavyArmor' };
    expect(effectsOf('rage')).toEqual([
      expect.objectContaining({ kind: 'resource', id: 'rage' }),
      { kind: 'state', id: 'raging', name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] },
      { kind: 'action', type: 'bonus', uses: '#rage', starts: '#raging' },
      { kind: 'advantage', on: 'check', ability: 'str', ...whileRaging },
      { kind: 'advantage', on: 'save', ability: 'str', ...whileRaging },
      { kind: 'bonus', to: 'damage', value: { kind: 'perLevel', values: column('barbarian', 'rage_damage_bonus') }, weapon: 'strengthMelee', ...whileRaging },
      { kind: 'resistance', damage: 'bludgeoning', ...whileRaging },
      { kind: 'resistance', damage: 'piercing', ...whileRaging },
      { kind: 'resistance', damage: 'slashing', ...whileRaging },
      expect.objectContaining({ kind: 'note', label: 'Rage damage' }),
    ]);
    expect(effectsOf('frenzy')).toEqual([{ kind: 'action', type: 'bonus', state: 'rage#raging' }]);
    expect(effectsOf('mindless-rage')).toEqual([
      { kind: 'immunity', to: 'charmed', state: 'rage#raging' },
      { kind: 'immunity', to: 'frightened', state: 'rage#raging' },
    ]);
    expect(effectsOf('dragon-wings')).toEqual([
      { kind: 'state', id: 'wings', name: 'Dragon Wings', lasts: 'Until dismissed', when: 'noArmor', unlessMadeFor: true },
      { kind: 'action', type: 'bonus', starts: '#wings' },
      { kind: 'speed', mode: 'fly', set: 'walk', state: '#wings' },
    ]);
  });

  it('widens the warlock list with the Fiend Expanded Spells (page 50)', () => {
    expect(entry('subclass', 'fiend').effects).toEqual([
      {
        kind: 'spellList',
        spells: [
          'burning-hands',
          'command',
          'blindness-deafness',
          'scorching-ray',
          'fireball',
          'stinking-cloud',
          'fire-shield',
          'wall-of-fire',
          'flame-strike',
          'hallow',
        ],
      },
    ]);
  });

  it('gives Dueling its +2 damage for a melee weapon in one hand and no other weapon (pages 24, 31, 36)', () => {
    for (const slug of ['fighter-fighting-style-dueling', 'fighting-style-dueling', 'ranger-fighting-style-dueling']) {
      expect(effectsOf(slug)).toEqual([{ kind: 'bonus', to: 'damage', value: { kind: 'fixed', value: 2 }, weapon: 'oneHandedMelee', when: 'oneWeapon' }]);
    }
  });

  it('gives the immunities the text states without a condition, and climbing speeds equal to the walking speed', () => {
    const immunities = libraryEntriesOf(pack).flatMap(({ id, entry }) =>
      entry.effects.flatMap((effect) => (effect.kind === 'immunity' && effect.state === undefined ? [[id, effect.to]] : [])),
    );
    expect(immunities).toEqual([
      ['srd-5.1:feature:natures-ward', 'poison'],
      ['srd-5.1:feature:natures-ward', 'disease'],
      ['srd-5.1:feature:purity-of-body', 'disease'],
      ['srd-5.1:feature:purity-of-body', 'poison'],
      ['srd-5.1:feature:divine-health', 'disease'],
      ['srd-5.1:magic-item:brooch-of-shielding', 'magic missile damage'],
      ['srd-5.1:magic-item:periapt-of-health', 'disease'],
      ['srd-5.1:magic-item:periapt-of-proof-against-poison', 'poisoned'],
      ['srd-5.1:magic-item:periapt-of-proof-against-poison', 'poison'],
    ]);
    const speeds = libraryEntriesOf(pack).flatMap(({ id, entry }) =>
      entry.effects.flatMap((effect) => (effect.kind === 'speed' && effect.mode !== 'walk' && effect.state === undefined ? [[id, effect.mode, effect.set]] : [])),
    );
    expect(speeds).toEqual([
      ['srd-5.1:magic-item:cloak-of-arachnida', 'climb', 'walk'],
      ['srd-5.1:magic-item:cloak-of-the-manta-ray', 'swim', 60],
      ['srd-5.1:magic-item:ring-of-swimming', 'swim', 40],
      ['srd-5.1:magic-item:slippers-of-spider-climbing', 'climb', 'walk'],
    ]);
  });

  it("makes the cleric's and the paladin's Channel Divinity one pool (page 57)", () => {
    const shared = libraryEntriesOf(pack).flatMap(({ id, entry }) =>
      effectListsOf(entry).flatMap((list) => list.flatMap((effect) => (effect.kind === 'resource' && effect.sharedAs !== undefined ? [[id, effect.id, effect.sharedAs]] : []))),
    );
    expect(shared).toEqual([
      ['srd-5.1:feature:channel-divinity-1-rest', 'channel-divinity', 'channel-divinity'],
      ['srd-5.1:feature:channel-divinity', 'channel-divinity', 'channel-divinity'],
    ]);
  });

  it('needs the holder conscious for the save bonuses of Aura of Protection and the held Staff of Power, not the worn items', () => {
    const saves = libraryEntriesOf(pack).flatMap(({ id, entry }) =>
      effectListsOf(entry).flatMap((list) => list.flatMap((effect) => (effect.kind === 'bonus' && effect.to === 'save' ? [[id, effect.when ?? null]] : []))),
    );
    expect(saves).toEqual([
      ['srd-5.1:feature:aura-of-protection', 'conscious'],
      ['srd-5.1:magic-item:cloak-of-protection', null],
      ['srd-5.1:magic-item:luck-blade', null],
      ['srd-5.1:magic-item:ring-of-protection', null],
      ['srd-5.1:magic-item:robe-of-stars', null],
      ['srd-5.1:magic-item:staff-of-power', 'conscious'],
      ['srd-5.1:magic-item:stone-of-good-luck-luckstone', null],
    ]);
  });

  it('gives the wizard a spellbook of six spells at 1st level and two more per level (pages 52-53)', () => {
    const wizard = pack.entries.classes.find((classEntry) => classEntry.id === 'srd-5.1:class:wizard');
    expect(wizard?.progression.spellcasting).toMatchObject({ spellsKnown: null, prepares: 'abilityPlusLevel', book: { start: 6, perLevel: 2 } });
    const others = pack.entries.classes.filter((classEntry) => classEntry !== wizard && classEntry.progression.spellcasting?.book !== undefined);
    expect(others).toEqual([]);
  });

  it('gives every class its progression from the class defaults', () => {
    expect(pack.entries.classes.map((classEntry) => classEntry.id.slice('srd-5.1:class:'.length))).toEqual(
      Object.keys(CLASS_DEFAULTS),
    );
    for (const classEntry of pack.entries.classes) {
      expect(classEntry.progression).toEqual(CLASS_DEFAULTS[classEntry.id.slice('srd-5.1:class:'.length)]);
    }
  });

  it('has effects or a text-only reason on every class and subclass feature, never both', () => {
    const levelled = pack.entries.features.filter(
      (feature) => feature.owner.type === 'class' || feature.owner.type === 'subclass',
    );
    expect(levelled).toHaveLength(407);
    const slugOf = (feature: { id: string }) => feature.id.slice('srd-5.1:feature:'.length);
    expect(
      levelled
        .filter((feature) => feature.effects.length > 0 === (TEXT_ONLY[slugOf(feature)] !== undefined))
        .map(slugOf),
    ).toEqual([]);
  });

  it('gives the cleric its Channel Divinity, Turn Undead, Destroy Undead and Divine Intervention (pages 15-17)', () => {
    const cleric = entry('class', 'cleric');
    expect(cleric.effects).toEqual([]);
    expect(cleric.progression).toMatchObject({ saves: ['wis', 'cha'], subclassLevel: 1, spellcasting: { ability: 'wis' } });
    expect(effectsOf('channel-divinity-1-rest')).toEqual([
      {
        kind: 'resource',
        id: 'channel-divinity',
        name: 'Channel Divinity',
        max: { kind: 'perLevel', values: [0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3] },
        recovery: { on: 'shortRest', amount: { kind: 'all' } },
        sharedAs: 'channel-divinity',
      },
    ]);
    expect(effectsOf('channel-divinity-turn-undead')).toEqual([
      { kind: 'action', type: 'action', uses: 'channel-divinity-1-rest#channel-divinity' },
    ]);
    expect(effectsOf('destroy-undead-cr-1-2-or-below')).toEqual([
      {
        kind: 'note',
        label: 'Destroy Undead',
        perLevel: [
          ...Array<string>(7).fill('CR 1/2'),
          ...Array<string>(3).fill('CR 1'),
          ...Array<string>(3).fill('CR 2'),
          ...Array<string>(3).fill('CR 3'),
          ...Array<string>(4).fill('CR 4'),
        ],
      },
    ]);
    expect(effectsOf('divine-intervention')).toEqual([
      {
        kind: 'resource',
        id: 'divine-intervention',
        name: 'Divine Intervention',
        max: { kind: 'fixed', value: 1 },
        recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
      },
      { kind: 'action', type: 'action', uses: '#divine-intervention' },
    ]);
    expect(effectsOf('channel-divinity-2-rest')).toEqual([]);
  });

  it('gives the Life Domain its spells, heavy armour, Preserve Life and Divine Strike (page 17)', () => {
    const always = (spell: string, from: number) => ({ spell, from, prepared: 'always' });
    expect(entry('subclass', 'life')).toMatchObject({
      spellcasting: null,
      effects: [
        {
          kind: 'spells',
          ability: 'spellcasting',
          spells: [
            always('bless', 1),
            always('cure-wounds', 1),
            always('lesser-restoration', 3),
            always('spiritual-weapon', 3),
            always('beacon-of-hope', 5),
            always('revivify', 5),
            always('death-ward', 7),
            always('guardian-of-faith', 7),
            always('mass-cure-wounds', 9),
            always('raise-dead', 9),
          ],
        },
      ],
    });
    expect(effectsOf('bonus-proficiency')).toEqual([{ kind: 'proficiency', type: 'armor', armor: 'heavy' }]);
    expect(effectsOf('channel-divinity-preserve-life')).toEqual([
      { kind: 'action', type: 'action', uses: 'channel-divinity-1-rest#channel-divinity' },
    ]);
    expect(effectsOf('divine-strike')).toEqual([
      { kind: 'note', label: 'Divine Strike', perLevel: [...Array<string>(13).fill('1d8'), ...Array<string>(7).fill('2d8')] },
    ]);
  });

  it('gives the elf its Dexterity, speed, languages, Keen Senses and darkvision (page 4)', () => {
    expect(entry('race', 'elf')).toMatchObject({
      size: 'medium',
      effects: [
        { kind: 'abilityBonus', ability: 'dex', bonus: 2 },
        { kind: 'speed', mode: 'walk', set: 30 },
        { kind: 'proficiency', type: 'language', language: 'common' },
        { kind: 'proficiency', type: 'language', language: 'elvish' },
      ],
    });
    expect(effectsOf('elf-keen-senses')).toEqual([{ kind: 'proficiency', type: 'skill', skill: 'perception' }]);
    expect(effectsOf('elf-darkvision')).toEqual([{ kind: 'sense', sense: 'darkvision', range: 60 }]);
    expect(effectsOf('elf-fey-ancestry')).toEqual([{ kind: 'advantage', on: 'save', against: 'against being charmed' }]);
    expect(effectsOf('elf-trance')).toEqual([]);
  });

  it('gives the high elf its Intelligence, weapons, wizard cantrip and extra language (page 4)', () => {
    expect(entry('subrace', 'high-elf')).toMatchObject({
      size: null,
      effects: [{ kind: 'abilityBonus', ability: 'int', bonus: 1 }],
    });
    expect(effectsOf('high-elf-elf-weapon-training')).toEqual(
      ['longsword', 'shortsword', 'shortbow', 'longbow'].map((weapon) => ({ kind: 'proficiency', type: 'weapon', weapon })),
    );
    expect(effectsOf('high-elf-cantrip')).toEqual([
      {
        kind: 'choose',
        id: 'cantrip',
        count: { kind: 'fixed', value: 1 },
        of: { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' },
      },
    ]);
    expect(effectsOf('high-elf-extra-language')).toEqual([
      { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 1 }, of: { type: 'language', from: 'any' } },
    ]);
  });

  it('gives the Acolyte its skills, two languages and its feature (page 61)', () => {
    expect(entry('background', 'acolyte').effects).toEqual([
      { kind: 'proficiency', type: 'skill', skill: 'insight' },
      { kind: 'proficiency', type: 'skill', skill: 'religion' },
      { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 2 }, of: { type: 'language', from: 'any' } },
      { kind: 'feature', feature: 'acolyte-shelter-of-the-faithful' },
    ]);
  });

  it('gives Grappler its Strength prerequisite (page 75)', () => {
    expect(entry('feat', 'grappler').requires).toEqual({ abilities: [{ ability: 'str', min: 13 }] });
  });

  it('offers spells of any class where the SRD does (Pact of the Tome page 48, Additional Magical Secrets page 13)', () => {
    expect(effectsOf('pact-of-the-tome')).toEqual([
      {
        kind: 'choose',
        id: 'cantrips',
        count: { kind: 'fixed', value: 3 },
        of: { type: 'spell', from: { maxLevel: 0 }, prepared: 'known', ability: 'spellcasting' },
      },
    ]);
    expect(effectsOf('additional-magical-secrets')).toEqual([
      {
        kind: 'choose',
        id: 'spells',
        count: { kind: 'fixed', value: 2 },
        of: { type: 'spell', from: { maxLevel: 3 }, prepared: 'known', ability: 'spellcasting' },
      },
    ]);
    expect(effectsOf('magical-secrets-1')).toEqual([]);
  });

  it('makes each Mystic Arcanum a warlock spell of exactly its level with one free cast per long rest (page 48)', () => {
    expect(effectsOf('mystic-arcanum-7th-level')).toEqual([
      {
        kind: 'choose',
        id: 'arcanum',
        count: { kind: 'fixed', value: 1 },
        of: {
          type: 'spell',
          from: { list: 'warlock', minLevel: 7, maxLevel: 7 },
          prepared: 'known',
          ability: 'spellcasting',
          freeCasts: { max: { kind: 'perLevel', values: column('warlock', 'mystic_arcanum_level_7') }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
        },
      },
    ]);
  });

  it('makes Spell Mastery and Signature Spells wizard spells of exactly their levels (pages 53-54)', () => {
    const wizardSpell = (id: string, count: number, level: number) => ({
      kind: 'choose',
      id,
      count: { kind: 'fixed', value: count },
      of: { type: 'spell', from: { list: 'wizard', minLevel: level, maxLevel: level }, prepared: 'known', ability: 'spellcasting' },
    });
    expect(effectsOf('spell-mastery')).toEqual([wizardSpell('first-level', 1, 1), wizardSpell('second-level', 1, 2)]);
    const signature = wizardSpell('signature-spells', 2, 3);
    expect(effectsOf('signature-spell')).toEqual([
      {
        ...signature,
        of: {
          ...signature.of,
          freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'shortRest', amount: { kind: 'all' } } },
        },
      },
    ]);
  });

  it('gives the Champion a critical range and Brutal Critical and Savage Attacks their extra dice', () => {
    expect(effectsOf('improved-critical')).toEqual([{ kind: 'criticalRange', min: 19 }]);
    expect(effectsOf('superior-critical')).toEqual([{ kind: 'criticalRange', min: 18 }]);
    const dice = [...Array<number>(8).fill(0), ...Array<number>(4).fill(1), ...Array<number>(4).fill(2), ...Array<number>(4).fill(3)];
    expect(effectsOf('brutal-critical-1-die')).toContainEqual({ kind: 'criticalDice', count: { kind: 'perLevel', values: dice } });
    expect(effectsOf('half-orc-savage-attacks')).toEqual([{ kind: 'criticalDice', count: { kind: 'fixed', value: 1 } }]);
  });

  it('gives Remarkable Athlete half the proficiency bonus rounded up on Strength, Dexterity and Constitution (page 25)', () => {
    const half = { kind: 'proficiencyBonus', divide: 2, round: 'up' };
    expect(effectsOf('remarkable-athlete')).toEqual([
      { kind: 'bonus', to: 'skill', ability: 'str', value: half, when: 'notProficient' },
      { kind: 'bonus', to: 'skill', ability: 'dex', value: half, when: 'notProficient' },
      { kind: 'bonus', to: 'skill', ability: 'con', value: half, when: 'notProficient' },
      { kind: 'bonus', to: 'initiative', value: half },
    ]);
  });

  it('makes all eight Metamagic options children of Metamagic, Twinned Spell too (page 44)', () => {
    const options = ['careful', 'distant', 'empowered', 'extended', 'heightened', 'quickened', 'subtle', 'twinned'];
    expect(options.map((option) => entry('feature', `metamagic-${option}-spell`).parent)).toEqual(options.map(() => 'metamagic-1'));
  });

  it('offers Metamagic as one choice of two options, three from 10th and four from 17th (page 44)', () => {
    expect(effectsOf('metamagic-1')).toEqual([
      {
        kind: 'choose',
        id: 'option',
        count: {
          kind: 'perLevel',
          values: [0, 0, ...Array<number>(7).fill(2), ...Array<number>(7).fill(3), ...Array<number>(4).fill(4)],
        },
        of: { type: 'feature', from: 'children' },
      },
    ]);
    expect(effectsOf('metamagic-2')).toEqual([]);
    expect(effectsOf('metamagic-3')).toEqual([]);
  });

  it("offers the Champion's Additional Fighting Style the fighter's Fighting Style options (page 25)", () => {
    expect(effectsOf('additional-fighting-style')).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: { childrenOf: 'fighter-fighting-style' } } },
    ]);
  });

  it('reads the class tables of 5e-bits Levels for resources, notes and choices', () => {
    const resourceOf = (slug: string, id: string) =>
      effectsOf(slug).find((effect) => effect.kind === 'resource' && effect.id === id);
    expect(resourceOf('ki', 'ki')).toMatchObject({ max: { values: column('monk', 'ki_points') }, pool: true });
    expect(resourceOf('font-of-magic', 'sorcery-points')).toMatchObject({
      max: { values: column('sorcerer', 'sorcery_points') },
    });
    expect(resourceOf('rage', 'rage')).toMatchObject({
      max: { values: [...column('barbarian', 'rage_count').slice(0, 19), 0] },
    });
    expect(effectsOf('martial-arts')).toContainEqual({
      kind: 'note',
      label: MARTIAL_ARTS_NOTE,
      perLevel: [
        ...Array<string>(4).fill('1d4'),
        ...Array<string>(6).fill('1d6'),
        ...Array<string>(6).fill('1d8'),
        ...Array<string>(4).fill('1d10'),
      ],
    });
    expect(effectsOf('eldritch-invocations')).toEqual([
      {
        kind: 'choose',
        id: 'invocations',
        count: { kind: 'perLevel', values: column('warlock', 'invocations_known') },
        of: { type: 'feature', from: 'children' },
        swap: 'eachLevel',
      },
    ]);
  });

  it('names the first row of a per-level feature by its heading, not its first level, and keeps its id', () => {
    const expected = {
      'brutal-critical-1-die': 'Brutal Critical',
      'bardic-inspiration-d6': 'Bardic Inspiration',
      'song-of-rest-d6': 'Song of Rest',
      'channel-divinity-1-rest': 'Channel Divinity',
      'channel-divinity': 'Channel Divinity',
      'destroy-undead-cr-1-2-or-below': 'Destroy Undead',
      'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed': 'Wild Shape',
      'action-surge-1-use': 'Action Surge',
      'indomitable-1-use': 'Indomitable',
      'favored-enemy-1-type': 'Favored Enemy',
      'natural-explorer-1-terrain-type': 'Natural Explorer',
    };
    const names = Object.fromEntries(Object.keys(expected).map((slug) => [slug, entry('feature', slug).name]));
    expect(names).toEqual(expected);
    expect(entry('feature', 'channel-divinity-2-rest').name).toBe('Channel Divinity (2/rest)');
  });

  it('starts a beast shape that follows the Beast Shapes table, where 5e-bits has CR 1 a level early (page 20)', () => {
    expect(effectsOf('wild-shape-cr-1-4-or-below-no-flying-or-swim-speed')).toEqual([
      {
        kind: 'resource',
        id: 'wild-shape',
        name: 'Wild Shape',
        max: { kind: 'perLevel', values: [0, ...Array<number>(18).fill(2), 0] },
        recovery: { on: 'shortRest', amount: { kind: 'all' } },
      },
      {
        kind: 'state',
        id: 'beast-shape',
        name: 'Wild Shape',
        endsOn: ['unconscious', 'zeroHitPoints'],
        pick: {
          id: 'beast',
          of: {
            type: 'creature',
            creatures: { types: ['beast'], maxChallenge: ['1/4', '1/4', '1/4', '1/2', '1/2', '1/2', '1/2', '1'], swimFrom: 4, flyFrom: 8, swarms: false },
          },
        },
      },
      { kind: 'action', type: 'action', uses: '#wild-shape', starts: '#beast-shape' },
      {
        kind: 'note',
        label: 'Lasts',
        perLevel: ['0 hours', '1 hour', '1 hour', '2 hours', '2 hours', '3 hours', '3 hours', '4 hours', '4 hours', '5 hours', '5 hours', '6 hours', '6 hours', '7 hours', '7 hours', '8 hours', '8 hours', '9 hours', '9 hours', '10 hours'],
      },
    ]);
  });

  it('gives weapons and armour their table numbers (pages 63-66)', () => {
    expect(entry('item', 'rapier').weapon).toEqual({
      class: 'martial',
      range: 'melee',
      damage: { dice: '1d8', type: 'piercing' },
      versatile: null,
      properties: ['finesse'],
      reach: null,
      bonus: 0,
      base: null,
    });
    expect(entry('item', 'crossbow-light').weapon).toMatchObject({ reach: { normal: 80, long: 320 }, range: 'ranged' });
    expect(entry('item', 'leather-armor').armor).toEqual({
      category: 'light',
      base: 11,
      dexBonus: true,
      maxDex: null,
      strength: null,
      stealthDisadvantage: false,
      bonus: 0,
    });
    expect(entry('item', 'leather-armor').weapon).toBeNull();
  });

  it('gives magic weapons and armour their base item and +N, or a +N bonus on the item', () => {
    expect(entry('magic-item', 'sun-blade').weapon).toMatchObject({
      damage: { dice: '1d8', type: 'radiant' },
      properties: ['versatile', 'finesse'],
      bonus: 2,
      base: 'longsword',
    });
    expect(entry('magic-item', 'dagger-of-venom').weapon).toMatchObject({ base: 'dagger', bonus: 1 });
    expect(entry('item', 'longsword').weapon?.base).toBeNull();
    expect(entry('magic-item', 'defender').weapon).toBeNull();
    expect(entry('magic-item', 'elven-chain').armor).toMatchObject({ category: 'medium', base: 13, bonus: 1 });
    expect(entry('magic-item', 'armor-3')).toMatchObject({
      armor: null,
      effects: [{ kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 3 } }],
    });
    expect(entry('magic-item', 'weapon-2').effects).toEqual([
      { kind: 'bonus', to: 'attack', value: { kind: 'fixed', value: 2 }, weapon: 'thisItem' },
      { kind: 'bonus', to: 'damage', value: { kind: 'fixed', value: 2 }, weapon: 'thisItem' },
    ]);
    expect(entry('magic-item', 'wand-of-the-war-mage-2').effects).toEqual([
      { kind: 'bonus', to: 'spellAttack', value: { kind: 'fixed', value: 2 } },
    ]);
    expect(entry('magic-item', 'ring-of-protection').effects).toEqual([
      { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } },
      { kind: 'bonus', to: 'save', value: { kind: 'fixed', value: 1 } },
    ]);
    expect(entry('magic-item', 'belt-of-giant-strength-storm').effects).toEqual([
      { kind: 'abilityMinimum', ability: 'str', value: 29 },
    ]);
  });

  it('gives the Belt of Dwarvenkind its Constitution, poison resistance, darkvision and Dwarvish (page 211)', () => {
    expect(entry('magic-item', 'belt-of-dwarvenkind').effects).toEqual([
      { kind: 'abilityBonus', ability: 'con', bonus: 2, max: 20 },
      { kind: 'advantage', on: 'skill', skill: 'persuasion', against: 'to interact with dwarves' },
      { kind: 'advantage', on: 'save', against: 'against poison' },
      { kind: 'resistance', damage: 'poison' },
      { kind: 'sense', sense: 'darkvision', range: 60 },
      { kind: 'proficiency', type: 'language', language: 'dwarvish' },
    ]);
    expect(entry('magic-item', 'ring-of-swimming').effects).toEqual([{ kind: 'speed', mode: 'swim', set: 40 }]);
    expect(entry('magic-item', 'robe-of-eyes').effects).toEqual([
      { kind: 'sense', sense: 'darkvision', range: 120 },
      { kind: 'advantage', on: 'skill', skill: 'perception', against: 'that rely on sight' },
    ]);
  });

  it('gives the Ring of Fire Elemental Command fire resistance and advantage against fire elementals (pages 235-236)', () => {
    expect(entry('magic-item', 'ring-of-elemental-command-fire').effects).toEqual([
      { kind: 'advantage', on: 'attack', against: 'against fire elementals' },
      { kind: 'resistance', damage: 'fire' },
    ]);
  });

  it('marks the advantage and disadvantage the SRD gives the character, as text conditions where the sheet cannot check them', () => {
    expect(effectsOf('danger-sense')).toEqual([
      { kind: 'advantage', on: 'save', ability: 'dex', against: "against effects you can see, unless you're blinded, deafened or incapacitated" },
    ]);
    expect(effectsOf('feral-instinct')).toEqual([{ kind: 'advantage', on: 'initiative' }]);
    expect(effectsOf('reckless-attack')).toEqual([
      { kind: 'state', id: 'reckless', name: 'Reckless Attack', lasts: 'This turn' },
      { kind: 'action', type: 'free', starts: '#reckless' },
      { kind: 'advantage', on: 'attack', weapon: 'strengthMelee', state: '#reckless' },
    ]);
    expect(effectsOf('countercharm')).toEqual([
      { kind: 'state', id: 'performance', name: 'Countercharm', lasts: 'Until the end of your next turn', endsOn: ['incapacitated'] },
      { kind: 'action', type: 'action', starts: '#performance' },
      { kind: 'advantage', on: 'save', against: 'against being frightened or charmed', state: '#performance' },
    ]);
    expect(effectsOf('holy-nimbus')).toContainEqual({ kind: 'advantage', on: 'save', against: 'against spells cast by fiends or undead', state: '#nimbus' });
    expect(effectsOf('gnome-cunning')).toEqual(
      ['int', 'wis', 'cha'].map((ability) => ({ kind: 'advantage', on: 'save', ability, against: 'against magic' })),
    );
    expect(effectsOf('dwarf-dwarven-resilience')).toEqual([
      { kind: 'advantage', on: 'save', against: 'against poison' },
      { kind: 'resistance', damage: 'poison' },
    ]);
    expect(effectsOf('halfling-brave')).toEqual([{ kind: 'advantage', on: 'save', against: 'against being frightened' }]);
    expect(effectsOf('half-elf-fey-ancestry')).toEqual([{ kind: 'advantage', on: 'save', against: 'against being charmed' }]);
    expect(effectsOf('defensive-tactics-steel-will')).toEqual([{ kind: 'advantage', on: 'save', against: 'against being frightened' }]);
    expect(effectsOf('supreme-sneak')).toEqual([
      { kind: 'advantage', on: 'skill', skill: 'stealth', against: 'if you move no more than half your speed on the same turn' },
    ]);
    expect(effectsOf('favored-enemy-1-type')).toContainEqual({ kind: 'advantage', on: 'skill', skill: 'survival', against: 'to track your favoured enemies' });
    expect(effectsOf('druid-lands-stride')).toEqual(effectsOf('ranger-lands-stride'));
    expect(entry('feat', 'grappler').effects).toEqual([{ kind: 'advantage', on: 'attack', against: 'against a creature you are grappling' }]);
    expect(effectsOf('halfling-lucky')).toEqual([]);
    expect(effectsOf('dwarf-stonecunning')).toEqual([]);
    expect(entry('magic-item', 'cloak-of-the-bat').effects).toContainEqual({ kind: 'advantage', on: 'skill', skill: 'stealth' });
    expect(entry('magic-item', 'dragon-scale-mail-red').effects).toContainEqual({
      kind: 'advantage',
      on: 'save',
      against: 'against the Frightful Presence and breath weapons of dragons',
    });
    expect(entry('magic-item', 'oathbow').effects).toEqual([
      { kind: 'advantage', on: 'attack', weapon: 'thisItem', against: 'against your sworn enemy' },
      { kind: 'disadvantage', on: 'attack', against: 'with other weapons while your sworn enemy lives' },
    ]);
  });

  // Each row of scripts/srd/resources.md and the entry resources that cover it. Charges rows are covered by
  // the item's charges; text-only rows by their reason.
  const covers = (type: EntryType, slug: string, ...ids: string[]) => ({ type, slug, ids });
  const feature = (slug: string, ...ids: string[]) => covers('feature', slug, ...ids);
  const item = (slug: string, ...ids: string[]) => covers('magic-item', slug, ...ids);
  const COVERAGE: Readonly<Record<string, ReturnType<typeof covers>>> = {
    'Rage | Barbarian 1': feature('rage', 'rage'),
    'Bardic Inspiration | Bard 1': feature('bardic-inspiration-d6', 'bardic-inspiration'),
    'Channel Divinity | Cleric 2': feature('channel-divinity-1-rest', 'channel-divinity'),
    'Divine Intervention | Cleric 10': feature('divine-intervention', 'divine-intervention'),
    'Wild Shape | Druid 2': feature('wild-shape-cr-1-4-or-below-no-flying-or-swim-speed', 'wild-shape'),
    'Natural Recovery | Druid, Circle of the Land 2': feature('natural-recovery', 'natural-recovery'),
    'Second Wind | Fighter 1': feature('second-wind', 'second-wind'),
    'Action Surge | Fighter 2': feature('action-surge-1-use', 'action-surge'),
    'Indomitable | Fighter 9': feature('indomitable-1-use', 'indomitable'),
    'Ki | Monk 2': feature('ki', 'ki'),
    'Wholeness of Body | Monk, Way of the Open Hand 6': feature('wholeness-of-body', 'wholeness-of-body'),
    'Divine Sense | Paladin 1': feature('divine-sense', 'divine-sense'),
    'Lay on Hands | Paladin 1': feature('lay-on-hands', 'lay-on-hands'),
    'Channel Divinity | Paladin 3': feature('channel-divinity', 'channel-divinity'),
    'Cleansing Touch | Paladin 14': feature('cleansing-touch', 'cleansing-touch'),
    'Holy Nimbus | Paladin, Oath of Devotion 20': feature('holy-nimbus', 'holy-nimbus'),
    'Stroke of Luck | Rogue 20': feature('stroke-of-luck', 'stroke-of-luck'),
    'Sorcery points | Sorcerer 2': feature('font-of-magic', 'sorcery-points'),
    'Mystic Arcanum | Warlock 11': feature('mystic-arcanum-6th-level', 'spell:*'),
    'Mystic Arcanum | Warlock 13': feature('mystic-arcanum-7th-level', 'spell:*'),
    'Mystic Arcanum | Warlock 15': feature('mystic-arcanum-8th-level', 'spell:*'),
    'Mystic Arcanum | Warlock 17': feature('mystic-arcanum-9th-level', 'spell:*'),
    'Eldritch Master | Warlock 20': feature('eldritch-master', 'eldritch-master'),
    'Bewitching Whispers | Warlock 7': feature('eldritch-invocation-bewitching-whispers', 'compulsion'),
    'Dreadful Word | Warlock 7': feature('eldritch-invocation-dreadful-word', 'confusion'),
    'Minions of Chaos | Warlock 9': feature('eldritch-invocation-minions-of-chaos', 'conjure-elemental'),
    'Mire the Mind | Warlock 5': feature('eldritch-invocation-mire-the-mind', 'slow'),
    'Sculptor of Flesh | Warlock 7': feature('eldritch-invocation-sculptor-of-flesh', 'polymorph'),
    'Sign of Ill Omen | Warlock 5': feature('eldritch-invocation-sign-of-ill-omen', 'bestow-curse'),
    'Thief of Five Fates | Warlock 2': feature('eldritch-invocation-thief-of-five-fates', 'bane'),
    "Dark One's Own Luck | Warlock, The Fiend 6": feature('dark-ones-own-luck', 'dark-ones-own-luck'),
    'Hurl Through Hell | Warlock, The Fiend 14': feature('hurl-through-hell', 'hurl-through-hell'),
    'Arcane Recovery | Wizard 1': feature('arcane-recovery', 'arcane-recovery'),
    'Signature Spells | Wizard 20': feature('signature-spell', 'spell:*'),
    'Overchannel | Wizard, School of Evocation 14': feature('overchannel', 'overchannel'),
    'Breath Weapon | Dragonborn, level 1': feature('dragonborn-breath-weapon', 'breath-weapon'),
    'Relentless Endurance | Half-Orc, level 1': feature('half-orc-relentless-endurance', 'relentless-endurance'),
    'Infernal Legacy | Tiefling, character level 3': feature('tiefling-infernal-legacy', 'spell:hellish-rebuke'),
    'Infernal Legacy | Tiefling, character level 5': feature('tiefling-infernal-legacy', 'spell:darkness'),
    'Stars | Robe of Stars': item('robe-of-stars', 'stars'),
    'Uses | Chime of Opening': item('chime-of-opening', 'use'),
    'Hours | Figurine of Wondrous Power': item('figurine-of-wondrous-power-ivory-goats', 'traveling'),
    'Use | Figurine of Wondrous Power': item('figurine-of-wondrous-power-bronze-griffon', 'use'),
    'Use | Horn of Valhalla': item('horn-of-valhalla', 'use'),
    'Use | Rod of Security': item('rod-of-security', 'use'),
    'Use | Ring of Djinni Summoning': item('ring-of-djinni-summoning', 'use'),
    'Minutes | Boots of Speed': item('boots-of-speed', 'minutes'),
    'Free use | Ring of X-ray Vision': item('ring-of-x-ray-vision', 'daily'),
    'Once-per-dawn property | Representative': item('pearl-of-power', 'daily'),
    'Fuzzy objects | Bag of Tricks': item('bag-of-tricks', 'daily'),
    'Property uses | Rod of Lordly Might': item('rod-of-lordly-might', 'drain-life', 'paralyze', 'terrify'),
    'Property uses | Staff of Thunder and Lightning': item(
      'staff-of-thunder-and-lightning',
      'lightning',
      'thunder',
      'lightning-strike',
      'thunderclap',
      'thunder-and-lightning',
    ),
    'Use | Wind Fan': item('wind-fan', 'daily'),
  };
  const rows = readFileSync('scripts/srd/resources.md', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.startsWith('| ') && !line.startsWith('| Resource'))
    .map((line) => line.split('|').map((cell) => cell.trim()));
  const cut = (cell: string) => cell.split(/:| \(/)[0] ?? '';
  const keyOf = (resource: string, source: string) => `${cut(resource)} | ${cut(source)}`;
  const itemName = (name: string) => cut(name).toLowerCase();

  it('reads the rows of the resources document', () => {
    expect(rows).toHaveLength(109);
  });

  it.each(rows.map((cells) => [cells[1] ?? '', cells[2] ?? '']))(
    'covers the resource row "%s | %s" with a resource, charges or a text-only reason',
    (resource, source) => {
      const key = keyOf(resource, source);
      const reason = TEXT_ONLY_RESOURCES[key];
      if (reason !== undefined) {
        expect(reason).not.toBe('');
        return;
      }
      if (resource === 'Charges') {
        const found = pack.entries.magicItems.find((candidate) => itemName(candidate.name) === itemName(source));
        expect(found).toBeDefined();
        expect(found?.charges ?? null).not.toBeNull();
        return;
      }
      const coverage = COVERAGE[key];
      expect(coverage).toBeDefined();
      if (coverage !== undefined) {
        expect(resourceIds(coverage.type, coverage.slug)).toEqual(expect.arrayContaining(coverage.ids));
      }
    },
  );

  it('keeps a text-only reason only for rows the resources document has', () => {
    const keys = rows.map((cells) => keyOf(cells[1] ?? '', cells[2] ?? ''));
    expect(Object.keys(TEXT_ONLY_RESOURCES).filter((key) => !keys.includes(key))).toEqual([]);
  });

  it.each([
    'armor-of-invulnerability',
    'bowl-of-commanding-water-elementals',
    'brazier-of-commanding-fire-elementals',
    'cape-of-the-mountebank',
    'censer-of-controlling-air-elementals',
    'circlet-of-blasting',
    'cloak-of-arachnida',
    'cloak-of-the-bat',
    'crystal-ball-of-telepathy',
    'dagger-of-venom',
    'dragon-scale-mail',
    'helm-of-telepathy',
    'iron-bands-of-binding',
    'javelin-of-lightning',
    'luck-blade',
    'pearl-of-power',
    'plate-armor-of-etherealness',
    'rod-of-alertness',
    'rod-of-rulership',
    'staff-of-charming',
    'stone-of-controlling-earth-elementals',
  ])('gives %s, one of the once-per-dawn items, a dawn resource', (slug) => {
    expect(entry('magic-item', slug).effects).toContainEqual(
      expect.objectContaining({
        kind: 'resource',
        max: { kind: 'fixed', value: 1 },
        recovery: { on: 'dawn', amount: { kind: 'all' } },
      }),
    );
  });
});

describe('the SRD 5.1 creatures', () => {
  const creatures = pack.entries.creatures;
  const slugs = creatures.map((creature) => creature.id.slice(`${SRD_PACK_ID}:creature:`.length));

  it('are the beasts, the swarms of Tiny beasts, the four elementals and the Pact of the Chain forms', () => {
    expect(creatures).toHaveLength(105);
    expect(creatures.filter((creature) => creature.creatureType === 'beast' && creature.swarm === null)).toHaveLength(87);
    expect(creatures.filter((creature) => creature.swarm === 'tiny')).toHaveLength(10);
    expect(creatures.filter((creature) => creature.creatureType !== 'beast').map((creature) => creature.name)).toEqual([
      'Air Elemental',
      'Earth Elemental',
      'Fire Elemental',
      'Imp',
      'Pseudodragon',
      'Quasit',
      'Sprite',
      'Water Elemental',
    ]);
  });

  it('lets a druid be a wolf at 2nd but no swarm, flyer or swimmer, a swimmer from 4th and a flyer from 8th (page 20)', () => {
    const state = entry('feature', 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed').effects.find((effect) => effect.kind === 'state');
    const filter = state?.pick?.of.type === 'creature' ? state.pick.of.creatures : null;
    if (filter === null) {
      throw new Error('Wild Shape has no creature pick.');
    }
    const fitting = (level: number) =>
      libraryEntriesOf(pack).flatMap((each) => (each.type === 'creature' && creatureFits(each, filter, level) ? [each.entry] : []));
    const atSecond = fitting(2);
    expect(atSecond.map((creature) => creature.name)).toContain('Wolf');
    expect(atSecond.map((creature) => creature.name)).not.toContain('Swarm of Bats');
    expect(atSecond.filter((creature) => creature.speed.fly !== undefined || creature.speed.swim !== undefined)).toEqual([]);
    expect(fitting(4).some((creature) => creature.speed.swim !== undefined)).toBe(true);
    expect(fitting(4).some((creature) => creature.speed.fly !== undefined)).toBe(false);
    expect(fitting(8).some((creature) => creature.speed.fly !== undefined)).toBe(true);
    expect(fitting(20).filter((creature) => creature.swarm !== null)).toEqual([]);
  });

  // Each list as its text names the forms, with the slug where the name differs.
  it.each([
    ['find familiar spell (page 143)', plainText(entry('spell', 'find-familiar')), [
      'bat', 'cat', 'crab', ['frog (toad)', 'frog'], 'hawk', 'lizard', 'octopus', 'owl', 'poisonous snake',
      ['fish (quipper)', 'quipper'], 'rat', 'raven', 'sea horse', 'spider', 'weasel',
    ]],
    ['find steed spell (page 143)', plainText(entry('spell', 'find-steed')), ['warhorse', 'pony', 'camel', 'elk', 'mastiff']],
    ['Pact of the Chain (page 47)', plainText(entry('feature', 'pact-of-the-chain')), ['imp', 'pseudodragon', 'quasit', 'sprite']],
    ['Elder Shape of the test-extras pack', testExtrasFeatureText('hides-elder-shape'), ['earth elemental', 'fire elemental']],
  ] as const)('has every creature the %s names', (_, text, forms) => {
    for (const form of forms) {
      const [name, slug] = typeof form === 'string' ? [form, form.replaceAll(' ', '-')] : form;
      expect(text).toContain(name);
      expect(slugs).toContain(slug);
    }
  });

  it('gives find familiar and find steed their forms and rules, and Pact of the Chain its forms and reaction attack (pages 143, 47)', () => {
    const otherTypes = { rule: 'types', types: ['celestial', 'fey', 'fiend'] };
    expect(pack.entries.spells.filter((spell) => spell.summons !== undefined).map((spell) => spell.name)).toEqual(['Find Familiar', 'Find Steed']);
    expect(entry('spell', 'find-familiar').summons).toEqual({
      id: 'familiar',
      role: 'familiar',
      creatures: {
        slugs: ['bat', 'cat', 'crab', 'frog', 'hawk', 'lizard', 'octopus', 'owl', 'poisonous-snake', 'quipper', 'rat', 'raven', 'sea-horse', 'spider', 'weasel'],
      },
      rules: [otherTypes, { rule: 'noAttacks' }],
    });
    expect(entry('spell', 'find-steed').summons).toEqual({
      id: 'steed',
      role: 'steed',
      creatures: { slugs: ['warhorse', 'pony', 'camel', 'elk', 'mastiff'] },
      rules: [otherTypes, { rule: 'minScore', ability: 'int', value: 6 }],
    });
    expect(entry('feature', 'pact-of-the-chain').effects).toEqual([
      { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'find-familiar', prepared: 'known' }] },
      { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'widen', creatures: { slugs: ['imp', 'pseudodragon', 'quasit', 'sprite'] } },
      { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'reactionAttack' },
    ]);
  });

  it('has the wolf as written (page 393)', () => {
    expect(entry('creature', 'wolf')).toMatchObject({
      armorClass: { value: 13, note: 'natural armor' },
      hitPoints: { average: 11, dice: { die: 'd8', count: 2 } },
      speed: { walk: 40 },
      skills: [
        { skill: 'perception', bonus: 3 },
        { skill: 'stealth', bonus: 4 },
      ],
      passivePerception: 13,
      challenge: '1/4',
      attacks: [{ name: 'Bite', toHit: 4, reach: 5, damage: [{ dice: '2d4', bonus: 2, type: 'piercing' }] }],
    });
  });

  it('has SRD numbers where 5e-bits differs', () => {
    expect(entry('creature', 'black-bear').skills).toEqual([{ skill: 'perception', bonus: 3 }]); // page 367
    expect(entry('creature', 'swarm-of-ravens').skills).toEqual([{ skill: 'perception', bonus: 5 }]); // page 391
    expect(entry('creature', 'crocodile').speed).toEqual({ walk: 20, swim: 30 }); // page 370
    expect(entry('creature', 'giant-wasp').speed).toEqual({ walk: 10, fly: 50 }); // page 380
    expect(entry('creature', 'hunter-shark').senses).toEqual([{ sense: 'blindsight', range: 30 }]); // page 382
    expect(entry('creature', 'spider').passivePerception).toBe(10); // page 389
    expect(entry('creature', 'weasel').attacks[0]?.text).toBeNull(); // page 392, "one target"
    expect(entry('creature', 'giant-goat').armorClass).toEqual({ value: 11, note: 'natural armor' }); // page 376
    expect(entry('creature', 'hunter-shark').armorClass).toEqual({ value: 12, note: 'natural armor' }); // page 382
    expect(entry('creature', 'giant-eagle').languages).toBe("Giant Eagle, understands Common and Auran but can't speak them"); // page 375
    expect(entry('creature', 'giant-elk').languages).toBe("Giant Elk, understands Common, Elvish, and Sylvan but can't speak them"); // page 375
    expect(entry('creature', 'giant-owl').languages).toBe("Giant Owl, understands Common, Elvish, and Sylvan but can't speak them"); // page 377
    expect(entry('creature', 'swarm-of-spiders').conditionImmunities).toContain('grappled'); // page 389
  });

  it('resists nonmagical attacks as SRD 5.1 writes it (pages 273, 277, 305-307)', () => {
    const nonmagical = 'bludgeoning, piercing, and slashing from nonmagical attacks';
    expect(entry('creature', 'air-elemental').resistances).toEqual(['lightning', 'thunder', nonmagical]);
    expect(entry('creature', 'earth-elemental').resistances).toEqual([nonmagical]);
    expect(entry('creature', 'fire-elemental').resistances).toEqual([nonmagical]);
    expect(entry('creature', 'water-elemental').resistances).toEqual(['acid', nonmagical]);
    expect(entry('creature', 'imp').resistances).toEqual(['cold', `${nonmagical} that aren't silvered`]);
    expect(entry('creature', 'quasit').resistances).toEqual(['cold', 'fire', 'lightning', nonmagical]);
  });

  it('has the imp and quasit subtypes and the quasit claws (pages 273, 277)', () => {
    expect(entry('creature', 'imp').text).toEqual([{ kind: 'paragraph', lead: 'Type.', text: 'Fiend (devil, shapechanger).' }]);
    expect(entry('creature', 'quasit').text).toEqual([{ kind: 'paragraph', lead: 'Type.', text: 'Fiend (demon, shapechanger).' }]);
    expect(entry('creature', 'quasit').attacks.map((each) => each.name)).toEqual(['Claws (Bite in Beast Form)']);
  });

  it('gives the swarm of centipedes its rule at 0 hit points as a trait, not under Bites (page 391)', () => {
    const swarm = entry('creature', 'swarm-of-centipedes');
    expect(swarm.traits.map((trait) => trait.name)).toEqual(['Swarm', 'Venom']);
    expect(swarm.attacks[0]?.text).not.toContain('0 hit points');
  });

  it('gives a swarm reach 0 and a recharging attack its uses (pages 389, 379)', () => {
    expect(entry('creature', 'swarm-of-bats')).toMatchObject({ size: 'medium', swarm: 'tiny', attacks: [{ reach: 0 }] });
    expect(entry('creature', 'giant-spider').attacks[1]).toMatchObject({ name: 'Web', damage: [], uses: { kind: 'recharge', min: 5 } });
  });
});
