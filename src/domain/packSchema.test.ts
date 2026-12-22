import { describe, expect, it } from 'vitest';
import {
  ENTRY_KEYS,
  ENTRY_TYPES,
  libraryEntriesOf,
  PACK_LIMITS,
  type HomebrewPack,
  type PackEntries,
  type PackFile,
} from './pack';
import { isStorableHomebrewEntry, isStorableHomebrewPack, LINE_SLOT, packFileSchema, parsePack } from './packSchema';
import { minimalProgression, upgradePackV1, upgradePackV2 } from './packUpgrade';
import { homebrewItem, testHomebrewPack, testPack, testPackV1 } from './testPacks';

type Json = Record<string, unknown>;

function packJson(): Json {
  return JSON.parse(JSON.stringify(testPack())) as Json;
}

function entriesOf(pack: Json): Record<string, Json[]> {
  return pack.entries as Record<string, Json[]>;
}

function firstOf(pack: Json, key: keyof PackEntries): Json {
  const entry = entriesOf(pack)[key]?.[0];
  if (entry === undefined) {
    throw new Error(`The test pack has no ${key}.`);
  }
  return entry;
}

function withEntry(key: keyof PackEntries, change: Json): Json {
  const pack = packJson();
  const entries = entriesOf(pack);
  return { ...pack, entries: { ...entries, [key]: [{ ...firstOf(pack, key), ...change }] } };
}

function withEntries(key: keyof PackEntries, list: Json[]): Json {
  const pack = packJson();
  return { ...pack, entries: { ...entriesOf(pack), [key]: list } };
}

function withSpellText(text: Json[]): Json {
  return withEntry('spells', { text });
}

function parse(pack: Json) {
  return parsePack(JSON.stringify(pack));
}

const INVALID = { ok: false, reason: 'invalid' };

function times(count: number, block: Json): Json[] {
  return Array.from({ length: count }, () => block);
}

describe('parsePack', () => {
  it('accepts a pack with an entry of every type', () => {
    expect(parsePack(JSON.stringify(testPack()))).toEqual({ ok: true, pack: testPack() });
  });

  it.each(ENTRY_TYPES)('accepts a pack with only a %s', (type) => {
    const pack = packJson();
    const empty = Object.fromEntries(Object.keys(entriesOf(pack)).map((key) => [key, []]));
    const key = ENTRY_KEYS[type];
    expect(parse({ ...pack, entries: { ...empty, [key]: entriesOf(pack)[key] } }).ok).toBe(true);
  });

  it('accepts optional values left empty', () => {
    const pack: PackFile = {
      ...testPack(),
      source: { name: 'Nowhere', url: null },
      notices: [],
      optionalRules: [],
    };
    expect(parsePack(JSON.stringify(pack)).ok).toBe(true);
    expect(parse(withEntry('spells', { facts: [], text: [], source: { book: 'Book', page: null } })).ok).toBe(true);
    expect(parse(withEntry('tools', { weightHundredths: null, value: null, ability: null })).ok).toBe(true);
    expect(parse(withEntry('magicItems', { charges: null, attunement: { required: false, by: null } })).ok).toBe(true);
  });

  it('accepts text at its limits', () => {
    const table = { kind: 'table', caption: null, header: Array(8).fill('h'), rows: Array(100).fill(Array(8).fill('c')) };
    expect(parse(withSpellText([table])).ok).toBe(true);
    expect(parse(withSpellText([{ kind: 'table', caption: null, header: ['h'], rows: [['c'.repeat(1_000)]] }])).ok).toBe(true);
    expect(parse(withEntry('spells', { components: { verbal: true, somatic: true, material: 'm'.repeat(500) } })).ok).toBe(true);
    const shortTexts = { castingTime: 'c'.repeat(200), range: 'r'.repeat(200), duration: 'd'.repeat(200) };
    expect(parse(withEntry('spells', shortTexts)).ok).toBe(true);
    expect(parse(withSpellText(times(100, { kind: 'list', items: ['a'] }))).ok).toBe(true);
    expect(parse(withSpellText(times(5, { kind: 'paragraph', lead: null, text: 'a'.repeat(4_000) }))).ok).toBe(true);
    expect(parse(withEntry('spells', { name: 'n'.repeat(100), facts: Array(12).fill({ label: 'l', value: 'v' }) })).ok).toBe(
      true,
    );
  });

  it('accepts line breaks inside a paragraph', () => {
    expect(parse(withSpellText([{ kind: 'paragraph', lead: null, text: 'Line one\nLine two' }])).ok).toBe(true);
  });

  it('accepts a value per piece at its limit', () => {
    expect(parse(withEntry('items', { value: { amount: 999_999, coin: 'gp' }, bundle: 1 })).ok).toBe(true);
    expect(parse(withEntry('items', { value: { amount: 199_999, coin: 'pp' }, bundle: 200 })).ok).toBe(true);
  });

  it('rejects text that is not JSON, such as the page Tauri serves for a missing file', () => {
    expect(parsePack('{nope')).toEqual(INVALID);
    expect(parsePack('<!DOCTYPE html><html><body></body></html>')).toEqual(INVALID);
  });

  it('rejects a file over 20 MB before reading it', () => {
    expect(parsePack(' '.repeat(20_000_001))).toEqual({ ok: false, reason: 'too-large' });
    expect(parsePack('é'.repeat(10_000_001))).toEqual({ ok: false, reason: 'too-large' });
    expect(parsePack(' '.repeat(20_000_000))).toEqual(INVALID);
  });

  it('rejects a newer format version', () => {
    expect(parse({ ...packJson(), formatVersion: 5 })).toEqual({ ok: false, reason: 'newer-version' });
  });

  it.each<[string, Json]>([
    ['format version 0', { formatVersion: 0 }],
    ['another format', { format: 'gefera-backup' }],
    ['version 0', { version: 0 }],
    ['a fractional version', { version: 1.5 }],
    ['an uppercase pack id', { id: 'Test-pack' }],
    ['a pack id with a colon', { id: 'test:pack' }],
    ['an unknown edition', { edition: '2025' }],
    ['a url that is not http', { source: { name: 'Book', url: 'ftp://example.com' } }],
    ['an empty attribution', { attribution: '' }],
    ['an unknown header key', { extra: true }],
    ['21 notices', { notices: Array(21).fill('Notice') }],
    ['a notice with a line break', { notices: ['Line one\nLine two'] }],
  ])('rejects a pack with %s', (_label, change) => {
    expect(parse({ ...packJson(), ...change })).toEqual(INVALID);
  });

  it('rejects a pack without one of the entry lists or with an unknown one', () => {
    const pack = packJson();
    const withoutSpells = Object.fromEntries(Object.entries(entriesOf(pack)).filter(([key]) => key !== 'spells'));
    expect(parse({ ...pack, entries: withoutSpells })).toEqual(INVALID);
    expect(parse({ ...pack, entries: { ...entriesOf(pack), monsters: [] } })).toEqual(INVALID);
  });

  it('rejects an entry whose id does not fit its list or its pack', () => {
    expect(parse(withEntry('spells', { id: 'test-pack:item:fireball' }))).toEqual(INVALID);
    expect(parse(withEntry('spells', { id: 'other-pack:spell:fireball' }))).toEqual(INVALID);
    expect(parse(withEntry('spells', { id: 'test-pack:spell:Fireball' }))).toEqual(INVALID);
    expect(parse(withEntry('spells', { id: 'fireball' }))).toEqual(INVALID);
  });

  it('rejects an entry of another edition than the pack', () => {
    expect(parse(withEntry('items', { edition: '2024' }))).toEqual(INVALID);
  });

  it('rejects duplicate entry ids and duplicate rule ids', () => {
    const pack = packJson();
    const spell = firstOf(pack, 'spells');
    expect(parse(withEntries('spells', [spell, { ...spell, name: 'Other' }]))).toEqual(INVALID);
    const rules = pack.optionalRules as Json[];
    expect(parse({ ...pack, optionalRules: [...rules, ...rules] })).toEqual(INVALID);
  });

  it('rejects an optional rule id that is not a rule of the pack', () => {
    const rule = { id: 'other:rule:flanking', name: 'Flanking', text: [] };
    expect(parse({ ...packJson(), optionalRules: [rule] })).toEqual(INVALID);
    expect(parse({ ...packJson(), optionalRules: [{ ...rule, id: 'test-pack:feat:flanking' }] })).toEqual(INVALID);
  });

  it('reads an entry without a rule as belonging to no optional rule', () => {
    const { rule, ...spell } = firstOf(packJson(), 'spells');
    const result = parse(withEntries('spells', [spell]));

    expect(rule).toBeNull();
    expect(result.ok && result.pack.entries.spells[0]?.rule).toBeNull();
  });

  it('reads a pack without references as having none', () => {
    const pack = packJson();
    const { references, ...entries } = entriesOf(pack);
    const result = parse({ ...pack, entries });

    expect(references).toHaveLength(1);
    expect(result.ok && result.pack.entries.references).toEqual([]);
  });

  it('accepts a reference about nothing', () => {
    expect(parse(withEntry('references', { about: null })).ok).toBe(true);
  });

  it('reads a subclass without a title as titled by its name', () => {
    const { title, ...subclass } = firstOf(packJson(), 'subclasses');
    const result = parse(withEntries('subclasses', [subclass]));

    expect(title).toBe('The Champion');
    expect(result.ok && result.pack.entries.subclasses[0]?.title).toBe('Champion');
  });

  it('accepts an entry tied to a rule of its own pack or a core rule', () => {
    expect(parse(withEntry('feats', { rule: 'test-pack:rule:flanking' })).ok).toBe(true);
    expect(parse(withEntry('feats', { rule: 'srd-5.1:rule:feats' })).ok).toBe(true);
  });

  it('accepts the SRD tying its entries to its own declared rule', () => {
    const srd = JSON.parse(JSON.stringify(testPack('srd-5.1'))) as Json;
    const feat = { ...firstOf(srd, 'feats'), rule: 'srd-5.1:rule:feats' };
    const feats = { id: 'srd-5.1:rule:feats', name: 'Feats', text: [] };
    expect(parse({ ...srd, optionalRules: [feats], entries: { ...entriesOf(srd), feats: [feat] } }).ok).toBe(true);
    expect(parse({ ...srd, optionalRules: [], entries: { ...entriesOf(srd), feats: [feat] } })).toEqual(INVALID);
  });

  it.each([
    ['a rule its pack does not declare', 'test-pack:rule:custom-origin'],
    ['a core pack rule that is not a core rule', 'srd-5.1:rule:custom-origin'],
    ['a rule of another pack', 'test-book:rule:flanking'],
    ['an id that is not a rule id', 'test-pack:feat:flanking'],
    ['an empty rule', ''],
  ])('rejects an entry tied to %s', (_label, rule) => {
    expect(parse(withEntry('feats', { rule }))).toEqual(INVALID);
  });

  it('rejects 51 optional rules', () => {
    const rules = Array.from({ length: 51 }, (_, index) => ({
      id: `test-pack:rule:rule-${String(index)}`,
      name: 'Rule',
      text: [],
    }));
    expect(parse({ ...packJson(), optionalRules: rules })).toEqual(INVALID);
  });

  it('rejects more than 10 000 entries', () => {
    const language = firstOf(packJson(), 'languages');
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...language, id: `test-pack:language:l-${String(index)}` }));
    expect(parse(withEntries('languages', many(9_987))).ok).toBe(true);
    expect(parse(withEntries('languages', many(9_988)))).toEqual(INVALID);
  });

  it.each<[string, Json]>([
    ['an empty name', { name: '' }],
    ['a name with outer spaces', { name: ' Fireball' }],
    ['a name of 101 characters', { name: 'n'.repeat(101) }],
    ['a name with a line break', { name: 'Fire\nball' }],
    ['a name with a C1 control character', { name: 'Fire\u0085ball' }],
    ['13 facts', { facts: Array(13).fill({ label: 'l', value: 'v' }) }],
    ['a fact label of 41 characters', { facts: [{ label: 'l'.repeat(41), value: 'v' }] }],
    ['a fact value over the limit', { facts: [{ label: 'l', value: 'v'.repeat(PACK_LIMITS.factValueMaxLength + 1) }] }],
    ['an empty fact value', { facts: [{ label: 'l', value: '' }] }],
    ['an unknown key', { damage: '8d6' }],
    ['a page of 0', { source: { book: 'Book', page: 0 } }],
    ['level 10', { level: 10 }],
    ['an unknown school', { school: 'chronurgy' }],
    ['a range of 201 characters', { range: 'r'.repeat(201) }],
    ['an empty material', { components: { verbal: true, somatic: true, material: '' } }],
    ['a material of 501 characters', { components: { verbal: true, somatic: true, material: 'm'.repeat(501) } }],
    ['a class that is not a slug', { classes: ['Wizard'] }],
    ['a class twice', { classes: ['wizard', 'wizard'] }],
    ['no edition', { edition: undefined }],
  ])('rejects a spell with %s', (_label, change) => {
    expect(parse(withEntry('spells', change))).toEqual(INVALID);
  });

  it.each<[string, Json[]]>([
    ['101 blocks', Array(101).fill({ kind: 'list', items: ['a'] })],
    ['a paragraph of 4001 characters', [{ kind: 'paragraph', lead: null, text: 'a'.repeat(4_001) }]],
    ['an empty paragraph', [{ kind: 'paragraph', lead: null, text: '' }]],
    ['a lead of 201 characters', [{ kind: 'paragraph', lead: 'l'.repeat(201), text: 'a' }]],
    ['a paragraph with a tab', [{ kind: 'paragraph', lead: null, text: 'a\tb' }]],
    ['a paragraph with a bell', [{ kind: 'paragraph', lead: null, text: 'a\u0007b' }]],
    ['a paragraph with a carriage return', [{ kind: 'paragraph', lead: null, text: 'a\r\nb' }]],
    ['a paragraph ending in a line break', [{ kind: 'paragraph', lead: null, text: 'a\n' }]],
    ['a blank line inside a paragraph', [{ kind: 'paragraph', lead: null, text: 'a\n\nb' }]],
    ['spaces around a line break inside a paragraph', [{ kind: 'paragraph', lead: null, text: 'a \n b' }]],
    ['a list item with a line break', [{ kind: 'list', items: ['a\nb'] }]],
    ['an empty list', [{ kind: 'list', items: [] }]],
    ['a list of 51 items', [{ kind: 'list', items: Array(51).fill('a') }]],
    ['a list item of 1001 characters', [{ kind: 'list', items: ['a'.repeat(1_001)] }]],
    ['a table of 9 columns', [{ kind: 'table', caption: null, header: Array(9).fill('h'), rows: [] }]],
    ['a table of 101 rows', [{ kind: 'table', caption: null, header: ['h'], rows: Array(101).fill(['c']) }]],
    ['a table cell of 1001 characters', [{ kind: 'table', caption: null, header: ['h'], rows: [['c'.repeat(1_001)]] }]],
    ['a table row of another width', [{ kind: 'table', caption: null, header: ['a', 'b'], rows: [['c']] }]],
    ['an unknown block kind', [{ kind: 'image', src: 'x.png' }]],
    ['a block with an unknown key', [{ kind: 'list', items: ['a'], html: '<b>' }]],
    ['more than 20 000 characters in all', Array(6).fill({ kind: 'paragraph', lead: null, text: 'a'.repeat(4_000) })],
  ])('rejects text with %s', (_label, text) => {
    expect(parse(withSpellText(text))).toEqual(INVALID);
  });

  it.each<[keyof PackEntries, string, Json]>([
    ['items', 'a weightless item that is no container', { contentsWeightless: true }],
    ['items', 'a container bundle of 2', { isContainer: true, bundle: 2 }],
    ['items', 'a bundle of 0', { bundle: 0 }],
    ['items', 'an unknown category', { category: 'trinket' }],
    ['items', 'a negative weight', { weightHundredths: -1 }],
    ['items', 'an unknown coin', { value: { amount: 1, coin: 'dp' } }],
    ['items', 'a value per piece over 999 999', { value: { amount: 999_999, coin: 'pp' }, bundle: 2 }],
    ['magicItems', 'attunement by someone without attunement', { attunement: { required: false, by: 'a wizard' } }],
    ['magicItems', 'an unknown rarity', { rarity: 'mythic' }],
    ['magicItems', 'charges of 0', { charges: { max: 0, recovery: { on: 'manual' } } }],
    ['magicItems', 'an unknown recovery', { charges: { max: 3, recovery: { on: 'noon' } } }],
    ['magicItems', 'a parent that is not a slug', { variantOf: 'Armor' }],
    ['tools', 'an unknown ability', { ability: 'luck' }],
    ['languages', 'an unknown kind', { kind: 'secret' }],
    ['classes', 'a d20 hit die', { hitDie: 'd20' }],
    ['subclasses', 'a class that is not a slug', { class: 'Fighter' }],
    ['subclasses', 'an empty title', { title: '' }],
    ['subclasses', 'a title with outer spaces', { title: 'Champion ' }],
    ['subclasses', 'a title of 101 characters', { title: 't'.repeat(101) }],
    ['subclasses', 'a null title', { title: null }],
    ['subraces', 'a parent of another type', { parent: { type: 'class', slug: 'elf' } }],
    ['backgrounds', 'coins without platinum', { startingCoins: { cp: 0, sp: 0, ep: 0, gp: 15 } }],
    ['backgrounds', 'equipment of 0', { startingEquipment: [{ name: 'Rope', item: null, quantity: 0 }] }],
    ['feats', 'an empty prerequisite', { prerequisite: '' }],
    ['features', 'level 21', { level: 21 }],
    ['features', 'an owner of another type', { owner: { type: 'spell', slug: 'fireball' } }],
    ['references', 'about something that is no entry type', { about: { type: 'rule', slug: 'feats' } }],
    ['references', 'about a name instead of a slug', { about: { type: 'tool', slug: "Thieves' Tools" } }],
    ['references', 'without an about', { about: undefined }],
  ])('rejects in %s %s', (key, _label, change) => {
    expect(parse(withEntry(key, change))).toEqual(INVALID);
  });
});

