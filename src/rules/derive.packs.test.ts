import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { invalidPickText, spellcastingCountsText, unmetFeatureText } from '@/characters/automationText';
import { applyChange } from '@/domain/applyChange';
import { emptyOverrides, newBuild, newCharacter, type Build, type BuildClass, type BuildLevel, type Character } from '@/domain/character';
import type { Effect, Requirement } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { libraryOf, slugOf, type Library } from '@/domain/library';
import {
  FEATS_RULE_ID,
  libraryEntriesOf,
  libraryRefOf,
  type EntryType,
  type FeatureEntry,
  type LibraryEntry,
  type LibraryEntryOf,
  type LibraryRef,
  type PackFile,
  type SubraceEntry,
} from '@/domain/pack';
import { spellFromEntry } from '@/domain/libraryCopy';
import { parsePack } from '@/domain/packSchema';
import { packFilePath, testExtrasPack } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { preparedSpellIds } from '@/spells/spellSets';
import { hasPreparedToggle } from '@/spells/spellView';
import { derive, hasMissingContent, sheetRequirements, type OpenChoice, type Sheet } from './derive';
import { lapsedGrantOf } from './deriveProficiencies';
import { featureKey } from './deriveSources';
import { materialize } from './materialize';
import { applyInitiativeMoments, initiativeMoments } from './rollMoments';
import { schoolFits, withBookSpell } from './spellbook';
import type { SpellLine } from './spellLine';
import { onSpellList, widenedList } from './spellList';
import { hearthbornEntries, mistvaleElfEntries, TEST_ORIGIN_RULE_ID, TEST_PACK_ID, testItem, testName } from './testLibrary';

function bundledFile(id: string): PackFile {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return result.pack;
}

const coreEntries = [...libraryEntriesOf(bundledFile('srd-5.1')), ...libraryEntriesOf(testExtrasPack())];
const library: Library = libraryOf(coreEntries, [FEATS_RULE_ID]);

function refOf(type: EntryType, slug: string): LibraryRef {
  const entry = library.bySlug(type, slug);
  if (entry === undefined) {
    throw new Error(`No ${type} ${slug} in the library.`);
  }
  return libraryRefOf(entry);
}

const SCORES = { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 };

function levels(count: number, improvements: Record<number, BuildLevel['improvement']> = {}): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: improvements[index + 1] ?? null,
  }));
}

function characterOf(className: string, classLevels: BuildLevel[], patch: Partial<Build> = {}) {
  const build: Build = {
    ...newBuild(SCORES),
    classes: [{ class: refOf('class', className), subclass: null, levels: classLevels, spellsKnown: [] }],
    ...patch,
  };
  return { ...newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Pack test'), now: 1 }), build, overrides: emptyOverrides() };
}

function sheetOf(className: string, classLevels: BuildLevel[], patch: Partial<Build> = {}, items: Item[] = [], from = library) {
  return derive(characterOf(className, classLevels, patch), from, items);
}

const worn = (slug: string, patch: Partial<Item> = {}) => testItem(library, slug, 'pc', true, { attuned: true, ...patch });

describe('derive against the bundled packs', () => {
  it('gives a paladin and a ranger no spellcasting line before level 2', () => {
    expect(sheetOf('paladin', levels(1)).spellcasting).toEqual([]);
    expect(sheetOf('ranger', levels(1)).spellcasting).toEqual([]);
    expect(sheetOf('paladin', levels(2)).spellcasting).toMatchObject([{ name: 'Paladin', ability: 'cha' }]);
  });

  it('lists a feat without feature entries and a worn magic item as features, after the class features', () => {
    const drillAdept = refOf('feat', 'drill-adept');
    const cloak = worn('cloak-of-protection');
    const sheet = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: drillAdept } }), {}, [cloak]);

    expect(sheet.features.slice(-2)).toMatchObject([
      {
        id: drillAdept.entryId,
        name: 'Drill Adept',
        source: { id: drillAdept.entryId, name: 'Drill Adept', level: null },
        level: null,
        notes: [{ label: 'Gambit die', value: 'd4' }],
        choices: [{ key: `${drillAdept.entryId}#gambits`, count: 3 }],
      },
      { id: `item:${cloak.id}`, name: 'Cloak of Protection', source: { id: cloak.id, name: 'Cloak of Protection', level: null }, level: null, notes: [], choices: [] },
    ]);
    expect(sheet.features.at(-1)?.text[0]).toMatchObject({ kind: 'paragraph', text: expect.stringContaining('+1 bonus to AC') as string });
  });

  it('offers the listed gambits to Drill Adept at character level 1', () => {
    const drillAdept = refOf('feat', 'drill-adept');
    const sheet = sheetOf('fighter', levels(1, { 1: { kind: 'feat', feat: drillAdept } }));
    const choice = sheet.choices.find((open) => open.key === `${drillAdept.entryId}#gambits`);
    expect(choice?.options).toHaveLength(6);
    expect(choice?.options).toContain('tactician-gambits-feint');
  });

  it("pools Drill Adept's dice with the gambit dice its gambits spend", () => {
    const drillAdept = refOf('feat', 'drill-adept');
    const pool = `${refOf('feature', 'tactician-war-chest').entryId}#gambit-dice`;
    const picks = { [`${drillAdept.entryId}#gambits`]: ['tactician-gambits-feint', 'tactician-gambits-fall-back'] };
    const adept = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: drillAdept } }), { picks });
    expect(adept.resources).toContainEqual(expect.objectContaining({ id: pool, name: 'Gambit dice', max: 2, source: expect.objectContaining({ name: 'Drill Adept' }) as unknown }));
    expect(adept.resources.some((resource) => resource.id === `${drillAdept.entryId}#gambit-die`)).toBe(false);
    expect(adept.actions.filter((action) => action.costs[0]?.resource === pool).map((action) => action.name)).toEqual(['Gambits: Feint', 'Gambits: Fall Back']);

    const tactician = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: drillAdept } }), {
      picks,
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'tactician'), levels: levels(4, { 4: { kind: 'feat', feat: drillAdept } }), spellsKnown: [] }],
    });
    // 3 gambit dice of a Tactician 4 and the feat's 2.
    expect(tactician.resources.filter((resource) => resource.id === pool).map(({ max, fedBy }) => [max, fedBy])).toEqual([
      [5, [{ source: { id: drillAdept.entryId, name: 'Drill Adept', level: null }, max: 2, notes: [{ label: 'Gambit die', value: 'd4' }] }]],
    ]);
  });

  it('keeps the same pool for Drill Adept before any gambit is picked', () => {
    const drillAdept = refOf('feat', 'drill-adept');
    const pool = `${refOf('feature', 'tactician-war-chest').entryId}#gambit-dice`;
    const unpicked = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: drillAdept } }));
    expect(unpicked.resources).toContainEqual(expect.objectContaining({ id: pool, max: 2, fedBy: [] }));
    expect(unpicked.resources.some((resource) => resource.id === `${drillAdept.entryId}#gambit-die`)).toBe(false);
  });

  it('caps each ability bonus at its own maximum, the raised cap of Primal Champion last and items after the build', () => {
    const belt = worn('belt-of-dwarvenkind');
    expect(sheetOf('barbarian', levels(20), { baseScores: { ...SCORES, con: 18 } }, [belt]).abilityScores).toMatchObject({ str: 19, con: 22 });
    expect(sheetOf('barbarian', levels(20, { 4: { kind: 'asi', bonuses: { con: 2 } } }), { baseScores: { ...SCORES, con: 16 } }).abilityScores.con).toBe(22);
    expect(sheetOf('barbarian', levels(19), { baseScores: { ...SCORES, con: 18 } }, [belt]).abilityScores.con).toBe(20);
  });

  it('does not count a language an attuned item grants as making a permanent pick wasted', () => {
    const race = { race: refOf('race', 'human'), subrace: null, label: null };
    const choice = (sheet: Sheet) => sheet.allChoices.find((candidate) => candidate.spec.type === 'language');
    const key = choice(sheetOf('fighter', levels(1), { race }))?.key;
    if (key === undefined) {
      throw new Error('no language choice');
    }
    const patch = { race, picks: { [key]: ['dwarvish'] } };
    const withBelt = choice(sheetOf('fighter', levels(1), patch, [worn('belt-of-dwarvenkind')]));
    expect(withBelt?.wasted).toEqual([]);
    expect(withBelt?.wasted).toEqual(choice(sheetOf('fighter', levels(1), patch))?.wasted);
  });

  it('gives each copy of a magic item its own uses', () => {
    const first = testItem(library, 'bag-of-tricks-gray', 'pc', true, { id: 'bag-1' });
    const second = testItem(library, 'bag-of-tricks-gray', 'pc', true, { id: 'bag-2' });
    const sheet = sheetOf('fighter', levels(1), {}, [first, second]);
    const bags = sheet.resources.filter((resource) => resource.name === 'Bag of Tricks');
    expect(bags.map((resource) => [resource.id, resource.name, resource.max, resource.source.id])).toEqual([
      ['item:bag-1#daily', 'Bag of Tricks', 3, 'bag-1'],
      ['item:bag-2#daily', 'Bag of Tricks', 3, 'bag-2'],
    ]);
  });

  it('adds Jack of All Trades and Remarkable Athlete to initiative as parts', () => {
    const bard = sheetOf('bard', levels(2));
    expect(bard.initiative).toMatchObject({ value: 3, dexterity: 2, bonuses: [{ source: { name: 'Bard', level: 2 }, value: 1 }] });
    const champion = sheetOf('fighter', levels(7), {
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'champion'), levels: levels(7), spellsKnown: [] }],
    });
    expect(champion.initiative).toMatchObject({ value: 4, dexterity: 2, bonuses: [{ source: { name: 'Champion', level: 7 }, value: 2 }] });
  });

  it('adds Jack of All Trades to every ability check and Remarkable Athlete to Strength, Dexterity and Constitution checks, named after the feature', () => {
    const jack = { source: { id: refOf('feature', 'jack-of-all-trades').entryId, name: 'Jack of All Trades', level: null }, value: 1 };
    const bard = sheetOf('bard', levels(2));
    expect(bard.checks.str).toEqual({ bonus: 3, bonuses: [jack] });
    expect(bard.checks.cha).toEqual({ bonus: 0, bonuses: [jack] });
    expect(sheetOf('bard', levels(1)).checks.str).toEqual({ bonus: 2, bonuses: [] });
    const athlete = { source: { id: refOf('feature', 'remarkable-athlete').entryId, name: 'Remarkable Athlete', level: null }, value: 2 };
    const champion = sheetOf('fighter', levels(7), {
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'champion'), levels: levels(7), spellsKnown: [] }],
    });
    expect(champion.checks.str).toEqual({ bonus: 4, bonuses: [athlete] });
    expect(champion.checks.dex).toEqual({ bonus: 4, bonuses: [athlete] });
    expect(champion.checks.con).toEqual({ bonus: 3, bonuses: [athlete] });
    expect(champion.checks.int).toEqual({ bonus: 0, bonuses: [] });
  });

  it('marks half proficiency where Jack of All Trades or Remarkable Athlete adds to a skill', () => {
    const bard = sheetOf('bard', levels(2), { picks: { [`${refOf('class', 'bard').entryId}#skills`]: ['arcana', 'history', 'performance'] } });
    expect(bard.skills.arcana).toMatchObject({ level: 'proficient', halfProficiency: false });
    expect(bard.skills.athletics).toMatchObject({ level: 'none', halfProficiency: true });
    expect(bard.skills.stealth).toMatchObject({ level: 'none', halfProficiency: true });
    expect(sheetOf('bard', levels(1)).skills.athletics.halfProficiency).toBe(false);
    const champion = sheetOf('fighter', levels(7), {
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'champion'), levels: levels(7), spellsKnown: [] }],
    });
    expect(champion.skills.athletics).toMatchObject({ level: 'none', halfProficiency: true });
    expect(champion.skills.acrobatics).toMatchObject({ level: 'none', halfProficiency: true });
    expect(champion.skills.arcana).toMatchObject({ level: 'none', halfProficiency: false });
    expect(sheetOf('fighter', levels(7)).skills.athletics.halfProficiency).toBe(false);
  });

  it('drops the half mark where a full proficiency bonus outweighs Jack of All Trades', () => {
    const RULE = 'test-options:rule:class-variants';
    const id = 'test-options:feature:shadow-knack';
    const shadowKnack: LibraryEntry = {
      id,
      packId: 'test-options',
      type: 'feature',
      entry: {
        id,
        name: 'Shadow Knack',
        edition: '2014',
        source: { book: 'Test options', page: null },
        facts: [],
        text: [],
        rule: RULE,
        effects: [{ kind: 'bonus', to: 'skill', skill: 'stealth', value: { kind: 'proficiencyBonus' }, when: 'notProficient' }],
        owner: { type: 'class', slug: 'bard' },
        level: 1,
        parent: null,
        requires: null,
      },
    };
    const knack = libraryOf([...coreEntries, shadowKnack], [FEATS_RULE_ID, RULE]);
    const bard = sheetOf('bard', levels(2), { picks: { [`${refOf('class', 'bard').entryId}#skills`]: ['arcana', 'history', 'performance'] } }, [], knack);
    expect(bard.skills.stealth).toMatchObject({ level: 'none', halfProficiency: false, bonus: 4, bonuses: [{ value: 2 }] });
    expect(bard.skills.athletics).toMatchObject({ level: 'none', halfProficiency: true });
  });

  describe('a bard and Champion multiclass', () => {
    const multiclass = (fighterLevels: number) => {
      const character = characterOf('bard', levels(2), { baseScores: { ...SCORES, cha: 13 } });
      character.build.classes.push({
        class: refOf('class', 'fighter'),
        subclass: refOf('subclass', 'champion'),
        levels: Array.from({ length: fighterLevels }, (_, index) => ({ characterLevel: 3 + index, hitPoints: { kind: 'average' }, improvement: null })),
        spellsKnown: [],
      });
      return derive(character, library, []);
    };
    const jack = { source: { id: refOf('feature', 'jack-of-all-trades').entryId, name: 'Jack of All Trades', level: null }, value: 2 };
    const athlete = { source: { id: refOf('feature', 'remarkable-athlete').entryId, name: 'Remarkable Athlete', level: null }, value: 3 };

    it('adds only the larger share of the proficiency bonus to a check and to initiative', () => {
      const sheet = multiclass(11);
      expect(sheet.proficiencyBonus).toBe(5);
      expect(sheet.checks.str).toEqual({ bonus: 5, bonuses: [athlete] });
      expect(sheet.checks.int).toEqual({ bonus: 2, bonuses: [jack] });
      expect(sheet.initiative).toMatchObject({ value: 5, dexterity: 2, bonuses: [{ source: { name: 'Champion' }, value: 3 }] });
      expect(sheet.initiative.bonuses).toHaveLength(1);
      expect(sheet.skills.athletics).toMatchObject({ bonus: 5, bonuses: [{ source: { name: 'Champion' }, value: 3 }] });
      expect(sheet.skills.athletics.bonuses).toHaveLength(1);
      expect(sheet.skills.history).toMatchObject({ bonus: 2, bonuses: [{ source: { name: 'Bard' }, value: 2 }] });
    });

    it('adds an equal share once', () => {
      const sheet = multiclass(7);
      expect(sheet.proficiencyBonus).toBe(4);
      expect(sheet.checks.str.bonus).toBe(4);
      expect(sheet.checks.str.bonuses).toHaveLength(1);
      expect(sheet.initiative.value).toBe(4);
      expect(sheet.initiative.bonuses).toHaveLength(1);
    });
  });

  it('totals initiative as a Dexterity check for a Champion with Remarkable Athlete and a bard with Jack of All Trades', () => {
    const champion = sheetOf('fighter', levels(13), {
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'champion'), levels: levels(13), spellsKnown: [] }],
    });
    expect(champion.initiative.value).toBe(5);
    expect(champion.checks.dex.bonus).toBe(champion.initiative.value);
    const bard = sheetOf('bard', levels(2));
    expect(bard.checks.dex.bonus).toBe(bard.initiative.value);
  });

  it.each([
    ['embers', { 'embers-channel-divinity-ember-brand': 'Channel Divinity: Ember Brand', 'embers-channel-divinity-kindle-hearth': 'Channel Divinity: Kindle Hearth' }],
    ['wardens', { 'wardens-channel-divinity-rooted-stand': 'Channel Divinity: Rooted Stand', 'wardens-channel-divinity-wardens-call': "Channel Divinity: Warden's Call" }],
  ])('holds the Channel Divinity options of the %s oath and an action line for each', (oath, options) => {
    const sheet = sheetOf('paladin', levels(3), {
      classes: [{ class: refOf('class', 'paladin'), subclass: refOf('subclass', oath), levels: levels(3), spellsKnown: [] }],
    });
    const resource = sheet.resources.find((candidate) => candidate.name === 'Channel Divinity');
    expect(resource).toBeDefined();
    for (const [slug, name] of Object.entries(options)) {
      expect(sheet.features.map((feature) => feature.id)).toContain(refOf('feature', slug).entryId);
      expect(sheet.actions.filter((action) => action.name === name)).toMatchObject([{ type: name.endsWith('Ember Brand') ? 'bonus' : 'action', costs: [{ resource: resource?.id, amount: 1 }] }]);
    }
  });
});

