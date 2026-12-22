import type {
  ArmorClass,
  ChoiceSpec,
  ClassProgression,
  Effect,
  EquipmentOption,
  EquipmentPiece,
  WeaponClass,
} from '@/domain/effects';
import type { SkillId } from './skills';

// The twelve SRD 5.1 class progressions, from 5e-bits at a2a71c4 (Classes and Levels), fixed to match the SRD
// text: the paladin's "any simple melee weapon", the rogue's quiver and the monk's tool choice (artisan's tools
// or instruments only). Starting gold is the PHB 2014 "Starting Wealth by Class" table (p. 143). Equipment
// quantities count pieces, as the book lists them.

const armor = (armor: ArmorClass): Effect => ({ kind: 'proficiency', type: 'armor', armor });

const weapon = (weapon: string): Effect => ({ kind: 'proficiency', type: 'weapon', weapon });

const tool = (tool: string): Effect => ({ kind: 'proficiency', type: 'tool', tool });

const chooseSkills = (id: string, count: number, from: SkillId[] | 'any'): Effect => ({
  kind: 'choose',
  id,
  count: { kind: 'fixed', value: count },
  of: { type: 'skill', from },
});

const chooseTools = (id: string, count: number, from: Extract<ChoiceSpec, { type: 'tool' }>['from']): Effect => ({
  kind: 'choose',
  id,
  count: { kind: 'fixed', value: count },
  of: { type: 'tool', from },
});

const item = (item: string, quantity = 1): EquipmentPiece => ({ kind: 'item', item, quantity });

const anyWeapon = (weapon: WeaponClass, quantity: number, range?: 'melee' | 'ranged'): EquipmentPiece =>
  range === undefined ? { kind: 'category', weapon, quantity } : { kind: 'category', weapon, range, quantity };

const category = (category: Extract<EquipmentPiece, { category: string }>['category']): EquipmentPiece => ({
  kind: 'category',
  category,
});

const bundle = (...items: EquipmentPiece[]): EquipmentOption => ({ kind: 'bundle', items });

const choice = (id: string, ...options: EquipmentOption[]) => ({ id, options });

const ARTISAN_TOOLS = [
  'alchemists-supplies',
  'brewers-supplies',
  'calligraphers-supplies',
  'carpenters-tools',
  'cartographers-tools',
  'cobblers-tools',
  'cooks-utensils',
  'glassblowers-tools',
  'jewelers-tools',
  'leatherworkers-tools',
  'masons-tools',
  'painters-supplies',
  'potters-tools',
  'smiths-tools',
  'tinkers-tools',
  'weavers-tools',
  'woodcarvers-tools',
];

const INSTRUMENTS = ['bagpipes', 'drum', 'dulcimer', 'flute', 'lute', 'lyre', 'horn', 'pan-flute', 'shawm', 'viol'];

const RANGER_SKILLS: SkillId[] = [
  'animal-handling',
  'athletics',
  'insight',
  'investigation',
  'nature',
  'perception',
  'stealth',
  'survival',
];

const ROGUE_SKILLS: SkillId[] = [
  'acrobatics',
  'athletics',
  'deception',
  'insight',
  'intimidation',
  'investigation',
  'perception',
  'performance',
  'persuasion',
  'sleight-of-hand',
  'stealth',
];

