import { describe, expect, it } from 'vitest';
import type { RawFeature, RawLevel, RawProficiency, RawSubclass, RawTrait } from '../source';
import {
  classTables,
  featureChoices,
  featureRequirement,
  proficiencyEffect,
  raceEffects,
  subclassSpells,
  traitEffects,
  type FeatureTree,
} from './effects';

const ref = (index: string, name = index) => ({ index, name });

const proficiency = (index: string, type: string, reference = index): RawProficiency => ({
  index,
  type,
  name: index,
  reference: ref(reference),
});

const SKILLS = [
  'acrobatics',
  'animal-handling',
  'arcana',
  'athletics',
  'deception',
  'history',
  'insight',
  'intimidation',
  'investigation',
  'medicine',
  'nature',
  'perception',
  'performance',
  'persuasion',
  'religion',
  'sleight-of-hand',
  'stealth',
  'survival',
];

const levels = (classIndex: string, key: string, values: readonly unknown[]): RawLevel[] =>
  values.map((value, index) => ({ level: index + 1, class: ref(classIndex), class_specific: { [key]: value } }));

const feature = (index: string, extra: Partial<RawFeature> = {}): RawFeature => ({
  index,
  name: index,
  class: ref('warlock'),
  level: 2,
  prerequisites: [],
  desc: [],
  ...extra,
});

describe('proficiencyEffect', () => {
  it('turns 5e-bits proficiencies into grants by rules id or item slug', () => {
    expect(proficiencyEffect(proficiency('skill-perception', 'Skills', 'perception'))).toEqual({
      kind: 'proficiency',
      type: 'skill',
      skill: 'perception',
    });
    expect(proficiencyEffect(proficiency('saving-throw-wis', 'Saving Throws', 'wis'))).toEqual({
      kind: 'proficiency',
      type: 'save',
      ability: 'wis',
    });
    expect(proficiencyEffect(proficiency('shields', 'Armor'))).toEqual({ kind: 'proficiency', type: 'armor', armor: 'shield' });
    expect(proficiencyEffect(proficiency('martial-weapons', 'Weapons'))).toEqual({
      kind: 'proficiency',
      type: 'weapon',
      weapon: 'martial',
    });
    expect(proficiencyEffect(proficiency('longswords', 'Weapons', 'longsword'))).toEqual({
      kind: 'proficiency',
      type: 'weapon',
      weapon: 'longsword',
    });
    expect(proficiencyEffect(proficiency('tinkers-tools', "Artisan's Tools"))).toEqual({
      kind: 'proficiency',
      type: 'tool',
      tool: 'tinkers-tools',
    });
  });

  it('refuses an armour proficiency it does not know', () => {
    expect(() => proficiencyEffect(proficiency('robes', 'Armor'))).toThrow('Unknown armour proficiency robes.');
  });
});

describe('raceEffects', () => {
  it('gives bonuses, the bonus picks, speed and languages', () => {
    expect(
      raceEffects({
        index: 'half-elf',
        name: 'Half-Elf',
        speed: 30,
        ability_bonuses: [{ ability_score: ref('cha'), bonus: 2 }],
        ability_bonus_options: { choose: 2, from: { options: [{ ability_score: ref('str'), bonus: 1 }] } },
        alignment: '',
        age: '',
        size: 'Medium',
        size_description: '',
        languages: [ref('common')],
        language_options: { choose: 1 },
        language_desc: '',
      }),
    ).toEqual([
      { kind: 'abilityBonus', ability: 'cha', bonus: 2 },
      {
        kind: 'choose',
        id: 'ability',
        count: { kind: 'fixed', value: 2 },
        of: { type: 'ability', from: ['str'], bonus: 1, distinct: true },
      },
      { kind: 'speed', mode: 'walk', set: 30 },
      { kind: 'proficiency', type: 'language', language: 'common' },
      { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 1 }, of: { type: 'language', from: 'any' } },
    ]);
  });
});