describe('Channel Divinity across classes, against the bundled packs', () => {
  const paladin = (count: number): BuildClass => ({
    class: refOf('class', 'paladin'),
    subclass: refOf('subclass', 'devotion'),
    levels: Array.from({ length: count }, (_, index) => ({ characterLevel: 7 + index, hitPoints: { kind: 'average' }, improvement: null })),
    spellsKnown: [],
  });
  const clericPaladin = () => {
    const character = characterOf('cleric', levels(6));
    character.build.classes.push(paladin(4));
    return character;
  };

  it('is one row that Turn Undead and Sacred Weapon both spend', () => {
    const sheet = derive(clericPaladin(), library, []);
    expect(sheet.resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([{ id: 'shared:channel-divinity', max: 2 }]);
    const spending = (name: string) => sheet.actions.find((action) => action.name === name)?.costs;
    expect(spending('Channel Divinity: Turn Undead')).toEqual([{ resource: 'shared:channel-divinity', amount: 1 }]);
    expect(spending('Channel Divinity: Sacred Weapon')).toEqual([{ resource: 'shared:channel-divinity', amount: 1 }]);
  });

  it('keeps its used count when the paladin class is added', () => {
    const cleric = materialize(characterOf('cleric', levels(6)), library, []);
    const resources = cleric.resources.map((resource) => (resource.id === 'shared:channel-divinity' ? { ...resource, used: 1 } : resource));
    const multiclassed = materialize({ ...cleric, resources, build: clericPaladin().build }, library, []);
    expect(multiclassed.resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([
      { id: 'shared:channel-divinity', max: 2, used: 1 },
    ]);
  });

  it("is one Sacred Reserve row too, from a variant pack, that both classes' lines spend with their Channel Divinity", () => {
    const RULE = 'test-options:rule:class-variants';
    const reserve = (owner: string, level: number, values: number[], channel: string): LibraryEntry => {
      const id = `test-options:feature:${owner}-sacred-reserve`;
      return {
        id,
        packId: 'test-options',
        type: 'feature',
        entry: {
          id,
          name: 'Sacred Reserve',
          edition: '2014',
          source: { book: 'Test options', page: null },
          facts: [],
          text: [],
          rule: RULE,
          effects: [
            {
              kind: 'resource',
              id: 'sacred-reserve',
              name: 'Sacred Reserve',
              max: { kind: 'perLevel', values },
              recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
              sharedAs: 'sacred-reserve',
            },
            { kind: 'action', type: 'bonus', costs: [{ resource: '#sacred-reserve' }, { resource: channel }] },
          ],
          owner: { type: 'class', slug: owner },
          level,
          parent: null,
          requires: null,
        },
      };
    };
    const variants = libraryOf(
      [
        ...coreEntries,
        reserve('cleric', 2, [0, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3], 'channel-divinity-1-rest#channel-divinity'),
        reserve('paladin', 3, [0, 0, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4], 'channel-divinity#channel-divinity'),
      ],
      [FEATS_RULE_ID, RULE],
    );
    const sheet = derive(clericPaladin(), variants, []);
    // The larger of the cleric 6's 1 and the paladin 4's 2, not their sum.
    expect(sheet.resources.filter((resource) => resource.name === 'Sacred Reserve')).toMatchObject([{ id: 'shared:sacred-reserve', max: 2 }]);
    const costs = [
      { resource: 'shared:sacred-reserve', amount: 1 },
      { resource: 'shared:channel-divinity', amount: 1 },
    ];
    expect(sheet.actions.filter((action) => action.name === 'Sacred Reserve').map((action) => action.costs)).toEqual([costs, costs]);
  });
});

describe('Metamagic against the bundled packs', () => {
  const key = `${refOf('feature', 'metamagic-1').entryId}#option`;
  const metamagicChoices = (level: number, from = library) =>
    sheetOf('sorcerer', levels(level), {}, [], from).choices.filter((choice) => choice.key.includes(':metamagic-'));
  const RULE = 'test-options:rule:class-variants';
  const echoingSpell: LibraryEntry = {
    id: 'test-options:feature:metamagic-echoing-spell',
    packId: 'test-options',
    type: 'feature',
    entry: {
      id: 'test-options:feature:metamagic-echoing-spell',
      name: 'Metamagic: Echoing Spell',
      edition: '2014',
      source: { book: 'Test options', page: null },
      facts: [],
      text: [],
      rule: RULE,
      effects: [],
      owner: { type: 'class', slug: 'sorcerer' },
      level: 3,
      parent: 'metamagic-1',
      requires: null,
    },
  };

  it('asks for two options at 3rd, three at 10th and four at 17th, all on one choice', () => {
    expect([2, 3, 9, 10, 16, 17, 20].map((level) => metamagicChoices(level).map((choice) => [choice.key, choice.count]))).toEqual([
      [],
      [[key, 2]],
      [[key, 2]],
      [[key, 3]],
      [[key, 3]],
      [[key, 4]],
      [[key, 4]],
    ]);
  });

  it("offers another pack's Metamagic options at 10th", () => {
    const withVariants = libraryOf([...coreEntries, echoingSpell], [FEATS_RULE_ID, RULE]);
    const [choice] = metamagicChoices(10, withVariants);
    expect(choice?.count).toBe(3);
    // The SRD's eight and Echoing Spell.
    expect(choice?.options).toHaveLength(9);
    expect(choice?.options).toContain('metamagic-echoing-spell');
  });
});

describe('cantrips a subclass or feature grants, against the bundled packs', () => {
  const withSubclass = (className: string, subclass: string, level: number) =>
    sheetOf(className, levels(level), {
      classes: [{ class: refOf('class', className), subclass: refOf('subclass', subclass), levels: levels(level), spellsKnown: [] }],
    });

  it('gives a Gloamthief 3 prestidigitation with Intelligence, besides three cantrips of choice', () => {
    const sheet = withSubclass('rogue', 'gloamthief', 3);
    expect(sheet.spells.filter((spell) => spell.slug === 'prestidigitation')).toMatchObject([{ ability: 'int', from: { name: 'Gloamthief' } }]);
    expect(sheet.spellcasting).toMatchObject([{ cantripsKnown: { have: 0, max: 3 } }]);
  });

  it('gives a Way of Mist monk dancing lights with a Wisdom casting line and save DC', () => {
    const sheet = withSubclass('monk', 'mist', 3);
    expect(sheet.spells.filter((spell) => spell.slug === 'dancing-lights')).toMatchObject([{ ability: 'wis', from: { name: 'Mist' } }]);
    // Wisdom 12 (+1) and proficiency +2 at monk 3.
    expect(sheet.spellcasting).toMatchObject([{ name: 'Mist', ability: 'wis', attack: 3, dc: 11, cantripsKnown: null, spellsKnown: null }]);
  });
});

describe('attacks and attacks per action against the bundled packs', () => {
  const later = (from: number, count: number): BuildLevel[] =>
    Array.from({ length: count }, (_, index) => ({ characterLevel: from + index, hitPoints: { kind: 'average' }, improvement: null }));
  const multiclass = (first: string, firstLevels: number, second: string, secondLevels: number) =>
    sheetOf(first, levels(firstLevels), {
      classes: [
        { class: refOf('class', first), subclass: null, levels: levels(firstLevels), spellsKnown: [] },
        { class: refOf('class', second), subclass: null, levels: later(firstLevels + 1, secondLevels), spellsKnown: [] },
      ],
    });

  it("gives a fighter one attack, two from 5th level, three from 11th and four at 20th from Extra Attack's table", () => {
    expect([4, 5, 10, 11, 19, 20].map((level) => sheetOf('fighter', levels(level)).attacksPerAction)).toEqual([1, 2, 2, 3, 3, 4]);
  });

  it('takes the largest Extra Attack of several classes instead of adding them', () => {
    expect(multiclass('fighter', 5, 'paladin', 5).attacksPerAction).toBe(2);
    expect(multiclass('ranger', 5, 'fighter', 11).attacksPerAction).toBe(3);
    const drummer = (level: number) =>
      sheetOf('bard', levels(level), { classes: [{ class: refOf('class', 'bard'), subclass: refOf('subclass', 'drum'), levels: levels(level), spellsKnown: [] }] });
    expect([4, 5].map((level) => drummer(level).attacksPerAction)).toEqual([1, 2]);
  });

  it('lowers the critical range with Improved and Superior Critical', () => {
    const champion = (level: number) =>
      sheetOf('fighter', levels(level), {
        classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'champion'), levels: levels(level), spellsKnown: [] }],
      });
    expect([2, 3, 14, 15].map((level) => champion(level).criticalRange)).toEqual([20, 19, 19, 18]);
  });

  it("adds Brutal Critical's dice by barbarian level, and Savage Attacks for a half-orc", () => {
    expect([8, 9, 13, 17].map((level) => sheetOf('barbarian', levels(level)).criticalDice.map((dice) => dice.count))).toEqual([[], [1], [2], [3]]);
    const race = { race: refOf('race', 'half-orc'), subrace: null, label: null };
    expect(sheetOf('barbarian', levels(9), { race }).criticalDice.map(({ count, source }) => [source.name, count])).toEqual([
      ['Brutal Critical', 1],
      ['Savage Attacks', 1],
    ]);
  });

  it('keeps Aura of Protection out of a death save, as its paladin must be conscious to grant it, and gives a fighter none', () => {
    const paladin = sheetOf('paladin', levels(6), { baseScores: { ...SCORES, cha: 16 } });
    expect(paladin.saves.wis.bonuses.map(({ source, value }) => [source.name, value])).toEqual([['Paladin', 3]]);
    expect(paladin.deathSave).toEqual({ bonus: 0, bonuses: [] });
    expect(sheetOf('fighter', levels(6)).deathSave).toEqual({ bonus: 0, bonuses: [] });
  });

  it('gives a death save the bonus of an attuned Cloak of Protection, not that of a held Staff of Power', () => {
    const sheet = sheetOf('wizard', levels(6), {}, [worn('cloak-of-protection'), worn('staff-of-power')]);
    expect(sheet.saves.wis.bonuses.map(({ source, value }) => [source.name, value])).toEqual([
      ['Cloak of Protection', 1],
      ['Staff of Power', 2],
    ]);
    expect(sheet.deathSave.bonus).toBe(1);
    expect(sheet.deathSave.bonuses.map(({ source, value }) => [source.name, value])).toEqual([['Cloak of Protection', 1]]);
  });

  it('gives rolled hit dice a minimum with the Hardy feat', () => {
    expect(sheetOf('fighter', levels(4)).hitDieMinimumFrom).toBeNull();
    const hardy = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: refOf('feat', 'hardy') } }));
    expect(hardy.hitDieMinimumFrom?.name).toBe('Hardy');
    expect(hardy.abilityScores.str).toBe(SCORES.str + 1);
  });

  it('gives each weapon line its item', () => {
    const sword = worn('longsword');
    expect(sheetOf('fighter', levels(1), {}, [sword]).attacks.map((attack) => attack.itemId)).toEqual([sword.id, null]);
  });

  it('adds the +1 of a magic weapon to hit and to damage, from its own bonus or its effects', () => {
    const plusOne = worn('weapon-1', { name: 'Longsword, +1', gear: { weapon: library.bySlug('item', 'longsword')?.entry.weapon ?? null, armor: null } });
    const lines = sheetOf('fighter', levels(1), {}, [worn('longsword'), plusOne, worn('mace-of-smiting')]).attacks;

    expect(lines.map(({ source, toHit, damage }) => [source.kind === 'weapon' ? source.name : 'unarmed', toHit, damage?.modifier])).toEqual([
      ['Longsword', 4, 2],
      ['Longsword, +1', 5, 3],
      ['Mace of Smiting', 5, 3],
      ['unarmed', 4, 3],
    ]);
  });
});

