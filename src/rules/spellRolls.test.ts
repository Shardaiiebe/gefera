import { describe, expect, it } from 'vitest';
import { attackLabel } from './attackRolls';
import { rollOutcome, type RollLabel, type RollOutcome, type RollPart } from './dice';
import { d20Parts } from './rollPlans';
import { spellLineAt, type SpellLineContext, type SpellLineData } from './spellLine';
import {
  afterCastRoll,
  attackCritical,
  casterTemporary,
  copiesOutcome,
  copiesParts,
  halfOf,
  hasRoll,
  riderCritical,
  spellPlan,
  type SpellCopies,
  type SpellPlan,
} from './spellRolls';

const BY_SLOT = <T>(first: number, value: (level: number) => T): Record<number, T> =>
  Object.fromEntries(Array.from({ length: 10 - first }, (_, index) => [first + index, value(first + index)]));

const FIRE_BOLT: SpellLineData = { level: 0, attack: 'ranged', damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] } };
const ELDRITCH_BLAST: SpellLineData = {
  level: 0,
  attack: 'ranged',
  damage: { rolls: [{ type: 'force', atCharacterLevel: { 1: '1d10' } }] },
  count: { noun: 'beam', atCharacterLevel: { 1: 1, 5: 2, 11: 3, 17: 4 } },
};
const MAGIC_MISSILE: SpellLineData = {
  level: 1,
  damage: { rolls: [{ type: 'force', atSlotLevel: { 1: '1d4 + 1' } }] },
  count: { noun: 'dart', atSlotLevel: BY_SLOT(1, (level) => level + 2) },
};
const FIREBALL: SpellLineData = {
  level: 3,
  save: { ability: 'dex', success: 'half' },
  damage: { rolls: [{ type: 'fire', atSlotLevel: BY_SLOT(3, (level) => `${String(level + 5)}d6`) }] },
};
const ICE_STORM: SpellLineData = {
  level: 4,
  save: { ability: 'dex', success: 'half' },
  damage: {
    rolls: [
      { type: 'bludgeoning', atSlotLevel: BY_SLOT(4, (level) => `${String(level - 2)}d8`) },
      { type: 'cold', atSlotLevel: BY_SLOT(4, () => '4d6') },
    ],
  },
};
// Made-up spells with the roll shapes the app supports.
const HAIL_DART: SpellLineData = {
  level: 1,
  attack: 'ranged',
  save: { ability: 'dex', success: 'none' },
  damage: {
    rolls: [
      { type: 'piercing', atSlotLevel: BY_SLOT(1, () => '1d8') },
      { type: 'cold', atSlotLevel: BY_SLOT(1, (level) => `${String(level)}d6`), save: true },
    ],
  },
};
const FROST_EDGE: SpellLineData = {
  level: 0,
  attack: 'weapon',
  damage: {
    rolls: [
      { type: 'cold', atCharacterLevel: { 5: '1d6', 11: '2d6' } },
      { type: 'cold', atCharacterLevel: { 1: '0', 5: '1d6', 11: '2d6' }, plusModifier: true, another: true },
    ],
  },
};
const ARC_SHOT: SpellLineData = {
  level: 2,
  attack: 'weapon',
  save: { ability: 'con', success: 'half' },
  damage: {
    rolls: [
      { type: 'lightning', atSlotLevel: BY_SLOT(2, (level) => `${String(level + 1)}d6`), instead: true },
      { type: 'lightning', atSlotLevel: BY_SLOT(2, (level) => `${String(level - 1)}d6`), save: true },
    ],
  },
};
const CURE_WOUNDS: SpellLineData = { level: 1, heal: { kind: 'hitPoints', atSlotLevel: BY_SLOT(1, (level) => `${String(level)}d8`), plusModifier: true } };
const FALSE_LIFE: SpellLineData = { level: 1, heal: { kind: 'temporary', atSlotLevel: BY_SLOT(1, (level) => `1d4 + ${String(level * 5 - 1)}`) } };
const AID: SpellLineData = { level: 2, heal: { kind: 'maximum', atSlotLevel: BY_SLOT(2, (level) => String((level - 1) * 5)) } };
const HOLD_PERSON: SpellLineData = { level: 2, save: { ability: 'wis' }, conditions: ['paralyzed'] };