describe('traitEffects', () => {
  const trait = (extra: Partial<RawTrait>): RawTrait => ({ index: 't', name: 'T', races: [], subraces: [], desc: [], ...extra });
  const skills = new Map(SKILLS.map((skill) => [`skill-${skill}`, proficiency(`skill-${skill}`, 'Skills', skill)]));

  it('picks any skill when all eighteen are offered, and lists tools otherwise', () => {
    const options = (indexes: readonly string[]) => ({ choose: 2, from: { options: indexes.map((index) => ({ item: ref(index) })) } });
    expect(traitEffects(trait({ proficiency_choices: options(SKILLS.map((skill) => `skill-${skill}`)) }), skills)).toEqual([
      { kind: 'choose', id: 'proficiencies', count: { kind: 'fixed', value: 2 }, of: { type: 'skill', from: 'any' } },
    ]);
    const tools = new Map([['smiths-tools', proficiency('smiths-tools', "Artisan's Tools")]]);
    expect(traitEffects(trait({ proficiency_choices: options(['smiths-tools']) }), tools)).toEqual([
      { kind: 'choose', id: 'proficiencies', count: { kind: 'fixed', value: 2 }, of: { type: 'tool', from: ['smiths-tools'] } },
    ]);
  });

  it('offers the sub-traits as a feature pick and a language pick', () => {
    expect(
      traitEffects(
        trait({ language_options: { choose: 1 }, trait_specific: { subtrait_options: { choose: 1, from: { options: [] } } } }),
        skills,
      ),
    ).toEqual([
      { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 1 }, of: { type: 'language', from: 'any' } },
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: 'children' } },
    ]);
  });

  it('refuses a proficiency the source does not list', () => {
    expect(() => traitEffects(trait({ proficiencies: [ref('skill-flying')] }), skills)).toThrow(
      'Unknown proficiency skill-flying.',
    );
  });
});

describe('featureRequirement', () => {
  it('reads level, feature and spell prerequisites', () => {
    expect(
      featureRequirement(
        feature('lifedrinker', {
          prerequisites: [
            { type: 'level', level: 12 },
            { type: 'feature', feature: '/api/2014/features/pact-of-the-blade' },
            { type: 'spell', spell: '/api/2014/spells/eldritch-blast' },
          ],
        }),
      ),
    ).toEqual({ level: 12, features: ['pact-of-the-blade'], spells: ['eldritch-blast'] });
    expect(featureRequirement(feature('agonizing-blast'))).toBeNull();
  });
});

describe('featureChoices', () => {
  const treeOf = (parents: Record<string, string>): FeatureTree => ({
    children: (index) => Object.keys(parents).filter((child) => parents[child] === index),
    parent: (index) => parents[index],
  });
  const tables = classTables(levels('warlock', 'invocations_known', [0, 2, ...Array<number>(18).fill(3)]));
  const refChoice = (choose: number, indexes: readonly string[]) => ({
    choose,
    from: { options: indexes.map((index) => ({ option_type: 'reference' as const, item: ref(index) })) },
  });

  it('offers the children when the options are exactly the children, and the list otherwise', () => {
    const style = feature('style', { feature_specific: { subfeature_options: refChoice(1, ['a', 'b']) } });
    expect(featureChoices(style, treeOf({ a: 'style', b: 'style' }), tables)).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: 'children' } },
    ]);
    expect(featureChoices(style, treeOf({ a: 'style' }), tables)).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: ['a', 'b'] } },
    ]);
  });

  it("offers another feature's options when the options are exactly its children", () => {
    const second = feature('second-style', { feature_specific: { subfeature_options: refChoice(1, ['a', 'b']) } });
    expect(featureChoices(second, treeOf({ a: 'style', b: 'style' }), tables)).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: { childrenOf: 'style' } } },
    ]);
    expect(featureChoices(second, treeOf({ a: 'style', b: 'style', c: 'style' }), tables)).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: ['a', 'b'] } },
    ]);
  });

  it('counts the options per level when a per-level count is given', () => {
    const metamagic = feature('metamagic', { feature_specific: { subfeature_options: refChoice(2, ['a', 'b']) } });
    expect(featureChoices(metamagic, treeOf({ a: 'metamagic', b: 'metamagic' }), tables, [0, 2, 3])).toEqual([
      { kind: 'choose', id: 'option', count: { kind: 'perLevel', values: [0, 2, 3] }, of: { type: 'feature', from: 'children' } },
    ]);
  });

  it('counts invocations by the Invocations Known column, each replaceable at a warlock level', () => {
    expect(featureChoices(feature('eldritch-invocations', { feature_specific: { invocations: [] } }), treeOf({}), tables)).toEqual([
      {
        kind: 'choose',
        id: 'invocations',
        count: { kind: 'perLevel', values: [0, 2, ...Array<number>(18).fill(3)] },
        of: { type: 'feature', from: 'children' },
        swap: 'eachLevel',
      },
    ]);
  });

  it('reads expertise as "your proficiencies" when every skill is offered, and keeps a list with a tool', () => {
    const skillOptions = SKILLS.map((skill) => ({ option_type: 'reference' as const, item: ref(`skill-${skill}`) }));
    const bard = feature('bard-expertise-1', {
      feature_specific: { expertise_options: { choose: 2, from: { options: skillOptions } } },
    });
    expect(featureChoices(bard, treeOf({}), tables)).toEqual([
      { kind: 'choose', id: 'expertise', count: { kind: 'fixed', value: 2 }, of: { type: 'expertise', from: 'proficient' } },
    ]);
    const rogue = feature('rogue-expertise-1', {
      feature_specific: {
        expertise_options: {
          choose: 1,
          from: {
            options: [
              { option_type: 'choice', choice: { choose: 2, from: { options: skillOptions.slice(0, 1) } } },
              {
                option_type: 'multiple',
                items: [
                  { option_type: 'choice', choice: { choose: 1, from: { options: skillOptions.slice(0, 1) } } },
                  { option_type: 'reference', item: ref('thieves-tools') },
                ],
              },
            ],
          },
        },
      },
    });
    expect(featureChoices(rogue, treeOf({}), tables)).toEqual([
      {
        kind: 'choose',
        id: 'expertise',
        count: { kind: 'fixed', value: 2 },
        of: { type: 'expertise', from: ['acrobatics', { tool: 'thieves-tools' }] },
      },
    ]);
  });
});