describe('the Freeborn human against the bundled packs', () => {
  const human = refOf('race', 'human');
  const freeborn = refOf('subrace', 'freeborn');

  it('gives a human +1 to every ability, and a Freeborn human only its three picks', () => {
    expect(sheetOf('fighter', levels(1), { race: { race: human, subrace: null, label: null } }).abilityScores).toEqual({
      str: 16,
      dex: 15,
      con: 14,
      int: 11,
      wis: 13,
      cha: 9,
    });
    const sheet = sheetOf('fighter', levels(1), {
      race: { race: human, subrace: freeborn, label: null },
      picks: { [`${freeborn.entryId}#ability`]: ['str', 'con', 'wis'] },
    });
    expect(sheet.abilityScores).toEqual({ ...SCORES, str: 16, con: 14, wis: 13 });
    expect(sheet.abilityBreakdown.dex.parts).toEqual([]);
  });

  const featKey = `${refOf('feature', 'freeborn-talent').entryId}#feat`;
  const freebornHuman = (picks: Record<string, string[]>, from = library, classLevels = levels(1), baseScores = SCORES) =>
    sheetOf('fighter', classLevels, { race: { race: human, subrace: freeborn, label: null }, baseScores, picks }, [], from);
  const featChoice = (sheet: Sheet) => sheet.allChoices.find((choice) => choice.key === featKey);

  it('offers a Freeborn human the feats whose requirements hold', () => {
    const choice = featChoice(freebornHuman({}));
    expect(choice).toMatchObject({ spec: { type: 'feat', from: 'any' }, count: 1, picked: [] });
    expect(choice?.options).toEqual(expect.arrayContaining(['deep-reserves', 'hardy', 'hedge-magic', 'grappler']));
    expect(choice?.options).not.toContain('rite-keeper');

    const weak = featChoice(freebornHuman({}, library, levels(1), { ...SCORES, str: 12 }));
    expect(weak?.options).toContain('deep-reserves');
    expect(weak?.options).not.toContain('grappler');
  });

  it('checks the armour, spellcasting and either-ability requirements', () => {
    const fighter = featChoice(freebornHuman({}))?.options ?? [];
    expect(fighter).toEqual(expect.arrayContaining(['bulwark', 'plated-training', 'muffled-mail', 'shield-drill']));
    expect(fighter).not.toContain('spark-focus');
    expect(fighter).not.toContain('rite-keeper');
    const wizard = featChoice(
      sheetOf('wizard', levels(1), { race: { race: human, subrace: freeborn, label: null }, baseScores: { ...SCORES, cha: 13 } }),
    )?.options ?? [];
    expect(wizard).toEqual(expect.arrayContaining(['spark-focus', 'spellpiercer', 'rite-keeper']));
    expect(wizard).not.toContain('bulwark');
    expect(wizard).not.toContain('plated-training');
    expect(wizard).not.toContain('shield-drill');
  });

  it('is left out with the Feats rule off, its feat trait too', () => {
    const withoutFeats = libraryOf(coreEntries, []);
    expect(withoutFeats.bySlug('subrace', 'freeborn')).toBeUndefined();
    expect(withoutFeats.bySlug('feature', 'freeborn-talent')).toBeUndefined();
    expect(withoutFeats.bySlug('feat', 'deep-reserves')).toBeDefined();
  });

  describe('Hearthborn with the Feats rule off', () => {
    const lineageLibrary = libraryOf([...coreEntries, ...hearthbornEntries()], [TEST_ORIGIN_RULE_ID]);
    const lineageRace = lineageLibrary.bySlug('race', 'hearthborn');
    const lineageFeat = lineageLibrary.bySlug('feature', 'hearthborn-feat');
    if (lineageRace === undefined || lineageFeat === undefined) {
      throw new Error('Should hold Hearthborn.');
    }
    const lineageKey = `${lineageFeat.id}#feat`;
    const lineage = (picks: Record<string, string[]>, classLevels = levels(1)) =>
      sheetOf('fighter', classLevels, { race: { race: libraryRefOf(lineageRace), subrace: null, label: null }, picks }, [], lineageLibrary);
    const lineageChoice = (sheet: Sheet) => sheet.allChoices.find((choice) => choice.key === lineageKey);

    it("offers its Feat trait the library's feats", () => {
      const choice = lineageChoice(lineage({}));
      expect(choice).toMatchObject({ spec: { type: 'feat', from: 'any' }, count: 1, picked: [] });
      expect(choice?.options).toEqual(expect.arrayContaining(['deep-reserves', 'hardy', 'hedge-magic', 'steadfast']));
    });

    it('offers no feat tied to a pack rule that is off', () => {
      const packRule = `${TEST_PACK_ID}:rule:optional-feats`;
      const withPackRule = coreEntries.map((entry): LibraryEntry =>
        entry.type === 'feat' && entry.entry.name === 'Deep Reserves' ? { ...entry, entry: { ...entry.entry, rule: packRule } } : entry,
      );
      const ruled = libraryOf([...withPackRule, ...hearthbornEntries()], [TEST_ORIGIN_RULE_ID]);
      const choice = lineageChoice(
        sheetOf('fighter', levels(1), { race: { race: libraryRefOf(lineageRace), subrace: null, label: null } }, [], ruled),
      );
      expect(choice?.options).toContain('hardy');
      expect(choice?.options).not.toContain('deep-reserves');
    });

    it("applies the picked feat and its own option's effects", () => {
      const steadfast = refOf('feat', 'steadfast').entryId;
      const sheet = lineage({ [lineageKey]: ['steadfast'], [`${steadfast}#option`]: ['steadfast-wis'] });
      expect(sheet.warnings).toEqual([]);
      expect(sheet.features.map((feature) => feature.name)).toContain('Steadfast');
      expect(sheet.abilityScores.wis).toBe(SCORES.wis + 1);
      expect(sheet.saves.wis.proficient).toBe(true);
    });

    it('takes no feat at an Ability Score Improvement', () => {
      const deepReserves = refOf('feat', 'deep-reserves');
      const sheet = lineage({}, levels(4, { 4: { kind: 'feat', feat: deepReserves } }));
      expect(sheet.warnings).toContainEqual({ kind: 'missingEntry', ref: deepReserves });
      expect(sheet.features.map((feature) => feature.name)).not.toContain('Deep Reserves');
    });
  });

  it("grants a picked feat under its own name, with its own choices and their effects", () => {
    const hedgeMagic = refOf('feat', 'hedge-magic').entryId;
    const sheet = freebornHuman({ [featKey]: ['hedge-magic'] });
    expect(sheet.features.map((feature) => feature.name)).toContain('Hedge Magic');
    expect(sheet.allChoices.find((choice) => choice.key === `${hedgeMagic}#option`)).toMatchObject({
      source: { id: hedgeMagic, name: 'Hedge Magic' },
      picked: [],
    });

    const wizard = refOf('feature', 'hedge-magic-wizard').entryId;
    const picked = freebornHuman({
      [featKey]: ['hedge-magic'],
      [`${hedgeMagic}#option`]: ['hedge-magic-wizard'],
      [`${wizard}#cantrip`]: ['fire-bolt'],
      [`${wizard}#spell`]: ['shield'],
    });
    expect(picked.spells.map((spell) => spell.slug)).toEqual(expect.arrayContaining(['fire-bolt', 'shield']));
    expect(picked.spellcasting.map((line) => [line.name, line.ability])).toContainEqual(['Hedge Magic', 'int']);

    const steadfast = refOf('feat', 'steadfast').entryId;
    const steadfastSheet = freebornHuman({ [featKey]: ['steadfast'], [`${steadfast}#option`]: ['steadfast-wis'] });
    expect(steadfastSheet.abilityScores.wis).toBe(SCORES.wis + 1);
    expect(steadfastSheet.saves.wis.proficient).toBe(true);
    expect(featChoice(steadfastSheet)?.options).toContain('steadfast');
  });

  it('warns about a picked feat the library lacks, from the subrace', () => {
    const warnings = freebornHuman({ [featKey]: ['gone'] }).warnings.filter((warning) => warning.kind === 'missingSlug');
    expect(warnings).toMatchObject([{ type: 'feat', slug: 'gone', source: { id: freeborn.entryId } }]);
  });

  it('leaves a feat taken at a level out of the pick, and counts a feat picked twice once', () => {
    const reservesAtFour = levels(4, { 4: { kind: 'feat', feat: refOf('feat', 'deep-reserves') } });
    expect(featChoice(freebornHuman({}, library, reservesAtFour))?.options).not.toContain('deep-reserves');
    const once = freebornHuman({}, library, reservesAtFour).maxHitPoints.value;
    expect(freebornHuman({ [featKey]: ['deep-reserves'] }, library, reservesAtFour).maxHitPoints.value).toBe(once);
    expect(freebornHuman({ [featKey]: ['deep-reserves'] }, library, levels(4)).maxHitPoints.value).toBe(once);
  });
});

