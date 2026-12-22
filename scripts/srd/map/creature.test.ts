import { describe, expect, it } from 'vitest';
import type { RawMonster, RawMonsterAction } from '../source';
import { CREATURE_SELECTION, mapCreature, selectCreatures } from './creature';

const ref = (index: string) => ({ index, name: index });
const skill = (index: string, value: number) => ({ value, proficiency: ref(`skill-${index}`) });
const attack = (name: string, desc: string, attackBonus: number, damage: [string, string][]): RawMonsterAction => ({
  name,
  desc,
  attack_bonus: attackBonus,
  damage: damage.map(([dice, type]) => ({ damage_dice: dice, damage_type: ref(type) })),
});

// From 5e-SRD-Monsters.json at SOURCE_COMMIT, without the fields the mapper doesn't read.
const wolf: RawMonster = {
  index: 'wolf',
  name: 'Wolf',
  size: 'Medium',
  type: 'beast',
  alignment: 'unaligned',
  armor_class: [{ type: 'natural', value: 13 }],
  hit_points: 11,
  hit_dice: '2d8',
  hit_points_roll: '2d8+2',
  speed: { walk: '40 ft.' },
  strength: 12,
  dexterity: 15,
  constitution: 12,
  intelligence: 3,
  wisdom: 12,
  charisma: 6,
  proficiencies: [skill('perception', 3), skill('stealth', 4)],
  damage_vulnerabilities: [],
  damage_resistances: [],
  damage_immunities: [],
  condition_immunities: [],
  senses: { passive_perception: 13 },
  languages: '',
  challenge_rating: 0.25,
  proficiency_bonus: 2,
  special_abilities: [
    {
      name: 'Keen Hearing and Smell',
      desc: 'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    },
  ],
  actions: [
    attack(
      'Bite',
      'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage. If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
      4,
      [['2d4+2', 'piercing']],
    ),
  ],
};

const brownBear: RawMonster = {
  ...wolf,
  index: 'brown-bear',
  name: 'Brown Bear',
  size: 'Large',
  armor_class: [{ type: 'natural', value: 11 }],
  hit_points: 34,
  hit_dice: '4d10',
  hit_points_roll: '4d10+12',
  speed: { walk: '40 ft.', climb: '30 ft.' },
  strength: 19,
  dexterity: 10,
  constitution: 16,
  intelligence: 2,
  wisdom: 13,
  charisma: 7,
  proficiencies: [skill('perception', 3)],
  challenge_rating: 1,
  special_abilities: [{ name: 'Keen Smell', desc: 'The bear has advantage on Wisdom (Perception) checks that rely on smell.' }],
  actions: [
    { name: 'Multiattack', desc: 'The bear makes two attacks: one with its bite and one with its claws.' },
    attack('Bite', 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 8 (1d8 + 4) piercing damage.', 5, [
      ['1d8+4', 'piercing'],
    ]),
    attack('Claws', 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 11 (2d6 + 4) slashing damage.', 5, [
      ['2d6+4', 'slashing'],
    ]),
  ],
};

const giantEagle: RawMonster = {
  ...wolf,
  index: 'giant-eagle',
  name: 'Giant Eagle',
  desc: 'A giant eagle is a noble creature that speaks its own language and understands speech in the Common tongue.',
  size: 'Large',
  alignment: 'neutral good',
  armor_class: [{ type: 'dex', value: 13 }],
  hit_points: 26,
  hit_dice: '4d10',
  hit_points_roll: '4d10+4',
  speed: { walk: '10 ft.', fly: '80 ft.' },
  strength: 16,
  dexterity: 17,
  constitution: 13,
  intelligence: 8,
  wisdom: 14,
  charisma: 10,
  proficiencies: [skill('perception', 4)],
  senses: { passive_perception: 14 },
  languages: "Giant Eagle, understands Common and Auran but can't speak",
  challenge_rating: 1,
  special_abilities: [{ name: 'Keen Sight', desc: 'The eagle has advantage on Wisdom (Perception) checks that rely on sight.' }],
  actions: [
    { name: 'Multiattack', desc: 'The eagle makes two attacks: one with its beak and one with its talons.' },
    attack('Beak', 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 6 (1d6 + 3) piercing damage.', 5, [
      ['1d6+3', 'piercing'],
    ]),
  ],
};

