import { describe, expect, it } from 'vitest';
import type { RawClass, RawFeature, RawProficiency, RawSubclass } from '../source';
import { CLASS_DEFAULTS } from '@/rules/classDefaults';
import { mapClass, mapFeature, mapSubclass, ordinal } from './class';

const ref = (index: string, name = index) => ({ index, name });

const proficiencies = new Map<string, RawProficiency>(
  [
    { index: 'light-armor', type: 'Armor', name: 'Light Armor' },
    { index: 'simple-weapons', type: 'Weapons', name: 'Simple Weapons' },
    { index: 'crossbows-light', type: 'Weapons', name: 'Crossbows, light' },
    { index: 'thieves-tools', type: 'Other', name: "Thieves' Tools" },
  ].map((proficiency) => [proficiency.index, proficiency]),
);

const rogue: RawClass = {
  index: 'rogue',
  name: 'Rogue',
  hit_die: 8,
  proficiency_choices: [
    {
      desc: 'Choose four from Acrobatics and Stealth',
      choose: 4,
      from: { options: [{ item: ref('skill-acrobatics') }] },
    },
  ],
  proficiencies: [ref('light-armor'), ref('simple-weapons'), ref('crossbows-light'), ref('thieves-tools')],
  saving_throws: [ref('dex'), ref('int')],
  starting_equipment: [
    { equipment: ref('dagger', 'Dagger'), quantity: 2 },
    { equipment: ref('thieves-tools', "Thieves' Tools"), quantity: 1 },
  ],
  starting_equipment_options: [{ desc: '(a) a rapier or (b) a shortsword' }],
  subclasses: [ref('thief')],
};

const toolNames = new Map([['thieves-tools', "Thieves' tools"]]);

describe('mapClass', () => {
  it('writes the SRD class facts and starting equipment, with tools by their pack name', () => {
    expect(mapClass(rogue, 'Roguish Archetype', proficiencies, toolNames)).toMatchObject({
      id: 'srd-5.1:class:rogue',
      hitDie: 'd8',
      subclassTitle: 'Roguish Archetype',
      facts: [
        { label: 'Hit Dice', value: '1d8 per rogue level' },
        { label: 'Hit Points at 1st Level', value: '8 + your Constitution modifier' },
        {
          label: 'Hit Points at Higher Levels',
          value: '1d8 (or 5) + your Constitution modifier per rogue level after 1st',
        },
        { label: 'Armor', value: 'Light armor' },
        { label: 'Weapons', value: 'Simple weapons, light crossbows' },
        { label: 'Tools', value: "Thieves' tools" },
        { label: 'Saving Throws', value: 'Dexterity, Intelligence' },
        { label: 'Skills', value: 'Choose four from Acrobatics and Stealth' },
      ],
      text: [
        { lead: 'Equipment.' },
        { kind: 'list', items: ['(a) a rapier or (b) a shortsword', 'Dagger (2)', "Thieves' tools"] },
      ],
    });
  });

  it('lists a tool choice and says None without tools', () => {
    const bard = mapClass(
      {
        ...rogue,
        proficiencies: [],
        proficiency_choices: [
          ...rogue.proficiency_choices,
          { desc: 'Three musical instruments of your choice', choose: 3, from: {} },
        ],
      },
      'Bard College',
      proficiencies,
      toolNames,
    );
    expect(bard.facts.find((fact) => fact.label === 'Tools')?.value).toBe('Three musical instruments of your choice');
    expect(
      mapClass({ ...rogue, proficiencies: [] }, 'x', proficiencies, toolNames).facts.find(
        (fact) => fact.label === 'Armor',
      )?.value,
    ).toBe('None');
  });

  it('takes the progression from the class defaults, and refuses a class without one', () => {
    expect(mapClass(rogue, 'x', proficiencies, toolNames).progression).toEqual(CLASS_DEFAULTS.rogue);
    expect(() => mapClass({ ...rogue, index: 'artificer' }, 'x', proficiencies, toolNames)).toThrow(
      'No progression for class artificer.',
    );
  });
});

