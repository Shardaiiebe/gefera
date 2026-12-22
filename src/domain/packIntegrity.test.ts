import { describe, expect, it } from 'vitest';
import type { ClassProgression, Effect, FeatureChoiceFrom, Spellcasting, Value } from './effects';
import {
  libraryEntriesOf,
  packFileOf,
  type FeatureEntry,
  type LibraryEntry,
  type LibraryEntryOf,
  type PackFile,
} from './pack';
import { coreRulesProblems, missingListedSpells } from './packIntegrity';
import type { Recovery } from './play';
import { testPack } from './testPacks';

function firstPack(): PackFile {
  const pack = testPack('core-a');
  const [spell] = pack.entries.spells;
  const [background] = pack.entries.backgrounds;
  if (spell === undefined || background === undefined) {
    throw new Error('The test pack lost its spell or background.');
  }
  return {
    ...pack,
    entries: {
      ...pack.entries,
      spells: [{ ...spell, classes: ['fighter'] }],
      backgrounds: [
        {
          ...background,
          startingEquipment: [
            { name: 'Holy symbol', item: null, quantity: 1 },
            { name: 'Arrows', item: 'arrow', quantity: 20 },
          ],
        },
      ],
    },
  };
}

const first = libraryEntriesOf(firstPack());

function entryOf<T extends LibraryEntry['type']>(type: T): Extract<LibraryEntry, { type: T }> {
  const found = first.find((entry): entry is Extract<LibraryEntry, { type: T }> => entry.type === type);
  if (found === undefined) {
    throw new Error(`No ${type} entry`);
  }
  return found;
}

function moved<T extends LibraryEntry>(libraryEntry: T, slug: string, name: string): T {
  const id = `core-b:${libraryEntry.type}:${slug}`;
  return { ...libraryEntry, id, packId: 'core-b', entry: { ...libraryEntry.entry, id, name } };
}

function feature(slug: string, patch: Partial<FeatureEntry>): LibraryEntry {
  const base = moved(entryOf('feature'), slug, slug);
  return { ...base, entry: { ...base.entry, ...patch } };
}

function problemsWith(entries: readonly LibraryEntry[]): string[] {
  return coreRulesProblems([firstPack(), packFileOf({ ...testPack('core-b'), optionalRules: [] }, entries)]);
}