describe('features that replace another, against the bundled packs', () => {
  const RULE = 'test-options:rule:class-variants';
  const variantFeature = (slug: string, name: string, owner: string, level: number, patch: Partial<FeatureEntry>): LibraryEntry => {
    const id = `test-options:feature:${slug}`;
    return {
      id,
      packId: 'test-options',
      type: 'feature',
      entry: {
        id,
        name,
        edition: '2014',
        source: { book: 'Test options', page: null },
        facts: [],
        text: [],
        rule: RULE,
        effects: [],
        owner: { type: 'class', slug: owner },
        level,
        parent: null,
        requires: null,
        ...patch,
      },
    };
  };
  const hallowedBlows = variantFeature('cleric-hallowed-blows', 'Hallowed Blows', 'cleric', 8, { replaces: ['Divine Strike', 'Banked Coals'] });
  const markedQuarry = variantFeature('ranger-marked-quarry', 'Marked Quarry', 'ranger', 1, {
    replaces: ['favored-enemy-1-type', 'favored-enemy-2-types', 'favored-enemy-3-enemies'],
    effects: [
      {
        kind: 'resource',
        id: 'marked-quarry',
        name: 'Marked Quarry',
        max: { kind: 'proficiencyBonus' },
        recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
      },
      { kind: 'action', type: 'free', uses: '#marked-quarry' },
    ],
  });
  const variantEntries = [...coreEntries, hallowedBlows, markedQuarry];
  const withRule = libraryOf(variantEntries, [FEATS_RULE_ID, RULE]);
  const withoutRule = libraryOf(variantEntries, [FEATS_RULE_ID]);
  const names = (sheet: Sheet) => sheet.features.map((feature) => feature.name);
  const struck = (entry: LibraryEntry): Partial<Build> => ({ removed: [`feature:${entry.id}`] });
  const lifeCleric = (level: number): BuildClass => ({
    class: refOf('class', 'cleric'),
    subclass: refOf('subclass', 'life'),
    levels: levels(level),
    spellsKnown: [],
  });
  const cleric = (level: number, from: Library, patch: Partial<Build> = {}) =>
    sheetOf('cleric', levels(level), { classes: [lifeCleric(level)], ...patch }, [], from);

  it('drops Divine Strike for a cleric with Hallowed Blows while the optional rule is on', () => {
    expect(names(cleric(8, withoutRule))).toContain('Divine Strike');
    expect(names(cleric(8, withoutRule))).not.toContain('Hallowed Blows');
    const sheet = cleric(8, withRule);
    expect(names(sheet)).toContain('Hallowed Blows');
    expect(names(sheet)).not.toContain('Divine Strike');
    expect(sheet.features.flatMap((feature) => feature.notes.map((note) => note.label))).not.toContain('Divine Strike');
    expect(names(cleric(7, withRule))).not.toContain('Hallowed Blows');
  });

  it('offers Remove on a feature an optional rule adds, and brings the replaced one back when it is struck', () => {
    const clericId = refOf('class', 'cleric').entryId;
    expect(cleric(8, withRule).features.find((feature) => feature.name === 'Hallowed Blows')?.removeKey).toBe(`feature:${hallowedBlows.id}`);
    expect(cleric(8, withoutRule).features.every((feature) => feature.removeKey === null)).toBe(true);

    const sheet = cleric(8, withRule, struck(hallowedBlows));
    expect(names(sheet)).toContain('Divine Strike');
    expect(names(sheet)).not.toContain('Hallowed Blows');
    expect(sheet.removedFeatures).toEqual([
      { key: `feature:${hallowedBlows.id}`, name: 'Hallowed Blows', source: { id: clericId, name: 'Cleric', level: 8 }, level: 8 },
    ]);
    expect(cleric(8, withRule).removedFeatures).toEqual([]);
  });

  it('matches slugs within the class: Marked Quarry takes the place of the three Favored Enemy rows', () => {
    const sheet = sheetOf('ranger', levels(14), {}, [], withRule);
    expect(names(sheet).filter((name) => name.startsWith('Favored') || name === 'Marked Quarry')).toEqual(['Marked Quarry']);
    expect(sheet.resources.map((resource) => resource.name)).toContain('Marked Quarry');
    expect(sheet.actions.map((action) => action.name)).toContain('Marked Quarry');

    const restored = sheetOf('ranger', levels(14), struck(markedQuarry), [], withRule);
    expect(names(restored).filter((name) => name.startsWith('Favored') || name === 'Marked Quarry')).toEqual([
      'Favored Enemy',
      'Favored Enemy (2 types)',
      'Favored Enemy (3 enemies)',
    ]);
    expect(restored.resources.map((resource) => resource.name)).not.toContain('Marked Quarry');
    expect(restored.actions.map((action) => action.name)).not.toContain('Marked Quarry');
  });

  it("leaves another class's features alone: a ranger's Marked Quarry doesn't touch a cleric's Divine Strike", () => {
    const ranger: BuildClass = {
      class: refOf('class', 'ranger'),
      subclass: null,
      levels: [{ characterLevel: 9, hitPoints: { kind: 'average' }, improvement: null }],
      spellsKnown: [],
    };
    const sheet = cleric(8, withRule, { classes: [lifeCleric(8), ranger], ...struck(hallowedBlows) });
    expect(names(sheet)).toEqual(expect.arrayContaining(['Divine Strike', 'Marked Quarry']));
    expect(names(sheet)).not.toContain('Favored Enemy');
  });

  it("materializes to the same character twice, and drops a struck feature's resource row", () => {
    const once = materialize(characterOf('ranger', levels(5)), withRule, []);
    expect(materialize(once, withRule, [])).toEqual(once);
    expect(once.resources.map((resource) => resource.name)).toContain('Marked Quarry');

    const build = { ...characterOf('ranger', levels(5)).build, ...struck(markedQuarry) };
    const struckOnce = materialize({ ...once, build }, withRule, []);
    expect(materialize(struckOnce, withRule, [])).toEqual(struckOnce);
    expect(struckOnce.resources.map((resource) => resource.name)).not.toContain('Marked Quarry');

    const freebornHuman = characterOf('fighter', levels(1), {
      race: { race: refOf('race', 'human'), subrace: refOf('subrace', 'freeborn'), label: null },
    });
    const humanOnce = materialize(freebornHuman, library, []);
    expect(materialize(humanOnce, library, [])).toEqual(humanOnce);
    expect(humanOnce.abilityScores).toEqual(SCORES);
  });

  it('keeps a feature whose replacer is itself replaced, and keeps replacers that replace each other', () => {
    const greaterStrikes = variantFeature('cleric-greater-strikes', 'Greater Strikes', 'cleric', 8, { replaces: ['Hallowed Blows'] });
    const loopA = variantFeature('cleric-loop-a', 'Loop A', 'cleric', 8, { replaces: ['Loop B'] });
    const loopB = variantFeature('cleric-loop-b', 'Loop B', 'cleric', 8, { replaces: ['cleric-loop-a'] });
    const chained = libraryOf([...variantEntries, greaterStrikes, loopA, loopB], [FEATS_RULE_ID, RULE]);
    expect(names(cleric(8, chained))).toEqual(expect.arrayContaining(['Greater Strikes', 'Divine Strike', 'Loop A', 'Loop B']));
    expect(names(cleric(8, chained))).not.toContain('Hallowed Blows');
    expect(names(cleric(8, chained, struck(greaterStrikes)))).toContain('Hallowed Blows');
    expect(names(cleric(8, chained, struck(greaterStrikes)))).not.toContain('Divine Strike');
  });

  it("drops the languages a struck Far Wanderer gave and keeps the player's own", () => {
    const farWanderer = variantFeature('ranger-far-wanderer', 'Far Wanderer', 'ranger', 1, {
      effects: [{ kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 2 }, of: { type: 'language', from: 'any' } }],
    });
    const wandererLibrary = libraryOf([...coreEntries, farWanderer], [FEATS_RULE_ID, RULE]);
    const context = { library: wandererLibrary, items: [] };
    const ranger = characterOf('ranger', levels(5), { picks: { [`${farWanderer.id}#languages`]: ['draconic', 'elvish'] } });
    const once = materialize({ ...ranger, proficiencies: { ...ranger.proficiencies, languages: ['Gnomish'] } }, wandererLibrary, []);
    expect(once.proficiencies.languages).toEqual(['Draconic', 'Elvish', 'Gnomish']);

    const struckOnce = applyChange(once, { field: 'build', value: { ...ranger.build, ...struck(farWanderer) } }, context);
    expect(struckOnce.proficiencies.languages).toEqual(['Gnomish']);
    const restored = applyChange(struckOnce, { field: 'build', value: ranger.build }, context);
    expect(restored.proficiencies.languages).toEqual(['Draconic', 'Elvish', 'Gnomish']);
  });
});

describe('which features can be struck, against the bundled packs', () => {
  const source = { book: 'Test book', page: 7 };
  const glimmerTouched: LibraryEntry = {
    id: 'book:feat:glimmer-touched',
    packId: 'book',
    type: 'feat',
    entry: {
      id: 'book:feat:glimmer-touched',
      name: 'Glimmer Touched',
      edition: '2014',
      source,
      facts: [],
      text: [],
      rule: FEATS_RULE_ID,
      prerequisite: null,
      requires: null,
      effects: [{ kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: ['glimmer-touched-wisdom'] } }],
    },
  };
  const glimmerTouchedWisdom: LibraryEntry = {
    id: 'book:feature:glimmer-touched-wisdom',
    packId: 'book',
    type: 'feature',
    entry: {
      id: 'book:feature:glimmer-touched-wisdom',
      name: 'Glimmer Touched: Wisdom',
      edition: '2014',
      source,
      facts: [],
      text: [],
      rule: FEATS_RULE_ID,
      effects: [{ kind: 'abilityBonus', ability: 'wis', bonus: 1 }],
      owner: { type: 'feat', slug: 'glimmer-touched' },
      level: null,
      parent: null,
      requires: null,
    },
  };
  const glimmerLibrary = libraryOf([...coreEntries, glimmerTouched, glimmerTouchedWisdom], [FEATS_RULE_ID]);

  it('offers no Remove on Freeborn traits, a feat or the option a feat picks, and ignores a key that strikes one', () => {
    const fighter = (patch: Partial<Build> = {}) =>
      sheetOf(
        'fighter',
        levels(4, { 4: { kind: 'feat', feat: libraryRefOf(glimmerTouched) } }),
        {
          race: { race: refOf('race', 'human'), subrace: refOf('subrace', 'freeborn'), label: null },
          picks: { [`${glimmerTouched.id}#option`]: ['glimmer-touched-wisdom'] },
          ...patch,
        },
        [],
        glimmerLibrary,
      );
    const sheet = fighter();
    expect(sheet.features.map((feature) => feature.name)).toEqual(
      expect.arrayContaining(['Roads Walked', 'Talent', 'Glimmer Touched', 'Glimmer Touched: Wisdom']),
    );
    expect(sheet.features.filter((feature) => feature.removeKey !== null)).toEqual([]);

    const keyed = fighter({ removed: [`feature:${glimmerTouchedWisdom.id}`, `feature:${refOf('feature', 'freeborn-roads').entryId}`] });
    expect(keyed.features.map((feature) => feature.name)).toEqual(expect.arrayContaining(['Roads Walked', 'Glimmer Touched: Wisdom']));
    expect(keyed.removedFeatures).toEqual([]);
  });

  it('offers no Remove on a bundled feat option picked through a choice', () => {
    const sheet = sheetOf('fighter', levels(4, { 4: { kind: 'feat', feat: refOf('feat', 'steadfast') } }), {
      picks: { [`${refOf('feat', 'steadfast').entryId}#option`]: ['steadfast-wis'] },
    });
    expect(sheet.features.map((feature) => feature.name)).toContain('Steadfast: Wisdom');
    expect(sheet.features.filter((feature) => feature.removeKey !== null)).toEqual([]);
  });
});