const fixed = (value: number) => ({ kind: 'fixed', value });
const longRest = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null };

const SKILLS_CHOICE: Json = { kind: 'choose', id: 'skills', count: fixed(2), of: { type: 'skill', from: ['arcana', 'history'] } };
const INSPIRATION: Json = {
  kind: 'resource',
  id: 'inspiration',
  name: 'Inspiration',
  max: { kind: 'abilityModifier', ability: 'cha', min: 1 },
  recovery: longRest,
  recoveryFrom: [{ level: 5, recovery: { on: 'shortRest', amount: { kind: 'all' } } }],
};
const UNARMORED: Json = { kind: 'armorClass', base: 10, add: ['dex', 'con'], shield: true, when: 'noArmor' };
const RAGING: Json = { kind: 'state', id: 'raging', name: 'Raging' };

// One or more of every effect kind and every value formula, made up for the schema.
const EFFECTS: Json[] = [
  { kind: 'proficiency', type: 'skill', skill: 'perception' },
  { kind: 'proficiency', type: 'skill', skill: 'stealth', level: 'expertise', from: 6 },
  { kind: 'proficiency', type: 'save', ability: 'wis' },
  { kind: 'proficiency', type: 'tool', tool: 'thieves-tools' },
  { kind: 'proficiency', type: 'tool', tool: 'Vehicles (land)' },
  { kind: 'proficiency', type: 'language', language: 'common' },
  { kind: 'proficiency', type: 'armor', armor: 'medium' },
  { kind: 'proficiency', type: 'weapon', weapon: 'arrow' },
  SKILLS_CHOICE,
  { kind: 'choose', id: 'any-skill', count: fixed(1), of: { type: 'skill', from: 'any' } },
  {
    kind: 'choose',
    id: 'expertise',
    count: { kind: 'perLevel', values: [2, 2, 2, 2, 2, 4] },
    of: { type: 'expertise', from: ['stealth', { tool: 'thieves-tools' }] },
  },
  { kind: 'choose', id: 'sharp', count: fixed(2), of: { type: 'expertise', from: 'proficient' } },
  { kind: 'choose', id: 'game', count: fixed(1), of: { type: 'tool', from: { category: 'gaming' } } },
  { kind: 'choose', id: 'kit', count: fixed(1), of: { type: 'tool', from: ['thieves-tools', 'Vehicles (land)'] } },
  { kind: 'choose', id: 'tongue', count: fixed(1), of: { type: 'language', from: { kind: 'exotic' } } },
  { kind: 'choose', id: 'speech', count: fixed(2), of: { type: 'language', from: 'any' } },
  { kind: 'choose', id: 'words', count: fixed(1), of: { type: 'language', from: ['common'] } },
  { kind: 'choose', id: 'arms', count: fixed(1), of: { type: 'weapon', from: 'martial' } },
  { kind: 'choose', id: 'bow', count: fixed(1), of: { type: 'weapon', from: ['arrow'] } },
  { kind: 'choose', id: 'scores', count: fixed(2), of: { type: 'ability', from: 'any', bonus: 1, distinct: true } },
  { kind: 'choose', id: 'mind', count: fixed(1), of: { type: 'ability', from: ['int', 'wis'], bonus: 2, distinct: false } },
  { kind: 'choose', id: 'style', count: fixed(1), of: { type: 'feature', from: 'children' } },
  { kind: 'choose', id: 'talent', count: fixed(1), of: { type: 'feature', from: ['second-wind'] } },
  {
    kind: 'choose',
    id: 'cantrip',
    count: fixed(1),
    of: { type: 'spell', from: { list: 'fighter', maxLevel: 0 }, prepared: 'known', ability: 'int' },
  },
  {
    kind: 'choose',
    id: 'shadow',
    count: fixed(1),
    of: {
      type: 'spell',
      from: { list: 'fighter', maxLevel: 1, school: ['illusion', 'necromancy'] },
      prepared: 'known',
      ability: 'spellcasting',
    },
  },
  { kind: 'choose', id: 'blast', count: fixed(1), of: { type: 'spell', from: ['fireball'], prepared: 'known', ability: 'cha' } },
  { kind: 'choose', id: 'size', count: fixed(1), of: { type: 'size', from: ['small', 'medium'] } },
  {
    kind: 'choose',
    id: 'touched',
    count: fixed(1),
    of: {
      type: 'spell',
      from: { maxLevel: 1, school: ['illusion', 'necromancy'] },
      prepared: 'known',
      ability: 'int',
      freeCasts: { max: fixed(1), recovery: longRest },
    },
  },
  {
    kind: 'choose',
    id: 'secrets',
    count: fixed(2),
    of: { type: 'spell', from: { minLevel: 6, maxLevel: 6 }, prepared: 'known', ability: 'spellcasting' },
  },
  {
    kind: 'choose',
    id: 'initiate',
    count: fixed(1),
    of: {
      type: 'spell',
      from: { list: 'fighter', minLevel: 1, maxLevel: 1, ritual: true },
      prepared: 'known',
      ability: 'wis',
      freeCasts: { max: fixed(1), recovery: longRest },
    },
  },
  { kind: 'abilityBonus', ability: 'dex', bonus: 2 },
  { kind: 'abilityBonus', ability: 'str', bonus: 4, max: 24, from: 20 },
  { kind: 'abilityMinimum', ability: 'str', value: 19 },
  { kind: 'speed', mode: 'walk', set: 30 },
  { kind: 'speed', mode: 'walk', bonus: { kind: 'perLevel', values: [0, 10, 10, 10, 10, 15] }, when: 'noArmorNoShield' },
  { kind: 'speed', mode: 'fly', set: 50, bonus: fixed(10) },
  { kind: 'speed', mode: 'swim', bonus: fixed(10), when: 'noHeavyArmor' },
  { kind: 'speed', mode: 'climb', set: 'walk' },
  { kind: 'sense', sense: 'darkvision', range: 60 },
  { kind: 'sense', sense: 'darkvision', range: 60, bonus: 30 },
  INSPIRATION,
  {
    kind: 'resource',
    id: 'pool',
    name: 'Healing pool',
    max: { kind: 'level', times: 5 },
    recovery: longRest,
    pool: true,
  },
  {
    kind: 'resource',
    id: 'luck',
    name: 'Luck',
    max: { kind: 'level', divide: 2, round: 'up', min: 1 },
    recovery: { on: 'dawn', amount: { kind: 'fixed', amount: 1 } },
  },
  {
    kind: 'resource',
    id: 'focus',
    name: 'Focus',
    max: { kind: 'proficiencyBonus', times: 2 },
    recovery: { on: 'manual' },
    sharedAs: 'channel-divinity',
  },
  {
    kind: 'resource',
    id: 'spark',
    name: 'Spark',
    max: { kind: 'abilityModifier', ability: 'int', plus: 1 },
    recovery: longRest,
  },
  {
    kind: 'spells',
    ability: 'spellcasting',
    spells: [
      { spell: 'fireball', prepared: 'always', from: 5 },
      { spell: 'misty-step', prepared: 'known', freeCasts: { max: fixed(1), recovery: longRest } },
      { spell: 'hellish-rebuke', from: 3, prepared: 'known', freeCasts: { max: fixed(1), recovery: longRest, castLevel: 2 } },
      { spell: 'false-life', prepared: 'known', castLevel: 1 },
    ],
  },
  { kind: 'spellList', spells: ['cure-wounds', 'brine-spark'] },
  { kind: 'spellList', lists: ['cleric'], from: 1 },
  { kind: 'feature', feature: 'second-wind', from: 3 },
  UNARMORED,
  {
    kind: 'bonus',
    to: 'skill',
    value: { kind: 'proficiencyBonus', divide: 2 },
    when: 'notProficient',
    skill: 'perception',
  },
  { kind: 'bonus', to: 'initiative', value: { kind: 'proficiencyBonus', divide: 2, round: 'up' } },
  { kind: 'bonus', to: 'attack', value: fixed(1), weapon: 'thisItem' },
  { kind: 'bonus', to: 'damage', value: fixed(2), weapon: 'oneHandedMelee', when: 'oneWeapon' },
  { kind: 'bonus', to: 'save', value: fixed(1), ability: 'wis' },
  { kind: 'bonus', to: 'save', value: fixed(2), when: 'conscious' },
  { kind: 'bonus', to: 'attacksPerAction', value: fixed(1), from: 5 },
  { kind: 'bonus', to: 'cantripDamage', value: { kind: 'abilityModifier', ability: 'wis' } },
  { kind: 'bonus', to: 'spellDamage', value: { kind: 'abilityModifier', ability: 'cha' }, spell: 'eldritch-blast' },
  { kind: 'bonus', to: 'spellDamage', value: { kind: 'abilityModifier', ability: 'int' }, school: 'evocation' },
  { kind: 'bonus', to: 'spellHealing', value: fixed(2), plusSpellLevel: true },
  { kind: 'bonus', to: 'spellHealing', value: fixed(1), from: 6 },
  { kind: 'action', type: 'action', uses: '#inspiration' },
  { kind: 'action', type: 'bonus', name: 'Move', uses: 'second-wind#wind', amount: 2 },
  { kind: 'action', type: 'reaction' },
  { kind: 'action', type: 'bonus', costs: [{ resource: '#inspiration' }, { resource: 'second-wind#wind', amount: 2 }] },
  { kind: 'action', type: 'free' },
  {
    kind: 'action',
    type: 'free',
    uses: '#recovery',
    regain: { kind: 'slots', levels: { kind: 'level', divide: 2, round: 'up' }, maxLevel: fixed(5), afterShortRest: true },
  },
  {
    kind: 'action',
    type: 'action',
    costs: [{ resource: '#inspiration' }, { resource: '#embers' }],
    regain: { kind: 'slots', count: 1, maxLevel: { kind: 'proficiencyBonus', divide: 2, round: 'up' } },
  },
  { kind: 'action', type: 'action', regain: { kind: 'slots', of: 'pact', all: true } },
  { kind: 'action', type: 'action', regain: { kind: 'slots', all: true } },
  { kind: 'action', type: 'bonus', regain: { kind: 'slots', count: 1, price: { resource: 'font#points', perLevel: [2, 3, 5, 6, 7] } } },
  { kind: 'action', type: 'action', uses: '#gamble', regain: { kind: 'slots', count: 1, maxLevel: { kind: 'rolled', die: 4 }, optional: true } },
  { kind: 'action', type: 'bonus', regain: { kind: 'fromSlot', resource: 'font#points' } },
  { kind: 'action', type: 'bonus', regain: { kind: 'fromSlot', of: 'pact', resource: '#points', perLevel: [1, 2, 3] } },
  { kind: 'action', type: 'bonus', uses: '#once', regain: { kind: 'resource', resource: '#focus-dice' } },
  { kind: 'action', type: 'action', regain: { kind: 'resource', resource: 'bard#inspiration', amount: 'all' } },
  { kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#dice', amount: 2 } },
  { kind: 'action', type: 'free', regain: { kind: 'resource', resource: 'bard#inspiration', amount: 1, onInitiative: 'noneLeft' } },
  { kind: 'resistance', damage: 'poison' },
  { kind: 'ignoresResistance', damage: 'fire', on: 'spells' },
  { kind: 'ignoresResistance', damage: 'cold', on: 'spells', from: 4 },
  { kind: 'maxHealingDice' },
  { kind: 'maxHealingDice', from: 17 },
  { kind: 'quietArmor', category: 'medium' },
  { kind: 'criticalRange', min: 19 },
  { kind: 'criticalRange', min: 18, from: 15 },
  { kind: 'criticalDice', count: fixed(1) },
  { kind: 'criticalDice', count: { kind: 'perLevel', values: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2] } },
  { kind: 'hitDieMinimum' },
  { kind: 'hitDieMinimum', from: 4 },
  { kind: 'immunity', to: 'charmed' },
  RAGING,
  { kind: 'action', type: 'bonus', uses: '#inspiration', starts: '#raging' },
  { kind: 'action', type: 'reaction', starts: 'rage#raging', state: '#raging' },
  { kind: 'bonus', to: 'damage', value: fixed(2), weapon: 'strengthMelee', state: '#raging', when: 'noHeavyArmor' },
  { kind: 'speed', mode: 'fly', set: 'walk', state: 'rage#raging' },
  { kind: 'sense', sense: 'blindsight', range: 10, state: '#raging' },
  { kind: 'resistance', damage: 'slashing', state: '#raging' },
  { kind: 'immunity', to: 'frightened', state: '#raging', from: 6 },
  { kind: 'state', id: 'form', name: 'Feral Shift', within: 'rage#raging', pick: { id: 'weapon', of: { type: 'feature', from: 'children' } } },
  { kind: 'state', id: 'guise', name: 'Seasonal Guise', pick: { id: 'season', of: { type: 'feature', from: ['spring', 'winter'] } } },
  { kind: 'state', id: 'guise', name: 'Seasonal Guise', pick: { id: 'season', of: { type: 'feature', from: 'children' }, change: 10 } },
  { kind: 'state', id: 'guise', name: 'Seasonal Guise', pick: { id: 'season', of: { type: 'feature', from: 'children' }, change: true } },
  { kind: 'state', id: 'raging', name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] },
  { kind: 'state', id: 'song', name: 'Blade Hum', lasts: '10 minutes', when: 'lightOrNoArmorNoShield', endsOn: ['unconscious'] },
  { kind: 'state', id: 'form', name: 'Beast form', endsOn: ['unconscious', 'zeroHitPoints'] },
  { kind: 'state', id: 'wings', name: 'Moth Wings', lasts: 'Until dismissed', when: 'noArmor', unlessMadeFor: true },
  { kind: 'state', id: 'veil', name: 'Veil', when: 'lightOrNoArmorNoShield', unlessMadeFor: true },
  { kind: 'action', type: 'bonus', when: 'noHeavyArmor', state: 'rage#raging' },
  { kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d10', type: 'piercing' }, magical: 6 },
  { kind: 'naturalWeapon', name: 'Horns', damage: { dice: '1d6', type: 'piercing' }, ability: 'str', reach: 15, proficient: true, magical: true, from: 3 },
  { kind: 'naturalWeapon', name: 'Spirit hands', damage: { dice: 'martialArts', type: 'force' }, ability: ['dex', 'int', 'wis'], reach: 15, state: '#raging' },
  { kind: 'naturalWeapon', name: 'Spirit hands', damage: { dice: 'martialArts', type: 'force' }, unarmed: true },
  { kind: 'advantage', on: 'check', ability: 'str', state: 'rage#raging', when: 'noHeavyArmor' },
  { kind: 'advantage', on: 'save', against: 'against being charmed', from: 3 },
  { kind: 'advantage', on: 'skill', skill: 'stealth', when: 'armor' },
  { kind: 'advantage', on: 'attack', weapon: 'strengthMelee', state: '#reckless' },
  { kind: 'advantage', on: 'initiative' },
  { kind: 'advantage', on: 'deathSave', against: 'while your lantern is lit' },
  { kind: 'disadvantage', on: 'attack', against: 'in sunlight' },
  { kind: 'note', label: 'Martial die', perLevel: ['1d4', '1d4', '1d4', '1d4', '1d6'] },
  { kind: 'note', label: 'Hood up', perLevel: ['Hard to see.'], state: '#hood-up' },
  { kind: 'note', label: 'Rage roar', perLevel: ['Loud.'], state: 'rage#raging', from: 3 },
  { kind: 'note', label: 'Turn the weave', perLevel: ['Restyle the cloak.'], line: 'Turn the weave' },
  { kind: 'note', label: 'Telepathy', perLevel: ['Command it.'], line: 'l'.repeat(PACK_LIMITS.nameMaxLength), state: 'tide#riptide' },
  { kind: 'action', type: 'bonus', name: 'Change look', unlessState: 'tide#riptide' },
  { kind: 'action', type: 'action', starts: '#hood-up', state: '#cloak', unlessState: '#veil' },
  { kind: 'action', type: 'action', name: 'Revive beast', slot: LINE_SLOT.min, bringsUp: '#companion' },
  { kind: 'action', type: 'bonus', uses: '#ki', bringsUp: 'find-familiar#familiar' },
  { kind: 'action', type: 'action', costs: [{ resource: '#a' }, { resource: 'ki#ki', amount: 2 }], slot: LINE_SLOT.max, state: '#raging' },
  { kind: 'action', type: 'bonus', uses: '#second-wind', heal: { dice: '1d10', plus: { kind: 'level' } } },
  { kind: 'action', type: 'action', name: 'Heal in beast form', slot: 1, state: '#wild-shape', heal: { dice: '1d6', perSlotLevel: true } },
  { kind: 'stateChange', of: 'tide#riptide', lasts: '10 minutes' },
  { kind: 'stateChange', of: 'tide#riptide', lasts: '10 minutes', drops: ['Steer the current'], from: 2 },
  { kind: 'swap', of: 'pact-boon#option', at: 'asiLevels' },
  { kind: 'swap', of: 'cantrips', at: 'asiLevels', from: 4 },
  { kind: 'swap', of: 'metamagic-1#option', at: 'asiLevels', group: 'versatility' },
  { kind: 'choose', id: 'invocations', count: fixed(1), of: { type: 'feature', from: { childrenOf: 'eldritch-invocations' } }, swap: 'eachLevel' },
  { kind: 'choose', id: 'gambits', count: fixed(3), of: { type: 'feature', from: 'children' }, swap: 'newPicks' },
  { kind: 'choose', id: 'model', count: fixed(1), of: { type: 'feature', from: 'children' }, swap: 'anyTime' },
  { kind: 'companion', id: 'companion', name: 'Companion', role: 'companion', creatures: { types: ['beast'], maxChallenge: ['1/2'], maxSize: 'small' } },
  { kind: 'creatureRule', on: '#companion', rule: 'proficiencyBonus', to: ['armorClass', 'allSaves'] },
];