export const CLASS_DEFAULTS: Readonly<Record<string, ClassProgression>> = {
  barbarian: {
    saves: ['str', 'con'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('shield'),
      weapon('simple'),
      weapon('martial'),
      chooseSkills('skills', 2, ['animal-handling', 'athletics', 'intimidation', 'nature', 'perception', 'survival']),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'str', min: 13 }]],
      proficiencies: [armor('shield'), weapon('simple'), weapon('martial')],
    },
    spellcasting: null,
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('explorers-pack'), item('javelin', 4)],
      choices: [
        choice('equipment-1', item('greataxe'), anyWeapon('martial', 1, 'melee')),
        choice('equipment-2', item('handaxe', 2), anyWeapon('simple', 1)),
      ],
    },
    startingGold: { dice: '2d4', times: 10 },
  },
  bard: {
    saves: ['dex', 'cha'],
    proficiencies: [
      armor('light'),
      weapon('simple'),
      weapon('longsword'),
      weapon('rapier'),
      weapon('shortsword'),
      weapon('crossbow-hand'),
      chooseSkills('skills', 3, 'any'),
      chooseTools('tools', 3, { category: 'instrument' }),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'cha', min: 13 }]],
      proficiencies: [
        armor('light'),
        chooseSkills('multiclass-skill', 1, 'any'),
        chooseTools('multiclass-tool', 1, { category: 'instrument' }),
      ],
    },
    spellcasting: {
      ability: 'cha',
      factor: 'full',
      startsAt: 1,
      list: 'bard',
      cantripsKnown: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
      spellsKnown: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22],
      prepares: null,
      ritual: true,
      focus: 'a musical instrument',
    },
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('leather-armor'), item('dagger')],
      choices: [
        choice('equipment-1', item('rapier'), item('longsword'), anyWeapon('simple', 1)),
        choice('equipment-2', item('diplomats-pack'), item('entertainers-pack')),
        choice('equipment-3', item('lute'), category('instrument')),
      ],
    },
    startingGold: { dice: '5d4', times: 10 },
  },
  cleric: {
    saves: ['wis', 'cha'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('shield'),
      weapon('simple'),
      chooseSkills('skills', 2, ['history', 'insight', 'medicine', 'persuasion', 'religion']),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'wis', min: 13 }]],
      proficiencies: [armor('light'), armor('medium'), armor('shield')],
    },
    spellcasting: {
      ability: 'wis',
      factor: 'full',
      startsAt: 1,
      list: 'cleric',
      cantripsKnown: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
      spellsKnown: null,
      prepares: 'abilityPlusLevel',
      ritual: true,
      focus: 'a holy symbol',
    },
    subclassLevel: 1,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('shield'), category('holy-symbol')],
      choices: [
        choice('equipment-1', item('mace'), item('warhammer')),
        choice('equipment-2', item('scale-mail'), item('leather-armor'), item('chain-mail')),
        choice('equipment-3', bundle(item('crossbow-light'), item('crossbow-bolt', 20)), anyWeapon('simple', 1)),
        choice('equipment-4', item('priests-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '5d4', times: 10 },
  },
  druid: {
    saves: ['int', 'wis'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('shield'),
      weapon('club'),
      weapon('dagger'),
      weapon('javelin'),
      weapon('mace'),
      weapon('quarterstaff'),
      weapon('sickle'),
      weapon('spear'),
      weapon('dart'),
      weapon('sling'),
      weapon('scimitar'),
      tool('herbalism-kit'),
      chooseSkills('skills', 2, [
        'arcana',
        'animal-handling',
        'insight',
        'medicine',
        'nature',
        'perception',
        'religion',
        'survival',
      ]),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'wis', min: 13 }]],
      proficiencies: [armor('light'), armor('medium'), armor('shield')],
    },
    spellcasting: {
      ability: 'wis',
      factor: 'full',
      startsAt: 1,
      list: 'druid',
      cantripsKnown: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
      spellsKnown: null,
      prepares: 'abilityPlusLevel',
      ritual: true,
      focus: 'a druidic focus',
    },
    subclassLevel: 2,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('leather-armor'), item('explorers-pack'), category('druidic-focus')],
      choices: [
        choice('equipment-1', item('shield'), anyWeapon('simple', 1)),
        choice('equipment-2', item('scimitar'), anyWeapon('simple', 1, 'melee')),
      ],
    },
    startingGold: { dice: '2d4', times: 10 },
  },
  fighter: {
    saves: ['str', 'con'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('heavy'),
      armor('shield'),
      weapon('simple'),
      weapon('martial'),
      chooseSkills('skills', 2, [
        'acrobatics',
        'animal-handling',
        'athletics',
        'history',
        'insight',
        'intimidation',
        'perception',
        'survival',
      ]),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'str', min: 13 }], [{ ability: 'dex', min: 13 }]],
      proficiencies: [armor('light'), armor('medium'), armor('shield'), weapon('simple'), weapon('martial')],
    },
    spellcasting: null,
    subclassLevel: 3,
    asiLevels: [4, 6, 8, 12, 14, 16, 19],
    startingEquipment: {
      fixed: [],
      choices: [
        choice('equipment-1', item('chain-mail'), bundle(item('leather-armor'), item('longbow'), item('arrow', 20))),
        choice('equipment-2', bundle(anyWeapon('martial', 1), item('shield')), anyWeapon('martial', 2)),
        choice('equipment-3', bundle(item('crossbow-light'), item('crossbow-bolt', 20)), item('handaxe', 2)),
        choice('equipment-4', item('dungeoneers-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '5d4', times: 10 },
  },
  monk: {
    saves: ['str', 'dex'],
    proficiencies: [
      weapon('simple'),
      weapon('shortsword'),
      chooseSkills('skills', 2, ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth']),
      chooseTools('tools', 1, [...ARTISAN_TOOLS, ...INSTRUMENTS]),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'dex', min: 13 }, { ability: 'wis', min: 13 }]],
      proficiencies: [weapon('simple'), weapon('shortsword')],
    },
    spellcasting: null,
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('dart', 10)],
      choices: [
        choice('equipment-1', item('shortsword'), anyWeapon('simple', 1)),
        choice('equipment-2', item('dungeoneers-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '5d4', times: 1 },
  },
  paladin: {
    saves: ['wis', 'cha'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('heavy'),
      armor('shield'),
      weapon('simple'),
      weapon('martial'),
      chooseSkills('skills', 2, ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion']),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'str', min: 13 }, { ability: 'cha', min: 13 }]],
      proficiencies: [armor('light'), armor('medium'), armor('shield'), weapon('simple'), weapon('martial')],
    },
    spellcasting: {
      ability: 'cha',
      factor: 'half',
      startsAt: 2,
      list: 'paladin',
      cantripsKnown: null,
      spellsKnown: null,
      prepares: 'abilityPlusHalfLevel',
      ritual: false,
      focus: 'a holy symbol',
    },
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('chain-mail'), category('holy-symbol')],
      choices: [
        choice('equipment-1', bundle(anyWeapon('martial', 1), item('shield')), anyWeapon('martial', 2)),
        choice('equipment-2', item('javelin', 5), anyWeapon('simple', 1, 'melee')),
        choice('equipment-3', item('priests-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '5d4', times: 10 },
  },
  ranger: {
    saves: ['str', 'dex'],
    proficiencies: [
      armor('light'),
      armor('medium'),
      armor('shield'),
      weapon('simple'),
      weapon('martial'),
      chooseSkills('skills', 3, RANGER_SKILLS),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'dex', min: 13 }, { ability: 'wis', min: 13 }]],
      proficiencies: [
        armor('light'),
        armor('medium'),
        armor('shield'),
        weapon('simple'),
        weapon('martial'),
        chooseSkills('multiclass-skill', 1, RANGER_SKILLS),
      ],
    },
    spellcasting: {
      ability: 'wis',
      factor: 'half',
      startsAt: 2,
      list: 'ranger',
      cantripsKnown: null,
      spellsKnown: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
      prepares: null,
      ritual: false,
      focus: null,
    },
    subclassLevel: 3,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('longbow'), item('arrow', 20)],
      choices: [
        choice('equipment-1', item('scale-mail'), item('leather-armor')),
        choice('equipment-2', item('shortsword', 2), anyWeapon('simple', 2, 'melee')),
        choice('equipment-3', item('dungeoneers-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '5d4', times: 10 },
  },
  rogue: {
    saves: ['dex', 'int'],
    proficiencies: [
      armor('light'),
      weapon('simple'),
      weapon('longsword'),
      weapon('rapier'),
      weapon('shortsword'),
      weapon('crossbow-hand'),
      tool('thieves-tools'),
      chooseSkills('skills', 4, ROGUE_SKILLS),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'dex', min: 13 }]],
      proficiencies: [armor('light'), tool('thieves-tools'), chooseSkills('multiclass-skill', 1, ROGUE_SKILLS)],
    },
    spellcasting: null,
    subclassLevel: 3,
    asiLevels: [4, 8, 10, 12, 16, 19],
    startingEquipment: {
      fixed: [item('leather-armor'), item('dagger', 2), item('thieves-tools')],
      choices: [
        choice('equipment-1', item('rapier'), item('shortsword')),
        choice('equipment-2', bundle(item('shortbow'), item('quiver'), item('arrow', 20)), item('shortsword')),
        choice('equipment-3', item('burglars-pack'), item('dungeoneers-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '4d4', times: 10 },
  },
  sorcerer: {
    saves: ['con', 'cha'],
    proficiencies: [
      weapon('dagger'),
      weapon('dart'),
      weapon('sling'),
      weapon('quarterstaff'),
      weapon('crossbow-light'),
      chooseSkills('skills', 2, ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion']),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'cha', min: 13 }]],
      proficiencies: [],
    },
    spellcasting: {
      ability: 'cha',
      factor: 'full',
      startsAt: 1,
      list: 'sorcerer',
      cantripsKnown: [4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
      spellsKnown: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
      prepares: null,
      ritual: false,
      focus: 'an arcane focus',
    },
    subclassLevel: 1,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('dagger', 2)],
      choices: [
        choice('equipment-1', bundle(item('crossbow-light'), item('crossbow-bolt', 20)), anyWeapon('simple', 1)),
        choice('equipment-2', item('component-pouch'), category('arcane-focus')),
        choice('equipment-3', item('dungeoneers-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '3d4', times: 10 },
  },
  warlock: {
    saves: ['wis', 'cha'],
    proficiencies: [
      armor('light'),
      weapon('simple'),
      chooseSkills('skills', 2, [
        'arcana',
        'deception',
        'history',
        'intimidation',
        'investigation',
        'nature',
        'religion',
      ]),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'cha', min: 13 }]],
      proficiencies: [armor('light'), weapon('simple')],
    },
    spellcasting: {
      ability: 'cha',
      factor: 'pact',
      startsAt: 1,
      list: 'warlock',
      cantripsKnown: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
      spellsKnown: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
      prepares: null,
      ritual: false,
      focus: 'an arcane focus',
    },
    subclassLevel: 1,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('dagger', 2), item('leather-armor'), anyWeapon('simple', 1)],
      choices: [
        choice('equipment-1', bundle(item('crossbow-light'), item('crossbow-bolt', 20)), anyWeapon('simple', 1)),
        choice('equipment-2', item('component-pouch'), category('arcane-focus')),
        choice('equipment-3', item('scholars-pack'), item('dungeoneers-pack')),
      ],
    },
    startingGold: { dice: '4d4', times: 10 },
  },
  wizard: {
    saves: ['int', 'wis'],
    proficiencies: [
      weapon('dagger'),
      weapon('dart'),
      weapon('sling'),
      weapon('quarterstaff'),
      weapon('crossbow-light'),
      chooseSkills('skills', 2, ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion']),
    ],
    multiclass: {
      prerequisites: [[{ ability: 'int', min: 13 }]],
      proficiencies: [],
    },
    spellcasting: {
      ability: 'int',
      factor: 'full',
      startsAt: 1,
      list: 'wizard',
      cantripsKnown: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
      spellsKnown: null,
      prepares: 'abilityPlusLevel',
      ritual: true,
      focus: 'an arcane focus',
      book: { start: 6, perLevel: 2 },
    },
    subclassLevel: 2,
    asiLevels: [4, 8, 12, 16, 19],
    startingEquipment: {
      fixed: [item('spellbook')],
      choices: [
        choice('equipment-1', item('quarterstaff'), item('dagger')),
        choice('equipment-2', item('component-pouch'), category('arcane-focus')),
        choice('equipment-3', item('scholars-pack'), item('explorers-pack')),
      ],
    },
    startingGold: { dice: '4d4', times: 10 },
  },
};
