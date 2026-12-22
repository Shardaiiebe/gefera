import { describe, expect, it } from 'vitest';
import type { RawRace, RawTrait } from '../source';
import { mapRace, mapSubrace, mapTrait, traitSlug } from './race';

const ref = (index: string, name = index) => ({ index, name });
const bonus = (ability: string, amount: number) => ({ ability_score: ref(ability), bonus: amount });

const halfElf: RawRace = {
  index: 'half-elf',
  name: 'Half-Elf',
  speed: 30,
  ability_bonuses: [bonus('cha', 2)],
  ability_bonus_options: { choose: 2, from: { options: [bonus('str', 1), bonus('dex', 1)] } },
  alignment: 'Chaotic at heart.',
  age: 'Adult at 20.',
  size: 'Medium',
  size_description: 'Your size is Medium.',
  languages: [ref('common', 'Common'), ref('elvish', 'Elvish')],
  language_options: { choose: 1 },
  language_desc: 'You can speak Common, Elvish, and one extra language.',
};

describe('mapRace', () => {
  it('puts short values in facts and the longer SRD paragraphs in text', () => {
    expect(mapRace(halfElf)).toMatchObject({
      id: 'srd-5.1:race:half-elf',
      facts: [
        { label: 'Ability Score Increase', value: 'Charisma +2, two others of your choice +1' },
        { label: 'Size', value: 'Medium' },
        { label: 'Speed', value: '30 feet' },
        { label: 'Languages', value: 'Common, Elvish, and one extra language of your choice' },
      ],
      text: [
        {
          lead: 'Ability Score Increase.',
          text: 'Your Charisma score increases by 2, and two other ability scores of your choice increase by 1.',
        },
        { lead: 'Age.', text: 'Adult at 20.' },
        { lead: 'Alignment.', text: 'Chaotic at heart.' },
        { lead: 'Size.', text: 'Your size is Medium.' },
        { lead: 'Speed.', text: 'Your base walking speed is 30 feet.' },
        { lead: 'Languages.', text: 'You can speak Common, Elvish, and one extra language.' },
      ],
    });
  });

  it('says "each increase" when every ability rises by the same amount', () => {
    const human = mapRace({
      ...halfElf,
      ability_bonuses: ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) => bonus(ability, 1)),
    });
    expect(human.text[0]).toMatchObject({ text: 'Your ability scores each increase by 1.' });
  });
});

describe('mapSubrace', () => {
  it('hangs the subrace under its race', () => {
    expect(
      mapSubrace({
        index: 'high-elf',
        name: 'High Elf',
        race: ref('elf'),
        desc: 'Keen mind.',
        ability_bonuses: [bonus('int', 1)],
      }),
    ).toMatchObject({
      id: 'srd-5.1:subrace:high-elf',
      facts: [{ label: 'Ability Score Increase', value: 'Intelligence +1' }],
      text: [
        { text: 'Keen mind.' },
        { lead: 'Ability Score Increase.', text: 'Your Intelligence score increases by 1.' },
      ],
      parent: { type: 'race', slug: 'elf' },
    });
  });
});

describe('mapTrait', () => {
  it('makes one feature per race and subrace, prefixed with the owner', () => {
    const trait: RawTrait = {
      index: 'darkvision',
      name: 'Darkvision',
      races: [ref('elf'), ref('dwarf')],
      subraces: [ref('rock-gnome')],
      desc: ['You see in the dark.'],
    };
    expect(mapTrait(trait, new Map()).map((feature) => [feature.id, feature.owner])).toEqual([
      ['srd-5.1:feature:elf-darkvision', { type: 'race', slug: 'elf' }],
      ['srd-5.1:feature:dwarf-darkvision', { type: 'race', slug: 'dwarf' }],
      ['srd-5.1:feature:rock-gnome-darkvision', { type: 'subrace', slug: 'rock-gnome' }],
    ]);
  });

  it('does not repeat an owner prefix, and prefixes the parent too', () => {
    expect(traitSlug('high-elf', 'high-elf-cantrip')).toBe('high-elf-cantrip');
    const [black] = mapTrait(
      {
        index: 'draconic-ancestry-black',
        name: 'Draconic Ancestry (Black)',
        races: [ref('dragonborn')],
        subraces: [],
        desc: ['Choose a dragon.'],
        parent: ref('draconic-ancestry'),
        trait_specific: {
          damage_type: ref('acid', 'Acid'),
          breath_weapon: { area_of_effect: { size: 30, type: 'line' }, dc: { dc_type: ref('dex', 'DEX') } },
        },
      },
      new Map(),
    );
    expect(black).toMatchObject({
      id: 'srd-5.1:feature:dragonborn-draconic-ancestry-black',
      parent: 'dragonborn-draconic-ancestry',
      level: null,
      facts: [
        { label: 'Damage type', value: 'Acid' },
        { label: 'Breath weapon', value: '5 by 30 ft. line (Dex. save)' },
      ],
    });
  });
});