const context = (overrides: Partial<SpellLineContext> = {}): SpellLineContext => ({
  attack: 7,
  dc: 15,
  modifier: 4,
  characterLevel: 5,
  bonus: { each: 0, once: 0 },
  adeptTypes: [],
  baseLevel: 1,
  higherSlots: true,
  healBonus: { flat: 0, perLevel: 0 },
  maxHealDice: false,
  ...overrides,
});

const planOf = (name: string, data: SpellLineData, level: number, overrides: Partial<SpellLineContext> = {}): SpellPlan =>
  spellPlan(name, spellLineAt(data, context(overrides), level));

const part = (count: number, sides: number, modifier: number, type: string | null): RollPart => ({
  spec: { dice: count === 0 ? [] : [{ sides, count }], modifier, mode: 'none' },
  type,
});

const damage = (name: string, part: 'instead' | 'hit' | 'another' | 'save' | null = null, copy: { noun: 'beam' | 'dart' | 'ray'; index: number } | null = null): RollLabel => ({
  kind: 'damage',
  name,
  copy,
  count: null,
  part,
});
const THREE_DARTS: RollLabel = { kind: 'damage', name: 'Magic Missile', copy: null, count: { noun: 'dart', amount: 3 }, part: null };

describe('spellPlan', () => {
  it('rolls Fire Bolt as an attack, its damage on the hit doubling on a critical', () => {
    expect(planOf('Fire Bolt', FIRE_BOLT, 0)).toEqual({
      main: { kind: 'attack', attacks: [{ label: { kind: 'attack', name: 'Fire Bolt', copy: null }, toHit: 7, damage: null }] },
      rider: false,
      sections: [{ kind: 'hit', roll: { label: damage('Fire Bolt'), parts: [part(2, 10, 0, 'fire')] }, doubles: true, half: false }],
      bonusToOne: null,
      heals: [],
    });
  });

  it('rolls one attack per beam of Eldritch Blast, each with its own damage and Agonizing Blast on each', () => {
    const plan = planOf('Eldritch Blast', ELDRITCH_BLAST, 0, { bonus: { each: 4, once: 0 } });
    expect(plan.main).toEqual({
      kind: 'attack',
      attacks: [1, 2].map((index) => ({
        label: { kind: 'attack', name: 'Eldritch Blast', copy: { noun: 'beam', index } },
        toHit: 7,
        damage: { label: damage('Eldritch Blast', null, { noun: 'beam', index }), parts: [part(1, 10, 4, 'force')] },
      })),
    });
    expect(plan.sections).toEqual([]);
    expect(plan.bonusToOne).toBeNull();
  });

  it('rolls the darts of Magic Missile without an attack, the bonus to one dart kept apart (Empowered Evocation)', () => {
    const plan = planOf('Magic Missile', MAGIC_MISSILE, 1, { bonus: { each: 0, once: 3 } });
    expect(plan.main).toEqual({
      kind: 'copies',
      copies: { noun: 'dart', amount: 3, roll: { label: THREE_DARTS, parts: [part(1, 4, 1, 'force')] }, half: false },
    });
    expect(plan.sections).toEqual([]);
    expect(plan.bonusToOne).toEqual({ bonus: 3, noun: 'dart' });
    expect(planOf('Magic Missile', MAGIC_MISSILE, 3).main).toMatchObject({ kind: 'copies', copies: { amount: 5 } });
  });

  it("rolls Fireball's damage at the level cast, halved on a save", () => {
    expect(planOf('Fireball', FIREBALL, 4)).toEqual({
      main: { kind: 'section', section: { kind: 'save', roll: { label: damage('Fireball'), parts: [part(9, 6, 0, 'fire')] }, doubles: false, half: true } },
      rider: false,
      sections: [],
      bonusToOne: null,
      heals: [],
    });
  });

  it('rolls both damage types of Ice Storm in one roll', () => {
    const plan = planOf('Ice Storm', ICE_STORM, 5);
    expect(plan.main).toEqual({
      kind: 'section',
      section: { kind: 'save', roll: { label: damage('Ice Storm'), parts: [part(3, 8, 0, 'bludgeoning'), part(4, 6, 0, 'cold')] }, doubles: false, half: true },
    });
  });

  it('rolls Hail Dart as an attack with its hit damage, and the save damage apart without a critical or a half', () => {
    expect(planOf('Hail Dart', HAIL_DART, 2)).toEqual({
      main: { kind: 'attack', attacks: [{ label: { kind: 'attack', name: 'Hail Dart', copy: null }, toHit: 7, damage: null }] },
      rider: false,
      sections: [
        { kind: 'hit', roll: { label: damage('Hail Dart', 'hit'), parts: [part(1, 8, 0, 'piercing')] }, doubles: true, half: false },
        { kind: 'save', roll: { label: damage('Hail Dart', 'save'), parts: [part(2, 6, 0, 'cold')] }, doubles: false, half: false },
      ],
      bonusToOne: null,
      heals: [],
    });
  });

  it('rolls Frost Edge on a weapon hit, the second creature apart and never doubled', () => {
    expect(planOf('Frost Edge', FROST_EDGE, 0)).toEqual({
      main: { kind: 'section', section: { kind: 'hit', roll: { label: damage('Frost Edge', 'hit'), parts: [part(1, 6, 0, 'cold')] }, doubles: true, half: false } },
      rider: true,
      sections: [{ kind: 'another', roll: { label: damage('Frost Edge', 'another'), parts: [part(1, 6, 4, 'cold')] }, doubles: false, half: false }],
      bonusToOne: null,
      heals: [],
    });
  });

  it('has nothing to roll for Frost Edge before 5th level: the second creature takes the modifier alone', () => {
    const plan = planOf('Frost Edge', FROST_EDGE, 0, { characterLevel: 4 });
    expect(plan.main).toBeNull();
    expect(plan.sections).toEqual([{ kind: 'another', roll: { label: damage('Frost Edge'), parts: [part(0, 0, 4, 'cold')] }, doubles: false, half: false }]);
  });

  it("rolls Arc Shot's damage instead of the weapon's, and the save damage around it", () => {
    expect(planOf('Arc Shot', ARC_SHOT, 3)).toEqual({
      main: { kind: 'section', section: { kind: 'instead', roll: { label: damage('Arc Shot', 'instead'), parts: [part(4, 6, 0, 'lightning')] }, doubles: true, half: false } },
      rider: true,
      sections: [{ kind: 'save', roll: { label: damage('Arc Shot', 'save'), parts: [part(2, 6, 0, 'lightning')] }, doubles: false, half: true }],
      bonusToOne: null,
      heals: [],
    });
  });

  it('rolls Cure Wounds and False Life as healing', () => {
    expect(planOf('Cure Wounds', CURE_WOUNDS, 2).main).toEqual({
      kind: 'section',
      section: { kind: 'heal', roll: { label: { kind: 'healing', name: 'Cure Wounds' }, parts: [part(2, 8, 4, null)] }, doubles: false, half: false },
    });
    expect(planOf('False Life', FALSE_LIFE, 1).main).toMatchObject({ section: { roll: { parts: [part(1, 4, 4, null)] } } });
  });

  it("shows Supreme Healing's maximised heal and Aid's raised maximum as text, with nothing to roll", () => {
    const supreme = planOf('Cure Wounds', CURE_WOUNDS, 1, { maxHealDice: true, healBonus: { flat: 2, perLevel: 1 } });
    expect(supreme.main).toBeNull();
    expect(supreme.heals).toEqual([{ kind: 'hitPoints', dice: null, modifier: 15 }]);
    const aid = planOf('Aid', AID, 3);
    expect(aid.main).toBeNull();
    expect(aid.heals).toEqual([{ kind: 'maximum', dice: null, modifier: 10 }]);
  });

  it('rolls nothing of a part with a die the app does not roll, a d3', () => {
    const sparks = planOf('Sparks', { level: 1, save: { ability: 'dex', success: 'half' }, damage: { rolls: [{ type: 'fire', atSlotLevel: BY_SLOT(1, () => '1d3 + 2') }] } }, 1);
    expect(sparks.main).toBeNull();
    expect(sparks.sections).toEqual([{ kind: 'save', roll: { label: damage('Sparks'), parts: [] }, doubles: false, half: true }]);
    const beams = planOf('Sparks', { ...ELDRITCH_BLAST, damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d3' } }] } }, 0);
    expect(beams.main).toMatchObject({ kind: 'attack', attacks: [{ damage: null }, { damage: null }] });
    expect(beams.sections).toEqual([{ kind: 'hit', roll: { label: damage('Sparks'), parts: [] }, doubles: true, half: false }]);
  });
});

describe('hasRoll', () => {
  it('holds for a spell attack or dice to roll', () => {
    expect(hasRoll(spellLineAt(FIRE_BOLT, context(), 0))).toBe(true);
    expect(hasRoll(spellLineAt(MAGIC_MISSILE, context(), 1))).toBe(true);
    expect(hasRoll(spellLineAt(FIREBALL, context(), 3))).toBe(true);
    expect(hasRoll(spellLineAt(CURE_WOUNDS, context(), 1))).toBe(true);
  });

  it('fails for conditions, a raised maximum, a maximised heal and a modifier alone', () => {
    expect(hasRoll(spellLineAt(HOLD_PERSON, context(), 2))).toBe(false);
    expect(hasRoll(spellLineAt(AID, context(), 2))).toBe(false);
    expect(hasRoll(spellLineAt(CURE_WOUNDS, context({ maxHealDice: true }), 1))).toBe(false);
    expect(hasRoll(spellLineAt(FROST_EDGE, context({ characterLevel: 1 }), 0))).toBe(false);
    expect(hasRoll(spellLineAt({ ...FIREBALL, damage: { rolls: [{ type: 'fire', atSlotLevel: BY_SLOT(3, () => '2d3') }] } }, context(), 3))).toBe(false);
  });
});

describe('darts', () => {
  const darts: SpellCopies = { noun: 'dart', amount: 3, roll: { label: THREE_DARTS, parts: [part(1, 4, 1, 'force')] }, half: false };

  it('rolls one dart for all of them by default: 3 darts of 4 are 12, the bonus to one dart once', () => {
    const parts = copiesParts(darts, false, 3);
    expect(parts).toEqual([part(1, 4, 1, 'force')]);
    const outcome = rollOutcome(parts, () => 3, { critical: false });
    expect(copiesOutcome(outcome, darts, false, 3).total).toBe(15);
    expect(copiesOutcome(outcome, darts, false, 0).total).toBe(12);
  });

  it('repeats the one dart rolled for each dart, the same die, then the bonus to one dart', () => {
    const outcome = copiesOutcome(rollOutcome(copiesParts(darts, false, 3), () => 3, { critical: false }), darts, false, 3);
    expect(outcome.parts.map((rolled) => [rolled.type, rolled.result.total, rolled.result.dice.map((die) => die.value)])).toEqual([
      ['force', 4, [3]],
      ['force', 4, [3]],
      ['force', 4, [3]],
      ['force', 3, []],
    ]);
    expect(outcome.parts.reduce((sum, rolled) => sum + rolled.result.total, 0)).toBe(outcome.total);
  });

  it('rolls each dart on its own with the bonus to one dart as its own part', () => {
    const parts = copiesParts(darts, true, 3);
    expect(parts).toEqual([part(1, 4, 1, 'force'), part(1, 4, 1, 'force'), part(1, 4, 1, 'force'), part(0, 0, 3, 'force')]);
    const queue = [1, 2, 4];
    const outcome = rollOutcome(parts, () => queue.shift() ?? 1, { critical: false });
    expect(copiesOutcome(outcome, darts, true, 3).total).toBe(2 + 3 + 5 + 3);
    expect(copiesParts(darts, true, 0)).toHaveLength(3);
  });
});

describe('criticals', () => {
  const outcome = (natural: 20 | 1 | null, critical = false): RollOutcome => ({ parts: [], total: 10, natural, critical });

  it("makes a spell attack's natural 20 a critical", () => {
    expect(attackCritical(outcome(20))).toBe(true);
    expect(attackCritical(outcome(null))).toBe(false);
    const queue = [20];
    expect(attackCritical(rollOutcome(d20Parts(7, 'none'), () => queue.shift() ?? 1, { critical: false }))).toBe(true);
  });

  it("starts a line on a weapon hit on the critical of the attack before it, one in the weapon's range too", () => {
    const queue = [19];
    const rolled = rollOutcome(d20Parts(5, 'none'), () => queue.shift() ?? 1, { critical: false });
    const champion = [{ label: attackLabel('Longsword', rolled, 19, null), outcome: rolled }];
    const plain = [{ label: attackLabel('Longsword', rolled, 20, null), outcome: rolled }];
    expect(riderCritical(planOf('Frost Edge', FROST_EDGE, 5), champion)).toBe(true);
    expect(riderCritical(planOf('Frost Edge', FROST_EDGE, 5), plain)).toBe(false);
    expect(riderCritical(planOf('Fire Bolt', FIRE_BOLT, 5), champion)).toBe(false);
  });

  it('doubles only the dice of a critical damage roll', () => {
    const parts = planOf('Fire Bolt', FIRE_BOLT, 0).sections[0]?.roll.parts ?? [];
    expect(rollOutcome(parts, () => 5, { critical: true }).total).toBe(20);
  });
});

describe('halfOf', () => {
  it('rounds half the damage down', () => {
    expect(halfOf(29)).toBe(14);
    expect(halfOf(28)).toBe(14);
    expect(halfOf(1)).toBe(0);
  });
});

describe('casterTemporary', () => {
  const temporaryAt = (data: SpellLineData, range: string, level: number) => casterTemporary(range, spellLineAt(data, context(), level).heal);
  const WARD: SpellLineData = { level: 1, heal: { kind: 'temporary', atSlotLevel: BY_SLOT(1, (level) => String(level * 5)) } };

  it('rolls the dice of a spell with a range of Self after the cast', () => {
    expect(temporaryAt(FALSE_LIFE, 'Self', 1)).toEqual({ kind: 'dice' });
    expect(temporaryAt(FALSE_LIFE, ' self ', 3)).toEqual({ kind: 'dice' });
  });

  it('gives a flat amount without dice at the level cast', () => {
    expect(temporaryAt(WARD, 'Self', 1)).toEqual({ kind: 'flat', amount: 5 });
    expect(temporaryAt(WARD, 'Self', 2)).toEqual({ kind: 'flat', amount: 10 });
  });

  it('gives nothing to the caster from a spell with another range', () => {
    expect(temporaryAt(FALSE_LIFE, 'Touch', 1)).toBeNull();
    expect(temporaryAt(WARD, '30 feet', 1)).toBeNull();
    expect(temporaryAt(FALSE_LIFE, 'Self (10-foot radius)', 1)).toBeNull();
  });

  it('gives nothing for a spell without healing or with another kind', () => {
    expect(temporaryAt(HOLD_PERSON, 'Self', 2)).toBeNull();
    expect(temporaryAt(CURE_WOUNDS, 'Self', 1)).toBeNull();
    expect(temporaryAt(AID, 'Self', 2)).toBeNull();
  });
});

describe('afterCastRoll', () => {
  const lineOf = (data: SpellLineData, level: number) => spellLineAt(data, context(), level);
  const drain = (heal: string): SpellLineData => ({
    level: 1,
    save: { ability: 'con', success: 'half' },
    damage: { rolls: [{ type: 'necrotic', atSlotLevel: BY_SLOT(1, (level) => `${String(level + 1)}d6`) }] },
    heal: { kind: 'temporary', atSlotLevel: BY_SLOT(1, () => heal) },
  });

  it('keeps the dice of temporary hit points for the caster to roll after a Self spell', () => {
    const line = lineOf(FALSE_LIFE, 1);
    const after = afterCastRoll('Self', line);
    expect(after).toEqual({ line, casterTemporary: true });
    expect(hasRoll(after.line)).toBe(true);
  });

  it('leaves out a flat amount the cast already gave, and keeps the other rolls', () => {
    const line = lineOf(drain('5'), 2);
    const after = afterCastRoll('Self', line);
    expect(after).toEqual({ line: { ...line, heal: null }, casterTemporary: false });
    expect(spellPlan('Drain', after.line)).toMatchObject({ main: { kind: 'section', section: { kind: 'save' } }, sections: [], heals: [] });
  });

  it('rolls the dice of temporary hit points as a section after the other rolls', () => {
    const line = lineOf(drain('1d6'), 1);
    expect(afterCastRoll('Self', line)).toEqual({ line, casterTemporary: true });
    expect(spellPlan('Drain', line).sections).toMatchObject([{ kind: 'heal' }]);
  });

  it('keeps the heal of a spell whose range is not Self, or that heals another way, for no one in particular', () => {
    const touch = lineOf(FALSE_LIFE, 1);
    expect(afterCastRoll('Touch', touch)).toEqual({ line: touch, casterTemporary: false });
    expect(afterCastRoll('Self (10-foot radius)', touch)).toEqual({ line: touch, casterTemporary: false });
    const cure = lineOf(CURE_WOUNDS, 1);
    expect(afterCastRoll('Self', cure)).toEqual({ line: cure, casterTemporary: false });
  });
});