describe('spell lists, against the bundled packs', () => {
  const listOf = (sheet: Sheet, className: string) => {
    const list = sheet.spellcasting.find((line) => line.name === className)?.list;
    if (list === undefined || list === null) {
      throw new Error(`No ${className} spell list on the sheet.`);
    }
    return list;
  };
  const offers = (sheet: Sheet, className: string, spell: string, from = library) => {
    const entry = from.bySlug('spell', spell);
    if (entry === undefined) {
      throw new Error(`No spell ${spell} in the library.`);
    }
    return onSpellList(listOf(sheet, className), entry);
  };
  const warlock = (subclass: string | null) => {
    const buildClass = { class: refOf('class', 'warlock'), subclass: subclass === null ? null : refOf('subclass', subclass), levels: levels(1), spellsKnown: [] };
    return sheetOf('warlock', levels(1), { classes: [buildClass] });
  };

  it('offers a Fiend warlock the Fiend expanded spells and a Gloaming warlock the Gloaming ones', () => {
    expect(offers(warlock(null), 'Warlock', 'burning-hands')).toBe(false);
    expect(offers(warlock('fiend'), 'Warlock', 'burning-hands')).toBe(true);
    expect(offers(warlock('fiend'), 'Warlock', 'fog-cloud')).toBe(false);
    expect(offers(warlock('gloaming'), 'Warlock', 'fog-cloud')).toBe(true);
    expect(offers(warlock('gloaming'), 'Warlock', 'eldritch-blast')).toBe(true);
  });

  const BOOK = 'book';
  const RULE = `${BOOK}:rule:optional-class-features`;
  const coreEntry = <T extends EntryType>(type: T, slug: string) => {
    const entry = library.bySlug(type, slug);
    if (entry === undefined) {
      throw new Error(`No ${type} ${slug} in the library.`);
    }
    return entry;
  };
  const wizard = coreEntry('class', 'wizard');
  const wizardCasting = wizard.entry.progression.spellcasting;
  if (wizardCasting === null) {
    throw new Error('The SRD wizard casts no spells.');
  }
  const tinkerId = `${BOOK}:class:tinker`;
  const tinker: LibraryEntryOf<'class'> = {
    ...wizard,
    id: tinkerId,
    packId: BOOK,
    entry: {
      ...wizard.entry,
      id: tinkerId,
      name: 'Tinker',
      effects: [{ kind: 'spellList', spells: ['shocking-grasp', 'guidance', 'cure-wounds', 'grease', 'gleam-ward'] }],
      progression: {
        ...wizard.entry.progression,
        spellcasting: {
          ...wizardCasting,
          factor: 'halfUp',
          list: 'tinker',
          cantripsKnown: Array<number>(20).fill(2),
          prepares: 'abilityPlusHalfLevel',
        },
      },
    },
  };
  const bookFeature = (slug: string, owner: FeatureEntry['owner'], patch: Partial<FeatureEntry>): LibraryEntry => {
    const id = `${BOOK}:feature:${slug}`;
    const base = coreEntry('feature', 'arcane-recovery');
    return { ...base, id, packId: BOOK, entry: { ...base.entry, id, name: slug, owner, level: 1, parent: null, requires: null, ...patch } };
  };
  const draconic = coreEntry('subclass', 'draconic');
  const groveSoulId = `${BOOK}:subclass:grove-soul`;
  const groveSoul: LibraryEntryOf<'subclass'> = {
    ...draconic,
    id: groveSoulId,
    packId: BOOK,
    entry: { ...draconic.entry, id: groveSoulId, name: 'Grove Soul', title: 'Grove Soul', effects: [] },
  };
  const fiend = coreEntry('subclass', 'fiend');
  const fallingStarId = `${BOOK}:subclass:falling-star`;
  const fallingStar: LibraryEntryOf<'subclass'> = {
    ...fiend,
    id: fallingStarId,
    packId: BOOK,
    entry: {
      ...fiend.entry,
      id: fallingStarId,
      name: 'The Falling Star',
      title: 'The Falling Star',
      effects: [{ kind: 'spellList', spells: ['bless', 'silent-image', 'daylight', 'stoneskin', 'cone-of-cold', 'meteor-swarm'] }],
    },
  };
  const hedgeMagicFeat = coreEntry('feat', 'hedge-magic');
  const tinkersTrickId = `${BOOK}:feat:tinkers-trick`;
  const fromTinkerList = (id: string, minLevel: number, maxLevel: number): Effect => ({
    kind: 'choose',
    id,
    count: { kind: 'fixed', value: 1 },
    of: { type: 'spell', from: { list: 'tinker', minLevel, maxLevel }, prepared: 'known', ability: 'int' },
  });
  const tinkersTrick: LibraryEntryOf<'feat'> = {
    ...hedgeMagicFeat,
    id: tinkersTrickId,
    packId: BOOK,
    entry: { ...hedgeMagicFeat.entry, id: tinkersTrickId, name: "Tinker's Trick", effects: [fromTinkerList('cantrip', 0, 0), fromTinkerList('spell', 1, 1)] },
  };
  const bookEntries = [
    ...coreEntries,
    tinker,
    tinkersTrick,
    groveSoul,
    fallingStar,
    bookFeature('grove-blood', { type: 'subclass', slug: 'grove-soul' }, { effects: [{ kind: 'spellList', lists: ['druid'] }] }),
    bookFeature('extra-druid-spells', { type: 'class', slug: 'druid' }, { rule: RULE, effects: [{ kind: 'spellList', spells: ['flame-strike'] }] }),
    bookFeature('extra-wizard-spells', { type: 'class', slug: 'wizard' }, { rule: RULE, effects: [{ kind: 'spellList', spells: ['sanctuary'] }] }),
  ];
  const withRule = libraryOf(bookEntries, [FEATS_RULE_ID, RULE]);
  const withoutRule = libraryOf(bookEntries, [FEATS_RULE_ID]);
  const bookRef = (type: EntryType, slug: string): LibraryRef => ({ packId: BOOK, entryId: `${BOOK}:${type}:${slug}` });
  const bookSheet = (from: Library, buildClass: BuildClass, patch: Partial<Build> = {}, spells: string[] = []) => {
    const character = characterOf('wizard', buildClass.levels, { classes: [buildClass], ...patch });
    const rows = spells.map((slug) => spellFromEntry(coreEntry('spell', slug), `row-${slug}`));
    return derive({ ...character, spells: rows }, from, []);
  };

  it('lets a tinker prepare from its full list, leaving out a listed spell the library lacks', () => {
    const tinker1 = { class: bookRef('class', 'tinker'), subclass: null, levels: levels(1), spellsKnown: [] };
    const sheet = bookSheet(withRule, tinker1, {}, ['cure-wounds', 'fireball']);

    expect(listOf(sheet, 'Tinker')).toEqual({ classes: ['tinker'], spells: ['shocking-grasp', 'guidance', 'cure-wounds', 'grease'] });
    expect(offers(sheet, 'Tinker', 'grease', withRule)).toBe(true);
    expect(offers(sheet, 'Tinker', 'fireball', withRule)).toBe(false);
    expect(sheet.spellcasting[0]?.prepared).toEqual({ have: 1, max: 1 });
    expect(sheet.warnings).toEqual([]);
  });

  it('gives a tinker its Intelligence modifier plus half its level, rounded down, to prepare', () => {
    const tinker5 = { class: bookRef('class', 'tinker'), subclass: null, levels: levels(5), spellsKnown: [] };
    const sheet = bookSheet(withRule, tinker5, { baseScores: { ...SCORES, int: 16 } }, ['cure-wounds', 'grease', 'fireball']);

    expect(sheet.spellcasting[0]?.prepared).toEqual({ have: 2, max: 5 });
  });

  it('offers a Grove Soul the druid spells as sorcerer spells', () => {
    const sorcerer = { class: refOf('class', 'sorcerer'), subclass: bookRef('subclass', 'grove-soul'), levels: levels(1), spellsKnown: [] };

    expect(listOf(bookSheet(withRule, sorcerer), 'Sorcerer').classes).toEqual(['sorcerer', 'druid']);
    expect(offers(bookSheet(withRule, sorcerer), 'Sorcerer', 'cure-wounds', withRule)).toBe(true);
    expect(offers(bookSheet(withRule, { ...sorcerer, subclass: refOf('subclass', 'draconic') }), 'Sorcerer', 'cure-wounds', withRule)).toBe(false);
  });

  it("lists a pack's cleric spell only while the pack is on, and a spell in two packs once, as the core pack's", () => {
    const bless = coreEntry('spell', 'bless');
    const bookSpell = (slug: string, name: string): LibraryEntry => {
      const id = `${BOOK}:spell:${slug}`;
      return { ...bless, id, packId: BOOK, entry: { ...bless.entry, id, name } };
    };
    const withPack = libraryOf([...coreEntries, bookSpell('holy-ward', 'Holy Ward'), bookSpell('bless', 'Bless Again')], [FEATS_RULE_ID]);
    const cleric = { class: refOf('class', 'cleric'), subclass: null, levels: levels(1), spellsKnown: [] };
    const slugs = (from: Library) => bookSheet(from, cleric).listSpells.map((spell) => spell.slug);

    expect(slugs(withPack)).toContain('holy-ward');
    expect(slugs(library)).not.toContain('holy-ward');
    expect(slugs(withPack).filter((slug) => slug === 'bless')).toEqual(['bless']);
    expect(bookSheet(withPack, cleric).listSpells.find((spell) => spell.slug === 'bless')).toMatchObject({ name: 'Bless', libraryRef: libraryRefOf(bless) });
  });

  it('lists the spells an Extra Spells feature adds only while its optional rule is on', () => {
    const druid9 = { class: refOf('class', 'druid'), subclass: null, levels: levels(9), spellsKnown: [] };
    const listed = (from: Library) => bookSheet(from, druid9).listSpells.find((spell) => spell.slug === 'flame-strike');

    expect(listed(withRule)?.classes).toEqual([refOf('class', 'druid').entryId]);
    expect(listed(withoutRule)).toBeUndefined();
  });

  it('widens the druid list with an Extra Spells feature only while its optional rule is on', () => {
    const druid = { class: refOf('class', 'druid'), subclass: null, levels: levels(1), spellsKnown: [] };

    expect(offers(bookSheet(withRule, druid), 'Druid', 'flame-strike', withRule)).toBe(true);
    expect(offers(bookSheet(withoutRule, druid), 'Druid', 'flame-strike', withoutRule)).toBe(false);
  });

  const thirdCaster = (className: string, subclass: string) => ({ class: refOf('class', className), subclass: refOf('subclass', subclass), levels: levels(3), spellsKnown: [] });

  it.each([
    ['fighter', 'runeguard', 'Fighter', true],
    ['rogue', 'gloamthief', 'Rogue', false],
  ])('widens a %s %s with Extra Wizard Spells only while its optional rule is on, its schools on top', (className, subclass, name, abjuration) => {
    const sheet = bookSheet(withRule, thirdCaster(className, subclass));
    const schools = sheet.spellcasting.find((each) => each.name === name)?.schools ?? null;

    expect(listOf(sheet, name)).toEqual({ classes: ['wizard'], spells: ['sanctuary'] });
    expect(listOf(bookSheet(withoutRule, thirdCaster(className, subclass)), name)).toEqual({ classes: ['wizard'], spells: [] });
    expect(withRule.bySlug('spell', 'sanctuary')?.entry.school).toBe('abjuration');
    expect(schools).not.toBeNull();
    expect(schoolFits(schools, 0, 'abjuration')).toBe(abjuration);
  });

  it('leaves a wizard its own list with Extra Wizard Spells, and leaves them out once struck', () => {
    const wizard = { class: refOf('class', 'wizard'), subclass: null, levels: levels(3), spellsKnown: [] };
    const struck = { removed: [featureKey(bookRef('feature', 'extra-wizard-spells').entryId)] };

    expect(listOf(bookSheet(withRule, wizard), 'Wizard')).toEqual({ classes: ['wizard'], spells: ['sanctuary'] });
    expect(listOf(bookSheet(withoutRule, wizard), 'Wizard')).toEqual({ classes: ['wizard'], spells: [] });
    expect(listOf(bookSheet(withRule, wizard, struck), 'Wizard')).toEqual({ classes: ['wizard'], spells: [] });
  });

  it('gives a Grove Soul the Extra Druid Spells with the druid list', () => {
    const sorcerer = { class: refOf('class', 'sorcerer'), subclass: bookRef('subclass', 'grove-soul'), levels: levels(1), spellsKnown: [] };

    expect(listOf(bookSheet(withRule, sorcerer), 'Sorcerer')).toEqual({ classes: ['sorcerer', 'druid'], spells: ['flame-strike'] });
    expect(listOf(bookSheet(withoutRule, sorcerer), 'Sorcerer')).toEqual({ classes: ['sorcerer', 'druid'], spells: [] });
  });

  const later = (from: number, count: number): BuildLevel[] =>
    Array.from({ length: count }, (_, index) => ({ characterLevel: from + index, hitPoints: { kind: 'average' }, improvement: null }));
  const keyOffers = (sheet: Sheet, key: string, spell: string) => {
    const choice = sheet.allChoices.find((each) => each.key === key);
    const entry = withRule.bySlug('spell', spell);
    if (choice === undefined || entry === undefined) {
      throw new Error(`No choice ${key} or no spell ${spell}.`);
    }
    const { spec } = choice;
    if (spec.type !== 'spell' || Array.isArray(spec.from) || spec.from.list === undefined) {
      throw new Error(`${key} is no choice from a class list.`);
    }
    return onSpellList(widenedList(sheet, choice.classId, spec.from.list), entry);
  };
  const choiceOffers = (sheet: Sheet, feature: string, chooseId: string, spell: string) =>
    keyOffers(sheet, `${refOf('feature', feature).entryId}#${chooseId}`, spell);
  const multiclassSheet = (classes: BuildClass[]) => derive(characterOf('wizard', [], { classes }), withRule, []);
  const hedgeMagic = (option: string) => {
    const feat = refOf('feat', 'hedge-magic');
    return { levels: levels(1, { 1: { kind: 'feat', feat } }), picks: { [`${feat.entryId}#option`]: [option] } };
  };

  it("keeps a Grove Soul's druid spells out of Hedge Magic (sorcerer), which no Spellcasting feature makes", () => {
    const { levels: withFeat, picks } = hedgeMagic('hedge-magic-sorcerer');
    const sorcerer = { class: refOf('class', 'sorcerer'), subclass: bookRef('subclass', 'grove-soul'), levels: withFeat, spellsKnown: [] };
    const sheet = bookSheet(withRule, sorcerer, { picks });

    expect(offers(sheet, 'Sorcerer', 'shillelagh', withRule)).toBe(true);
    expect(choiceOffers(sheet, 'hedge-magic-sorcerer', 'cantrip', 'shillelagh')).toBe(false);
    expect(choiceOffers(sheet, 'hedge-magic-sorcerer', 'cantrip', 'fire-bolt')).toBe(true);
  });

  it("keeps the Fiend's expanded spells out of Hedge Magic (warlock)", () => {
    const { levels: withFeat, picks } = hedgeMagic('hedge-magic-warlock');
    const sheet = sheetOf('warlock', withFeat, {
      classes: [{ class: refOf('class', 'warlock'), subclass: refOf('subclass', 'fiend'), levels: withFeat, spellsKnown: [] }],
      picks,
    });

    expect(offers(sheet, 'Warlock', 'burning-hands')).toBe(true);
    expect(choiceOffers(sheet, 'hedge-magic-warlock', 'spell', 'burning-hands')).toBe(false);
    expect(choiceOffers(sheet, 'hedge-magic-warlock', 'spell', 'charm-person')).toBe(true);
  });

  it('offers Hedge Magic (wizard) Extra Wizard Spells without a wizard level, only while its optional rule is on', () => {
    const { levels: withFeat, picks } = hedgeMagic('hedge-magic-wizard');
    const fighter = { class: refOf('class', 'fighter'), subclass: null, levels: withFeat, spellsKnown: [] };

    expect(choiceOffers(bookSheet(withRule, fighter, { picks }), 'hedge-magic-wizard', 'spell', 'sanctuary')).toBe(true);
    expect(choiceOffers(bookSheet(withoutRule, fighter, { picks }), 'hedge-magic-wizard', 'spell', 'sanctuary')).toBe(false);
    expect(choiceOffers(bookSheet(withoutRule, fighter, { picks }), 'hedge-magic-wizard', 'spell', 'magic-missile')).toBe(true);
  });

  const knackFighter = (from: Library) => {
    const feat = bookRef('feat', 'tinkers-trick');
    const fighter = { class: refOf('class', 'fighter'), subclass: null, levels: levels(1, { 1: { kind: 'feat', feat } }), spellsKnown: [] };
    const sheet = bookSheet(from, fighter);
    return (chooseId: string, spell: string) => keyOffers(sheet, `${tinkersTrickId}#${chooseId}`, spell);
  };

  it("offers Tinker's Trick on a fighter the cantrips and 1st-level spells the tinker class entry lists", () => {
    const knack = knackFighter(withRule);

    expect(knack('cantrip', 'shocking-grasp')).toBe(true);
    expect(knack('cantrip', 'guidance')).toBe(true);
    expect(knack('spell', 'cure-wounds')).toBe(true);
    expect(knack('spell', 'grease')).toBe(true);
    expect(knack('cantrip', 'sacred-flame')).toBe(false);
    expect(knack('spell', 'magic-missile')).toBe(false);
    expect(bookSheet(withRule, { class: refOf('class', 'fighter'), subclass: null, levels: levels(1), spellsKnown: [] }).classLists['tinker']).toEqual({
      classes: ['tinker'],
      spells: ['shocking-grasp', 'guidance', 'cure-wounds', 'grease'],
    });
  });

  it("offers Tinker's Trick none of the tinker list without the tinker class", () => {
    const knack = knackFighter(libraryOf(bookEntries.filter((entry) => entry !== tinker), [FEATS_RULE_ID, RULE]));

    expect(knack('cantrip', 'shocking-grasp')).toBe(false);
    expect(knack('spell', 'cure-wounds')).toBe(false);
  });

  it("offers a Falling Star warlock 17 its meteor swarm for its 9th level Mystic Arcanum, and a Fiend warlock none", () => {
    const warlock17 = (subclass: LibraryRef) => ({ class: refOf('class', 'warlock'), subclass, levels: levels(17), spellsKnown: [] });

    expect(choiceOffers(bookSheet(withRule, warlock17(bookRef('subclass', 'falling-star'))), 'mystic-arcanum-9th-level', 'arcanum', 'meteor-swarm')).toBe(true);
    expect(choiceOffers(bookSheet(withRule, warlock17(refOf('subclass', 'fiend'))), 'mystic-arcanum-9th-level', 'arcanum', 'meteor-swarm')).toBe(false);
  });

  it("offers a Runeguard and wizard's Spell Mastery the wizard line, both with Extra Wizard Spells", () => {
    const sheet = multiclassSheet([
      { class: refOf('class', 'fighter'), subclass: refOf('subclass', 'runeguard'), levels: levels(3), spellsKnown: [] },
      { class: refOf('class', 'wizard'), subclass: null, levels: later(4, 18), spellsKnown: [] },
    ]);

    expect(sheet.spellcasting.map((line) => [line.name, line.list])).toEqual([
      ['Fighter', { classes: ['wizard'], spells: ['sanctuary'] }],
      ['Wizard', { classes: ['wizard'], spells: ['sanctuary'] }],
    ]);
    expect(choiceOffers(sheet, 'spell-mastery', 'first-level', 'sanctuary')).toBe(true);
  });

  it('keeps a Fiend warlock and Grove Soul sorcerer multiclass each line to its own widening', () => {
    const sheet = multiclassSheet([
      { class: refOf('class', 'warlock'), subclass: refOf('subclass', 'fiend'), levels: levels(1), spellsKnown: [] },
      { class: refOf('class', 'sorcerer'), subclass: bookRef('subclass', 'grove-soul'), levels: later(2, 1), spellsKnown: [] },
    ]);

    expect(listOf(sheet, 'Warlock').classes).toEqual(['warlock']);
    expect(listOf(sheet, 'Warlock').spells).toContain('fire-shield');
    expect(listOf(sheet, 'Sorcerer')).toEqual({ classes: ['sorcerer', 'druid'], spells: ['flame-strike'] });
    expect(offers(sheet, 'Warlock', 'fire-shield', withRule)).toBe(true);
    expect(offers(sheet, 'Warlock', 'cure-wounds', withRule)).toBe(false);
    expect(offers(sheet, 'Sorcerer', 'cure-wounds', withRule)).toBe(true);
    expect(offers(sheet, 'Sorcerer', 'fire-shield', withRule)).toBe(false);
  });
});