const EFFECT_KINDS = [
  'proficiency',
  'choose',
  'abilityBonus',
  'abilityMinimum',
  'speed',
  'sense',
  'resource',
  'state',
  'spells',
  'spellList',
  'feature',
  'armorClass',
  'bonus',
  'action',
  'resistance',
  'ignoresResistance',
  'maxHealingDice',
  'quietArmor',
  'criticalRange',
  'criticalDice',
  'hitDieMinimum',
  'immunity',
  'advantage',
  'disadvantage',
  'note',
  'naturalWeapon',
  'swap',
  'stateChange',
  'companion',
  'creatureRule',
];

function withEffects(key: keyof PackEntries, effects: Json[]): Json {
  return withEntry(key, { effects });
}

function many<T>(count: number, make: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => make(index));
}

function progressionWith(change: Json): Json {
  return { ...minimalProgression(['str', 'con']), ...change };
}

const LEVELS_20 = Array(20).fill(2);

describe('parsePack in format 3', () => {
  it('covers every effect kind in the fixture', () => {
    expect(new Set(EFFECTS.map((effect) => effect.kind))).toEqual(new Set(EFFECT_KINDS));
  });

  it.each(EFFECTS.map((effect) => [JSON.stringify(effect), effect]))('round-trips the effect %s', (_label, effect) => {
    const result = parse(withEffects('features', [effect]));
    expect(result.ok && result.pack.entries.features[0]?.effects).toEqual([effect]);
  });

  it('accepts 30 effects on an entry and rejects 31', () => {
    const notes = (count: number) => many(count, () => ({ kind: 'note', label: 'Die', perLevel: ['1d4'] }));
    expect(parse(withEffects('feats', notes(30))).ok).toBe(true);
    expect(parse(withEffects('feats', notes(31)))).toEqual(INVALID);
  });

  it('accepts 60 options in a choice and rejects 61', () => {
    const choice = (count: number) => ({
      kind: 'choose',
      id: 'kit',
      count: fixed(1),
      of: { type: 'tool', from: many(count, (index) => `tool-${String(index)}`) },
    });
    expect(parse(withEffects('feats', [choice(60)])).ok).toBe(true);
    expect(parse(withEffects('feats', [choice(61)]))).toEqual(INVALID);
  });

  it('accepts 20 spells in one effect and rejects 21', () => {
    const spells = (count: number) => ({
      kind: 'spells',
      ability: 'wis',
      spells: many(count, (index) => ({ spell: `spell-${String(index)}`, prepared: 'always' })),
    });
    expect(parse(withEffects('subclasses', [spells(20)])).ok).toBe(true);
    expect(parse(withEffects('subclasses', [spells(21)]))).toEqual(INVALID);
  });

  it('accepts 200 spells in a spell list and rejects 201', () => {
    const list = (count: number) => ({ kind: 'spellList', spells: many(count, (index) => `spell-${String(index)}`) });
    expect(parse(withEffects('classes', [list(200)])).ok).toBe(true);
    expect(parse(withEffects('classes', [list(201)]))).toEqual(INVALID);
  });

  it('accepts 20 starting equipment options and rejects 21', () => {
    const fixedItems = (count: number) => ({
      progression: progressionWith({
        startingEquipment: { fixed: many(count, () => ({ kind: 'item', item: 'arrow', quantity: 20 })), choices: [] },
      }),
    });
    expect(parse(withEntry('classes', fixedItems(20))).ok).toBe(true);
    expect(parse(withEntry('classes', fixedItems(21)))).toEqual(INVALID);
  });

  it('reads entries written without the new fields as having none', () => {
    const pack = packJson();
    const format2 = ['effects', 'spellcasting', 'size', 'requires', 'weapon', 'armor', 'focus'];
    const strip = (entry: Json) => Object.fromEntries(Object.entries(entry).filter(([key]) => !format2.includes(key)));
    const entries = Object.fromEntries(
      Object.entries(entriesOf(pack))
        .filter(([key]) => key !== 'creatures')
        .map(([key, list]) => [key, list.map(strip)]),
    );
    const result = parse({ ...pack, formatVersion: 2, entries });
    if (!result.ok) {
      throw new Error('The pack should parse.');
    }

    expect(libraryEntriesOf(result.pack).every((entry) => entry.entry.effects.length === 0)).toBe(true);
    expect(result.pack.entries.races[0]?.size).toBeNull();
    expect(result.pack.entries.subclasses[0]?.spellcasting).toBeNull();
    expect(result.pack.entries.features[0]?.requires).toBeNull();
    expect(result.pack.entries.magicItems[0]).toMatchObject({ weapon: null, armor: null });
    expect(result.pack.entries.items[0]?.focus).toBeNull();
  });

  it('round-trips the kind of a focus item, and refuses one on another item or an unknown kind', () => {
    const result = parse(withEntry('items', { category: 'focus', focus: 'druidic-focus' }));

    expect(result.ok && result.pack.entries.items[0]?.focus).toBe('druidic-focus');
    expect(parse(withEntry('items', { category: 'gear', focus: 'holy-symbol' }))).toEqual(INVALID);
    expect(parse(withEntry('items', { category: 'focus', focus: 'rune' }))).toEqual(INVALID);
  });

  it('round-trips what a feature, a feat and a subrace replace, and leaves it out when absent', () => {
    const replaces = ['Divine Strike', 'potent-spellcasting'];
    const subraceReplaces = { effects: ['abilityBonus'], features: ['Keen Senses'] };
    const parsed = (key: keyof PackEntries, change: Json) => {
      const result = parse(withEntry(key, change));
      return result.ok ? result.pack.entries[key][0] : undefined;
    };

    expect(parsed('features', { replaces })).toMatchObject({ replaces });
    expect(parsed('feats', { replaces })).toMatchObject({ replaces });
    expect(parsed('subraces', { replaces: subraceReplaces })).toMatchObject({ replaces: subraceReplaces });
    expect(parsed('features', {})).not.toHaveProperty('replaces');
  });

  it('round-trips a repeatable feat, and leaves it out when absent', () => {
    const parsed = (change: Json) => {
      const result = parse(withEntry('feats', change));
      return result.ok ? result.pack.entries.feats[0] : undefined;
    };
    expect(parsed({ repeatable: true })).toMatchObject({ repeatable: true });
    expect(parsed({})).not.toHaveProperty('repeatable');
    expect(parse(withEntry('features', { repeatable: true }))).toEqual(INVALID);
  });

  it('reads weapon data without a base as having none', () => {
    const result = parse(withEntry('items', { weapon: weaponFields() }));
    if (!result.ok) {
      throw new Error('The pack should parse.');
    }

    expect(result.pack.entries.items[0]?.weapon?.base).toBeNull();
  });

  it('wants a progression on every class', () => {
    const { progression, ...fighter } = firstOf(packJson(), 'classes');
    expect(progression).toEqual(minimalProgression(['str', 'con']));
    expect(parse(withEntries('classes', [fighter]))).toEqual(INVALID);
  });

  it('round-trips class progression, subclass spellcasting, size, requirements and gear data', () => {
    const spellcasting = {
      ability: 'int',
      factor: 'third',
      startsAt: 3,
      list: 'wizard',
      cantripsKnown: LEVELS_20,
      spellsKnown: LEVELS_20,
      prepares: null,
      ritual: false,
      focus: null,
    };
    const progression = progressionWith({
      proficiencies: [{ kind: 'proficiency', type: 'armor', armor: 'light' }],
      multiclass: {
        prerequisites: [[{ ability: 'str', min: 13 }], [{ ability: 'dex', min: 13 }]],
        proficiencies: [{ kind: 'choose', id: 'multiclass-skill', count: fixed(1), of: { type: 'skill', from: 'any' } }],
      },
      spellcasting: {
        ...spellcasting,
        factor: 'halfUp',
        startsAt: 1,
        spellsKnown: null,
        prepares: 'abilityPlusHalfLevel',
        ritual: true,
        focus: 'a wand',
        book: { start: 6, perLevel: 2 },
      },
      subclassLevel: 1,
      asiLevels: [4, 6, 8, 12, 14, 16, 19],
      startingEquipment: {
        fixed: [{ kind: 'category', category: 'holy-symbol' }, { kind: 'text', name: 'A lucky coin' }],
        choices: [
          {
            id: 'equipment-1',
            options: [
              { kind: 'bundle', items: [{ kind: 'item', item: 'arrow', quantity: 20 }, { kind: 'category', weapon: 'martial', quantity: 1 }] },
              { kind: 'category', weapon: 'simple', range: 'melee', quantity: 2 },
            ],
          },
        ],
      },
      startingGold: { dice: '5d4', times: 10 },
    });
    const weapon = {
      class: 'martial',
      range: 'ranged',
      damage: { dice: '1d8', type: 'piercing' },
      versatile: null,
      properties: ['ammunition', 'heavy', 'two-handed'],
      reach: { normal: 150, long: 600 },
      bonus: 1,
      base: 'longbow',
    };
    const armor = { category: 'medium', base: 14, dexBonus: true, maxDex: 2, strength: null, stealthDisadvantage: false, bonus: 0 };
    const requires = {
      level: 5,
      features: ['second-wind'],
      spells: ['fireball'],
      abilities: [{ ability: 'cha', min: 13 }],
      anyAbility: [
        { ability: 'int', min: 13 },
        { ability: 'wis', min: 13 },
      ],
      armor: 'medium',
      spellcaster: true,
      origin: { races: ['dwarf'], sizes: ['small'] },
      text: 'A pact',
    };
    const pack = packJson();
    const entries = entriesOf(pack);
    const changed = {
      ...pack,
      entries: {
        ...entries,
        classes: [{ ...firstOf(pack, 'classes'), progression }],
        subclasses: [{ ...firstOf(pack, 'subclasses'), spellcasting: { ...spellcasting, schools: { only: ['conjuration', 'necromancy'], anyAt: [4, 12] } } }],
        subraces: [{ ...firstOf(pack, 'subraces'), size: 'small' }],
        feats: [{ ...firstOf(pack, 'feats'), requires }],
        features: [{ ...firstOf(pack, 'features'), requires: { text: 'Pact of the Tome' } }],
        items: [{ ...firstOf(pack, 'items'), weapon: { ...weapon, bonus: 0, base: null } }],
        magicItems: [{ ...firstOf(pack, 'magicItems'), weapon, armor }],
      },
    };

    expect(parse(changed)).toEqual({ ok: true, pack: changed });
  });

  it.each<[string, Json[]]>([
    ['a choice id twice', [SKILLS_CHOICE, { ...SKILLS_CHOICE, of: { type: 'skill', from: 'any' } }]],
    ['a resource id twice', [INSPIRATION, { ...INSPIRATION, name: 'Other' }]],
    ['a state id twice', [RAGING, { ...RAGING, name: 'Other' }]],
    ['a state without a name', [{ kind: 'state', id: 'raging', name: '' }]],
    ['starts with a name', [{ kind: 'action', type: 'bonus', starts: 'Rage#raging' }]],
    ['a state reference that is no id', [{ kind: 'resistance', damage: 'fire', state: 'raging' }]],
    ['an action that starts the state it holds in', [{ kind: 'action', type: 'bonus', starts: '#raging', state: '#raging' }]],
    ['a note in a state that is no id', [{ kind: 'note', label: 'Die', perLevel: ['1d4'], state: 'raging' }]],
    ['a note going with a line without a name', [{ kind: 'note', label: 'Die', perLevel: ['1d4'], line: '' }]],
    ['a note going with a line by too long a name', [{ kind: 'note', label: 'Die', perLevel: ['1d4'], line: 'l'.repeat(PACK_LIMITS.nameMaxLength + 1) }]],
    ['a note going with a line that is no name', [{ kind: 'note', label: 'Die', perLevel: ['1d4'], line: 3 }]],
    ['an action off in the state it holds in', [{ kind: 'action', type: 'bonus', state: '#raging', unlessState: '#raging' }]],
    ['an action off in a state that is no id', [{ kind: 'action', type: 'bonus', unlessState: 'Raging' }]],
    ['an action off in the state it starts', [{ kind: 'action', type: 'bonus', starts: '#hood-up', unlessState: '#hood-up' }]],
    ['a state change of its own state', [{ kind: 'stateChange', of: '#riptide', lasts: '10 minutes' }]],
    ['a state change of a name', [{ kind: 'stateChange', of: 'Riptide', lasts: '10 minutes' }]],
    ['a state change without a duration', [{ kind: 'stateChange', of: 'tide#riptide' }]],
    ['a state change that lasts no time', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '' }]],
    ['a state change that drops no line', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '10 minutes', drops: [] }]],
    ['a state change that drops a line twice', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '1 hour', drops: ['Move', 'Move'] }]],
    ['a state change that drops a line without a name', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '1 hour', drops: [''] }]],
    ['a state change that drops 31 lines', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '1 hour', drops: many(31, (index) => `Line ${String(index)}`) }]],
    ['a state change in a state', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '1 hour', state: '#raging' }]],
    ['a state change with an unknown key', [{ kind: 'stateChange', of: 'tide#riptide', lasts: '1 hour', ends: 'never' }]],
    ['a state within itself', [{ ...RAGING, within: '#raging' }]],
    ['a state pick of skills', [{ ...RAGING, pick: { id: 'skill', of: { type: 'skill', from: 'any' } } }]],
    ['a state pick without an id', [{ ...RAGING, pick: { of: { type: 'feature', from: 'children' } } }]],
    ['a state pick whose change is false', [{ ...RAGING, pick: { id: 'form', of: { type: 'feature', from: 'children' }, change: false } }]],
    ['a state that lasts no time', [{ ...RAGING, lasts: '' }]],
    ['a state with an empty endsOn', [{ ...RAGING, endsOn: [] }]],
    ['a state that ends on the same thing twice', [{ ...RAGING, endsOn: ['unconscious', 'unconscious'] }]],
    ['a state that ends on something unknown', [{ ...RAGING, endsOn: ['asleep'] }]],
    ['a state that needs no proficiency', [{ ...RAGING, when: 'notProficient' }]],
    ['a state that needs consciousness', [{ ...RAGING, when: 'conscious' }]],
    ['armour made for a state without a when', [{ ...RAGING, unlessMadeFor: true }]],
    ['armour made for a state that needs armour', [{ ...RAGING, when: 'armor', unlessMadeFor: true }]],
    ['armour made for a state that needs a shield', [{ ...RAGING, when: 'shield', unlessMadeFor: true }]],
    ['armour made for a state that needs one weapon', [{ ...RAGING, when: 'oneWeapon', unlessMadeFor: true }]],
    ['armour made for a state set to false', [{ ...RAGING, when: 'noArmor', unlessMadeFor: false }]],
    ['an action that needs no proficiency', [{ kind: 'action', type: 'bonus', when: 'notProficient' }]],
    ['an action with an unknown when', [{ kind: 'action', type: 'bonus', when: 'noHelmet' }]],
    ['a state pick that changes from level 0', [{ ...RAGING, pick: { id: 'form', of: { type: 'feature', from: 'children' }, change: 0 } }]],
    ['a natural weapon with dice the item form refuses', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d7', type: 'piercing' } }]],
    ['a natural weapon without a damage type', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: '' } }]],
    ['a natural weapon with a list of one ability', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' }, ability: ['str'] }]],
    ['a natural weapon with a reach under 5 feet', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' }, reach: 0 }]],
    ['a natural weapon magical from level 0', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' }, magical: 0 }]],
    ['a natural weapon with an unknown key', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' }, range: 30 }]],
    ['a natural weapon unarmed as false', [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' }, unarmed: false }]],
    ['an advantage on an unknown roll', [{ kind: 'advantage', on: 'damage' }]],
    ['an advantage on a save with a weapon', [{ kind: 'advantage', on: 'save', weapon: 'melee' }]],
    ['an advantage on a skill without the skill', [{ kind: 'advantage', on: 'skill' }]],
    ['an advantage on a save with a skill', [{ kind: 'advantage', on: 'save', skill: 'stealth' }]],
    ['an advantage on attacks with an ability', [{ kind: 'advantage', on: 'attack', ability: 'str' }]],
    ['an advantage on a skill with an ability too', [{ kind: 'advantage', on: 'skill', skill: 'stealth', ability: 'dex' }]],
    ['an advantage against nothing', [{ kind: 'advantage', on: 'save', against: '' }]],
    ['an advantage against a condition too long', [{ kind: 'advantage', on: 'save', against: 'a'.repeat(PACK_LIMITS.shortTextMaxLength + 1) }]],
    ['an advantage that needs no proficiency', [{ kind: 'advantage', on: 'save', when: 'notProficient' }]],
    ['an advantage that needs consciousness', [{ kind: 'advantage', on: 'save', when: 'conscious' }]],
    ['an advantage with an unknown key', [{ kind: 'advantage', on: 'save', value: 1 }]],
    ['an unknown kind', [{ kind: 'aura', range: 10 }]],
    ['an unknown key', [{ kind: 'sense', sense: 'darkvision', range: 60, colour: 'red' }]],
    ['a skill that is no skill', [{ kind: 'proficiency', type: 'skill', skill: 'cooking' }]],
    ['a language that is not a slug', [{ kind: 'proficiency', type: 'language', language: 'Elvish' }]],
    ['a bonus of 0', [{ kind: 'abilityBonus', ability: 'dex', bonus: 0 }]],
    ['a speed with neither a value nor a bonus', [{ kind: 'speed', mode: 'walk' }]],
    ['a walking speed equal to the walking speed', [{ kind: 'speed', mode: 'walk', set: 'walk' }]],
    ['a speed that sets a value with a when', [{ kind: 'speed', mode: 'fly', set: 50, bonus: fixed(10), when: 'noHeavyArmor' }]],
    ['a speed that sets the walking speed with a when', [{ kind: 'speed', mode: 'climb', set: 'walk', when: 'noArmor' }]],
    ['a table of 21 levels', [{ kind: 'note', label: 'Die', perLevel: Array(21).fill('1d4') }]],
    ['an empty table', [{ kind: 'note', label: 'Die', perLevel: [] }]],
    ['a negative fixed value', [{ ...INSPIRATION, max: fixed(-1) }]],
    ['an immunity to nothing', [{ kind: 'immunity', to: '' }]],
    ['a swap of its own choice', [{ kind: 'swap', of: '#option', at: 'eachLevel' }]],
    ['a swap of a spell list', [{ kind: 'swap', of: 'spells', at: 'eachLevel' }]],
    ['a swap at an unknown time', [{ kind: 'swap', of: 'cantrips', at: 'longRest' }]],
    ['a swap of cantrips at any time', [{ kind: 'swap', of: 'cantrips', at: 'anyTime' }]],
    ['a swap group that is no slug', [{ kind: 'swap', of: 'cantrips', at: 'asiLevels', group: 'One of these' }]],
    ['a choice swapped at an unknown time', [{ ...SKILLS_CHOICE, swap: 'always' }]],
    ['options of a feature that is no slug', [{ ...SKILLS_CHOICE, of: { type: 'feature', from: { childrenOf: 'Pact Boon' } } }]],
    ['a sense bonus of 0', [{ kind: 'sense', sense: 'darkvision', range: 60, bonus: 0 }]],
    ['a shared key that is no slug', [{ ...INSPIRATION, sharedAs: 'Channel Divinity' }]],
    ['a level divided by 4', [{ ...INSPIRATION, max: { kind: 'level', divide: 4 } }]],
    ['uses that name no resource id', [{ kind: 'action', type: 'action', uses: 'second-wind' }]],
    ['uses with a name', [{ kind: 'action', type: 'action', uses: 'Second Wind#use' }]],
    ['one cost', [{ kind: 'action', type: 'action', costs: [{ resource: '#inspiration' }] }]],
    ['costs and uses', [{ kind: 'action', type: 'action', uses: '#inspiration', costs: [{ resource: '#a' }, { resource: '#b' }] }]],
    ['costs and an amount', [{ kind: 'action', type: 'action', amount: 2, costs: [{ resource: '#a' }, { resource: '#b' }] }]],
    ['a resource twice in costs', [{ kind: 'action', type: 'action', costs: [{ resource: '#a' }, { resource: '#a', amount: 2 }] }]],
    ['a slot regain without a count or levels', [{ kind: 'action', type: 'action', regain: { kind: 'slots', maxLevel: fixed(5) } }]],
    ['all slots with a count', [{ kind: 'action', type: 'action', regain: { kind: 'slots', all: true, count: 1 } }]],
    ['all slots with a highest level', [{ kind: 'action', type: 'action', regain: { kind: 'slots', all: true, maxLevel: fixed(5) } }]],
    ['all slots with a price', [{ kind: 'action', type: 'action', regain: { kind: 'slots', all: true, price: { resource: '#p', perLevel: [2] } } }]],
    ['all slots as optional', [{ kind: 'action', type: 'action', regain: { kind: 'slots', all: true, optional: true } }]],
    ['all slots set to false', [{ kind: 'action', type: 'action', regain: { kind: 'slots', all: false, count: 1 } }]],
    ['a regain of 0 slots', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 0 } }]],
    ['a regain of 10 slots', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 10 } }]],
    ['a price for pact slots', [{ kind: 'action', type: 'action', regain: { kind: 'slots', of: 'pact', count: 1, price: { resource: '#p', perLevel: [2] } } }]],
    ['a price of 10 levels', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: '#p', perLevel: Array(10).fill(2) } } }]],
    ['an empty price', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: '#p', perLevel: [] } } }]],
    ['a price that costs nothing', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: '#p', perLevel: [0] } } }]],
    ['a price in a resource name', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, price: { resource: 'Sorcery Points', perLevel: [2] } } }]],
    ['a rolled level of a d1', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, maxLevel: { kind: 'rolled', die: 1 } } }]],
    ['a rolled level of a d10', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, maxLevel: { kind: 'rolled', die: 10 } } }]],
    ['an unknown slot kind', [{ kind: 'action', type: 'action', regain: { kind: 'slots', of: 'ritual', all: true } }]],
    ['a regain after a long rest', [{ kind: 'action', type: 'action', regain: { kind: 'slots', count: 1, afterLongRest: true } }]],
    ['a resource regain without a resource', [{ kind: 'action', type: 'action', regain: { kind: 'resource' } }]],
    ['a resource regain of 0', [{ kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#dice', amount: 0 } }]],
    ['a resource regain of some', [{ kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#dice', amount: 'some' } }]],
    ['a resource regain with a count', [{ kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#dice', count: 1 } }]],
    [
      'a regain on initiative after a short rest',
      [{ kind: 'action', type: 'free', regain: { kind: 'resource', resource: '#dice', onInitiative: 'noneLeft', afterShortRest: true } }],
    ],
    ['a regain on initiative with some left', [{ kind: 'action', type: 'free', regain: { kind: 'resource', resource: '#dice', onInitiative: 'someLeft' } }]],
    ['a regain on initiative set to true', [{ kind: 'action', type: 'free', regain: { kind: 'resource', resource: '#dice', onInitiative: true } }]],
    ['a regain on initiative as an action', [{ kind: 'action', type: 'action', regain: { kind: 'resource', resource: '#dice', onInitiative: 'noneLeft' } }]],
    ['a regain on initiative that uses a resource', [{ kind: 'action', type: 'free', uses: '#ki', regain: { kind: 'resource', resource: '#dice', onInitiative: 'noneLeft' } }]],
    ['a regain on initiative with an amount', [{ kind: 'action', type: 'free', amount: 2, regain: { kind: 'resource', resource: '#dice', onInitiative: 'noneLeft' } }]],
    [
      'a regain on initiative with costs',
      [{ kind: 'action', type: 'free', costs: [{ resource: '#a' }, { resource: '#b' }], regain: { kind: 'resource', resource: '#dice', onInitiative: 'noneLeft' } }],
    ],
    ['a slot regain on initiative',[{ kind: 'action', type: 'free', regain: { kind: 'slots', count: 1, onInitiative: 'noneLeft' } }]],
    ['a slot conversion on initiative', [{ kind: 'action', type: 'free', regain: { kind: 'fromSlot', resource: '#p', onInitiative: 'noneLeft' } }]],
    ['a resource regain of what the line uses', [{ kind: 'action', type: 'action', uses: '#dice', regain: { kind: 'resource', resource: '#dice' } }]],
    [
      'a resource regain of one of the line costs',
      [{ kind: 'action', type: 'action', costs: [{ resource: '#a' }, { resource: '#dice' }], regain: { kind: 'resource', resource: '#dice' } }],
    ],
    ['a slot conversion without a resource', [{ kind: 'action', type: 'action', regain: { kind: 'fromSlot' } }]],
    ['a slot conversion with an empty table', [{ kind: 'action', type: 'action', regain: { kind: 'fromSlot', resource: '#p', perLevel: [] } }]],
    ['a regain that also starts a state', [{ kind: 'action', type: 'action', starts: '#raging', regain: { kind: 'slots', count: 1 } }]],
    ['a line that brings up a name', [{ kind: 'action', type: 'action', bringsUp: 'Kindred Beast' }]],
    ['a line that brings up and starts a state', [{ kind: 'action', type: 'action', bringsUp: '#companion', starts: '#raging' }]],
    ['a line that brings up and gives back', [{ kind: 'action', type: 'action', bringsUp: '#companion', regain: { kind: 'resource', resource: '#dice' } }]],
    [
      'a line that brings up with creatures of its own',
      [{ kind: 'action', type: 'action', bringsUp: '#companion', creatures: { slugs: ['wolf'] } }],
    ],
    ['a line slot below the lowest', [{ kind: 'action', type: 'action', slot: LINE_SLOT.min - 1 }]],
    ['a line slot above the highest', [{ kind: 'action', type: 'action', slot: LINE_SLOT.max + 1 }]],
    ['a line slot that is no whole number', [{ kind: 'action', type: 'action', slot: 1.5 }]],
    ['a line slot that gives back', [{ kind: 'action', type: 'action', slot: 1, regain: { kind: 'slots', count: 1 } }]],
    ['a line slot that starts a state', [{ kind: 'action', type: 'action', slot: 1, starts: '#raging' }]],
    ['a heal per slot level without a slot', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d8', perSlotLevel: true } }]],
    ['a heal that gives back', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d8' }, regain: { kind: 'slots', count: 1 } }]],
    ['a heal that starts a state', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d8' }, starts: '#raging' }]],
    ['a heal that brings up a companion', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d8' }, bringsUp: '#companion' }]],
    ['a heal with a flat number for dice', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '5' } }]],
    ['a heal with dice and a modifier', [{ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d10+2' } }]],
    ['a heal with neither a cost nor a slot', [{ kind: 'action', type: 'action', heal: { dice: '1d8' } }]],
    ['an unknown regain', [{ kind: 'action', type: 'action', regain: { kind: 'hitDice', count: 1 } }]],
    ['a from level of 21', [{ kind: 'feature', feature: 'second-wind', from: 21 }]],
    ['an option twice', [{ ...SKILLS_CHOICE, of: { type: 'skill', from: ['arcana', 'arcana'] } }]],
    ['an empty option list', [{ ...SKILLS_CHOICE, of: { type: 'skill', from: [] } }]],
    ['a size choice of a huge size', [{ ...SKILLS_CHOICE, of: { type: 'size', from: ['medium', 'huge'] } }]],
    ['an empty spell list', [{ kind: 'spells', ability: 'wis', spells: [] }]],
    ['a spell list without spells or lists', [{ kind: 'spellList' }]],
    ['a spell list with an empty list of spells', [{ kind: 'spellList', spells: [] }]],
    ['a spell twice in a spell list', [{ kind: 'spellList', spells: ['aid', 'aid'] }]],
    ['a class list that is no slug', [{ kind: 'spellList', lists: ['Cleric'] }]],
    [
      'a spell choice whose lowest level is above its highest',
      [{ kind: 'choose', id: 'odd', count: fixed(1), of: { type: 'spell', from: { minLevel: 3, maxLevel: 2 }, prepared: 'known', ability: 'int' } }],
    ],
    [
      'free casts without a recovery',
      [{ kind: 'choose', id: 'odd', count: fixed(1), of: { type: 'spell', from: ['fireball'], prepared: 'known', ability: 'int', freeCasts: { max: fixed(1) } } }],
    ],
    ['free casts at level 0', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', freeCasts: { max: fixed(1), recovery: longRest, castLevel: 0 } }] }]],
    ['free casts at level 10', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', freeCasts: { max: fixed(1), recovery: longRest, castLevel: 10 } }] }]],
    ['a grant cast at level 0', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', castLevel: 0 }] }]],
    ['a grant cast at level 10', [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', castLevel: 10 }] }]],
    [
      'a grant and its free casts both at a fixed level',
      [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', castLevel: 2, freeCasts: { max: fixed(1), recovery: longRest, castLevel: 3 } }] }],
    ],
    [
      'a grant cast at will at a level next to its free casts',
      [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known', castLevel: 2, freeCasts: { max: fixed(1), recovery: longRest } }] }],
    ],
    [
      'a spell granted twice in one effect',
      [{ kind: 'spells', ability: 'cha', spells: [{ spell: 'aid', prepared: 'known' }, { spell: 'aid', prepared: 'always', from: 3 }] }],
    ],
    ['ignored resistance on weapons', [{ kind: 'ignoresResistance', damage: 'fire', on: 'weapons' }]],
    ['ignored resistance without a damage type', [{ kind: 'ignoresResistance', damage: '', on: 'spells' }]],
    ['ignored resistance for no rolls', [{ kind: 'ignoresResistance', damage: 'fire' }]],
    ['ignored resistance in a state', [{ kind: 'ignoresResistance', damage: 'fire', on: 'spells', state: '#raging' }]],
    ['an ability twice in an armour class formula', [{ ...UNARMORED, add: ['dex', 'dex'] }]],
    ['spell damage for no spell or school', [{ kind: 'bonus', to: 'spellDamage', value: fixed(1) }]],
    ['spell damage for a spell and a school', [{ kind: 'bonus', to: 'spellDamage', value: fixed(1), spell: 'fire-bolt', school: 'evocation' }]],
    ['spell damage for a spell that is no slug', [{ kind: 'bonus', to: 'spellDamage', value: fixed(1), spell: 'Fire Bolt' }]],
    ['spell damage for an unknown school', [{ kind: 'bonus', to: 'spellDamage', value: fixed(1), school: 'chronurgy' }]],
    ['a spell on another bonus', [{ kind: 'bonus', to: 'damage', value: fixed(1), spell: 'fire-bolt' }]],
    ['a school on cantrip damage', [{ kind: 'bonus', to: 'cantripDamage', value: fixed(1), school: 'evocation' }]],
    ['cantrip damage for a weapon', [{ kind: 'bonus', to: 'cantripDamage', value: fixed(1), weapon: 'melee' }]],
    ['the spell level on spell damage', [{ kind: 'bonus', to: 'spellDamage', value: fixed(1), school: 'evocation', plusSpellLevel: true }]],
    ['the spell level on a bonus to hit', [{ kind: 'bonus', to: 'attack', value: fixed(1), plusSpellLevel: true }]],
    ['the spell level as false', [{ kind: 'bonus', to: 'spellHealing', value: fixed(2), plusSpellLevel: false }]],
    ['spell healing for a spell', [{ kind: 'bonus', to: 'spellHealing', value: fixed(2), spell: 'cure-wounds' }]],
    ['spell healing for a weapon', [{ kind: 'bonus', to: 'spellHealing', value: fixed(2), weapon: 'melee' }]],
    ['spell healing in a state', [{ kind: 'bonus', to: 'spellHealing', value: fixed(2), plusSpellLevel: true, state: '#raging' }]],
    ['highest healing dice in a state', [{ kind: 'maxHealingDice', state: '#raging' }]],
    ['highest healing dice of one spell', [{ kind: 'maxHealingDice', spell: 'cure-wounds' }]],
    ['quiet shields', [{ kind: 'quietArmor', category: 'shield' }]],
    ['quiet armour of no category', [{ kind: 'quietArmor' }]],
    ['a critical range of 20', [{ kind: 'criticalRange', min: 20 }]],
    ['a critical range of 1', [{ kind: 'criticalRange', min: 1 }]],
    ['a critical range without its number', [{ kind: 'criticalRange' }]],
    ['critical dice without a count', [{ kind: 'criticalDice' }]],
    ['critical dice as a dice text', [{ kind: 'criticalDice', count: '1d12' }]],
    ['critical dice in a state', [{ kind: 'criticalDice', count: fixed(1), state: '#raging' }]],
    ['a hit die minimum with a number', [{ kind: 'hitDieMinimum', value: 2 }]],
    ['a hit die minimum in a state', [{ kind: 'hitDieMinimum', state: '#raging' }]],
  ])('rejects effects with %s', (_label, effects) => {
    expect(parse(withEffects('features', effects))).toEqual(INVALID);
  });

  it('rejects a shared resource on a magic item, whose copies keep their own uses', () => {
    expect(parse(withEffects('magicItems', [INSPIRATION])).ok).toBe(true);
    expect(parse(withEffects('magicItems', [{ ...INSPIRATION, sharedAs: 'channel-divinity' }]))).toEqual(INVALID);
    expect(parse(withEffects('features', [{ ...INSPIRATION, sharedAs: 'channel-divinity' }])).ok).toBe(true);
  });

  it.each<keyof PackEntries>(['spells', 'tools', 'languages', 'references'])('rejects effects on %s', (key) => {
    expect(parse(withEffects(key, [SKILLS_CHOICE]))).toEqual(INVALID);
    expect(parse(withEffects(key, [])).ok).toBe(true);
  });

  it('rejects a choice id that a class progression already uses', () => {
    const progression = progressionWith({ proficiencies: [SKILLS_CHOICE] });
    expect(parse(withEntry('classes', { progression })).ok).toBe(true);
    expect(parse(withEntry('classes', { progression, effects: [SKILLS_CHOICE] }))).toEqual(INVALID);
  });

  it.each<[string, Json]>([
    ['a cantrip table of 19 levels', { spellcasting: { ...spellcastingFields(), cantripsKnown: Array(19).fill(2) } }],
    ['a book and a known table', { spellcasting: { ...spellcastingFields(), spellsKnown: LEVELS_20, book: { start: 6, perLevel: 2 } } }],
    ['a book of 100 spells', { spellcasting: { ...spellcastingFields(), book: { start: 100, perLevel: 2 } } }],
    ['a book without its count per level', { spellcasting: { ...spellcastingFields(), book: { start: 6 } } }],
    ['schools without a school', { spellcasting: { ...spellcastingFields(), schools: { only: [], anyAt: [] } } }],
    ['schools with an unknown school', { spellcasting: { ...spellcastingFields(), schools: { only: ['chronurgy'], anyAt: [] } } }],
    ['a school twice', { spellcasting: { ...spellcastingFields(), schools: { only: ['illusion', 'illusion'], anyAt: [] } } }],
    ['any-school levels out of order', { spellcasting: { ...spellcastingFields(), schools: { only: ['illusion'], anyAt: [8, 3] } } }],
    ['an any-school level of 21', { spellcasting: { ...spellcastingFields(), schools: { only: ['illusion'], anyAt: [21] } } }],
    ['improvement levels out of order', { asiLevels: [8, 4] }],
    ['an improvement level twice', { asiLevels: [4, 4] }],
    ['subclass level 0', { subclassLevel: 0 }],
    ['a save twice', { saves: ['str', 'str'] }],
    ['a choice without options', { startingEquipment: { fixed: [], choices: [{ id: 'a', options: [] }] } }],
    [
      'a choice id twice',
      {
        startingEquipment: {
          fixed: [],
          choices: [
            { id: 'a', options: [{ kind: 'text', name: 'Rope' }] },
            { id: 'a', options: [{ kind: 'text', name: 'Lamp' }] },
          ],
        },
      },
    ],
    ['a bundle of one item', { startingEquipment: { fixed: [{ kind: 'bundle', items: [{ kind: 'text', name: 'Rope' }] }], choices: [] } }],
    ['a bundle in a bundle', { startingEquipment: { fixed: [{ kind: 'bundle', items: [{ kind: 'text', name: 'Rope' }, { kind: 'bundle', items: [] }] }], choices: [] } }],
    ['starting gold of 4d7', { startingGold: { dice: '4d7', times: 10 } }],
    ['an empty multiclass prerequisite', { multiclass: { prerequisites: [[]], proficiencies: [] } }],
  ])('rejects a progression with %s', (_label, change) => {
    expect(parse(withEntry('classes', { progression: progressionWith(change) }))).toEqual(INVALID);
  });

  it.each<[keyof PackEntries, string, Json]>([
    ['feats', 'an empty requirement', { requires: {} }],
    ['features', 'a requirement level of 21', { requires: { level: 21 } }],
    ['feats', 'one ability to pick from', { requires: { anyAbility: [{ ability: 'int', min: 13 }] } }],
    ['feats', 'proficiency with robes', { requires: { armor: 'robes' } }],
    ['feats', 'not needing to cast a spell', { requires: { spellcaster: false } }],
    ['feats', 'an origin naming nothing', { requires: { origin: {} } }],
    ['feats', 'a huge race', { requires: { origin: { sizes: ['huge'] } } }],
    ['feats', 'a race that is no slug', { requires: { origin: { races: ['Dwarf'] } } }],
    ['races', 'a huge size', { size: 'huge' }],
    ['races', 'replaces', { replaces: ['Elf'] }],
    ['features', 'an empty replaces', { replaces: [] }],
    ['features', 'a replaced name twice', { replaces: ['Divine Strike', 'Divine Strike'] }],
    ['subraces', 'replaces naming nothing', { replaces: {} }],
    ['subraces', 'replaces of an unknown effect kind', { replaces: { effects: ['abilityBonuses'] } }],
    ['subraces', 'replaces as a list', { replaces: ['Ability Score Increase'] }],
    ['items', 'a weapon of 1d7 damage', { weapon: { ...weaponFields(), damage: { dice: '1d7', type: 'slashing' } } }],
    ['items', 'a weapon with a property twice', { weapon: { ...weaponFields(), properties: ['light', 'light'] } }],
    ['items', 'a +6 weapon', { weapon: { ...weaponFields(), bonus: 6 } }],
    ['magicItems', 'a weapon base that is not a slug', { weapon: { ...weaponFields(), base: 'Dagger' } }],
    ['magicItems', 'armour of an unknown category', { armor: { category: 'robe', base: 11, dexBonus: true, maxDex: null, strength: null, stealthDisadvantage: false, bonus: 0 } }],
  ])('rejects in %s %s', (key, _label, change) => {
    expect(parse(withEntry(key, change))).toEqual(INVALID);
  });
});

function spellcastingFields(): Json {
  return {
    ability: 'wis',
    factor: 'full',
    startsAt: 1,
    list: 'cleric',
    cantripsKnown: LEVELS_20,
    spellsKnown: null,
    prepares: 'abilityPlusLevel',
    ritual: true,
    focus: 'a holy symbol',
  };
}

function weaponFields(): Json {
  return { class: 'simple', range: 'melee', damage: { dice: '1d4', type: 'piercing' }, versatile: null, properties: ['light'], reach: null, bonus: 0 };
}

describe('parsePack in format 2', () => {
  it('upgrades a format 2 pack to the current format, which only adds the spellList effect', () => {
    expect(parse({ ...packJson(), formatVersion: 2 })).toEqual({ ok: true, pack: testPack() });
    expect(packFileSchema.parse({ ...packJson(), formatVersion: 2 })).toEqual(testPack());
  });

  it('refuses a format 2 pack that fails the schema', () => {
    expect(parse({ ...withEffects('features', [{ kind: 'aura', range: 10 }]), formatVersion: 2 })).toEqual(INVALID);
  });
});

describe('parsePack in format 1', () => {
  it('upgrades a format 1 pack to the current format', () => {
    expect(parsePack(JSON.stringify(testPackV1()))).toEqual({ ok: true, pack: upgradePackV2(upgradePackV1(testPackV1())) });
  });

  it('refuses format 2 fields in a format 1 pack', () => {
    const pack = JSON.parse(JSON.stringify(testPackV1())) as Json;
    const spell = { ...firstOf(pack, 'spells'), effects: [] };
    expect(parse({ ...pack, entries: { ...entriesOf(pack), spells: [spell] } })).toEqual(INVALID);
  });

  it('reads either format through the pack file schema', () => {
    expect(packFileSchema.parse(testPackV1())).toEqual(upgradePackV2(upgradePackV1(testPackV1())));
    expect(packFileSchema.parse(testPack())).toEqual(testPack());
  });
});

describe('isStorableHomebrewEntry', () => {
  it('accepts a homebrew entry in any homebrew pack', () => {
    expect(isStorableHomebrewEntry(homebrewItem('lantern', 1))).toBe(true);
    expect(isStorableHomebrewEntry(homebrewItem('lantern', 1, {}, 'homebrew-mine'))).toBe(true);
  });

  it('refuses an entry whose id belongs to another homebrew pack', () => {
    const entry = homebrewItem('lantern', 1, {}, 'homebrew-mine');
    expect(isStorableHomebrewEntry({ ...entry, packId: 'homebrew' })).toBe(false);
  });

  it('refuses an id that is not the entry id or not a homebrew id', () => {
    const entry = homebrewItem('lantern', 1);
    expect(isStorableHomebrewEntry({ ...entry, id: 'homebrew:magic-item:other' })).toBe(false);
    const elsewhere = homebrewItem('lantern', 1, { id: 'pack:magic-item:lantern' });
    expect(isStorableHomebrewEntry({ ...elsewhere, id: 'pack:magic-item:lantern' })).toBe(false);
    const wrongType = homebrewItem('lantern', 1, { id: 'homebrew:item:lantern' });
    expect(isStorableHomebrewEntry({ ...wrongType, id: 'homebrew:item:lantern' })).toBe(false);
  });

  it('refuses homebrew tied to an optional rule', () => {
    expect(isStorableHomebrewEntry(homebrewItem('lantern', 1, { rule: 'srd-5.1:rule:feats' }))).toBe(false);
  });

  it('refuses 2024 homebrew and another pack id', () => {
    expect(isStorableHomebrewEntry(homebrewItem('lantern', 1, { edition: '2024' }))).toBe(false);
    expect(isStorableHomebrewEntry({ ...homebrewItem('lantern', 1), packId: 'srd-5.1' })).toBe(false);
    const imported = homebrewItem('lantern', 1, {}, 'test-book');
    expect(isStorableHomebrewEntry(imported)).toBe(false);
  });
});

describe('isStorableHomebrewPack', () => {
  it('accepts the first pack and a new one', () => {
    expect(isStorableHomebrewPack(testHomebrewPack())).toBe(true);
    const longest = testHomebrewPack('homebrew-0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b', 'n'.repeat(100));
    expect(isStorableHomebrewPack(longest)).toBe(true);
  });

  it.each<[string, Partial<HomebrewPack>]>([
    ['an id outside homebrew', { id: 'test-book' }],
    ['an id that is no pack id', { id: 'homebrew-Mine' }],
    ['an empty name', { name: '' }],
    ['a name with spaces around it', { name: ' Brew ' }],
    ['a name of 101 characters', { name: 'n'.repeat(101) }],
    ['a name with a control character', { name: 'Brew\tTwo' }],
    ['a negative time', { createdAt: -1 }],
  ])('refuses %s', (_label, change) => {
    expect(isStorableHomebrewPack({ ...testHomebrewPack(), ...change })).toBe(false);
  });
});

describe('spell lines in format 3', () => {
  const FIREBALL_ROLLS = [{ type: 'fire', atSlotLevel: { 3: '8d6', 4: '9d6' } }];
  const spellOf = (change: Json) => {
    const result = parse(withEntry('spells', change));
    return result.ok ? result.pack.entries.spells[0] : undefined;
  };
  const cantrip = (change: Json) => withEntry('spells', { level: 0, ...change });

  it('round-trips the damage of a spell and of a cantrip', () => {
    const fireball = { save: { ability: 'dex', success: 'half' }, damage: { rolls: FIREBALL_ROLLS } };
    expect(spellOf(fireball)).toMatchObject(fireball);
    const bolt = { attack: 'ranged', damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] } };
    const result = parse(cantrip(bolt));
    expect(result.ok && result.pack.entries.spells[0]).toMatchObject(bolt);
  });

  it.each<[string, Json]>([
    ['a save with no damage', { save: { ability: 'wis', success: 'none' }, conditions: ['paralyzed'] }],
    ['a save of no one outcome', { save: { ability: 'cha' } }],
    ['an attack and a save', { attack: 'melee', save: { ability: 'con' }, conditions: ['blinded', 'stunned'] }],
    [
      'a weapon attack with a save roll',
      { attack: 'weapon', save: { ability: 'wis' }, damage: { rolls: [{ type: 'psychic', atSlotLevel: { 3: '1d6' }, save: true }] } },
    ],
    ['rays', { attack: 'ranged', damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '2d6' } }] }, count: { noun: 'ray', atSlotLevel: { 3: 3, 4: 4 } } }],
    ['darts', { damage: { rolls: [{ type: 'force', atSlotLevel: { 3: '1d4 + 1' } }] }, count: { noun: 'dart', atSlotLevel: { 3: 5 } } }],
    ['hit points with the modifier', { heal: { kind: 'hitPoints', atSlotLevel: { 3: '3d8', 4: '4d8' }, plusModifier: true } }],
    ['a raised maximum', { heal: { kind: 'maximum', atSlotLevel: { 3: '10' } } }],
    ['a flat number of three digits', { heal: { kind: 'hitPoints', atSlotLevel: { 3: '70', 4: '100' } } }],
    ['temporary hit points and a helpful condition', { heal: { kind: 'temporary', atSlotLevel: { 3: '1d4 + 14' } }, conditions: ['invisible'] }],
    [
      "a roll in place of the weapon's damage beside a save roll",
      {
        attack: 'weapon',
        save: { ability: 'dex', success: 'half' },
        damage: { rolls: [{ type: 'lightning', atSlotLevel: { 3: '4d8', 4: '5d8' }, instead: true }, { type: 'lightning', atSlotLevel: { 3: '2d8', 4: '3d8' }, save: true }] },
      },
    ],
    ['a roll on a second creature', { attack: 'melee', damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '1d8' } }, { type: 'fire', atSlotLevel: { 3: '0' }, plusModifier: true, another: true }] } }],
  ])('round-trips %s', (_label, line) => {
    expect(spellOf(line)).toMatchObject(line);
  });

  it('round-trips beams by character level on a cantrip', () => {
    const blast = { attack: 'ranged', count: { noun: 'beam', atCharacterLevel: { 1: 1, 5: 2, 11: 3, 17: 4 } } };
    const result = parse(cantrip(blast));
    expect(result.ok && result.pack.entries.spells[0]).toMatchObject(blast);
  });

  it('round-trips a cantrip whose only roll starts above 1st level', () => {
    // 1d6 thunder on the target from 5th level, nothing on a hit before.
    const blade = { attack: 'weapon', damage: { rolls: [{ type: 'thunder', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } }] } };
    const result = parse(cantrip(blade));
    expect(result.ok && result.pack.entries.spells[0]).toMatchObject(blade);
    const rays = { damage: { rolls: [{ type: 'fire', atCharacterLevel: { 5: '1d8' } }, { type: 'cold', atCharacterLevel: { 11: '2d8' } }] } };
    expect(parse(cantrip(rays)).ok).toBe(true);
  });

  it('round-trips a cantrip roll that starts above 1st level beside one that starts at 1st, and the modifier alone', () => {
    // 1d6 cold on the target from 5th level, and the modifier alone from 1st.
    const blade = {
      attack: 'weapon',
      damage: {
        rolls: [
          { type: 'cold', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } },
          { type: 'cold', atCharacterLevel: { 1: '0', 5: '1d6', 11: '2d6', 17: '3d6' }, plusModifier: true },
        ],
      },
    };
    const result = parse(cantrip(blade));
    expect(result.ok && result.pack.entries.spells[0]).toMatchObject(blade);
    expect(spellOf({ heal: { kind: 'hitPoints', atSlotLevel: { 3: '0', 4: '1d8' }, plusModifier: true } })).toBeDefined();
  });

  it('accepts no attack nor save, a flat number, an added number, the modifier and two damage types', () => {
    const damage = {
      rolls: [
        { type: 'force', atSlotLevel: { 3: '3d4 + 3', 4: '20' }, plusModifier: true },
        { type: 'cold', atSlotLevel: { 3: '10d6 + 40' } },
      ],
    };
    expect(parse(withEntry('spells', { damage })).ok).toBe(true);
    expect(parse(withEntry('spells', {})).ok).toBe(true);
  });

  it('lifts the attack or the save out of the damage of an older pack', () => {
    const saved = spellOf({ damage: { save: 'dex', rolls: FIREBALL_ROLLS } });
    expect(saved?.save).toEqual({ ability: 'dex' });
    expect(saved?.damage).toEqual({ rolls: FIREBALL_ROLLS });
    const attacked = spellOf({ damage: { attack: 'melee', rolls: FIREBALL_ROLLS }, conditions: ['prone'] });
    expect(attacked).toMatchObject({ attack: 'melee', damage: { rolls: FIREBALL_ROLLS }, conditions: ['prone'] });
    expect(attacked?.save).toBeUndefined();
    const plain = spellOf({ damage: { rolls: FIREBALL_ROLLS } });
    expect(plain?.attack).toBeUndefined();
    expect(plain?.save).toBeUndefined();
  });

  it('reads a lifted spell back the same', () => {
    const result = parse(withEntry('spells', { damage: { attack: 'ranged', rolls: FIREBALL_ROLLS } }));
    expect(result.ok && parsePack(JSON.stringify(result.pack))).toEqual(result);
  });

  it.each<[string, Json]>([
    ['an attack and a save', { save: 'dex', attack: 'ranged', rolls: FIREBALL_ROLLS }],
    ['an unknown attack', { attack: 'touch', rolls: FIREBALL_ROLLS }],
    ['a weapon attack, which only the spell takes', { attack: 'weapon', rolls: FIREBALL_ROLLS }],
    ['a save of no ability', { save: 'luck', rolls: FIREBALL_ROLLS }],
    ['a save as the spell writes it', { save: { ability: 'dex' }, rolls: FIREBALL_ROLLS }],
    ['no rolls', { rolls: [] }],
    ['four rolls', { rolls: Array(4).fill(FIREBALL_ROLLS[0]) }],
    ['a roll without a type', { rolls: [{ type: '', atSlotLevel: { 3: '8d6' } }] }],
    ['a roll without a table', { rolls: [{ type: 'fire' }] }],
    ['a roll by character and by slot level', { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6' }, atCharacterLevel: { 1: '1d6' } }] }],
    ['an empty table', { rolls: [{ type: 'fire', atSlotLevel: {} }] }],
    ['dice of 1d7', { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d7' } }] }],
    ['a hundred dice', { rolls: [{ type: 'fire', atSlotLevel: { 3: '100d6' } }] }],
    ['a flat number of four digits', { rolls: [{ type: 'fire', atSlotLevel: { 3: '1000' } }] }],
    ['dice with "OR"', { rolls: [{ type: 'fire', atSlotLevel: { 3: '4d6 OR 5d6' } }] }],
    ['a slot level of 10', { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6', 10: '15d6' } }] }],
    ['a slot level below the spell', { rolls: [{ type: 'fire', atSlotLevel: { 2: '7d6', 3: '8d6' } }] }],
    ['no damage at the spell level', { rolls: [{ type: 'fire', atSlotLevel: { 4: '9d6' } }] }],
    ['damage by character level on a spell', { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d6' } }] }],
    ['the modifier as false', { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6' }, plusModifier: false }] }],
    ['a save roll as false', { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6' }, save: false }] }],
    ['0 without the modifier', { rolls: [{ type: 'fire', atSlotLevel: { 3: '0', 4: '1d6' } }] }],
    ['0 with a number added', { rolls: [{ type: 'fire', atSlotLevel: { 3: '0 + 3' }, plusModifier: true }] }],
    ['dice of 0d6', { rolls: [{ type: 'fire', atSlotLevel: { 3: '0d6' }, plusModifier: true }] }],
  ])('rejects a spell whose damage has %s', (_label, damage) => {
    expect(parse(withEntry('spells', { damage }))).toEqual(INVALID);
  });

  it.each<[string, Json]>([
    ['an unknown attack', { attack: 'touch' }],
    ['a save of no ability', { save: { ability: 'luck' } }],
    ['a save as an ability alone', { save: 'dex' }],
    ['a save of an unknown outcome', { save: { ability: 'dex', success: 'other' } }],
    ['half on a save without damage', { save: { ability: 'dex', success: 'half' } }],
    ['a save roll without an attack', { save: { ability: 'dex' }, damage: { rolls: [{ ...FIREBALL_ROLLS[0], save: true }] } }],
    ['a save roll without a save', { attack: 'ranged', damage: { rolls: [{ ...FIREBALL_ROLLS[0], save: true }] } }],
    ['an attack in the damage and on the spell', { attack: 'ranged', damage: { attack: 'ranged', rolls: FIREBALL_ROLLS } }],
    ['a save in the damage and on the spell', { save: { ability: 'dex' }, damage: { save: 'dex', rolls: FIREBALL_ROLLS } }],
    ['a save in the damage and an attack on the spell', { attack: 'melee', damage: { save: 'con', rolls: FIREBALL_ROLLS } }],
    ['an unknown condition', { conditions: ['confused'] }],
    ['exhaustion as a condition', { conditions: ['exhaustion'] }],
    ['a condition twice', { conditions: ['prone', 'prone'] }],
    ['no conditions', { conditions: [] }],
    ['an unknown count noun', { count: { noun: 'missile', atSlotLevel: { 3: 3 } } }],
    ['a count without a table', { count: { noun: 'ray' } }],
    ['a count by character and by slot level', { count: { noun: 'ray', atSlotLevel: { 3: 3 }, atCharacterLevel: { 1: 1 } } }],
    ['a count of 0', { count: { noun: 'ray', atSlotLevel: { 3: 0 } } }],
    ['a count of 21', { count: { noun: 'ray', atSlotLevel: { 3: 21 } } }],
    ['a count as dice', { count: { noun: 'ray', atSlotLevel: { 3: '1d4' } } }],
    ['a count below the spell level', { count: { noun: 'ray', atSlotLevel: { 2: 2, 3: 3 } } }],
    ['a count without the spell level', { count: { noun: 'ray', atSlotLevel: { 4: 4 } } }],
    ['a count by character level on a spell', { count: { noun: 'beam', atCharacterLevel: { 1: 1 } } }],
    ['an unknown heal kind', { heal: { kind: 'life', atSlotLevel: { 3: '3d8' } } }],
    ['healing by character level', { heal: { kind: 'hitPoints', atCharacterLevel: { 1: '1d8' } } }],
    ['healing below the spell level', { heal: { kind: 'hitPoints', atSlotLevel: { 2: '2d8', 3: '3d8' } } }],
    ['healing without the spell level', { heal: { kind: 'hitPoints', atSlotLevel: { 4: '4d8' } } }],
    ['healing of "700 OR more"', { heal: { kind: 'hitPoints', atSlotLevel: { 3: '700 OR more' } } }],
    ['healing of 0 without the modifier', { heal: { kind: 'hitPoints', atSlotLevel: { 3: '0' } } }],
    ["a roll in place of the weapon's damage on a spell attack", { attack: 'ranged', damage: { rolls: [{ ...FIREBALL_ROLLS[0], instead: true }] } }],
    ["a roll in place of the weapon's damage without an attack", { damage: { rolls: [{ ...FIREBALL_ROLLS[0], instead: true }] } }],
    ["a save roll in place of the weapon's damage", { attack: 'weapon', save: { ability: 'dex' }, damage: { rolls: [{ ...FIREBALL_ROLLS[0], instead: true, save: true }] } }],
    ["a roll in place of the weapon's damage as false", { attack: 'weapon', damage: { rolls: [{ ...FIREBALL_ROLLS[0], instead: false }] } }],
    ['a save roll on a second creature', { attack: 'weapon', save: { ability: 'dex' }, damage: { rolls: [{ ...FIREBALL_ROLLS[0], another: true, save: true }] } }],
    [
      "a roll on a second creature in place of the weapon's damage",
      { attack: 'weapon', damage: { rolls: [{ ...FIREBALL_ROLLS[0], another: true, instead: true }] } },
    ],
    ['a roll on a second creature as false', { attack: 'weapon', damage: { rolls: [{ ...FIREBALL_ROLLS[0], another: false }] } }],
  ])('rejects a spell with %s', (_label, change) => {
    expect(parse(withEntry('spells', change))).toEqual(INVALID);
  });

  it.each<[string, Json]>([
    ['damage by slot level', { damage: { rolls: [{ type: 'fire', atSlotLevel: { 1: '1d10' } }] } }],
    [
      'a roll by slot level beside one by character level',
      { damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d8' } }, { type: 'cold', atSlotLevel: { 1: '1d8' } }] } },
    ],
    ['a character level of 21', { damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 21: '5d10' } }] } }],
    ['a count by slot level', { count: { noun: 'beam', atSlotLevel: { 1: 1 } } }],
    ['no count at 1st level', { count: { noun: 'beam', atCharacterLevel: { 5: 2 } } }],
    ['healing', { heal: { kind: 'hitPoints', atSlotLevel: { 1: '1d8' } } }],
  ])('rejects a cantrip with %s', (_label, change) => {
    expect(parse(cantrip(change))).toEqual(INVALID);
  });
});