describe('coreRulesProblems', () => {
  it('finds nothing when every reference resolves in one of the packs', () => {
    const subclass = moved(entryOf('subclass'), 'tactician', 'Tactician');
    const subrace = moved(entryOf('subrace'), 'hollow-elf', 'Hollow Elf');
    const spell = moved(entryOf('spell'), 'shield', 'Shield');

    expect(
      problemsWith([
        subclass,
        { ...subrace, entry: { ...subrace.entry, parent: { type: 'subrace', slug: 'high-elf' } } },
        { ...spell, entry: { ...spell.entry, rule: 'core-a:rule:flanking' } },
        feature('war-chest', { owner: { type: 'subclass', slug: 'tactician' }, level: 3 }),
        feature('gambits', { owner: { type: 'subclass', slug: 'tactician' }, level: 3, parent: 'war-chest' }),
        feature('trance', { owner: { type: 'race', slug: 'elf' }, level: null }),
      ]),
    ).toEqual([]);
  });

  it('reports each reference that resolves nowhere', () => {
    const subclass = moved(entryOf('subclass'), 'oath-of-embers', 'Embers');
    const subrace = moved(entryOf('subrace'), 'hollow-elf', 'Hollow Elf');
    const spell = moved(entryOf('spell'), 'shield', 'Shield');
    const background = moved(entryOf('background'), 'scrivener', 'Scrivener');

    expect(
      problemsWith([
        { ...subclass, entry: { ...subclass.entry, class: 'paladin' } },
        { ...subrace, entry: { ...subrace.entry, parent: { type: 'race', slug: 'dwarf' } } },
        { ...spell, entry: { ...spell.entry, classes: ['fighter', 'wizard'], rule: 'core-a:rule:cleaving' } },
        {
          ...background,
          entry: {
            ...background.entry,
            startingEquipment: [
              { name: 'Bottle of ink', item: 'ink', quantity: 1 },
              { name: 'Letter', item: null, quantity: 1 },
            ],
          },
        },
        feature('steady-hand', { owner: { type: 'feat', slug: 'steady-hand' }, level: null, parent: 'steady-points' }),
      ]),
    ).toEqual([
      'core-b:subclass:oath-of-embers: class points at class "paladin", which no pack has.',
      'core-b:subrace:hollow-elf: parent points at race "dwarf", which no pack has.',
      'core-b:background:scrivener: startingEquipment points at item "ink", which no pack has.',
      'core-b:feature:steady-hand: owner points at feat "steady-hand", which no pack has.',
      'core-b:feature:steady-hand: parent points at feature "steady-points", which no pack has.',
      'core-b:spell:shield: rule "core-a:rule:cleaving" is not declared by a core pack.',
      'core-b:spell:shield: classes points at class "wizard", which no pack has.',
    ]);
  });

  it('wants what a reference is about to resolve, unless it is about nothing', () => {
    const reference = moved(entryOf('reference'), 'tool-uses', 'Tool Uses');
    const about = (value: LibraryEntryOf<'reference'>['entry']['about'], slug: string) => {
      const base = moved(reference, slug, slug);
      return { ...base, entry: { ...base.entry, about: value } };
    };

    expect(
      problemsWith([
        about({ type: 'tool', slug: 'thieves-tools' }, 'lock-picking'),
        about(null, 'hirelings'),
        about({ type: 'subclass', slug: 'gloamthief' }, 'gloamthief-tables'),
      ]),
    ).toEqual([
      'core-b:reference:gloamthief-tables: about points at subclass "gloamthief", which no pack has.',
    ]);
  });

  it('reports an entry with the type and name of one in another pack, but not features', () => {
    const spell = moved(entryOf('spell'), 'fireball-again', ' FIREBALL ');

    expect(
      problemsWith([
        spell,
        moved(entryOf('item'), 'fireball', 'Fireball'),
        feature('second-wind-again', { name: 'Second Wind', owner: { type: 'class', slug: 'fighter' }, level: 1 }),
      ]),
    ).toEqual(['core-b:spell:fireball-again: spell " FIREBALL " is also core-a:spell:fireball.']);
  });

  it('counts subclass names per class', () => {
    const subclass = moved(entryOf('subclass'), 'champion-again', 'Champion');

    expect(
      problemsWith([
        moved(entryOf('class'), 'wizard', 'Wizard'),
        { ...subclass, entry: { ...subclass.entry, class: 'wizard' } },
        moved(entryOf('subclass'), 'champion-twice', 'Champion'),
      ]),
    ).toEqual(['core-b:subclass:champion-twice: subclass "Champion" is also core-a:subclass:champion.']);
  });

  it('wants a level from 1 to 20 on class and subclass features and none on others', () => {
    expect(
      problemsWith([
        feature('no-level', { owner: { type: 'class', slug: 'fighter' }, level: null }),
        feature('too-high', { owner: { type: 'subclass', slug: 'champion' }, level: 21 }),
        feature('too-low', { owner: { type: 'class', slug: 'fighter' }, level: 0 }),
        feature('level-twenty', { owner: { type: 'class', slug: 'fighter' }, level: 20 }),
        feature('elf-level', { owner: { type: 'race', slug: 'elf' }, level: 1 }),
      ]),
    ).toEqual([
      'core-b:feature:no-level: a class feature needs a level from 1 to 20, not null.',
      'core-b:feature:too-high: a subclass feature needs a level from 1 to 20, not 21.',
      'core-b:feature:too-low: a class feature needs a level from 1 to 20, not 0.',
      'core-b:feature:elf-level: a race feature has no level, not 1.',
    ]);
  });

  it('wants a child feature to share its parent’s owner, finding the parent in its own pack first', () => {
    expect(
      problemsWith([
        feature('second-wind', { owner: { type: 'subclass', slug: 'champion' }, level: 3 }),
        feature('improved-wind', { owner: { type: 'subclass', slug: 'champion' }, level: 7, parent: 'second-wind' }),
        feature('fighting-spirit', { owner: { type: 'class', slug: 'fighter' }, level: 2, parent: 'second-wind' }),
      ]),
    ).toEqual(['core-b:feature:fighting-spirit: its parent "second-wind" belongs to subclass "champion".']);
  });
});

const once: Value = { kind: 'fixed', value: 1 };
const longRest: Recovery = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null };

function withEffects(slug: string, effects: Effect[], patch: Partial<FeatureEntry> = {}): LibraryEntry {
  return feature(slug, { owner: { type: 'class', slug: 'fighter' }, level: 1, effects, ...patch });
}