describe('the wizard spellbook, against the bundled packs', () => {
  const book = ['shield', 'magic-missile', 'sleep', 'mage-armor', 'detect-magic', 'burning-hands', 'feather-fall', 'thunderwave'];
  const wizard = refOf('class', 'wizard');
  const wizard3 = (spellsKnown: string[]) =>
    characterOf('wizard', levels(3), { baseScores: { ...SCORES, int: 16 }, classes: [{ class: wizard, subclass: null, levels: levels(3), spellsKnown }] });
  const countsOf = (sheet: Sheet) => (sheet.spellcasting[0] === undefined ? null : spellcastingCountsText(sheet.spellcasting[0], i18n.t));

  it('counts the book, the free spells of its level, and Intelligence modifier + level to prepare from it', () => {
    const sheet = derive(wizard3(['fire-bolt', ...book]), library, []);
    expect(sheet.spellcasting[0]).toMatchObject({ spellsKnown: null, book: { have: 8, free: 10, maxLevel: 2 }, prepared: { have: 0, max: 6 } });
    expect(countsOf(sheet)).toBe('Wizard · Spellbook 8 · 2 free spells to add · 0 of 6 prepared · 1 of 3 cantrips');
    expect(sheet.spells.filter((spell) => spell.book !== null).map((spell) => spell.slug)).toEqual(book);
  });

  it('starts the book spells unprepared and counts the ones prepared from the book', () => {
    const caster = wizard3(['fire-bolt', ...book]);
    const character = materialize(caster, library, []);
    expect(character.spells.map((spell) => [spell.name, spell.prepared]).slice(0, 3)).toEqual([
      ['Fire Bolt', true],
      ['Shield', false],
      ['Magic Missile', false],
    ]);
    const prepared = { ...caster, spells: character.spells.map((spell) => (spell.name === 'Shield' || spell.name === 'Sleep' ? { ...spell, prepared: true } : spell)) };
    expect(derive(prepared, library, []).spellcasting[0]?.prepared).toEqual({ have: 2, max: 6 });
  });

  it('adds a copied spell to the book once, past the free ones without going over', () => {
    const character = wizard3(['fire-bolt', ...book]);
    const copied = ['identify', 'mirror-image', 'misty-step', 'identify'].reduce((build, slug) => withBookSpell(build, wizard.entryId, slug), character.build);
    expect(copied.classes[0]?.spellsKnown).toEqual(['fire-bolt', ...book, 'identify', 'mirror-image', 'misty-step']);
    const sheet = derive({ ...character, build: copied }, library, []);
    expect(sheet.spellcasting[0]?.book).toEqual({ have: 11, free: 10, granted: 0, maxLevel: 2 });
    expect(countsOf(sheet)).toBe('Wizard · Spellbook 11 · 0 of 6 prepared · 1 of 3 cantrips');
    expect(materialize({ ...character, build: copied }, library, []).spells.find((spell) => spell.name === 'Misty Step')?.prepared).toBe(false);
  });

  it('puts a spell a feature adds to the book in the book, unprepared and counted, and not among the free ones', () => {
    const lanternWizard = (spellsKnown: string[]) =>
      characterOf('wizard', levels(6), {
        baseScores: { ...SCORES, int: 16 },
        classes: [{ class: wizard, subclass: refOf('subclass', 'lantern'), levels: levels(6), spellsKnown }],
      });
    const caster = lanternWizard(['fire-bolt', ...book]);
    const sheet = derive(caster, library, []);
    expect(sheet.spells.find((spell) => spell.slug === 'remove-curse')?.book).toBe(wizard.entryId);
    expect(sheet.spellcasting[0]?.book).toEqual({ have: 9, free: 16, granted: 1, maxLevel: 3 });
    expect(countsOf(sheet)).toBe('Wizard · Spellbook 9 · 8 free spells to add · 0 of 9 prepared · 1 of 4 cantrips');
    const character = materialize(caster, library, []);
    expect(character.spells.find((spell) => spell.name === 'Remove Curse')?.prepared).toBe(false);
    const prepared = { ...caster, spells: character.spells.map((spell) => (spell.name === 'Remove Curse' ? { ...spell, prepared: true } : spell)) };
    expect(derive(prepared, library, []).spellcasting[0]?.prepared).toEqual({ have: 1, max: 9 });
    expect(derive(lanternWizard(['fire-bolt', ...book, 'remove-curse']), library, []).spellcasting[0]?.book).toEqual({ have: 9, free: 16, granted: 0, maxLevel: 3 });
  });
});

describe('spells a race grants beside class spells, against the bundled packs', () => {
  // A tiefling Life cleric 3: Infernal Legacy gives thaumaturgy and hellish rebuke, the domain bless and cure wounds
  // up to spiritual weapon, and guiding bolt is a cleric spell copied in by hand.
  const caster = characterOf('cleric', levels(3), {
    race: { race: refOf('race', 'tiefling'), subrace: null, label: null },
    classes: [{ class: refOf('class', 'cleric'), subclass: refOf('subclass', 'life'), levels: levels(3), spellsKnown: [] }],
  });
  const guidingBolt = library.bySlug('spell', 'guiding-bolt');
  if (guidingBolt === undefined) {
    throw new Error('No spell guiding-bolt in the library.');
  }
  const materialized = materialize(caster, library, []);
  const stored = { ...materialized, spells: [...materialized.spells, spellFromEntry(guidingBolt, 'row-guiding-bolt')] };
  const marked = (prepared: boolean) => ({ ...stored, build: caster.build, spells: stored.spells.map((spell) => ({ ...spell, prepared })) });

  it('keeps the Infernal Legacy spells always ready like the domain spells, and a copied spell to its Prepared box', () => {
    expect(stored.spells.map(({ name, alwaysPrepared }) => [name, alwaysPrepared])).toEqual([
      ['Bless', true],
      ['Cure Wounds', true],
      ['Lesser Restoration', true],
      ['Spiritual Weapon', true],
      ['Thaumaturgy', true],
      ['Hellish Rebuke', true],
      ['Guiding Bolt', false],
    ]);
    expect(stored.spells.filter(hasPreparedToggle).map((spell) => spell.name)).toEqual(['Guiding Bolt']);
    expect(derive(caster, library, []).resources.map((resource) => resource.name)).toContain('Hellish Rebuke');
  });

  it('gives the always ready spells a row with the Prepared mark off, and an unprepared Guiding Bolt none', () => {
    const linesOf = (prepared: boolean) => derive(marked(prepared), library, []).spellLines;
    const names = (lines: readonly SpellLine[]) => lines.map((line) => line.name);
    expect(names(linesOf(false))).toEqual(['Thaumaturgy', 'Bless', 'Cure Wounds', 'Lesser Restoration', 'Spiritual Weapon']);
    expect(names(linesOf(false).filter((line) => line.line !== null))).toEqual(['Cure Wounds', 'Spiritual Weapon']);
    expect(names(linesOf(true))).toEqual(['Thaumaturgy', 'Bless', 'Cure Wounds', 'Guiding Bolt', 'Lesser Restoration', 'Spiritual Weapon']);
  });

  it('counts only the copied spell as prepared and keeps only it in a saved spell set', () => {
    expect(derive(marked(true), library, []).spellcasting[0]?.prepared).toEqual({ have: 1, max: 4 });
    expect(preparedSpellIds(marked(true).spells)).toEqual(['row-guiding-bolt']);
  });

  it('leaves a spell a wizard feature adds to the book with its Prepared box', () => {
    const wizard = refOf('class', 'wizard');
    const lanternWizard = characterOf('wizard', levels(6), {
      classes: [{ class: wizard, subclass: refOf('subclass', 'lantern'), levels: levels(6), spellsKnown: ['shield'] }],
    });
    const removeCurse = materialize(lanternWizard, library, []).spells.find((spell) => spell.name === 'Remove Curse');
    expect(removeCurse).toMatchObject({ alwaysPrepared: false, prepared: false });
    expect(removeCurse !== undefined && hasPreparedToggle(removeCurse)).toBe(true);
  });
});

