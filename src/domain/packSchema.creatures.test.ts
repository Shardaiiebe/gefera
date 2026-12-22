import { describe, expect, it } from 'vitest';
import { CHALLENGE_RATINGS } from './creature';
import { HOMEBREW_PACK_ID, PACK_LIMITS, type HomebrewEntry, type PackFile } from './pack';
import { CREATURE_LIMITS, isStorableHomebrewEntry, parsePack } from './packSchema';
import { testCreature, testPack } from './testPacks';

type Json = Record<string, unknown>;

const INVALID = { ok: false, reason: 'invalid' };

function packJson(): Json {
  return JSON.parse(JSON.stringify(testPack())) as Json;
}

function parse(pack: Json) {
  return parsePack(JSON.stringify(pack));
}

function creatureJson(change: Json = {}): Json {
  return { ...(JSON.parse(JSON.stringify(testCreature())) as Json), ...change };
}

function withCreature(change: Json): Json {
  const pack = packJson();
  return { ...pack, entries: { ...(pack.entries as Json), creatures: [creatureJson(change)] } };
}

function parsedCreature(change: Json) {
  const result = parse(withCreature(change));
  return result.ok ? result.pack.entries.creatures[0] : undefined;
}

function withFeatureEffects(effects: Json[]): Json {
  const pack = packJson();
  const entries = pack.entries as Record<string, Json[]>;
  return { ...pack, entries: { ...entries, features: [{ ...entries.features?.[0], effects }] } };
}

function withSpell(change: Json): Json {
  const pack = packJson();
  const entries = pack.entries as Record<string, Json[]>;
  return { ...pack, entries: { ...entries, spells: [{ ...entries.spells?.[0], ...change }] } };
}

function withoutCreatures(entries: Json): Json {
  return Object.fromEntries(Object.entries(entries).filter(([key]) => key !== 'creatures'));
}

const attack = (change: Json): Json => ({ ...(creatureJson().attacks as Json[])[0], ...change });

const FAMILIAR: Json = { kind: 'companion', id: 'familiar', name: 'Familiar', role: 'familiar', creatures: { slugs: ['bat', 'cat'] } };
const WILD_SHAPE: Json = {
  kind: 'state',
  id: 'wild-shape',
  name: 'Wild Shape',
  pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'], maxChallenge: ['1/4', '1/4', '1/4', '1/2'], swimFrom: 4, flyFrom: 8 } } },
  endsOn: ['zeroHitPoints'],
};