describe('subclassSpells', () => {
  const subclass = (classIndex: string, spells: NonNullable<RawSubclass['spells']>): RawSubclass => ({
    index: 'sub',
    name: 'Sub',
    class: ref(classIndex),
    subclass_flavor: '',
    desc: [],
    spells,
  });
  const level = (index: string) => ({ index, type: 'level', name: index });

  it('makes always-prepared spells by class level, on the subclass or on the land feature', () => {
    const spells = subclassSpells(
      subclass('druid', [
        { prerequisites: [level('druid-5')], spell: ref('slow') },
        { prerequisites: [level('druid-3')], spell: ref('bless') },
        { prerequisites: [level('druid-3'), { index: 'circle-of-the-land-arctic', type: 'feature', name: '' }], spell: ref('hold-person') },
      ]),
    );
    expect(spells.subclass).toEqual({
      kind: 'spells',
      ability: 'spellcasting',
      spells: [
        { spell: 'bless', from: 3, prepared: 'always' },
        { spell: 'slow', from: 5, prepared: 'always' },
      ],
    });
    expect(spells.features.get('circle-of-the-land-arctic')).toEqual({
      kind: 'spells',
      ability: 'spellcasting',
      spells: [{ spell: 'hold-person', from: 3, prepared: 'always' }],
    });
  });

  it('widens the warlock list with the expanded spells in level order (page 50)', () => {
    const spells = subclassSpells(
      subclass('warlock', [
        { prerequisites: [level('warlock-3')], spell: ref('blindness-deafness') },
        { prerequisites: [level('warlock-1')], spell: ref('burning-hands') },
        { prerequisites: [level('warlock-1')], spell: ref('command') },
      ]),
    );
    expect(spells).toEqual({
      subclass: { kind: 'spellList', spells: ['burning-hands', 'command', 'blindness-deafness'] },
      features: new Map(),
    });
  });
});

describe('classTables', () => {
  it('reads numbers and dice by class level and refuses a short or missing column', () => {
    const rows = [
      ...levels('monk', 'martial_arts', Array.from({ length: 20 }, () => ({ dice_count: 1, dice_value: 4 }))),
      ...levels('rogue', 'sneak_attack', [1, 2]),
    ];
    const tables = classTables(rows);
    expect(tables.dice('monk', 'martial_arts')[0]).toBe('1d4');
    expect(() => tables.numbers('monk', 'martial_arts')).toThrow('Levels martial_arts of monk is not a number.');
    expect(() => tables.numbers('monk', 'ki_points')).toThrow('Levels has no ki_points for monk 1.');
    expect(() => tables.numbers('rogue', 'sneak_attack')).toThrow('Levels has 2 rows for rogue.');
  });
});