describe('picks whose requirement no longer holds, against the bundled packs', () => {
  const invocations = `${refOf('feature', 'eldritch-invocations').entryId}#invocations`;
  const pactBoon = `${refOf('feature', 'pact-boon').entryId}#option`;
  const held = ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-thirsting-blade', 'eldritch-invocation-devils-sight'];
  const warlock = (count: number, pact: string, spellsKnown = ['eldritch-blast'], patch: Partial<Build> = {}) =>
    derive(
      characterOf('warlock', levels(count), {
        classes: [{ class: refOf('class', 'warlock'), subclass: null, levels: levels(count), spellsKnown }],
        picks: { [invocations]: held, [pactBoon]: [pact] },
        ...patch,
      }),
      library,
      [],
    );
  const invocationChoice = (sheet: Sheet) => sheet.allChoices.find((choice) => choice.key === invocations);
  const names = (sheet: Sheet) => sheet.features.map((feature) => feature.name);
  const texts = (choice: OpenChoice) => choice.invalid.map((invalid) => invalidPickText(choice, invalid, library, i18n.t));
  const testFeat = (slug: string, name: string, effects: Effect[], requires: Requirement | null = null): LibraryEntry => ({
    id: `test:feat:${slug}`,
    packId: 'test',
    type: 'feat',
    entry: {
      id: `test:feat:${slug}`,
      name,
      edition: '2014',
      source: { book: 'Test', page: null },
      facts: [],
      text: [],
      rule: FEATS_RULE_ID,
      effects,
      prerequisite: null,
      requires,
    },
  });

  it('marks nothing while every requirement holds', () => {
    const sheet = warlock(5, 'pact-of-the-blade');
    expect(invocationChoice(sheet)?.invalid).toEqual([]);
    expect(names(sheet)).toContain('Eldritch Invocation: Thirsting Blade');
  });

  it('marks an invocation whose level prerequisite fails once a class level is gone, and it keeps its card', () => {
    const sheet = warlock(4, 'pact-of-the-blade');
    const choice = invocationChoice(sheet);
    expect(choice?.invalid).toEqual([{ pick: 'eldritch-invocation-thirsting-blade', needs: { level: 5 }, levelIn: 'warlock', noClassLevel: false }]);
    expect(choice?.picked).toEqual(held);
    expect(names(sheet)).toContain('Eldritch Invocation: Thirsting Blade');
    expect(names(sheet)).toContain("Eldritch Invocation: Devil's Sight");
    expect(choice === undefined ? [] : texts(choice)).toEqual(['Eldritch Invocation: Thirsting Blade not working, needs Warlock level 5']);
  });

  it('marks Thirsting Blade without Pact of the Blade, and Agonizing Blast without eldritch blast', () => {
    const choice = invocationChoice(warlock(5, 'pact-of-the-tome', ['chill-touch']));
    expect(choice?.invalid).toEqual([
      { pick: 'eldritch-invocation-agonizing-blast', needs: { spells: ['eldritch-blast'] }, levelIn: 'warlock', noClassLevel: false },
      { pick: 'eldritch-invocation-thirsting-blade', needs: { features: ['pact-of-the-blade'] }, levelIn: 'warlock', noClassLevel: false },
    ]);
    expect(choice === undefined ? [] : texts(choice)).toEqual([
      'Eldritch Invocation: Agonizing Blast not working, needs Eldritch Blast',
      'Eldritch Invocation: Thirsting Blade not working, needs Pact of the Blade',
    ]);
  });

  it('marks nothing while content is missing, since a missing entry can make a requirement look unmet', () => {
    const missingRace: LibraryRef = { packId: 'gone', entryId: 'gone:race:shade' };
    const sheet = warlock(4, 'pact-of-the-blade', ['eldritch-blast'], { race: { race: missingRace, subrace: null, label: null } });
    expect(hasMissingContent(sheet.warnings)).toBe(true);
    expect(invocationChoice(sheet)?.invalid).toEqual([]);
  });

  it('stops Bulwark once Plated Training stops, and both keep their cards and marks', () => {
    const featAdept = testFeat('feat-adept', 'Feat Adept', [{ kind: 'choose', id: 'feat', count: { kind: 'fixed', value: 1 }, of: { type: 'feat', from: ['bulwark'] } }]);
    const withAdept = libraryOf([...coreEntries, featAdept], [FEATS_RULE_ID]);
    const talentKey = `${refOf('feature', 'freeborn-talent').entryId}#feat`;
    const sheet = derive(
      characterOf('wizard', levels(4, { 4: { kind: 'feat', feat: libraryRefOf(featAdept) } }), {
        race: { race: refOf('race', 'human'), subrace: refOf('subrace', 'freeborn'), label: null },
        picks: { [talentKey]: ['plated-training'], [`${featAdept.id}#feat`]: ['bulwark'] },
      }),
      withAdept,
      [],
    );
    const invalidOf = (key: string) => sheet.allChoices.find((choice) => choice.key === key)?.invalid;
    expect(invalidOf(talentKey)).toEqual([{ pick: 'plated-training', needs: { armor: 'medium' }, levelIn: null, noClassLevel: false }]);
    expect(invalidOf(`${featAdept.id}#feat`)).toEqual([{ pick: 'bulwark', needs: { armor: 'heavy' }, levelIn: null, noClassLevel: false }]);
    expect(sheet.features.filter((feature) => feature.lapsed).map((feature) => feature.name)).toEqual(['Plated Training', 'Bulwark']);
    expect(sheet.abilityScores.con).toBe(SCORES.con);
    expect(sheet.proficiencies.armor.map((entry) => entry.name)).not.toContain('Heavy armour');
  });

  it('leaves out the stored armour a lapsed Plated Training gave, so it comes back only with the feat', () => {
    const platedTraining = refOf('feat', 'plated-training');
    const character = characterOf('druid', levels(4, { 4: { kind: 'feat', feat: platedTraining } }));
    const working = { ...materialize(character, library, []), build: character.build };
    expect(working.proficiencies.armor).toContain('Heavy armour');
    const struck = { ...working, build: { ...character.build, removed: ['armor:medium'] } };
    const sheet = derive(struck, library, []);
    expect(sheet.features.find((feature) => feature.id === platedTraining.entryId)?.lapsed).toBe(true);
    expect(sheet.proficiencies.armor.map((entry) => entry.name)).not.toContain('Heavy armour');
    expect(lapsedGrantOf(sheet.lapsedGrants, 'armor', 'Heavy armour')?.name).toBe('Plated Training');
    expect(materialize(struck, library, []).proficiencies.armor).not.toContain('Heavy armour');
    expect(derive(working, library, []).proficiencies.armor.map((entry) => entry.name)).toContain('Heavy armour');
  });

  it('stops Grappler below Strength 13, by the scores or an edit, and brings it back once Strength is 13 again', () => {
    const grappler = refOf('feat', 'grappler');
    const fighter = (str: number, edited: number | null = null) => {
      const character = characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: grappler } }), { baseScores: { ...SCORES, str } });
      return derive(edited === null ? character : { ...character, overrides: { ...character.overrides, abilityScores: { str: edited } } }, library, []);
    };
    const card = (sheet: Sheet) => sheet.features.find((feature) => feature.id === grappler.entryId);
    const grapples = (sheet: Sheet) => sheet.advantages.some((marker) => marker.source.id === grappler.entryId);
    const weak = fighter(12);
    const weakCard = card(weak);
    expect(weakCard?.unmet).toEqual({ needs: { abilities: [{ ability: 'str', min: 13 }] }, levelIn: null, noClassLevel: false });
    expect(weakCard === undefined ? null : unmetFeatureText(weakCard, library, i18n.t)).toBe('Grappler not working, needs Strength 13');
    expect(weakCard?.lapsed).toBe(true);
    expect(grapples(weak)).toBe(false);
    expect(card(fighter(13))?.unmet).toBeNull();
    expect(grapples(fighter(13))).toBe(true);
    const edited = fighter(15, 12);
    expect(card(edited)?.lapsed).toBe(true);
    expect(grapples(edited)).toBe(false);
    expect(grapples(fighter(15, 13))).toBe(true);
  });

  it('stops an invocation whose pact was swapped, and leaves it out of the features a requirement can count', () => {
    const sight = library.bySlug('feature', 'eldritch-invocation-devils-sight');
    if (sight === undefined) {
      throw new Error("No Devil's Sight in the library.");
    }
    const bladeSight: LibraryEntry = {
      ...sight,
      id: 'test:feature:blade-sight',
      packId: 'test',
      entry: { ...sight.entry, id: 'test:feature:blade-sight', name: 'Eldritch Invocation: Blade Sight', requires: { features: ['pact-of-the-blade'] } },
    };
    const withSight = libraryOf([...coreEntries, bladeSight], [FEATS_RULE_ID]);
    const warlockWith = (pact: string) =>
      derive(
        characterOf('warlock', levels(5), {
          classes: [{ class: refOf('class', 'warlock'), subclass: null, levels: levels(5), spellsKnown: ['eldritch-blast'] }],
          picks: { [invocations]: ['blade-sight'], [pactBoon]: [pact] },
        }),
        withSight,
        [],
      );
    const darkvision = (sheet: Sheet) => sheet.senses.find((sense) => sense.sense === 'darkvision')?.range ?? null;
    const blade = warlockWith('pact-of-the-blade');
    expect(darkvision(blade)).toBe(120);
    expect(invocationChoice(blade)?.invalid).toEqual([]);
    const tome = warlockWith('pact-of-the-tome');
    expect(darkvision(tome)).toBeNull();
    const choice = invocationChoice(tome);
    expect(choice === undefined ? [] : choice.invalid.map((invalid) => invalidPickText(choice, invalid, withSight, i18n.t))).toEqual([
      'Eldritch Invocation: Blade Sight not working, needs Pact of the Blade',
    ]);
    expect(tome.features.find((feature) => feature.id === bladeSight.id)?.lapsed).toBe(true);
    expect(sheetRequirements(blade, 5).features.has('blade-sight')).toBe(true);
    expect(sheetRequirements(tome, 5).features.has('blade-sight')).toBe(false);
  });

  it('keeps a pick working that meets its own requirement, without flip-flopping', () => {
    const mightyFeat = testFeat('mighty', 'Mighty', [{ kind: 'abilityBonus', ability: 'str', bonus: 1 }], { abilities: [{ ability: 'str', min: 13 }] });
    const shadows = library.bySlug('feature', 'eldritch-invocation-armor-of-shadows');
    if (shadows === undefined) {
      throw new Error('No Armor of Shadows in the library.');
    }
    const ownArmor: LibraryEntry = {
      ...shadows,
      id: 'test:feature:own-armor',
      packId: 'test',
      entry: { ...shadows.entry, id: 'test:feature:own-armor', name: 'Eldritch Invocation: Own Armor', requires: { spells: ['mage-armor'] } },
    };
    const withBoth = libraryOf([...coreEntries, mightyFeat, ownArmor], [FEATS_RULE_ID]);
    const fighter = (str: number) =>
      derive(characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: libraryRefOf(mightyFeat) } }), { baseScores: { ...SCORES, str } }), withBoth, []);
    const card = (sheet: Sheet) => sheet.features.find((feature) => feature.id === mightyFeat.id);
    const raised = fighter(12);
    expect(raised.abilityScores.str).toBe(13);
    expect(card(raised)?.lapsed).toBe(false);
    expect(card(raised)?.unmet).toBeNull();
    const short = fighter(11);
    expect(short.abilityScores.str).toBe(11);
    expect(card(short)?.lapsed).toBe(true);
    const warlock = derive(
      characterOf('warlock', levels(2), {
        classes: [{ class: refOf('class', 'warlock'), subclass: null, levels: levels(2), spellsKnown: ['eldritch-blast'] }],
        picks: { [invocations]: ['own-armor'] },
      }),
      withBoth,
      [],
    );
    expect(warlock.spells.map((spell) => spell.slug)).toContain('mage-armor');
    expect(invocationChoice(warlock)?.invalid).toEqual([]);
  });

  it("gives nothing from a lapsed feat's own option, and keeps its spell rows and their notes out of sight until it works again", () => {
    const riteKeeper = refOf('feat', 'rite-keeper');
    const wizardRites = refOf('feature', 'rite-keeper-wizard').entryId;
    const spellsKey = `${wizardRites}#rites`;
    const rowId = `${spellsKey}:detect-magic`;
    const character = characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: riteKeeper } }), {
      baseScores: { ...SCORES, int: 13 },
      picks: { [`${riteKeeper.entryId}#option`]: ['rite-keeper-wizard'], [spellsKey]: ['detect-magic', 'find-familiar'] },
    });
    const { build } = character;
    const working = { ...materialize(character, library, []), build };
    expect(working.spells.map((spell) => spell.id)).toContain(rowId);
    const noted = { ...working, spells: working.spells.map((spell) => (spell.id === rowId ? { ...spell, notes: 'As a ritual.' } : spell)) };
    const weak = { ...noted, overrides: { ...noted.overrides, abilityScores: { int: 12 } } };
    const sheet = derive(weak, library, []);
    expect(sheet.spells.map((spell) => spell.slug)).not.toContain('detect-magic');
    expect(sheet.spellcasting.some((line) => line.key === riteKeeper.entryId)).toBe(false);
    expect(sheet.features.find((feature) => feature.id === wizardRites)?.lapsed).toBe(true);
    expect(sheet.lapsedRows.spells).toEqual(new Set([rowId, `${spellsKey}:find-familiar`]));
    expect(sheet.lapsedSpellGrants.get('detect-magic')?.name).toBe('Rite Keeper: Wizard');
    expect(derive(noted, library, []).lapsedSpellGrants.size).toBe(0);
    const stored = { ...materialize(weak, library, []), build };
    expect(stored.spells.find((spell) => spell.id === rowId)?.notes).toBe('As a ritual.');
    const back = { ...materialize({ ...stored, overrides: noted.overrides }, library, []), build };
    expect(back.spells.find((spell) => spell.id === rowId)?.notes).toBe('As a ritual.');
    expect(derive(back, library, []).spellcasting.some((line) => line.key === riteKeeper.entryId)).toBe(true);
  });

  it('keeps the hidden rows of a lapsed pick as hand-made rows when the sheet goes manual, as it does working ones', () => {
    const riteKeeper = refOf('feat', 'rite-keeper');
    const spellsKey = `${refOf('feature', 'rite-keeper-wizard').entryId}#rites`;
    const character = characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: riteKeeper } }), {
      baseScores: { ...SCORES, int: 13 },
      picks: { [`${riteKeeper.entryId}#option`]: ['rite-keeper-wizard'], [spellsKey]: ['detect-magic'] },
    });
    const working = materialize(character, library, []);
    const lapsed = materialize({ ...working, overrides: { ...working.overrides, abilityScores: { int: 12 } } }, library, []);
    expect(lapsed.spells.map((spell) => spell.name)).toContain('Detect Magic');
    const toManual = (from: typeof working) => applyChange(from, { field: 'manualToggle', value: { to: 'manual' } }, { library, items: [] });
    expect(toManual(lapsed).spells.find((spell) => spell.name === 'Detect Magic')?.source).toBeNull();
    expect(toManual(working).spells.find((spell) => spell.name === 'Detect Magic')?.source).toBeNull();
  });

  it("keeps a lapsed feat's used uses and state stored but off the sheet, and gives them back once it works again", () => {
    const surgeFeat = testFeat(
      'surge',
      'Surge',
      [
        { kind: 'resource', id: 'surge', name: 'Surge', max: { kind: 'fixed', value: 3 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
        { kind: 'state', id: 'surging', name: 'Surging' },
      ],
      { abilities: [{ ability: 'str', min: 13 }] },
    );
    const withSurge = libraryOf([...coreEntries, surgeFeat], [FEATS_RULE_ID]);
    const resourceId = `${surgeFeat.id}#surge`;
    const stateId = `${surgeFeat.id}#surging`;
    const character = characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: libraryRefOf(surgeFeat) } }));
    const { build } = character;
    const fresh = { ...materialize(character, withSurge, []), build };
    const working = {
      ...fresh,
      resources: fresh.resources.map((resource) => (resource.id === resourceId ? { ...resource, used: 2 } : resource)),
      states: [stateId],
    };
    const weak = { ...working, overrides: { ...working.overrides, abilityScores: { str: 12 } } };
    const sheet = derive(weak, withSurge, []);
    expect(sheet.resources.map((resource) => resource.id)).not.toContain(resourceId);
    expect(sheet.states.map((state) => state.id)).not.toContain(stateId);
    expect(sheet.lapsedRows.resources).toEqual(new Set([resourceId]));
    expect(sheet.lapsedRows.states).toEqual(new Set([stateId]));
    const stored = { ...materialize(weak, withSurge, []), build };
    expect(stored.resources.find((resource) => resource.id === resourceId)?.used).toBe(2);
    expect(stored.states).toEqual([stateId]);
    const back = { ...materialize({ ...stored, overrides: working.overrides }, withSurge, []), build };
    expect(back.resources.find((resource) => resource.id === resourceId)?.used).toBe(2);
    expect(derive(back, withSurge, []).states.find((state) => state.id === stateId)?.active).toBe(true);
  });

  it("names the parts that fail for another class's option once the character has no level in it", () => {
    const adept = testFeat('invocation-adept', 'Invocation Adept', [{ kind: 'choose', id: 'invocations', count: { kind: 'fixed', value: 2 }, of: { type: 'feature', from: { childrenOf: 'eldritch-invocations' } } }]);
    const withAdept = libraryOf([...coreEntries, adept], [FEATS_RULE_ID]);
    const key = `${adept.id}#invocations`;
    const sheet = derive(
      characterOf('fighter', levels(4, { 4: { kind: 'feat', feat: libraryRefOf(adept) } }), {
        picks: { [key]: ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-thirsting-blade'] },
      }),
      withAdept,
      [],
    );
    const choice = sheet.allChoices.find((open) => open.key === key);
    expect(choice?.invalid).toEqual([
      { pick: 'eldritch-invocation-agonizing-blast', needs: { spells: ['eldritch-blast'] }, levelIn: 'warlock', noClassLevel: true },
      { pick: 'eldritch-invocation-thirsting-blade', needs: { level: 5, features: ['pact-of-the-blade'] }, levelIn: 'warlock', noClassLevel: true },
    ]);
    expect(choice === undefined ? [] : texts(choice)).toEqual([
      'Eldritch Invocation: Agonizing Blast not working, needs a level in Warlock and Eldritch Blast',
      'Eldritch Invocation: Thirsting Blade not working, needs Warlock level 5 and Pact of the Blade',
    ]);
  });
});

