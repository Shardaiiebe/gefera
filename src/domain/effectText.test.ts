import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { EFFECT_KINDS, type Effect } from './effects';
import { effectSummary, valueText, type EffectNames } from './effectText';

const t = i18n.t;

const NAMES: Record<string, string> = {
  'thieves-tools': "Thieves' tools",
  elvish: 'Elvish',
  'crossbow-hand': 'Crossbow, hand',
  'hellish-rebuke': 'Hellish rebuke',
  darkness: 'Darkness',
  fireball: 'Fireball',
  wizard: 'Wizard',
  'forge-friends': 'Forge Friends',
  'eldritch-blast': 'Eldritch blast',
};

const names: EffectNames = {
  // Wizard is a class, so a lookup that leaves out classes misses it.
  entry: (types, slug) =>
    slug === 'wizard' && !(typeof types === 'string' ? [types] : types).includes('class') ? slug : (NAMES[slug] ?? slug.replaceAll('-', ' ')),
  own: 'Rage',
  state: (reference) => (reference === '#song' ? 'Steel Dance' : reference === 'tide-riptide#riptide' ? 'Riptide' : null),
  creature: (reference) => (reference === 'houndwarden#hound' ? 'Trail Hound' : reference === 'wild-shape#beast-shape' ? 'Wild Shape' : null),
};

const perLevel = (steps: Record<number, number>) => {
  const values: number[] = [];
  let current = 0;
  for (let level = 1; level <= 20; level += 1) {
    current = steps[level] ?? current;
    values.push(current);
  }
  return values;
};