describe('mapSubclass', () => {
  const spell = (level: number, name: string, feature?: string) => ({
    prerequisites: [
      { index: `cleric-${String(level)}`, type: 'level', name: `Cleric ${String(level)}` },
      ...(feature === undefined ? [] : [{ index: feature, type: 'feature', name: `Circle of the Land: ${feature}` }]),
    ],
    spell: ref(name.toLowerCase(), name),
  });
  const life: RawSubclass = {
    index: 'life',
    name: 'Life',
    class: ref('cleric', 'Cleric'),
    subclass_flavor: 'Divine Domain',
    desc: ['The Life domain.'],
    spells: [spell(1, 'Bless'), spell(1, 'Cure Wounds'), spell(3, 'Spiritual Weapon')],
  };

  it('turns subclass spells into a table by class level', () => {
    expect(mapSubclass(life)).toMatchObject({
      class: 'cleric',
      title: 'Life Domain',
      text: [
        { text: 'The Life domain.' },
        {
          kind: 'table',
          caption: 'Life Domain Spells',
          header: ['Cleric Level', 'Spells'],
          rows: [
            ['1st', 'bless, cure wounds'],
            ['3rd', 'spiritual weapon'],
          ],
        },
      ],
    });
  });

  it('makes one table per feature group, and uses spell levels for a warlock', () => {
    const land = mapSubclass({
      ...life,
      index: 'land',
      spells: [spell(3, 'Blur', 'Desert'), spell(3, 'Barkskin', 'Forest')],
    });
    expect(land.text.slice(1).map((block) => (block.kind === 'table' ? block.caption : null))).toEqual([
      'Circle Spells (Desert)',
      'Circle Spells (Forest)',
    ]);
    const fiend = mapSubclass({
      ...life,
      index: 'fiend',
      class: ref('warlock', 'Warlock'),
      spells: [spell(3, 'Scorching Ray')],
    });
    expect(fiend.text[1]).toMatchObject({ header: ['Spell Level', 'Spells'], rows: [['2nd', 'scorching ray']] });
  });

  it('refuses a subclass without an SRD heading', () => {
    expect(() => mapSubclass({ ...life, index: 'gloaming' })).toThrow('No SRD heading for subclass gloaming.');
  });
});

describe('mapFeature', () => {
  const feature: RawFeature = {
    index: 'thirsting-blade',
    name: 'Thirsting Blade',
    class: ref('warlock'),
    level: 5,
    prerequisites: [
      { type: 'level', level: 5 },
      { type: 'feature', feature: '/api/2014/features/pact-of-the-blade' },
    ],
    desc: ['You attack twice.'],
    parent: ref('eldritch-invocations'),
  };

  it('owns the feature by its class or subclass and lists prerequisites other than level', () => {
    expect(mapFeature(feature, null)).toMatchObject({
      id: 'srd-5.1:feature:thirsting-blade',
      owner: { type: 'class', slug: 'warlock' },
      level: 5,
      parent: 'eldritch-invocations',
      facts: [{ label: 'Prerequisite', value: 'Pact of the Blade feature' }],
    });
    expect(mapFeature({ ...feature, subclass: ref('fiend'), prerequisites: [] }, null)).toMatchObject({
      owner: { type: 'subclass', slug: 'fiend' },
      facts: [],
      requires: null,
    });
  });

  it('structures the prerequisites as requirements', () => {
    expect(mapFeature(feature, null).requires).toEqual({ level: 5, features: ['pact-of-the-blade'] });
  });

  it('adds the class spellcasting rules with their names as leads', () => {
    const mapped = mapFeature(feature, {
      info: [{ name: 'Cantrips', desc: ['You know two cantrips.', 'More later.'] }],
    });
    expect(mapped.text).toEqual([
      { kind: 'paragraph', lead: null, text: 'You attack twice.' },
      { kind: 'paragraph', lead: 'Cantrips.', text: 'You know two cantrips.' },
      { kind: 'paragraph', lead: null, text: 'More later.' },
    ]);
  });
});

describe('ordinal', () => {
  it('writes English ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 17, 21].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '17th',
      '21st',
    ]);
  });
});