const imp: RawMonster = {
  ...wolf,
  index: 'imp',
  name: 'Imp',
  size: 'Tiny',
  type: 'fiend',
  subtype: 'devil, shapechanger',
  alignment: 'lawful evil',
  armor_class: [{ type: 'dex', value: 13 }],
  hit_points: 10,
  hit_dice: '3d4',
  hit_points_roll: '3d4+3',
  speed: { walk: '20 ft.', fly: '40 ft.' },
  strength: 6,
  dexterity: 17,
  constitution: 13,
  intelligence: 11,
  wisdom: 12,
  charisma: 14,
  proficiencies: [skill('deception', 4), skill('insight', 3), skill('persuasion', 4), skill('stealth', 5)],
  damage_resistances: ['cold', "bludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered"],
  damage_immunities: ['fire', 'poison'],
  condition_immunities: [ref('poisoned')],
  senses: { darkvision: '120 ft.', passive_perception: 11 },
  languages: 'Infernal, Common',
  challenge_rating: 1,
  special_abilities: [{ name: "Devil's Sight", desc: "Magical darkness doesn't impede the imp's darkvision." }],
  actions: [
    attack(
      'Sting (Bite in Beast Form)',
      'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 5 (1d4 + 3) piercing damage, and the target must make on a DC 11 Constitution saving throw, taking 10 (3d6) poison damage on a failed save, or half as much damage on a successful one.',
      5,
      [['1d4+3', 'piercing']],
    ),
    {
      name: 'Invisibility',
      desc: 'The imp magically turns invisible until it attacks, or until its concentration ends (as if concentrating on a spell). Any equipment the imp wears or carries is invisible with it.',
    },
  ],
};

const swarmOfBats: RawMonster = {
  ...wolf,
  index: 'swarm-of-bats',
  name: 'Swarm of Bats',
  type: 'swarm of Tiny beasts',
  armor_class: [{ type: 'dex', value: 12 }],
  hit_points: 22,
  hit_dice: '5d8',
  hit_points_roll: '5d8',
  speed: { walk: '0 ft.', fly: '30 ft.' },
  strength: 5,
  dexterity: 15,
  constitution: 10,
  intelligence: 2,
  wisdom: 12,
  charisma: 4,
  proficiencies: [],
  damage_resistances: ['bludgeoning', 'piercing', 'slashing'],
  condition_immunities: [ref('charmed'), ref('frightened'), ref('grappled')],
  senses: { blindsight: '60 ft.', passive_perception: 11 },
  special_abilities: [{ name: 'Echolocation', desc: "The swarm can't use its blindsight while deafened." }],
  actions: [
    attack(
      'Bites',
      "Melee Weapon Attack: +4 to hit, reach 0 ft., one creature in the swarm's space. Hit: 5 (2d4) piercing damage, or 2 (1d4) piercing damage if the swarm has half of its hit points or fewer.",
      4,
      [['2d4', 'piercing']],
    ),
  ],
};

const airElemental: RawMonster = {
  ...wolf,
  index: 'air-elemental',
  name: 'Air Elemental',
  size: 'Large',
  type: 'elemental',
  alignment: 'neutral',
  armor_class: [{ type: 'dex', value: 15 }],
  hit_points: 90,
  hit_dice: '12d10',
  hit_points_roll: '12d10+24',
  speed: { fly: '90 ft.', hover: true },
  strength: 14,
  dexterity: 20,
  constitution: 14,
  intelligence: 6,
  wisdom: 10,
  charisma: 6,
  proficiencies: [],
  damage_resistances: ['lightning', 'thunder', 'bludgeoning, piercing, and slashing from nonmagical attacks'],
  damage_immunities: ['poison'],
  condition_immunities: [ref('exhaustion'), ref('grappled')],
  senses: { darkvision: '60 ft.', passive_perception: 10 },
  languages: 'Auran',
  challenge_rating: 5,
  proficiency_bonus: 3,
  special_abilities: [],
  actions: [
    { name: 'Multiattack', desc: 'The elemental makes two slam attacks.' },
    attack('Slam', 'Melee Weapon Attack: +8 to hit, reach 5 ft., one target. Hit: 14 (2d8 + 5) bludgeoning damage.', 8, [
      ['2d8+5', 'bludgeoning'],
    ]),
    {
      name: 'Whirlwind',
      desc: 'Each creature in the elemental\'s space must make a DC 13 Strength saving throw.\nIf the saving throw is successful, the target takes half the bludgeoning damage and isn\'t flung away or knocked prone.',
      usage: { type: 'recharge on roll', dice: '1d6', min_value: 4 },
    },
  ],
};