describe('pack format 4', () => {
  it('reads a format 3 or format 2 pack without creatures as having none', () => {
    const pack = packJson();
    const entries = withoutCreatures(pack.entries as Json);
    for (const formatVersion of [2, 3]) {
      const result = parse({ ...pack, formatVersion, entries });
      expect(result.ok && result.pack.formatVersion).toBe(4);
      expect(result.ok && result.pack.entries.creatures).toEqual([]);
    }
  });

  it('reads a format 3 pack holding creatures and a companion as format 4, as a stored header can lag behind', () => {
    const pack = packJson();
    const entries = pack.entries as Record<string, Json[]>;
    const features = [{ ...entries.features?.[0], effects: [FAMILIAR] }];
    const result = parse({ ...pack, formatVersion: 3, entries: { ...entries, features } });
    expect(result.ok && result.pack.formatVersion).toBe(4);
    expect(result.ok && result.pack.entries.creatures).toEqual([testCreature()]);
    expect(result.ok && result.pack.entries.features[0]?.effects).toEqual([FAMILIAR]);
  });

  it('reads a format 4 pack without a creatures list as having none', () => {
    const pack = packJson();
    const entries = withoutCreatures(pack.entries as Json);
    const result = parse({ ...pack, entries });
    expect(result.ok && result.pack.entries.creatures).toEqual([]);
  });

  it('round-trips a creature', () => {
    expect(parsePack(JSON.stringify(testPack()))).toEqual({ ok: true, pack: testPack() });
    expect(parse(withCreature({})).ok).toBe(true);
  });

  it('round-trips every optional part of a stat block', () => {
    const full = {
      swarm: 'tiny',
      armorClass: { value: { base: 13, plus: [{ kind: 'proficiencyBonus' }] }, note: null },
      hitPoints: { average: { base: 5, plus: [{ kind: 'classLevel', times: 5 }] }, dice: { die: 'd8', count: { base: 0, plus: [{ kind: 'classLevel' }] } } },
      speed: { walk: 0, fly: 60, swim: 30, climb: 20, burrow: 10, hover: true },
      saves: [{ ability: 'dex', bonus: { base: 1, plus: [{ kind: 'proficiencyBonus' }] } }],
      skills: [{ skill: 'perception', bonus: { base: 4, plus: [{ kind: 'proficiencyBonus', times: 2 }] } }],
      senses: [
        { sense: 'darkvision', range: 60 },
        { sense: 'blindsight', range: 10 },
      ],
      passivePerception: { base: 10, plus: [{ kind: 'proficiencyBonus', times: 2 }] },
      languages: 'understands the languages you speak',
      challenge: null,
      proficiencyBonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }] },
      vulnerabilities: ['radiant'],
      resistances: ['bludgeoning, piercing, and slashing from nonmagical attacks'],
      immunities: ['poison'],
      conditionImmunities: ['charmed', 'exhaustion'],
      attacks: [
        attack({
          name: 'Force-Empowered Rend',
          toHit: { base: 0, plus: [{ kind: 'spellAttack' }] },
          ability: null,
          damage: [{ dice: '1d8', bonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }, { kind: 'abilityModifier', ability: 'int' }] }, type: 'force' }],
          text: null,
        }),
        attack({ name: 'Flame Seed', type: 'ranged', reach: null, range: { normal: 60, long: null }, damage: [{ dice: null, bonus: 1, type: 'fire' }] }),
        attack({ name: 'Shortbow', type: 'ranged', reach: null, range: { normal: 80, long: 320 }, damage: [] }),
      ],
      actions: [
        { name: 'Scare', text: 'One creature must make a saving throw.', uses: { kind: 'perDay', count: 1 }, timing: 'action' },
        { name: 'Whirlwind', text: 'Each creature in the area.', uses: { kind: 'recharge', min: 4 }, timing: 'action' },
        { name: 'Repair', text: 'It mends.', uses: { kind: 'rest', count: 3, rest: 'long' }, timing: 'action' },
        { name: 'Fey Step', text: 'It teleports.', uses: null, timing: 'bonusAction' },
        { name: 'Deflect Attack', text: 'It imposes disadvantage.', uses: null, timing: 'reaction' },
      ],
    };
    expect(parsedCreature(full)).toEqual(creatureJson(full));
  });

  it('takes a null alignment for a stat block that prints none, but not a missing one', () => {
    expect(parsedCreature({ alignment: null })?.alignment).toBeNull();
    expect(parse(withCreature({ alignment: undefined }))).toEqual(INVALID);
  });

  it('takes every challenge rating from 0 to 30 and nothing else', () => {
    expect(CHALLENGE_RATINGS).toHaveLength(34);
    for (const challenge of CHALLENGE_RATINGS) {
      expect(parsedCreature({ challenge })?.challenge).toBe(challenge);
    }
    expect(parse(withCreature({ challenge: '1/3' }))).toEqual(INVALID);
    expect(parse(withCreature({ challenge: 2 }))).toEqual(INVALID);
  });

  it.each<[string, Json]>([
    ['an unknown size', { size: 'colossal' }],
    ['an unknown creature type', { creatureType: 'swarm' }],
    ['a score of 31', { scores: { str: 31, dex: 15, con: 12, int: 3, wis: 12, cha: 6 } }],
    ['a missing score', { scores: { str: 12, dex: 15, con: 12, int: 3, wis: 12 } }],
    ['effects', { effects: [{ kind: 'note', label: 'A', perLevel: ['b'] }] }],
    ['a hit die of d3', { hitPoints: { average: 4, dice: { die: 'd3', count: 1 } } }],
    ['0 hit points', { hitPoints: { average: 0, dice: null } }],
    ['an armour class above the limit', { armorClass: { value: CREATURE_LIMITS.armorClass.max + 1, note: null } }],
    ['an empty alignment', { alignment: '' }],
    ['an unknown condition', { conditionImmunities: ['tired'] }],
    ['damage dice with their bonus', { attacks: [attack({ damage: [{ dice: '2d4+2', bonus: 0, type: 'piercing' }] })] }],
    ['an unknown term', { armorClass: { value: { base: 12, plus: [{ kind: 'characterLevel' }] }, note: null } }],
    ['a number with no terms', { armorClass: { value: { base: 12, plus: [] }, note: null } }],
    ['a term above its times', { armorClass: { value: { base: 12, plus: [{ kind: 'classLevel', times: CREATURE_LIMITS.termTimes.max + 1 }] }, note: null } }],
    ['a spell level term above 9th', { armorClass: { value: { base: 11, plus: [{ kind: 'spellLevel', above: 10 }] }, note: null } }],
    ['a negative base with terms where a plain number cannot be negative', { armorClass: { value: { base: -1, plus: [{ kind: 'proficiencyBonus' }] }, note: null } }],
    ['a recharge of 7', { actions: [{ name: 'Breath', text: 'Fire.', uses: { kind: 'recharge', min: 7 }, timing: 'action' }] }],
    ['an action without its timing', { actions: [{ name: 'Breath', text: 'Fire.', uses: null }] }],
    ['an unknown timing', { actions: [{ name: 'Breath', text: 'Fire.', uses: null, timing: 'legendary' }] }],
    ['an unknown key', { legendary: [] }],
  ])('refuses a creature with %s', (_label, change) => {
    expect(parse(withCreature(change))).toEqual(INVALID);
  });

  it('allows a base of 0 only with terms', () => {
    expect(parsedCreature({ proficiencyBonus: { base: 0, plus: [{ kind: 'proficiencyBonus' }] } })).toBeDefined();
    expect(parse(withCreature({ proficiencyBonus: 0 }))).toEqual(INVALID);
  });

  it('refuses the same term twice in one number, but one ability modifier per ability', () => {
    const twice = { base: 1, plus: [{ kind: 'classLevel' }, { kind: 'classLevel', times: 2 }] };
    expect(parse(withCreature({ armorClass: { value: twice, note: null } }))).toEqual(INVALID);
    const abilities = { base: 1, plus: [{ kind: 'abilityModifier', ability: 'int' }, { kind: 'abilityModifier', ability: 'wis' }] };
    expect(parsedCreature({ armorClass: { value: abilities, note: null } })).toBeDefined();
    const sameAbility = { base: 1, plus: [{ kind: 'abilityModifier', ability: 'int' }, { kind: 'abilityModifier', ability: 'int' }] };
    expect(parse(withCreature({ armorClass: { value: sameAbility, note: null } }))).toEqual(INVALID);
  });

  it('refuses flat damage of 0 or less, or from the owner alone without a base, only when it has no dice', () => {
    expect(parse(withCreature({ attacks: [attack({ damage: [{ dice: null, bonus: 0, type: 'piercing' }] })] }))).toEqual(INVALID);
    expect(parse(withCreature({ attacks: [attack({ damage: [{ dice: null, bonus: -1, type: 'piercing' }] })] }))).toEqual(INVALID);
    expect(parsedCreature({ attacks: [attack({ damage: [{ dice: '1d4', bonus: -1, type: 'piercing' }] })] })).toBeDefined();
    const owner = { base: 0, plus: [{ kind: 'proficiencyBonus' }] };
    expect(parsedCreature({ attacks: [attack({ damage: [{ dice: null, bonus: owner, type: 'fire' }] })] })).toBeDefined();
  });

  it('takes damage dice of 1 to 99 dice of a d4 to a d20', () => {
    const dice = (value: string) => withCreature({ attacks: [attack({ damage: [{ dice: value, bonus: 0, type: 'fire' }] })] });
    for (const value of ['1d4', '2d6', '10d10', '99d20']) {
      expect(parse(dice(value)).ok).toBe(true);
    }
    for (const value of ['1dd4', '100d6', '0d6', '1d100', '1d3', 'd6', '6']) {
      expect(parse(dice(value))).toEqual(INVALID);
    }
  });

  it('refuses a melee attack without a reach or with a range, and a ranged one the other way round', () => {
    expect(parse(withCreature({ attacks: [attack({ reach: null })] }))).toEqual(INVALID);
    expect(parse(withCreature({ attacks: [attack({ range: { normal: 20, long: 60 } })] }))).toEqual(INVALID);
    expect(parse(withCreature({ attacks: [attack({ type: 'ranged' })] }))).toEqual(INVALID);
    expect(parse(withCreature({ attacks: [attack({ type: 'ranged', reach: null, range: null })] }))).toEqual(INVALID);
  });

  it("takes no ability exactly when the owner's spell attack makes the to-hit", () => {
    const spellAttack = { base: 0, plus: [{ kind: 'spellAttack' }] };
    expect(parsedCreature({ attacks: [attack({ toHit: spellAttack, ability: null })] })).toBeDefined();
    expect(parse(withCreature({ attacks: [attack({ toHit: spellAttack, ability: 'dex' })] }))).toEqual(INVALID);
    expect(parse(withCreature({ attacks: [attack({ ability: null })] }))).toEqual(INVALID);
    const proficiency = { base: 2, plus: [{ kind: 'proficiencyBonus' }] };
    expect(parse(withCreature({ attacks: [attack({ toHit: proficiency, ability: null })] }))).toEqual(INVALID);
    expect(parsedCreature({ attacks: [attack({ toHit: proficiency, ability: 'str' })] })).toBeDefined();
  });

  it("takes a swarm's reach of 0, but no range below 5 ft", () => {
    expect(parsedCreature({ attacks: [attack({ reach: 0 })] })?.attacks[0]?.reach).toBe(0);
    const ranged = (normal: number) => attack({ type: 'ranged', reach: null, range: { normal, long: null } });
    expect(parsedCreature({ attacks: [ranged(5)] })).toBeDefined();
    expect(parse(withCreature({ attacks: [ranged(0)] }))).toEqual(INVALID);
  });

  it('reads an attack without uses as having none, and keeps the uses it has', () => {
    const bite = Object.fromEntries(Object.entries(attack({})).filter(([key]) => key !== 'uses'));
    expect(parsedCreature({ attacks: [bite] })?.attacks[0]?.uses).toBeNull();
    const web = attack({ name: 'Web', type: 'ranged', reach: null, range: { normal: 30, long: 60 }, damage: [], uses: { kind: 'recharge', min: 5 } });
    expect(parsedCreature({ attacks: [web] })?.attacks[0]).toEqual(web);
    expect(parse(withCreature({ attacks: [attack({ uses: { kind: 'recharge', min: 1 } })] }))).toEqual(INVALID);
  });

  it('refuses a long range that is not past the normal one', () => {
    const ranged = (long: number) => attack({ type: 'ranged', reach: null, range: { normal: 80, long } });
    expect(parse(withCreature({ attacks: [ranged(80)] }))).toEqual(INVALID);
    expect(parsedCreature({ attacks: [ranged(81)] })).toBeDefined();
  });

  it('refuses hovering without a flying speed', () => {
    expect(parse(withCreature({ speed: { walk: 30, hover: true } }))).toEqual(INVALID);
  });

  it('refuses a save, a skill, a sense, a damage type or a condition listed twice', () => {
    expect(parse(withCreature({ saves: [{ ability: 'dex', bonus: 4 }, { ability: 'dex', bonus: 5 }] }))).toEqual(INVALID);
    expect(parse(withCreature({ skills: [{ skill: 'stealth', bonus: 4 }, { skill: 'stealth', bonus: 5 }] }))).toEqual(INVALID);
    const senses = [
      { sense: 'darkvision', range: 60 },
      { sense: 'darkvision', range: 120 },
    ];
    expect(parse(withCreature({ senses }))).toEqual(INVALID);
    expect(parse(withCreature({ resistances: ['fire', 'fire'] }))).toEqual(INVALID);
    expect(parse(withCreature({ conditionImmunities: ['charmed', 'charmed'] }))).toEqual(INVALID);
  });

  it('counts the stat block prose toward the entry text limit', () => {
    const prose = (creatureJson().attacks as { text: string }[])[0]?.text.length ?? 0;
    const text = (creatureJson().text as { text: string }[])[0]?.text.length ?? 0;
    const traitsOf = (total: number) =>
      Array.from({ length: Math.ceil(total / PACK_LIMITS.paragraphMaxLength) }, (_, index) => ({
        name: 'Trait',
        text: 'a'.repeat(Math.min(PACK_LIMITS.paragraphMaxLength, total - index * PACK_LIMITS.paragraphMaxLength)),
      }));
    const room = PACK_LIMITS.entryTextMax - prose - text;
    expect(parsedCreature({ traits: traitsOf(room) })).toBeDefined();
    expect(parse(withCreature({ traits: traitsOf(room + 1) }))).toEqual(INVALID);
  });

  it('accepts 30 traits, 20 attacks, 20 actions and 3 damage parts, and refuses one more of each', () => {
    const trait = { name: 'T', text: 't' };
    const action = { name: 'A', text: 'a', uses: null, timing: 'action' };
    const part = { dice: '1d4', bonus: 0, type: 'fire' };
    const list = <T>(count: number, item: T) => Array.from({ length: count }, () => item);
    const named = (count: number, item: Json) => Array.from({ length: count }, (_, index) => ({ ...item, name: `${String(item.name)} ${String(index)}` }));
    expect(parsedCreature({ traits: list(PACK_LIMITS.creatureTraitsMax, trait) })).toBeDefined();
    expect(parse(withCreature({ traits: list(PACK_LIMITS.creatureTraitsMax + 1, trait) }))).toEqual(INVALID);
    expect(parsedCreature({ attacks: named(PACK_LIMITS.creatureAttacksMax, attack({})) })).toBeDefined();
    expect(parse(withCreature({ attacks: named(PACK_LIMITS.creatureAttacksMax + 1, attack({})) }))).toEqual(INVALID);
    expect(parsedCreature({ actions: named(PACK_LIMITS.creatureActionsMax, action) })).toBeDefined();
    expect(parse(withCreature({ actions: named(PACK_LIMITS.creatureActionsMax + 1, action) }))).toEqual(INVALID);
    expect(parsedCreature({ attacks: [attack({ damage: list(PACK_LIMITS.creatureDamagePartsMax, part) })] })).toBeDefined();
    expect(parse(withCreature({ attacks: [attack({ damage: list(PACK_LIMITS.creatureDamagePartsMax + 1, part) })] }))).toEqual(INVALID);
  });

  it('refuses an attack or action name used twice across both lists, as a companion counts uses by name', () => {
    const howl = { name: 'Howl', text: 'It howls.', uses: null, timing: 'bonusAction' };
    expect(parsedCreature({ actions: [howl] })).toBeDefined();
    expect(parse(withCreature({ attacks: [attack({}), attack({})] }))).toEqual(INVALID);
    expect(parse(withCreature({ actions: [howl, howl] }))).toEqual(INVALID);
    expect(parse(withCreature({ actions: [{ ...howl, name: 'Bite' }] }))).toEqual(INVALID);
  });

  it('refuses a creature id that does not fit the creatures list', () => {
    expect(parse(withCreature({ id: 'test-pack:beast:wolf' }))).toEqual(INVALID);
  });
});