describe('lines that give back slots or uses, against the bundled packs', () => {
  const regainOf = (sheet: Sheet, name: string) => sheet.actions.filter((action) => action.name === name).map((action) => action.regain);
  const slots = { kind: 'slots', of: 'spell', all: false, count: null, levels: null, maxLevel: 9, rolled: null, price: null, optional: false, afterShortRest: false };
  const withSubclass = (className: string, subclass: string, level: number) =>
    sheetOf(className, levels(level), {
      classes: [{ class: refOf('class', className), subclass: refOf('subclass', subclass), levels: levels(level), spellsKnown: [] }],
    });

  it('gives a wizard Arcane Recovery of half the wizard level rounded up in slot levels, none above 5th, after a short rest', () => {
    const recovery = (level: number) => ({ ...slots, levels: level, maxLevel: 5, afterShortRest: true });
    expect(regainOf(sheetOf('wizard', levels(4)), 'Arcane Recovery')).toEqual([recovery(2)]);
    expect(regainOf(sheetOf('wizard', levels(5)), 'Arcane Recovery')).toEqual([recovery(3)]);
    expect(regainOf(withSubclass('druid', 'land', 3), 'Natural Recovery')).toEqual([recovery(2)]);
  });

  it("prices a sorcerer's created slot in sorcery points and converts a slot into them", () => {
    const sheet = sheetOf('sorcerer', levels(5));
    const points = sheet.resources.find((resource) => resource.name === 'Sorcery points')?.id;
    expect(points).toBeDefined();
    expect(regainOf(sheet, 'Flexible Casting: Creating Spell Slots')).toEqual([
      { ...slots, count: 1, maxLevel: 5, price: { resource: points, perLevel: [2, 3, 5, 6, 7] } },
    ]);
    expect(regainOf(sheet, 'Flexible Casting: Converting Spell Slot')).toEqual([
      { kind: 'fromSlot', of: 'spell', resource: points, perLevel: null, afterShortRest: false },
    ]);
    expect(sheet.actions.filter((action) => action.regain !== null).every((action) => !action.unheld)).toBe(true);
  });

  it("gives a warlock 20's Eldritch Master back every pact slot", () => {
    expect(regainOf(sheetOf('warlock', levels(20)), 'Eldritch Master')).toEqual([{ ...slots, of: 'pact', all: true }]);
  });

  it("gives a Lantern wizard 6's Kindled Recall one slot of 4th level at most, without a cost", () => {
    const sheet = withSubclass('wizard', 'lantern', 6);
    expect(regainOf(sheet, 'Kindled Recall')).toEqual([{ ...slots, count: 1, maxLevel: 4 }]);
    expect(sheet.actions.find((action) => action.name === 'Kindled Recall')).toMatchObject({ type: 'free', costs: [], unheld: false });
  });

  it('gives the Pearl of Power one slot of 3rd level at most, once a day', () => {
    const sheet = sheetOf('wizard', levels(5), {}, [worn('pearl-of-power')]);
    expect(regainOf(sheet, 'Pearl of Power')).toEqual([{ ...slots, count: 1, maxLevel: 3 }]);
    expect(sheet.actions.find((action) => action.name === 'Pearl of Power')?.costs).toHaveLength(1);
  });

  const spentAll = (character: Character): Character => {
    const held = materialize(character, library, []);
    return { ...held, resources: held.resources.map((resource) => ({ ...resource, used: resource.max })) };
  };

  it("gives a bard 20's Superior Inspiration one Bardic Inspiration back on initiative with none left", () => {
    const character = characterOf('bard', levels(20));
    const sheet = derive(character, library, []);
    const bardic = sheet.resources.find((resource) => resource.name === 'Bardic Inspiration');
    expect(regainOf(sheet, 'Superior Inspiration')).toEqual([
      { kind: 'resource', resource: bardic?.id, amount: 1, afterShortRest: false, onInitiative: true },
    ]);
    const { character: after, applied } = applyInitiativeMoments(spentAll(character), initiativeMoments(sheet.actions));
    expect(applied).toEqual([{ name: 'Superior Inspiration', resource: 'Bardic Inspiration', amount: 1 }]);
    expect(after.resources.find((resource) => resource.id === bardic?.id)?.used).toBe((bardic?.max ?? 0) - 1);
  });

  it("gives a monk 20's Perfect Self 4 ki back on initiative with none left", () => {
    const character = characterOf('monk', levels(20));
    const sheet = derive(character, library, []);
    const ki = sheet.resources.find((resource) => resource.name === 'Ki');
    expect(regainOf(sheet, 'Perfect Self')).toEqual([{ kind: 'resource', resource: ki?.id, amount: 4, afterShortRest: false, onInitiative: true }]);
    const { character: after, applied } = applyInitiativeMoments(spentAll(character), initiativeMoments(sheet.actions));
    expect(applied).toEqual([{ name: 'Perfect Self', resource: 'Ki', amount: 4 }]);
    expect(after.resources.find((resource) => resource.id === ki?.id)?.used).toBe(16);
  });

  it("gives a Tactician 15's Unbroken two gambit dice back on initiative with none left", () => {
    const character = characterOf('fighter', levels(15), {
      classes: [{ class: refOf('class', 'fighter'), subclass: refOf('subclass', 'tactician'), levels: levels(15), spellsKnown: [] }],
    });
    const sheet = derive(character, library, []);
    const dice = sheet.resources.find((resource) => resource.name === 'Gambit dice');
    expect(dice?.max).toBe(4);
    expect(regainOf(sheet, 'Unbroken')).toEqual([{ kind: 'resource', resource: dice?.id, amount: 2, afterShortRest: false, onInitiative: true }]);
    const { character: after, applied } = applyInitiativeMoments(spentAll(character), initiativeMoments(sheet.actions));
    expect(applied).toEqual([{ name: 'Unbroken', resource: 'Gambit dice', amount: 2 }]);
    // All 4 spent, 2 back.
    expect(after.resources.find((resource) => resource.id === dice?.id)?.used).toBe(2);
  });
});

describe('a subrace under a subrace, against the bundled packs', () => {
  const chained = libraryOf([...coreEntries, ...mistvaleElfEntries()], [FEATS_RULE_ID]);
  const mistvaleElf = { packId: TEST_PACK_ID, entryId: `${TEST_PACK_ID}:subrace:mistvale-elf` };
  const raceOf = (subrace: LibraryRef | null) => ({ race: { race: refOf('race', 'elf'), subrace, label: null } });
  const names = (sheet: Sheet) => sheet.features.map((feature) => feature.name);
  const mistvaleSource = { id: mistvaleElf.entryId, name: 'Mistvale Elf', level: null };

  it("gets the elf's, the high elf's and its own effects and traits, and its size and name", () => {
    const sheet = sheetOf('fighter', levels(1), raceOf(mistvaleElf), [], chained);
    expect(sheet.speed.value).toBe(30);
    expect(sheet.resistances).toEqual([{ damage: 'cold', source: mistvaleSource }]);
    expect(names(sheet)).toEqual(expect.arrayContaining(['Darkvision', 'Keen Senses', 'Fey Ancestry', 'Elf Weapon Training', 'High Elf Cantrip', 'Veil Walk']));
    expect(sheet.proficiencies.languages.map((language) => language.name)).toEqual(expect.arrayContaining(['Common', 'Elvish']));
    expect(sheet.size).toEqual({ value: 'small', source: mistvaleSource });
    expect(sheet.races).toEqual(['elf', 'high-elf', 'mistvale-elf']);
    expect(sheet.raceLabel).toBe('Mistvale Elf');
    expect(sheet.warnings).toEqual([]);
  });

  it('drops the replaced effect kinds and traits from every level above it', () => {
    expect(sheetOf('fighter', levels(1), raceOf(refOf('subrace', 'high-elf')), [], chained).abilityScores).toMatchObject({ dex: 16, int: 11, cha: 8 });
    const sheet = sheetOf('fighter', levels(1), raceOf(mistvaleElf), [], chained);
    expect(sheet.abilityScores).toMatchObject({ dex: 14, int: 10, cha: 9 });
    expect(names(sheet)).not.toContain('Trance');
    expect(names(sheet)).not.toContain('Extra Language');
  });

  it("leaves a lower subrace's effects and traits alone when a higher one replaces them", () => {
    const highElfReplacing = libraryOf(
      [
        ...coreEntries.map((entry) =>
          entry.type === 'subrace' && slugOf(entry) === 'high-elf'
            ? { ...entry, entry: { ...entry.entry, replaces: { effects: ['abilityBonus' as const], features: ['Veil Walk'] } } }
            : entry,
        ),
        ...mistvaleElfEntries({}),
      ],
      [FEATS_RULE_ID],
    );
    const sheet = sheetOf('fighter', levels(1), raceOf(mistvaleElf), [], highElfReplacing);
    expect(sheet.abilityScores).toMatchObject({ dex: 14, int: 11, cha: 9 });
    expect(names(sheet)).toEqual(expect.arrayContaining(['Veil Walk', 'Trance', 'Extra Language']));
  });

  it('warns about a parent subrace the library lacks and keeps the levels it has', () => {
    const lacking = libraryOf([...coreEntries.filter((entry) => !(entry.type === 'subrace' && slugOf(entry) === 'high-elf')), ...mistvaleElfEntries()], [FEATS_RULE_ID]);
    const sheet = sheetOf('fighter', levels(1), raceOf(mistvaleElf), [], lacking);
    expect(sheet.warnings).toContainEqual({ kind: 'missingSlug', type: 'subrace', slug: 'high-elf', source: mistvaleSource });
    expect(sheet.races).toEqual(['elf', 'mistvale-elf']);
    expect(sheet.abilityScores).toMatchObject({ dex: 14, cha: 9 });
  });

  it('takes the size from the nearest level above that sets one', () => {
    const sized = libraryOf(
      [
        ...coreEntries.map((entry) =>
          entry.type === 'subrace' && slugOf(entry) === 'high-elf' ? { ...entry, entry: { ...entry.entry, size: 'small' as const } } : entry,
        ),
        ...mistvaleElfEntries().map((entry) => (entry.type === 'subrace' ? { ...entry, entry: { ...entry.entry, size: null } } : entry)),
      ],
      [FEATS_RULE_ID],
    );
    const highElf = refOf('subrace', 'high-elf');
    expect(sheetOf('fighter', levels(1), raceOf(mistvaleElf), [], sized).size).toEqual({ value: 'small', source: { id: highElf.entryId, name: 'High Elf', level: null } });
  });

  it('warns about a chain that loops or sits under another race', () => {
    const [mistvale] = mistvaleElfEntries();
    if (mistvale?.type !== 'subrace') {
      throw new Error('The Mistvale Elf is a subrace.');
    }
    const refTo = (slug: string) => ({ packId: TEST_PACK_ID, entryId: `${TEST_PACK_ID}:subrace:${slug}` });
    const under = (slug: string, name: string, parent: SubraceEntry['parent']): LibraryEntry => {
      const { entryId: id } = refTo(slug);
      return { ...mistvale, id, entry: { ...mistvale.entry, id, name, parent } };
    };
    const looped = libraryOf(
      [...coreEntries, under('loop-a', 'Loop A', { type: 'subrace', slug: 'loop-b' }), under('loop-b', 'Loop B', { type: 'subrace', slug: 'loop-a' })],
      [FEATS_RULE_ID],
    );
    expect(sheetOf('fighter', levels(1), raceOf(refTo('loop-a')), [], looped).warnings).toContainEqual({
      kind: 'missingSlug',
      type: 'subrace',
      slug: 'loop-a',
      source: { id: refTo('loop-b').entryId, name: 'Loop B', level: null },
    });

    const elsewhere = libraryOf([...coreEntries, under('hill-kin', 'Hill Kin', { type: 'race', slug: 'dwarf' })], [FEATS_RULE_ID]);
    const sheet = sheetOf('fighter', levels(1), raceOf(refTo('hill-kin')), [], elsewhere);
    expect(sheet.warnings).toContainEqual({ kind: 'missingSlug', type: 'race', slug: 'dwarf', source: { id: refTo('hill-kin').entryId, name: 'Hill Kin', level: null } });
    expect(hasMissingContent(sheet.warnings)).toBe(true);
  });
});

describe('plain-text tool and weapon grants', () => {
  const from = (type: EntryType, slug: string, name: string) => ({ id: refOf(type, slug).entryId, name, level: null });
  const tool = (sheet: Sheet, name: string) => sheet.proficiencies.tools.find((entry) => entry.name === name);

  it("keeps the Wainwright's carts and the Lamplighter's lamps, with their sources", () => {
    for (const [slug, name, tools] of [
      ['wainwright', 'Wainwright', 'Carts and wagons'],
      ['lamplighter', 'Lamplighter', 'Lamps and lanterns'],
    ] as const) {
      const sheet = sheetOf('fighter', levels(1), { background: refOf('background', slug) });
      expect(tool(sheet, tools)).toMatchObject({ key: `tool:${tools}`, source: from('background', slug, name) });
    }
  });

  it('keeps the broken bottles of Bottle Fighter, stored and restorable once removed', () => {
    const feat = { kind: 'feat' as const, feat: refOf('feat', 'bottle-fighter') };
    const fighter = characterOf('fighter', levels(4, { 4: feat }));
    const sheet = derive(fighter, library, []);
    expect(sheet.proficiencies.weapons.find((entry) => entry.name === 'Broken bottles')).toEqual({
      name: 'Broken bottles',
      key: 'weapon:Broken bottles',
      source: from('feat', 'bottle-fighter', 'Bottle Fighter'),
    });
    expect(materialize(fighter, library, []).proficiencies.weapons).toContain('Broken bottles');
    const removed = derive({ ...fighter, build: { ...fighter.build, removed: ['weapon:Broken bottles'] } }, library, []);
    expect(removed.removedProficiencies.map((entry) => entry.name)).toEqual(['Broken bottles']);
  });
});