const SUMMARIES: [Effect, string][] = [
  [{ kind: 'proficiency', type: 'skill', skill: 'stealth' }, 'Proficient in Stealth'],
  [{ kind: 'proficiency', type: 'skill', skill: 'stealth', level: 'expertise' }, 'Expertise in Stealth'],
  [{ kind: 'proficiency', type: 'save', ability: 'dex' }, 'Proficient in Dexterity saves'],
  [{ kind: 'proficiency', type: 'tool', tool: 'thieves-tools' }, "Proficient with Thieves' tools"],
  [{ kind: 'proficiency', type: 'language', language: 'elvish' }, 'Knows Elvish'],
  [{ kind: 'proficiency', type: 'armor', armor: 'light' }, 'Proficient with light armour'],
  [{ kind: 'proficiency', type: 'armor', armor: 'shield' }, 'Proficient with shields'],
  [{ kind: 'proficiency', type: 'weapon', weapon: 'martial' }, 'Proficient with martial weapons'],
  [{ kind: 'proficiency', type: 'weapon', weapon: 'crossbow-hand' }, 'Proficient with Crossbow, hand'],
  [{ kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 2 }, of: { type: 'skill', from: 'any' } }, 'Pick 2 skills'],
  [
    {
      kind: 'choose',
      id: 'cantrips',
      count: { kind: 'perLevel', values: perLevel({ 1: 2, 4: 3, 10: 4 }) },
      of: { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' },
    },
    'Pick cantrips: 2 to 4 by level',
  ],
  [{ kind: 'abilityBonus', ability: 'dex', bonus: 2 }, '+2 Dexterity'],
  [{ kind: 'abilityBonus', ability: 'int', bonus: -1 }, '-1 Intelligence'],
  [{ kind: 'abilityBonus', ability: 'str', bonus: 4, max: 24 }, '+4 Strength, up to 24'],
  [{ kind: 'abilityMinimum', ability: 'str', value: 19 }, 'Strength at least 19'],
  [{ kind: 'speed', mode: 'walk', set: 30 }, 'Walking speed 30 ft'],
  [{ kind: 'speed', mode: 'climb', set: 'walk' }, 'Climbing speed equal to walking speed'],
  [{ kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 10 }, when: 'noHeavyArmor' }, 'Walking speed +10 ft · Not wearing heavy armour'],
  [
    { kind: 'speed', mode: 'walk', bonus: { kind: 'perLevel', values: perLevel({ 2: 10, 6: 15, 10: 20 }) } },
    'Walking speed, feet added: 10 to 20 by level',
  ],
  [{ kind: 'speed', mode: 'fly', bonus: { kind: 'abilityModifier', ability: 'wis' } }, 'Flying speed, feet added: Wisdom modifier'],
  [{ kind: 'sense', sense: 'darkvision', range: 60 }, 'Darkvision 60 ft'],
  [{ kind: 'sense', sense: 'darkvision', range: 60, bonus: 30 }, 'Darkvision 60 ft, or 30 ft more if it has the sense already'],
  [
    { kind: 'resource', id: 'luck-points', name: 'Luck points', max: { kind: 'fixed', value: 3 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
    'Luck points: 3',
  ],
  [{ kind: 'state', id: 'raging', name: 'Raging' }, 'State: Raging'],
  [{ kind: 'state', id: 'raging', name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] }, 'State: Raging · 1 minute'],
  [
    {
      kind: 'resource',
      id: 'rage',
      name: 'Rage',
      max: { kind: 'perLevel', values: [2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 0] },
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    },
    'Rage: 2 to 6 by level, no limit from level 20',
  ],
  [{ kind: 'bonus', to: 'ac', value: { kind: 'abilityModifier', ability: 'int', min: 1 }, state: '#song' }, 'Armour class + Intelligence modifier, at least 1 · While Steel Dance'],
  [{ kind: 'bonus', to: 'attack', weapon: 'ranged', value: { kind: 'fixed', value: 2 } }, 'To hit with ranged weapons +2'],
  [{ kind: 'bonus', to: 'maxHitPoints', value: { kind: 'level' } }, 'Max HP + level'],
  [{ kind: 'advantage', on: 'skill', skill: 'stealth', when: 'noArmor' }, 'Advantage on Stealth checks · Wearing no armour'],
  [{ kind: 'advantage', on: 'check', ability: 'str', state: '#raging', when: 'noHeavyArmor' }, 'Advantage on Strength checks · Not wearing heavy armour · While Raging'],
  [{ kind: 'action', type: 'bonus', name: 'Second Wind', uses: '#second-wind' }, 'Bonus action: Second Wind'],
  [
    {
      kind: 'spells',
      ability: 'cha',
      spells: [
        { spell: 'hellish-rebuke', prepared: 'known' },
        { spell: 'darkness', prepared: 'known', from: 5 },
      ],
    },
    'Spells: Hellish rebuke, Darkness · Cast with Charisma',
  ],
  [
    {
      kind: 'spells',
      ability: 'spellcasting',
      spells: [
        { spell: 'fireball', prepared: 'always' },
        { spell: 'darkness', prepared: 'always', from: 5 },
      ],
    },
    'Always prepared: Fireball, Darkness',
  ],
  [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'fireball', prepared: 'always' }, { spell: 'darkness', prepared: 'known' }] }, 'Spells: Fireball, Darkness'],
  [{ kind: 'bonus', to: 'cantripDamage', value: { kind: 'abilityModifier', ability: 'wis' } }, 'Cantrip damage + Wisdom modifier'],
  [{ kind: 'spellList', spells: ['fireball'], lists: ['wizard'] }, 'Spell list adds Fireball, Wizard spells'],
  [{ kind: 'feature', feature: 'forge-friends' }, 'Grants Forge Friends'],
  [{ kind: 'armorClass', base: 10, add: ['dex', 'con'], shield: true, when: 'noArmor' }, 'Armour class 10 + Dexterity + Constitution without armour'],
  [{ kind: 'armorClass', base: 10, add: ['dex', 'wis'], shield: false, when: 'noArmorNoShield' }, 'Armour class 10 + Dexterity + Wisdom without armour or shield'],
  [{ kind: 'armorClass', base: 13, add: ['dex'], shield: false, when: 'noArmor' }, 'Armour class 13 + Dexterity without armour or shield'],
  [{ kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } }, 'Armour class +1'],
  [{ kind: 'bonus', to: 'save', ability: 'wis', value: { kind: 'fixed', value: 1 } }, 'Wisdom saves +1'],
  [{ kind: 'bonus', to: 'skill', skill: 'perception', value: { kind: 'proficiencyBonus' } }, 'Perception checks + proficiency bonus'],
  [{ kind: 'bonus', to: 'damage', weapon: 'melee', value: { kind: 'fixed', value: 2 }, state: '#raging' }, 'Damage with melee weapons +2 · While Raging'],
  [{ kind: 'bonus', to: 'spellDamage', spell: 'eldritch-blast', value: { kind: 'abilityModifier', ability: 'cha' } }, 'Eldritch blast damage + Charisma modifier'],
  [{ kind: 'bonus', to: 'spellDamage', school: 'evocation', value: { kind: 'abilityModifier', ability: 'int' } }, 'Evocation spell damage + Intelligence modifier'],
  [{ kind: 'bonus', to: 'spellHealing', value: { kind: 'fixed', value: 2 }, plusSpellLevel: true }, 'Spell healing +2 + spell level'],
  [{ kind: 'action', type: 'bonus', uses: '#rage', starts: '#raging' }, 'Bonus action: Rage'],
  [{ kind: 'action', type: 'action', name: 'Steer the current' }, 'Action: Steer the current'],
  [{ kind: 'resistance', damage: 'fire' }, 'Resistant to fire'],
  [{ kind: 'resistance', damage: 'bludgeoning', state: 'rage#raging' }, 'Resistant to bludgeoning · While Raging'],
  [{ kind: 'ignoresResistance', damage: 'fire', on: 'spells' }, 'Spells ignore resistance to fire'],
  [{ kind: 'maxHealingDice' }, 'Healing spell dice count at their highest'],
  [{ kind: 'quietArmor', category: 'medium' }, 'No Stealth disadvantage in medium armour'],
  [{ kind: 'criticalRange', min: 19 }, 'Critical hit on 19 or higher'],
  [{ kind: 'criticalDice', count: { kind: 'fixed', value: 1 } }, '1 more weapon die on a melee critical hit'],
  [{ kind: 'criticalDice', count: { kind: 'perLevel', values: perLevel({ 9: 1, 13: 2, 17: 3 }) } }, 'More weapon dice on a melee critical hit: 1 to 3 by level'],
  [{ kind: 'hitDieMinimum' }, 'Each Hit Die heals at least twice the Constitution modifier, and at least 2'],
  [{ kind: 'immunity', to: 'poisoned' }, 'Immune to poisoned'],
  [{ kind: 'immunity', to: 'fire', when: 'conscious' }, 'Immune to fire · Conscious'],
  [{ kind: 'advantage', on: 'save', against: 'against being charmed' }, 'Advantage on saves against being charmed'],
  [{ kind: 'disadvantage', on: 'skill', skill: 'stealth' }, 'Disadvantage on Stealth checks'],
  [{ kind: 'note', label: 'Glow', perLevel: ['Sheds light.'] }, 'Glow: Sheds light.'],
  [{ kind: 'note', label: 'Sneak Attack', perLevel: ['1d6', '1d6', '2d6', '2d6', '3d6'] }, 'Sneak Attack: 1d6 to 3d6'],
  [{ kind: 'naturalWeapon', name: 'Bite', damage: { dice: '1d8', type: 'piercing' } }, 'Bite 1d8 piercing'],
  [{ kind: 'naturalWeapon', name: 'Spectral arm', damage: { dice: 'martialArts', type: 'force' }, unarmed: true }, 'Spectral arm Martial Arts die force'],
  [{ kind: 'swap', of: 'cantrips', at: 'eachLevel' }, 'Replace a cantrip'],
  [{ kind: 'swap', of: 'fighting-style#style', at: 'asiLevels' }, 'Replace a pick of fighting style'],
  [{ kind: 'swap', of: 'wizard#cantrips', at: 'eachLevel' }, 'Replace a pick of Wizard'],
  [{ kind: 'feature', feature: 'forge-friends', from: 3 }, 'Grants Forge Friends · From level 3'],
  [{ kind: 'note', label: 'Hood up', perLevel: ['Hard to see.'], state: '#hood-up' }, 'Hood up: Hard to see. · While Hood up'],
  [{ kind: 'note', label: 'Hood up', perLevel: ['Hard to see.'], line: 'Hide', state: '#hood-up' }, 'Hood up: Hard to see. · Goes with Hide · While Hood up'],
  [
    { kind: 'action', type: 'bonus', name: 'Change look', unlessState: 'tide-riptide#riptide' },
    'Bonus action: Change look · Not while Riptide',
  ],
  [{ kind: 'action', type: 'bonus', name: 'Hide', state: '#song', unlessState: '#hood-down' }, 'Bonus action: Hide · While Steel Dance · Not while Hood down'],
  [{ kind: 'stateChange', of: 'tide-riptide#riptide', lasts: '10 minutes' }, 'Riptide lasts 10 minutes'],
  [
    { kind: 'stateChange', of: 'tide-riptide#riptide', lasts: '10 minutes', drops: ['Steer the current', 'Look'], from: 3 },
    'Riptide lasts 10 minutes · Without Steer the current, Look · From level 3',
  ],
  [{ kind: 'stateChange', of: 'gone#shadow-form', lasts: '1 hour' }, 'Shadow form lasts 1 hour'],
  [{ kind: 'companion', id: 'clockwork-guard', name: 'Clockwork Guard', role: 'companion', creatures: { slugs: ['clockwork-guard'] } }, 'Companion: Clockwork Guard'],
  [
    { kind: 'companion', id: 'shadow', name: 'Shadow', role: 'summon', creatures: { slugs: ['loose-shadow'] }, state: '#rising-tide' },
    'Summon: Shadow · While Rising tide',
  ],
  [
    { kind: 'creatureRule', on: '#companion', rule: 'proficiencyBonus', to: ['armorClass', 'attacks', 'damage'] },
    'Companion adds your proficiency bonus to armour class, attacks and damage',
  ],
  [
    { kind: 'creatureRule', on: '#companion', rule: 'proficiencyBonus', to: ['allSaves', 'abilityChecks'] },
    'Companion adds your proficiency bonus to all saving throws and ability checks',
  ],
  [{ kind: 'creatureRule', on: '#companion', rule: 'minHitPoints', value: { kind: 'level', times: 4 } }, 'Companion has at least 4 × level hit points'],
  [{ kind: 'creatureRule', on: '#steed', rule: 'minScore', ability: 'int', value: 6 }, 'Steed has Intelligence at least 6'],
  [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'magicalAttacks', from: 6 }, 'Attacks of Wild shape count as magical · From level 6'],
  [{ kind: 'creatureRule', on: '#companion', rule: 'attacksPerAction', count: 2 }, 'Companion attacks 2 times in an Attack action'],
  [{ kind: 'creatureRule', on: '#familiar', rule: 'noAttacks' }, "Familiar can't attack"],
  [{ kind: 'creatureRule', on: '#familiar', rule: 'types', types: ['celestial', 'fey', 'fiend'] }, 'Familiar can be celestial, fey or fiend'],
  [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'widen', creatures: { maxChallenge: ['1'] } }, 'More creatures for Wild shape'],
  [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'canCast' }, 'Wild shape can cast spells'],
  [{ kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'reactionAttack' }, 'Familiar can make one attack as a reaction'],
  [{ kind: 'creatureRule', on: 'houndwarden#hound', rule: 'magicalAttacks' }, 'Attacks of Trail Hound count as magical'],
  [{ kind: 'creatureRule', on: 'wild-shape#beast-shape', rule: 'canCast' }, 'Wild Shape can cast spells'],
];