describe('companions and creature rules', () => {
  it.each<[string, Json[]]>([
    ['a companion', [FAMILIAR]],
    ['a companion of a state', [{ kind: 'state', id: 'twin-image', name: 'Riptide' }, { ...FAMILIAR, role: 'summon', state: '#twin-image' }]],
    ['a companion with every filter part', [{ ...FAMILIAR, creatures: { types: ['beast'], slugs: ['bat'], maxChallenge: ['1/4'], maxSize: 'medium', flyFrom: 8, swimFrom: 4 } }]],
    ['a state with a creature pick', [WILD_SHAPE]],
    ['proficiency bonus on a companion', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'proficiencyBonus', to: ['skills', 'attacks', 'allSaves'] }]],
    ['a minimum of hit points', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'minHitPoints', value: { kind: 'level', times: 4 } }]],
    ['magical attacks from a level', [WILD_SHAPE, { kind: 'creatureRule', on: '#wild-shape', rule: 'magicalAttacks', from: 6 }]],
    ['a minimum score', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'int', value: 6 }]],
    ['a minimum score of 30', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'str', value: 30 }]],
    ['attacks per action', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'attacksPerAction', count: 2 }]],
    ['no attacks', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'noAttacks' }]],
    ['other types', [FAMILIAR, { kind: 'creatureRule', on: '#familiar', rule: 'types', types: ['celestial', 'fey', 'fiend'] }]],
    ['a wider filter', [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'widen', creatures: { maxChallenge: ['1', '1', '1', '1', '1', '2'] } }]],
    ['casting', [{ kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'canCast', from: 18 }]],
    ['one attack as a reaction', [{ kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'reactionAttack' }]],
  ])('round-trips %s', (_label, effects) => {
    const result = parse(withFeatureEffects(effects));
    expect(result.ok && result.pack.entries.features[0]?.effects).toEqual(effects);
  });

  it.each<[string, Json[]]>([
    ['a companion without types or slugs', [{ ...FAMILIAR, creatures: { maxSize: 'small' } }]],
    ['a companion with an unknown role', [{ ...FAMILIAR, role: 'pet' }]],
    ['a companion with a slug twice', [{ ...FAMILIAR, creatures: { slugs: ['bat', 'bat'] } }]],
    ['a companion with a type twice', [{ ...FAMILIAR, creatures: { types: ['beast', 'beast'] } }]],
    ['a challenge table past level 20', [{ ...FAMILIAR, creatures: { types: ['beast'], maxChallenge: Array(21).fill('1') } }]],
    ['a creature pick without types or slugs', [{ ...WILD_SHAPE, pick: { id: 'form', of: { type: 'creature', creatures: {} } } }]],
    ['a companion and a state with one id', [FAMILIAR, { kind: 'state', id: 'familiar', name: 'Familiar' }]],
    ['two companions with one id', [FAMILIAR, FAMILIAR]],
    ['a creature rule without its target', [{ kind: 'creatureRule', rule: 'noAttacks' }]],
    ['a creature rule with a malformed target', [{ kind: 'creatureRule', on: 'familiar', rule: 'noAttacks' }]],
    ['an unknown creature rule', [{ kind: 'creatureRule', on: '#familiar', rule: 'fly' }]],
    ['proficiency bonus to nothing', [{ kind: 'creatureRule', on: '#familiar', rule: 'proficiencyBonus', to: [] }]],
    ['proficiency bonus to one part twice', [{ kind: 'creatureRule', on: '#familiar', rule: 'proficiencyBonus', to: ['damage', 'damage'] }]],
    ['one attack per action', [{ kind: 'creatureRule', on: '#familiar', rule: 'attacksPerAction', count: 1 }]],
    ['a minimum score of 0', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'int', value: 0 }]],
    ['a minimum score of 31', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'int', value: 31 }]],
    ['a minimum score of 5.5', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'int', value: 5.5 }]],
    ['a minimum score without its ability', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', value: 6 }]],
    ['a minimum score of an unknown ability', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'luck', value: 6 }]],
    ['a minimum score without its value', [{ kind: 'creatureRule', on: '#familiar', rule: 'minScore', ability: 'int' }]],
    ['a type twice', [{ kind: 'creatureRule', on: '#familiar', rule: 'types', types: ['fey', 'fey'] }]],
    ['an empty widening', [{ kind: 'creatureRule', on: '#familiar', rule: 'widen', creatures: {} }]],
    ['a rule with a field of another rule', [{ kind: 'creatureRule', on: '#familiar', rule: 'noAttacks', count: 2 }]],
  ])('refuses %s', (_label, effects) => {
    expect(parse(withFeatureEffects(effects))).toEqual(INVALID);
  });

  it('round-trips the creatures a spell summons with the rules it gives them', () => {
    const summons = { id: 'familiar', role: 'familiar', creatures: { slugs: ['bat', 'cat', 'owl'] } };
    const result = parse(withSpell({ summons }));
    expect(result.ok && result.pack.entries.spells[0]?.summons).toEqual(summons);
    const ruled = { ...summons, rules: [{ rule: 'types', types: ['celestial', 'fey', 'fiend'] }, { rule: 'noAttacks' }, { rule: 'minScore', ability: 'int', value: 6 }] };
    const withRules = parse(withSpell({ summons: ruled }));
    expect(withRules.ok && withRules.pack.entries.spells[0]?.summons).toEqual(ruled);
  });

  it.each<[string, Json]>([
    ['no id', { role: 'familiar', creatures: { slugs: ['bat'] } }],
    ['no role', { id: 'familiar', creatures: { slugs: ['bat'] } }],
    ['no types or slugs', { id: 'familiar', role: 'familiar', creatures: {} }],
    ['an empty rule list', { id: 'familiar', role: 'familiar', creatures: { slugs: ['bat'] }, rules: [] }],
    ['a rule with a target', { id: 'familiar', role: 'familiar', creatures: { slugs: ['bat'] }, rules: [{ rule: 'noAttacks', on: '#familiar' }] }],
    ['a rule with a kind', { id: 'familiar', role: 'familiar', creatures: { slugs: ['bat'] }, rules: [{ kind: 'creatureRule', rule: 'noAttacks' }] }],
    ['a minimum score above 30', { id: 'familiar', role: 'familiar', creatures: { slugs: ['bat'] }, rules: [{ rule: 'minScore', ability: 'int', value: 31 }] }],
    [
      'more rules than the limit',
      {
        id: 'familiar',
        role: 'familiar',
        creatures: { slugs: ['bat'] },
        rules: Array.from({ length: PACK_LIMITS.creatureRulesMax + 1 }, () => ({ rule: 'canCast' })),
      },
    ],
  ])('refuses a summons with %s', (_label, summons) => {
    expect(parse(withSpell({ summons }))).toEqual(INVALID);
  });

  it('round-trips the creatures of a line that starts a form, and refuses them on a line that starts nothing', () => {
    const line = { kind: 'action', type: 'action', uses: '#wild-shape-uses', amount: 2, starts: '#wild-shape', creatures: { slugs: ['air-elemental'] } };
    const resource = {
      kind: 'resource',
      id: 'wild-shape-uses',
      name: 'Wild Shape',
      max: { kind: 'fixed', value: 2 },
      recovery: { on: 'shortRest', amount: { kind: 'all' } },
    };
    const effects = [WILD_SHAPE, resource, line];
    const result = parse(withFeatureEffects(effects));
    expect(result.ok && result.pack.entries.features[0]?.effects).toEqual(effects);
    const startsNothing = Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'starts'));
    expect(parse(withFeatureEffects([WILD_SHAPE, resource, startsNothing]))).toEqual(INVALID);
    expect(parse(withFeatureEffects([WILD_SHAPE, resource, { ...line, creatures: {} }]))).toEqual(INVALID);
  });
});

describe('homebrew creatures', () => {
  it('stores a homebrew creature and refuses one with another pack id', () => {
    const entry = testCreature(HOMEBREW_PACK_ID, 'shadow');
    const row: HomebrewEntry = { id: entry.id, packId: HOMEBREW_PACK_ID, type: 'creature', entry, createdAt: 1, updatedAt: 2 };
    expect(isStorableHomebrewEntry(row)).toBe(true);
    expect(isStorableHomebrewEntry({ ...row, packId: 'homebrew-other' })).toBe(false);
  });

  it('keeps a pack of only creatures valid', () => {
    const pack: PackFile = testPack();
    const empty = Object.fromEntries(Object.keys(pack.entries).map((key) => [key, []]));
    expect(parse({ ...packJson(), entries: { ...empty, creatures: [creatureJson()] } }).ok).toBe(true);
  });
});