describe('coreRulesProblems for effects and rules data', () => {
  it('finds nothing when every effect, progression and requirement reference resolves', () => {
    const fighter = moved(entryOf('class'), 'warrior', 'Warrior');
    const subclass = moved(entryOf('subclass'), 'eldritch', 'Eldritch');
    const feat = moved(entryOf('feat'), 'adept', 'Adept');
    const progression: ClassProgression = {
      ...fighter.entry.progression,
      proficiencies: [{ kind: 'proficiency', type: 'tool', tool: 'thieves-tools' }],
      multiclass: { prerequisites: [], proficiencies: [{ kind: 'proficiency', type: 'weapon', weapon: 'arrow' }] },
      startingEquipment: {
        fixed: [{ kind: 'item', item: 'thieves-tools', quantity: 1 }],
        choices: [{ id: 'a', options: [{ kind: 'bundle', items: [{ kind: 'item', item: 'arrow', quantity: 20 }, { kind: 'text', name: 'Map' }] }] }],
      },
    };
    const spellcasting: Spellcasting = {
      ability: 'int',
      factor: 'third',
      startsAt: 3,
      list: 'fighter',
      cantripsKnown: null,
      spellsKnown: null,
      prepares: null,
      ritual: false,
      focus: null,
    };

    expect(
      problemsWith([
        { ...fighter, entry: { ...fighter.entry, progression } },
        { ...subclass, entry: { ...subclass.entry, spellcasting } },
        { ...feat, entry: { ...feat.entry, requires: { features: ['second-wind'], spells: ['fireball'], origin: { races: ['elf', 'high-elf'] } } } },
        withEffects('gusts', [
          { kind: 'resource', id: 'gust', name: 'Gust', max: once, recovery: longRest },
          { kind: 'action', type: 'action', uses: '#gust' },
          { kind: 'proficiency', type: 'tool', tool: 'thieves-tools' },
          { kind: 'proficiency', type: 'tool', tool: 'Vehicles (land)' },
          { kind: 'proficiency', type: 'language', language: 'common' },
          { kind: 'proficiency', type: 'weapon', weapon: 'arrow' },
          { kind: 'proficiency', type: 'weapon', weapon: 'martial' },
          { kind: 'proficiency', type: 'armor', armor: 'Robes of the order' },
          { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'fireball', prepared: 'always' }] },
          { kind: 'feature', feature: 'second-wind' },
          { kind: 'bonus', to: 'spellDamage', value: once, spell: 'fireball' },
          { kind: 'choose', id: 'style', count: once, of: { type: 'feature', from: 'children' } },
          { kind: 'choose', id: 'bolt', count: once, of: { type: 'spell', from: { list: 'fighter', maxLevel: 0 }, prepared: 'known', ability: 'int' } },
          {
            kind: 'choose',
            id: 'secret',
            count: once,
            of: { type: 'spell', from: { minLevel: 6, maxLevel: 6 }, prepared: 'known', ability: 'cha', freeCasts: { max: once, recovery: longRest } },
          },
          { kind: 'choose', id: 'kit', count: once, of: { type: 'expertise', from: ['stealth', { tool: 'thieves-tools' }] } },
          { kind: 'choose', id: 'feat', count: once, of: { type: 'feat', from: 'any' } },
          { kind: 'choose', id: 'size', count: once, of: { type: 'size', from: ['small', 'medium'] } },
        ]),
        withEffects('gust-shaping', [], { parent: 'gusts' }),
        withEffects('tailwind', [{ kind: 'action', type: 'bonus', uses: 'gusts#gust' }]),
      ]),
    ).toEqual([]);
  });

  it('reports each effect reference that resolves nowhere', () => {
    expect(
      problemsWith([
        withEffects('storm', [
          { kind: 'proficiency', type: 'tool', tool: 'lockpicks' },
          { kind: 'proficiency', type: 'language', language: 'auran' },
          { kind: 'proficiency', type: 'weapon', weapon: 'trident' },
          { kind: 'spells', ability: 'wis', spells: [{ spell: 'thunderwave', prepared: 'known' }] },
          { kind: 'feature', feature: 'eye-of-the-storm' },
          { kind: 'bonus', to: 'spellDamage', value: once, spell: 'shocking-grasp' },
          { kind: 'choose', id: 'tools', count: once, of: { type: 'tool', from: ['thieves-tools', 'lockpicks'] } },
          { kind: 'choose', id: 'tongue', count: once, of: { type: 'language', from: ['auran'] } },
          { kind: 'choose', id: 'arms', count: once, of: { type: 'weapon', from: ['trident'] } },
          { kind: 'choose', id: 'boon', count: once, of: { type: 'feature', from: ['gale'] } },
          { kind: 'choose', id: 'cantrip', count: once, of: { type: 'spell', from: ['whisper-wind'], prepared: 'known', ability: 'wis' } },
          { kind: 'choose', id: 'list', count: once, of: { type: 'spell', from: { list: 'druid', maxLevel: 1 }, prepared: 'known', ability: 'wis' } },
          { kind: 'choose', id: 'sharp', count: once, of: { type: 'expertise', from: [{ tool: 'lockpicks' }] } },
          { kind: 'choose', id: 'gift', count: once, of: { type: 'feat', from: ['windborne'] } },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:storm: effects points at tool "lockpicks", which no pack has.',
      'core-b:feature:storm: effects points at language "auran", which no pack has.',
      'core-b:feature:storm: effects points at item "trident", which no pack has.',
      'core-b:feature:storm: effects points at spell "thunderwave", which no pack has.',
      'core-b:feature:storm: effects points at feature "eye-of-the-storm", which no pack has.',
      'core-b:feature:storm: effects points at spell "shocking-grasp", which no pack has.',
      'core-b:feature:storm: effects points at tool "lockpicks", which no pack has.',
      'core-b:feature:storm: effects points at language "auran", which no pack has.',
      'core-b:feature:storm: effects points at item "trident", which no pack has.',
      'core-b:feature:storm: effects points at feature "gale", which no pack has.',
      'core-b:feature:storm: effects points at spell "whisper-wind", which no pack has.',
      'core-b:feature:storm: effects points at class "druid", which no pack has.',
      'core-b:feature:storm: effects points at tool "lockpicks", which no pack has.',
      'core-b:feature:storm: effects points at feat "windborne", which no pack has.',
    ]);
  });

  it('wants uses to name a resource and children to choose from', () => {
    expect(
      problemsWith([
        withEffects('gusts', [{ kind: 'resource', id: 'gust', name: 'Gust', max: once, recovery: longRest }]),
        withEffects('breeze', [
          { kind: 'action', type: 'action', uses: '#gust' },
          { kind: 'action', type: 'bonus', uses: 'gusts#breeze' },
          { kind: 'action', type: 'reaction', uses: 'calm#gust' },
          { kind: 'action', type: 'free', costs: [{ resource: 'gusts#gust' }, { resource: 'gusts#calm' }] },
          { kind: 'choose', id: 'style', count: once, of: { type: 'feature', from: 'children' } },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:breeze: effects uses "#gust", which is no resource.',
      'core-b:feature:breeze: effects uses "gusts#breeze", which is no resource.',
      'core-b:feature:breeze: effects uses "calm#gust", which is no resource.',
      'core-b:feature:breeze: effects uses "gusts#calm", which is no resource.',
      'core-b:feature:breeze: effects offers the children of "breeze", which has none.',
    ]);
  });

  it('wants a regain and its price to name a resource', () => {
    expect(
      problemsWith([
        withEffects('gusts', [{ kind: 'resource', id: 'gust', name: 'Gust', max: once, recovery: longRest }]),
        withEffects('breeze', [
          { kind: 'action', type: 'action', regain: { kind: 'resource', resource: 'gusts#gust' } },
          { kind: 'action', type: 'action', regain: { kind: 'fromSlot', resource: 'gusts#gust' } },
          { kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: 'gusts#gust', perLevel: [2] } } },
          { kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#gust' } },
          { kind: 'action', type: 'action', regain: { kind: 'fromSlot', resource: 'gusts#calm' } },
          { kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: 'calm#gust', perLevel: [2] } } },
          { kind: 'action', type: 'action', regain: { kind: 'slots', of: 'pact', all: true } },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:breeze: effects regains "#gust", which is no resource.',
      'core-b:feature:breeze: effects regains "gusts#calm", which is no resource.',
      'core-b:feature:breeze: effects pays "calm#gust", which is no resource.',
    ]);
  });

  it('wants starts and a state to name a state', () => {
    expect(
      problemsWith([
        withEffects('rage', [
          { kind: 'state', id: 'raging', name: 'Raging' },
          { kind: 'action', type: 'bonus', starts: '#raging' },
          { kind: 'bonus', to: 'damage', value: once, weapon: 'strengthMelee', state: '#raging' },
          { kind: 'action', type: 'reaction', starts: '#calm', state: '#rage' },
        ]),
        withEffects('bear', [
          { kind: 'resistance', damage: 'fire', state: 'rage#raging' },
          { kind: 'immunity', to: 'charmed', state: 'rage#calm' },
          { kind: 'speed', mode: 'fly', set: 'walk', state: 'storm#raging' },
          { kind: 'sense', sense: 'darkvision', range: 60, state: '#raging' },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:rage: effects starts "#calm", which is no state.',
      'core-b:feature:rage: effects holds in "#rage", which is no state.',
      'core-b:feature:bear: effects holds in "rage#calm", which is no state.',
      'core-b:feature:bear: effects holds in "storm#raging", which is no state.',
      'core-b:feature:bear: effects holds in "#raging", which is no state.',
    ]);
  });

  it('wants a state within a state, and a state pick to offer options', () => {
    const pick = (from: FeatureChoiceFrom) => ({ id: 'weapon', of: { type: 'feature' as const, from } });
    expect(
      problemsWith([
        withEffects('rage', [{ kind: 'state', id: 'raging', name: 'Raging' }]),
        withEffects('beast', [
          { kind: 'state', id: 'form', name: 'Form', within: 'rage#raging', pick: pick('children') },
          { kind: 'state', id: 'calm', name: 'Calm', within: 'rage#calm' },
          { kind: 'state', id: 'storm', name: 'Storm', within: '#nothing', pick: pick(['rage', 'gone']) },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:beast: effects offers the children of "beast", which has none.',
      'core-b:feature:beast: effects has a state within "rage#calm", which is no state.',
      'core-b:feature:beast: effects points at feature "gone", which no pack has.',
      'core-b:feature:beast: effects has a state within "#nothing", which is no state.',
    ]);
  });

  it("wants a magic item's state named by the item alone", () => {
    const cloak = moved(entryOf('magic-item'), 'storm-cloak', 'Storm cloak');
    expect(
      problemsWith([
        {
          ...cloak,
          entry: {
            ...cloak.entry,
            effects: [
              { kind: 'state', id: 'stormy', name: 'Stormy' },
              { kind: 'action', type: 'bonus', starts: '#stormy' },
              { kind: 'resistance', damage: 'lightning', state: '#stormy' },
            ],
          },
        },
        withEffects('storm-soul', [{ kind: 'resistance', damage: 'thunder', state: 'storm-cloak#stormy' }]),
      ]),
    ).toEqual(['core-b:feature:storm-soul: effects holds in "storm-cloak#stormy", which is no state.']);
  });

  it("wants a note's state, a line's off state and a state change to name a state, and the dropped lines that entry's", () => {
    const cloak = moved(entryOf('magic-item'), 'shadow-cloak', 'Shadow cloak');
    expect(
      problemsWith([
        withEffects('twin-image', [
          { kind: 'state', id: 'riptide', name: 'Riptide' },
          { kind: 'action', type: 'action', starts: '#riptide' },
          { kind: 'action', type: 'bonus', name: 'Steer the current' },
          { kind: 'note', label: 'Shadow', perLevel: ['Dark.'], state: '#riptide' },
          { kind: 'note', label: 'Gone', perLevel: ['Gone.'], state: '#gone' },
        ]),
        {
          ...cloak,
          entry: {
            ...cloak.entry,
            effects: [
              { kind: 'state', id: 'hood-up', name: 'Hood up' },
              { kind: 'action', type: 'action', starts: '#hood-up', unlessState: 'twin-image#riptide' },
              { kind: 'action', type: 'bonus', unlessState: '#hood-down' },
              { kind: 'stateChange', of: 'twin-image#riptide', lasts: '10 minutes', drops: ['Steer the current', 'twin-image', 'Fly'] },
              { kind: 'stateChange', of: 'twin-image#calm', lasts: '1 hour' },
              { kind: 'stateChange', of: 'shadow-cloak#hood-up', lasts: '1 hour' },
            ],
          },
        },
      ]),
    ).toEqual([
      'core-b:feature:twin-image: effects holds in "#gone", which is no state.',
      'core-b:magic-item:shadow-cloak: effects is off in "#hood-down", which is no state.',
      'core-b:magic-item:shadow-cloak: effects drops "Fly", which no line of the entry with "twin-image#riptide" shows.',
      'core-b:magic-item:shadow-cloak: effects changes "twin-image#calm", which is no state.',
      'core-b:magic-item:shadow-cloak: effects changes "shadow-cloak#hood-up", which is no state.',
    ]);
  });

  it("wants the line a note goes with to be one of its entry's", () => {
    const note = (line: string): Effect => ({ kind: 'note', label: 'Shadow', perLevel: ['Dark.'], line });
    expect(
      problemsWith([
        withEffects(
          'twin-image',
          [
            { kind: 'action', type: 'action' },
            { kind: 'action', type: 'bonus', name: 'Steer the current' },
            note('Riptide'),
            note('Steer the current'),
            note('Fly'),
          ],
          { name: 'Riptide' },
        ),
      ]),
    ).toEqual(['core-b:feature:twin-image: effects has a note going with "Fly", which no line of the entry shows.']);
  });

  it('wants a bonus for this item only on an item or a magic item', () => {
    const thisItem: Effect = { kind: 'bonus', to: 'attack', value: once, weapon: 'thisItem' };
    const item = moved(entryOf('item'), 'balanced-blade', 'Balanced blade');
    const magicItem = moved(entryOf('magic-item'), 'keen-blade', 'Keen blade');
    const feat = moved(entryOf('feat'), 'blade-oath', 'Blade oath');

    expect(
      problemsWith([
        { ...item, entry: { ...item.entry, effects: [thisItem] } },
        { ...magicItem, entry: { ...magicItem.entry, effects: [thisItem] } },
        { ...feat, entry: { ...feat.entry, effects: [thisItem] } },
        withEffects('steady-aim', [thisItem, { kind: 'bonus', to: 'attack', value: once, weapon: 'ranged' }]),
      ]),
    ).toEqual([
      'core-b:feat:blade-oath: effects has a bonus for "thisItem" on a feat, which is no item.',
      'core-b:feature:steady-aim: effects has a bonus for "thisItem" on a feature, which is no item.',
    ]);
  });

  it('reports what a class progression, a subclass, a feat or a feature points at and no pack has', () => {
    const fighter = moved(entryOf('class'), 'warrior', 'Warrior');
    const subclass = moved(entryOf('subclass'), 'eldritch', 'Eldritch');
    const feat = moved(entryOf('feat'), 'adept', 'Adept');
    const spellcasting: Spellcasting = {
      ability: 'int',
      factor: 'third',
      startsAt: 3,
      list: 'wizard',
      cantripsKnown: null,
      spellsKnown: null,
      prepares: null,
      ritual: false,
      focus: null,
    };
    const progression: ClassProgression = {
      ...fighter.entry.progression,
      proficiencies: [{ kind: 'proficiency', type: 'tool', tool: 'lockpicks' }],
      multiclass: { prerequisites: [], proficiencies: [{ kind: 'proficiency', type: 'language', language: 'auran' }] },
      spellcasting: { ...spellcasting, list: 'sorcerer' },
      startingEquipment: {
        fixed: [{ kind: 'item', item: 'spyglass', quantity: 1 }],
        choices: [{ id: 'a', options: [{ kind: 'bundle', items: [{ kind: 'item', item: 'net', quantity: 1 }, { kind: 'text', name: 'Map' }] }] }],
      },
    };

    expect(
      problemsWith([
        { ...fighter, entry: { ...fighter.entry, progression } },
        { ...subclass, entry: { ...subclass.entry, spellcasting } },
        { ...feat, entry: { ...feat.entry, requires: { features: ['pact-of-the-blade'], spells: ['eldritch-blast'], level: 5, origin: { races: ['elf', 'dwarf'], sizes: ['small'] } } } },
        withEffects('thirst', [], { requires: { features: ['pact-of-the-tome'] } }),
      ]),
    ).toEqual([
      'core-b:class:warrior: progression points at tool "lockpicks", which no pack has.',
      'core-b:class:warrior: progression points at language "auran", which no pack has.',
      'core-b:class:warrior: spellcasting points at class "sorcerer", which no pack has.',
      'core-b:class:warrior: progression points at item "spyglass", which no pack has.',
      'core-b:class:warrior: progression points at item "net", which no pack has.',
      'core-b:subclass:eldritch: spellcasting points at class "wizard", which no pack has.',
      'core-b:feat:adept: requires points at feature "pact-of-the-blade", which no pack has.',
      'core-b:feat:adept: requires points at spell "eldritch-blast", which no pack has.',
      'core-b:feat:adept: requires points at race "dwarf", which no pack has.',
      'core-b:feature:thirst: requires points at feature "pact-of-the-tome", which no pack has.',
    ]);
  });
});

describe('spell lists', () => {
  const fighter = moved(entryOf('class'), 'warrior', 'Warrior');
  const subclass = moved(entryOf('subclass'), 'eldritch', 'Eldritch');
  const feat = moved(entryOf('feat'), 'adept', 'Adept');
  const widened = <T extends LibraryEntry>(libraryEntry: T, effects: Effect[]): T => ({ ...libraryEntry, entry: { ...libraryEntry.entry, effects } });

  it('takes a list on a class, a subclass and their features, with lists that are classes', () => {
    expect(
      problemsWith([
        widened(fighter, [{ kind: 'spellList', spells: ['fireball', 'dozing-charm'] }]),
        widened(subclass, [{ kind: 'spellList', lists: ['fighter'] }]),
        withEffects('expanded', [{ kind: 'spellList', spells: ['fireball'], lists: ['warrior'] }]),
        withEffects('patron', [{ kind: 'spellList', spells: ['fireball'] }], { owner: { type: 'subclass', slug: 'eldritch' }, level: 1 }),
      ]),
    ).toEqual([]);
  });

  it('reports a list that is no class and a list held outside a class', () => {
    expect(
      problemsWith([
        widened(feat, [{ kind: 'spellList', spells: ['fireball'] }]),
        withEffects('lore', [{ kind: 'spellList', lists: ['bard'] }]),
        withEffects('trance', [{ kind: 'spellList', spells: ['fireball'] }], { owner: { type: 'race', slug: 'elf' }, level: null }),
      ]),
    ).toEqual([
      'core-b:feat:adept: has a spellList, which only a class, a subclass or their features can hold.',
      'core-b:feature:lore: effects points at class "bard", which no pack has.',
      'core-b:feature:trance: has a spellList, which only a class, a subclass or their features can hold.',
    ]);
  });

  it('notes listed spells no pack has, which are no problem', () => {
    const packs = [firstPack(), packFileOf({ ...testPack('core-b'), optionalRules: [] }, [widened(fighter, [{ kind: 'spellList', spells: ['fireball', 'dozing-charm'] }])])];

    expect(coreRulesProblems(packs)).toEqual([]);
    expect(missingListedSpells(packs)).toEqual(['core-b:class:warrior: spellList names spell "dozing-charm", which no pack has.']);
  });
});

describe('swaps and options of another feature', () => {
  const once = { kind: 'fixed', value: 1 } as const;
  const feat = moved(entryOf('feat'), 'adept', 'Adept');
  const options = (from: string): Effect => ({ kind: 'choose', id: 'option', count: once, of: { type: 'feature', from: { childrenOf: from } } });

  it('takes a swap of a held choice or of cantrips in a class, and options of a feature that has some', () => {
    expect(
      problemsWith([
        withEffects('styles', [{ kind: 'choose', id: 'option', count: once, of: { type: 'feature', from: 'children' }, swap: 'eachLevel' }]),
        withEffects('archery', [], { parent: 'styles' }),
        withEffects('versatility', [
          { kind: 'swap', of: 'styles#option', at: 'asiLevels', group: 'versatility' },
          { kind: 'swap', of: 'cantrips', at: 'asiLevels', group: 'versatility' },
        ]),
        { ...feat, entry: { ...feat.entry, effects: [options('styles'), { kind: 'swap', of: 'styles#option', at: 'eachLevel' }] } },
      ]),
    ).toEqual([]);
  });

  it('reports a swap of no choice, a cantrip swap outside a class, a group of one swap, and options of a feature without any', () => {
    expect(
      problemsWith([
        withEffects('versatility', [
          { kind: 'swap', of: 'styles#option', at: 'asiLevels' },
          { kind: 'swap', of: 'cantrips', at: 'asiLevels', group: 'versatility' },
        ]),
        withEffects('plain', []),
        { ...feat, entry: { ...feat.entry, effects: [options('plain'), options('missing'), { kind: 'swap', of: 'cantrips', at: 'asiLevels' }] } },
      ]),
    ).toEqual([
      'core-b:feat:adept: has a cantrip swap, which only a class, a subclass or their features can hold.',
      'core-b:feat:adept: effects offers the children of "plain", which has none.',
      'core-b:feat:adept: effects points at feature "missing", which no pack has.',
      'core-b:feat:adept: effects offers the children of "missing", which has none.',
      'core-b:feature:versatility: effects swaps "styles#option", which is no choice.',
      'core-b:feature:versatility: effects has one swap in group "versatility", which needs two or more.',
    ]);
  });
});

describe('free casts at a fixed level', () => {
  const once = { kind: 'fixed', value: 1 } as const;
  const freeCasts = (castLevel: number) => ({ max: once, recovery: longRest, castLevel });
  const choice = (from: string[] | { maxLevel: number }, castLevel: number): Effect => ({
    kind: 'choose',
    id: 'pick',
    count: once,
    of: { type: 'spell', from, prepared: 'known', ability: 'cha', freeCasts: freeCasts(castLevel) },
  });

  it('takes a cast level at or above the spell level', () => {
    expect(
      problemsWith([
        withEffects('legacy', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'fireball', prepared: 'known', freeCasts: freeCasts(3) }] }]),
        withEffects('higher', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'fireball', prepared: 'known', freeCasts: freeCasts(5) }] }]),
        withEffects('at-will', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'fireball', prepared: 'known', castLevel: 3 }] }]),
        withEffects('picked', [choice(['fireball'], 4)]),
        withEffects('listed', [choice({ maxLevel: 3 }, 3)]),
      ]),
    ).toEqual([]);
  });

  it('reports a cast level below the spell level, or below the highest level a choice offers', () => {
    expect(
      problemsWith([
        withEffects('legacy', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'fireball', prepared: 'known', freeCasts: freeCasts(2) }] }]),
        withEffects('at-will', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'fireball', prepared: 'known', castLevel: 1 }] }]),
        withEffects('picked', [choice(['fireball'], 1)]),
        withEffects('listed', [choice({ maxLevel: 3 }, 2)]),
      ]),
    ).toEqual([
      'core-b:feature:legacy: effects casts "fireball" at level 2, below its own.',
      'core-b:feature:at-will: effects casts "fireball" at level 1, below its own.',
      'core-b:feature:picked: effects casts "fireball" at level 1, below its own.',
      'core-b:feature:listed: effects casts spells up to level 3 at level 2.',
    ]);
  });
});