const ape: RawMonster = {
  ...wolf,
  index: 'ape',
  name: 'Ape',
  armor_class: [{ type: 'dex', value: 12 }],
  hit_points: 19,
  hit_dice: '3d8',
  hit_points_roll: '3d8+6',
  speed: { walk: '30 ft.', climb: '30 ft.' },
  strength: 16,
  dexterity: 14,
  constitution: 14,
  intelligence: 6,
  wisdom: 12,
  charisma: 7,
  proficiencies: [skill('athletics', 5), skill('perception', 3)],
  challenge_rating: 0.5,
  special_abilities: [],
  actions: [
    attack('Rock', 'Ranged Weapon Attack: +5 to hit, range 25/50 ft., one target. Hit: 6 (1d6 + 3) bludgeoning damage.', 5, [
      ['1d6+3', 'bludgeoning'],
    ]),
  ],
};

describe('mapCreature', () => {
  it('maps the wolf as SRD 5.1 prints it (page 393)', () => {
    expect(mapCreature(wolf)).toEqual({
      id: 'srd-5.1:creature:wolf',
      name: 'Wolf',
      edition: '2014',
      source: { book: 'SRD 5.1', page: null },
      facts: [],
      text: [],
      rule: null,
      effects: [],
      size: 'medium',
      creatureType: 'beast',
      swarm: null,
      alignment: 'unaligned',
      armorClass: { value: 13, note: 'natural armor' },
      hitPoints: { average: 11, dice: { die: 'd8', count: 2 } },
      speed: { walk: 40 },
      scores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
      saves: [],
      skills: [
        { skill: 'perception', bonus: 3 },
        { skill: 'stealth', bonus: 4 },
      ],
      senses: [],
      passivePerception: 13,
      languages: null,
      challenge: '1/4',
      proficiencyBonus: 2,
      vulnerabilities: [],
      resistances: [],
      immunities: [],
      conditionImmunities: [],
      traits: [
        { name: 'Keen Hearing and Smell', text: 'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.' },
      ],
      attacks: [
        {
          name: 'Bite',
          type: 'melee',
          toHit: 4,
          ability: 'dex',
          reach: 5,
          range: null,
          damage: [{ dice: '2d4', bonus: 2, type: 'piercing' }],
          text: 'If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
          uses: null,
        },
      ],
      actions: [],
    });
  });

  it('keeps the multiattack as an action and takes Strength, whose modifier is the damage bonus, when neither ability gives the printed to-hit (brown bear, page 369)', () => {
    expect(mapCreature(brownBear)).toMatchObject({
      size: 'large',
      hitPoints: { average: 34, dice: { die: 'd10', count: 4 } },
      speed: { walk: 40, climb: 30 },
      challenge: '1',
      attacks: [
        { name: 'Bite', toHit: 5, ability: 'str', damage: [{ dice: '1d8', bonus: 4, type: 'piercing' }], text: null },
        { name: 'Claws', toHit: 5, ability: 'str', damage: [{ dice: '2d6', bonus: 4, type: 'slashing' }], text: null },
      ],
      actions: [
        { name: 'Multiattack', text: 'The bear makes two attacks: one with its bite and one with its claws.', uses: null, timing: 'action' },
      ],
    });
  });

  it('keeps the languages and description, and takes Strength when both abilities give the to-hit (giant eagle)', () => {
    expect(mapCreature(giantEagle)).toMatchObject({
      text: [
        {
          kind: 'paragraph',
          lead: null,
          text: 'A giant eagle is a noble creature that speaks its own language and understands speech in the Common tongue.',
        },
      ],
      alignment: 'neutral good',
      armorClass: { value: 13, note: null },
      speed: { walk: 10, fly: 80 },
      languages: "Giant Eagle, understands Common and Auran but can't speak",
      attacks: [{ name: 'Beak', ability: 'str' }],
    });
  });

  it('puts the subtype in the text and the save rider after the damage (imp, page 277)', () => {
    expect(mapCreature(imp)).toMatchObject({
      text: [{ kind: 'paragraph', lead: 'Type.', text: 'Fiend (devil, shapechanger).' }],
      size: 'tiny',
      creatureType: 'fiend',
      speed: { walk: 20, fly: 40 },
      senses: [{ sense: 'darkvision', range: 120 }],
      resistances: ['cold', "bludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered"],
      immunities: ['fire', 'poison'],
      conditionImmunities: ['poisoned'],
      challenge: '1',
      attacks: [
        {
          name: 'Sting (Bite in Beast Form)',
          ability: 'dex',
          damage: [{ dice: '1d4', bonus: 3, type: 'piercing' }],
          text: 'The target must make on a DC 11 Constitution saving throw, taking 10 (3d6) poison damage on a failed save, or half as much damage on a successful one.',
        },
      ],
      actions: [{ name: 'Invisibility', uses: null }],
    });
  });

  it('maps a swarm: the size of each creature, reach 0, the target and the halved damage in the text', () => {
    expect(mapCreature(swarmOfBats)).toMatchObject({
      size: 'medium',
      creatureType: 'beast',
      swarm: 'tiny',
      speed: { walk: 0, fly: 30 },
      senses: [{ sense: 'blindsight', range: 60 }],
      conditionImmunities: ['charmed', 'frightened', 'grappled'],
      attacks: [
        {
          name: 'Bites',
          type: 'melee',
          reach: 0,
          damage: [{ dice: '2d4', bonus: 0, type: 'piercing' }],
          text: "Target: one creature in the swarm's space. 2 (1d4) piercing damage instead if the swarm has half of its hit points or fewer.",
        },
      ],
    });
  });

  it('maps an elemental with a hover speed, a multiattack and a recharge (air elemental, page 305)', () => {
    expect(mapCreature(airElemental)).toMatchObject({
      speed: { walk: 0, fly: 90, hover: true },
      conditionImmunities: ['exhaustion', 'grappled'],
      proficiencyBonus: 3,
      challenge: '5',
      attacks: [{ name: 'Slam', toHit: 8, ability: 'dex', reach: 5 }],
      actions: [
        { name: 'Multiattack', uses: null },
        {
          name: 'Whirlwind',
          text: "Each creature in the elemental's space must make a DC 13 Strength saving throw.\nIf the saving throw is successful, the target takes half the bludgeoning damage and isn't flung away or knocked prone.",
          uses: { kind: 'recharge', min: 4 },
          timing: 'action',
        },
      ],
    });
  });

  it('maps a thrown rock as a ranged Strength attack with its range (ape, page 366)', () => {
    expect(mapCreature(ape).attacks).toEqual([
      {
        name: 'Rock',
        type: 'ranged',
        toHit: 5,
        ability: 'str',
        reach: null,
        range: { normal: 25, long: 50 },
        damage: [{ dice: '1d6', bonus: 3, type: 'bludgeoning' }],
        text: null,
        uses: null,
      },
    ]);
  });

  it('maps an attack with a recharge and no damage (giant spider Web, page 379)', () => {
    const web: RawMonsterAction = {
      name: 'Web',
      desc: 'Ranged Weapon Attack: +5 to hit, range 30/60 ft., one creature. Hit: The target is restrained by webbing. As an action, the restrained target can make a DC 12 Strength check, bursting the webbing on a success.',
      attack_bonus: 5,
      usage: { type: 'recharge on roll', dice: '1d6', min_value: 5 },
    };
    expect(mapCreature({ ...wolf, strength: 14, dexterity: 16, actions: [web] }).attacks).toEqual([
      {
        name: 'Web',
        type: 'ranged',
        toHit: 5,
        ability: 'dex',
        reach: null,
        range: { normal: 30, long: 60 },
        damage: [],
        text: 'Target: one creature. The target is restrained by webbing. As an action, the restrained target can make a DC 12 Strength check, bursting the webbing on a success.',
        uses: { kind: 'recharge', min: 5 },
      },
    ]);
  });

  it('takes the higher modifier when neither ability gives the to-hit and the damage is flat (bat, page 367)', () => {
    const bat = attack('Bite', 'Melee Weapon Attack: +0 to hit, reach 5 ft., one creature. Hit: 1 piercing damage.', 0, [['1', 'piercing']]);
    expect(mapCreature({ ...wolf, strength: 2, dexterity: 15, actions: [bat] }).attacks[0]).toMatchObject({
      toHit: 0,
      ability: 'dex',
      damage: [{ dice: null, bonus: 1, type: 'piercing' }],
    });
  });

  it('maps flat and extra damage, and a negative bonus', () => {
    const bite = (desc: string, damage: [string, string][]) => mapCreature({ ...wolf, actions: [attack('Bite', desc, 4, damage)] }).attacks[0];
    expect(
      bite('Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 1 piercing damage plus 7 (3d4) poison damage.', [
        ['1', 'piercing'],
        ['3d4', 'poison'],
      ])?.damage,
    ).toEqual([
      { dice: null, bonus: 1, type: 'piercing' },
      { dice: '3d4', bonus: 0, type: 'poison' },
    ]);
    expect(
      bite('Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 1 (1d4 - 1) piercing damage', [['1d4-1', 'piercing']])?.damage,
    ).toEqual([{ dice: '1d4', bonus: -1, type: 'piercing' }]);
  });

  it('keeps a trait recharge in its name, as SRD 5.1 prints it', () => {
    const relentless = {
      name: 'Relentless',
      desc: 'If the boar takes 7 damage or less that would reduce it to 0 hit points, it is reduced to 1 hit point instead.',
      usage: { type: 'recharge after rest', rest_types: ['short', 'long'] },
    };
    expect(mapCreature({ ...wolf, special_abilities: [relentless] }).traits[0]?.name).toBe(
      'Relentless (Recharges after a Short or Long Rest)',
    );
  });

  it('fails on hit points the hit dice do not give', () => {
    expect(() => mapCreature({ ...wolf, hit_points_roll: '2d8+3' })).toThrow(/wolf: hit points/);
    expect(() => mapCreature({ ...wolf, hit_points: 12 })).toThrow(/wolf: hit points/);
  });

  it('fails on damage the prose and the list disagree on', () => {
    expect(() =>
      mapCreature({
        ...wolf,
        actions: [attack('Bite', 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage.', 4, [['2d4+3', 'piercing']])],
      }),
    ).toThrow(/prints 2d4\+2 piercing but lists 2d4\+3 piercing/);
  });

  it('fails on shapes it does not map', () => {
    const javelin = attack(
      'Javelin',
      'Melee or Ranged Weapon Attack: +4 to hit, reach 5 ft. or range 30/120 ft., one target. Hit: 5 (1d6 + 2) piercing damage.',
      4,
      [['1d6+2', 'piercing']],
    );
    expect(() => mapCreature({ ...wolf, actions: [javelin] })).toThrow(/Javelin/);
    expect(() => mapCreature({ ...wolf, reactions: [{}] })).toThrow(/reactions/);
    expect(() => mapCreature({ ...wolf, proficiencies: [{ value: 4, proficiency: ref('saving-throw-dex') }] })).toThrow(
      /saving-throw-dex/,
    );
    expect(() => mapCreature({ ...wolf, senses: { blindsight: '30 ft. (blind beyond this radius)', passive_perception: 13 } })).toThrow(
      /blind beyond/,
    );
  });
});

describe('selectCreatures', () => {
  it('takes the selected types and slugs, and nothing else', () => {
    const goblin = { ...wolf, index: 'goblin', type: 'humanoid' };
    const named = CREATURE_SELECTION.flatMap((group) => group.slugs ?? []).map((index) => ({ ...imp, index }));
    expect(selectCreatures([wolf, swarmOfBats, goblin, ...named]).map((raw) => raw.index)).toEqual([
      'wolf',
      'swarm-of-bats',
      ...named.map((raw) => raw.index),
    ]);
  });

  it('fails when a named creature is missing', () => {
    expect(() => selectCreatures([wolf])).toThrow(/air-elemental/);
  });
});