describe('effectSummary', () => {
  it.each(SUMMARIES.map(([effect, text]) => [text, effect] as const))('reads "%s"', (text, effect) => {
    expect(effectSummary(effect, names, t)).toBe(text);
  });

  it('has a line for every kind', () => {
    expect(new Set(SUMMARIES.map(([effect]) => effect.kind))).toEqual(new Set(EFFECT_KINDS));
  });
});

describe('valueText', () => {
  it.each<[Parameters<typeof valueText>[0], string]>([
    [{ kind: 'fixed', value: 3 }, '3'],
    [{ kind: 'perLevel', values: [2] }, '2'],
    [{ kind: 'abilityModifier', ability: 'wis', min: 1 }, 'Wisdom modifier, at least 1'],
    [{ kind: 'abilityModifier', ability: 'cha', plus: -1 }, 'Charisma modifier - 1'],
    [{ kind: 'abilityModifier', ability: 'cha', plus: 2 }, 'Charisma modifier + 2'],
    [{ kind: 'level', times: 5 }, '5 × level'],
    [{ kind: 'level', divide: 2, round: 'up', min: 1 }, 'half level rounded up, at least 1'],
    [{ kind: 'level', divide: 3 }, 'a third of level'],
    [{ kind: 'proficiencyBonus', times: 2 }, '2 × proficiency bonus'],
    [{ kind: 'proficiencyBonus', divide: 2 }, 'half proficiency bonus'],
  ])('reads %j as "%s"', (value, text) => {
    expect(valueText(value, t)).toBe(text);
  });
});