describe('coreRulesProblems for replaces', () => {
  const dwarf = moved(entryOf('race'), 'dwarf', 'Dwarf');
  const subrace = (slug: string, parent: string, replaces: LibraryEntryOf<'subrace'>['entry']['replaces']): LibraryEntry => {
    const base = moved(entryOf('subrace'), slug, slug);
    return { ...base, entry: { ...base.entry, parent: { type: 'race', slug: parent }, ...(replaces === undefined ? {} : { replaces }) } };
  };

  it('takes names and slugs it cannot check, and replaced kinds the race carries', () => {
    expect(
      problemsWith([
        { ...dwarf, entry: { ...dwarf.entry, effects: [{ kind: 'abilityBonus', ability: 'con', bonus: 2 }] } },
        subrace('deep-dwarf', 'dwarf', { effects: ['abilityBonus'], features: ['Stonecunning', 'dwarven-resilience'] }),
        withEffects('blessed-strikes', [], { replaces: ['Divine Strike', 'potent-spellcasting'] }),
      ]),
    ).toEqual([]);
  });

  it('reports a replaced kind the race lacks and an entry that replaces itself', () => {
    const feat = moved(entryOf('feat'), 'adept', 'Adept');

    expect(
      problemsWith([
        { ...dwarf, entry: { ...dwarf.entry, effects: [{ kind: 'abilityBonus', ability: 'con', bonus: 2 }] } },
        subrace('deep-dwarf', 'dwarf', { effects: ['abilityBonus', 'speed'] }),
        subrace('sun-elf', 'elf', { effects: ['abilityBonus'] }),
        withEffects('marked-quarry', [], { name: 'Marked Quarry', replaces: ['Favored Enemy', ' marked quarry '] }),
        { ...feat, entry: { ...feat.entry, replaces: ['adept'] } },
      ]),
    ).toEqual([
      'core-b:subrace:deep-dwarf: replaces the speed effects of race "dwarf", which has none.',
      'core-b:subrace:sun-elf: replaces the abilityBonus effects of race "elf", which has none.',
      'core-b:feat:adept: replaces "adept", which is itself.',
      'core-b:feature:marked-quarry: replaces " marked quarry ", which is itself.',
    ]);
  });
});

describe('creatures of companions, forms and summons', () => {
  const familiar: Effect = { kind: 'companion', id: 'familiar', name: 'Familiar', role: 'familiar', creatures: { slugs: ['wolf'] } };
  const wildShape: Effect = {
    kind: 'state',
    id: 'wild-shape',
    name: 'Wild Shape',
    pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'], slugs: ['wolf'] } } },
  };
  const summoning = (slugs: string[], widened: string[] = []): LibraryEntry => {
    const spell = moved(entryOf('spell'), 'find-familiar', 'Find Familiar');
    const rules = widened.length === 0 ? {} : { rules: [{ rule: 'widen' as const, creatures: { slugs: widened } }] };
    return { ...spell, entry: { ...spell.entry, summons: { id: 'familiar', role: 'familiar', creatures: { slugs }, ...rules } } };
  };
  const elemental = (starts: string): Effect => ({ kind: 'action', type: 'action', starts, creatures: { slugs: ['wolf'] } });

  it('takes creatures any pack has, and rules on a companion or a form of the entry or of another', () => {
    expect(
      problemsWith([
        withEffects('find-familiar-feature', [familiar, { kind: 'creatureRule', on: '#familiar', rule: 'noAttacks' }]),
        withEffects('wild-shape', [wildShape]),
        withEffects('primal-strike', [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'magicalAttacks' }]),
        withEffects('chain', [{ kind: 'creatureRule', on: 'find-familiar-feature#familiar', rule: 'widen', creatures: { slugs: ['wolf'] } }]),
        withEffects('pact-of-the-chain', [{ kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'widen', creatures: { slugs: ['wolf'] } }]),
        withEffects('elemental-wild-shape', [elemental('wild-shape#wild-shape')]),
        withEffects('own-form', [wildShape, elemental('#wild-shape')]),
        summoning(['wolf'], ['wolf']),
      ]),
    ).toEqual([]);
  });

  it('reports a creature no pack has, and a rule on no companion or form', () => {
    expect(
      problemsWith([
        withEffects('find-familiar-feature', [{ ...familiar, creatures: { slugs: ['imp'] } }]),
        withEffects('wild-shape', [{ ...wildShape, pick: { id: 'form', of: { type: 'creature', creatures: { slugs: ['bear'] } } } }]),
        withEffects('raging', [
          { kind: 'state', id: 'raging', name: 'Raging' },
          { kind: 'creatureRule', on: '#raging', rule: 'canCast' },
          { kind: 'creatureRule', on: 'nothing#here', rule: 'noAttacks' },
          { kind: 'creatureRule', on: '#familiar', rule: 'widen', creatures: { slugs: ['owl'] } },
        ]),
        summoning(['cat']),
      ]),
    ).toEqual([
      'core-b:feature:find-familiar-feature: effects points at creature "imp", which no pack has.',
      'core-b:feature:wild-shape: effects points at creature "bear", which no pack has.',
      'core-b:feature:raging: effects changes the creature of "#raging", which is no companion or form.',
      'core-b:feature:raging: effects changes the creature of "nothing#here", which is no companion or form.',
      'core-b:feature:raging: effects points at creature "owl", which no pack has.',
      'core-b:feature:raging: effects changes the creature of "#familiar", which is no companion or form.',
      'core-b:spell:find-familiar: summons points at creature "cat", which no pack has.',
    ]);
  });

  it('reports a line with its own creatures that starts no form, and a creature a summons rule names that no pack has', () => {
    expect(
      problemsWith([
        withEffects('raging', [{ kind: 'state', id: 'raging', name: 'Raging' }, elemental('#raging'), elemental('#nothing')]),
        summoning(['wolf'], ['owl']),
      ]),
    ).toEqual([
      'core-b:feature:raging: effects starts "#raging" with creatures of its own, which is no form.',
      'core-b:feature:raging: effects starts "#nothing", which is no state.',
      'core-b:spell:find-familiar: summons points at creature "owl", which no pack has.',
    ]);
  });

  it('reports a creature that a line starting a form names and no pack has', () => {
    const line: Effect = { kind: 'action', type: 'action', starts: '#wild-shape', creatures: { slugs: ['earth-elemental'] } };
    expect(problemsWith([withEffects('elemental-wild-shape', [wildShape, line])])).toEqual([
      'core-b:feature:elemental-wild-shape: effects points at creature "earth-elemental", which no pack has.',
    ]);
  });

  it('takes a line that brings up a companion of the entry, of another or of an item, or a spell summons', () => {
    const lantern = moved(entryOf('magic-item'), 'lantern', 'Lantern');
    const holding = { ...lantern, entry: { ...lantern.entry, effects: [familiar, { kind: 'action', type: 'action', bringsUp: '#familiar' }] } } as LibraryEntry;
    expect(
      problemsWith([
        withEffects('find-familiar-feature', [familiar, { kind: 'action', type: 'action', slot: 1, bringsUp: '#familiar' }]),
        withEffects('revive', [{ kind: 'action', type: 'action', bringsUp: 'find-familiar-feature#familiar' }]),
        withEffects('call', [{ kind: 'action', type: 'bonus', bringsUp: 'find-familiar#familiar' }]),
        holding,
        summoning(['wolf']),
      ]),
    ).toEqual([]);
  });

  it('reports a line that brings up a companion bound to a state, a form or nothing', () => {
    const bound: Effect = { kind: 'companion', id: 'spirit', name: 'Spirit', role: 'summon', creatures: { slugs: ['wolf'] }, state: '#summoned' };
    expect(
      problemsWith([
        withEffects('ember-call', [
          { kind: 'state', id: 'summoned', name: 'Summoned' },
          bound,
          { kind: 'action', type: 'action', bringsUp: '#spirit' },
          { kind: 'action', type: 'action', bringsUp: '#nothing' },
        ]),
        withEffects('wild-shape', [wildShape, { kind: 'action', type: 'action', bringsUp: '#wild-shape' }]),
        withEffects('revive', [
          { kind: 'action', type: 'action', bringsUp: 'ember-call#spirit' },
          { kind: 'action', type: 'action', bringsUp: 'wild-shape#wild-shape' },
          { kind: 'action', type: 'action', bringsUp: 'nothing#here' },
        ]),
      ]),
    ).toEqual([
      'core-b:feature:ember-call: effects brings up "#spirit", which is no companion without a state or spell summons.',
      'core-b:feature:ember-call: effects brings up "#nothing", which is no companion without a state or spell summons.',
      'core-b:feature:wild-shape: effects brings up "#wild-shape", which is no companion without a state or spell summons.',
      'core-b:feature:revive: effects brings up "ember-call#spirit", which is no companion without a state or spell summons.',
      'core-b:feature:revive: effects brings up "wild-shape#wild-shape", which is no companion without a state or spell summons.',
      'core-b:feature:revive: effects brings up "nothing#here", which is no companion without a state or spell summons.',
    ]);
  });

  it("reports a rule elsewhere on a companion an item holds, which only the item names", () => {
    const lantern = moved(entryOf('magic-item'), 'lantern', 'Lantern');
    const holding = { ...lantern, entry: { ...lantern.entry, effects: [familiar, { kind: 'creatureRule', on: '#familiar', rule: 'canCast' }] } } as LibraryEntry;
    expect(problemsWith([holding, withEffects('bond', [{ kind: 'creatureRule', on: 'lantern#familiar', rule: 'noAttacks' }])])).toEqual([
      'core-b:feature:bond: effects changes the creature of "lantern#familiar", which is no companion or form.',
    ]);
  });
});
