import { describe, expect, it } from 'vitest';
import { baseCastLevel, isEmptyLine, levelValue, slotGrowth, spellLineAt, takesHigherSlots, type SpellLineContext, type SpellLineData } from './spellLine';

const BY_SLOT = <T>(first: number, value: (level: number) => T): Record<number, T> =>
  Object.fromEntries(Array.from({ length: 10 - first }, (_, index) => [first + index, value(first + index)]));

const FIRE_BOLT: SpellLineData = { level: 0, attack: 'ranged', damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] } };
const ELDRITCH_BLAST: SpellLineData = {
  level: 0,
  attack: 'ranged',
  damage: { rolls: [{ type: 'force', atCharacterLevel: { 1: '1d10', 5: '1d10', 11: '1d10', 17: '1d10' } }] },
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
const HELLISH_REBUKE: SpellLineData = {
  level: 1,
  save: { ability: 'dex', success: 'half' },
  damage: { rolls: [{ type: 'fire', atSlotLevel: BY_SLOT(1, (level) => `${String(level + 1)}d10`) }] },
};
const SPIRITUAL_WEAPON: SpellLineData = {
  level: 2,
  attack: 'melee',
  damage: { rolls: [{ type: 'force', atSlotLevel: BY_SLOT(2, (level) => `${String(Math.floor(level / 2))}d8`), plusModifier: true }] },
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
const DISCIPLE_OF_LIFE = { healBonus: { flat: 2, perLevel: 1 } };

const context =(overrides: Partial<SpellLineContext> = {}): SpellLineContext => ({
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

describe('levelValue', () => {
  it('takes the highest level at or below the one asked', () => {
    const table = { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' };
    expect([1, 4, 5, 10, 11, 16, 17, 20].map((level) => levelValue(table, level))).toEqual(['1d10', '1d10', '2d10', '2d10', '3d10', '3d10', '4d10', '4d10']);
    expect(levelValue({ 3: '8d6' }, 2)).toBeNull();
    expect(levelValue({ 1: 1, 5: 2 }, 7)).toBe(2);
  });
});

describe('baseCastLevel', () => {
  it("casts with a slot at the spell's own level", () => {
    expect(baseCastLevel(3, { kind: 'slots' })).toBe(3);
    expect(baseCastLevel(0, { kind: 'pact', slotLevel: 5 })).toBe(0);
  });

  it('casts with a pact slot at the pact slot level, a Mystic Arcanum spell above it at its own (SRD 5.1, Pact Magic)', () => {
    expect(baseCastLevel(1, { kind: 'pact', slotLevel: 3 })).toBe(3);
    expect(baseCastLevel(6, { kind: 'pact', slotLevel: 5 })).toBe(6);
  });

  it("casts without a slot at the source's fixed level, else the spell's own", () => {
    expect(baseCastLevel(1, { kind: 'slotless', castLevel: 2 })).toBe(2);
    expect(baseCastLevel(2, { kind: 'slotless', castLevel: null })).toBe(2);
  });
});

describe('takesHigherSlots', () => {
  it("holds for a class's slots, a pact spell up to the pact slot level and another source's spell on the character's slots", () => {
    expect(takesHigherSlots(3, { kind: 'slots' }, true)).toBe(true);
    expect(takesHigherSlots(1, { kind: 'pact', slotLevel: 3 }, true)).toBe(true);
    expect(takesHigherSlots(5, { kind: 'pact', slotLevel: 5 }, true)).toBe(true);
    expect(takesHigherSlots(1, { kind: 'slotless', castLevel: null }, true)).toBe(true);
  });

  it('fails for a Mystic Arcanum spell, a fixed level from another source and a character without slots', () => {
    expect(takesHigherSlots(6, { kind: 'pact', slotLevel: 5 }, true)).toBe(false);
    expect(takesHigherSlots(1, { kind: 'slotless', castLevel: 2 }, true)).toBe(false);
    expect(takesHigherSlots(2, { kind: 'slotless', castLevel: null }, false)).toBe(false);
  });
});

describe('slotGrowth', () => {
  it('reads a uniform step per slot level', () => {
    expect(slotGrowth(FIREBALL, context())).toEqual([{ kind: 'damage', dice: '1d6', flat: 0, type: null, every: 1 }]);
    const disintegrate: SpellLineData = { level: 6, damage: { rolls: [{ type: 'force', atSlotLevel: { 6: '10d6 + 40', 7: '13d6 + 40', 8: '16d6 + 40', 9: '19d6 + 40' } }] } };
    expect(slotGrowth(disintegrate, context())).toEqual([{ kind: 'damage', dice: '3d6', flat: 0, type: null, every: 1 }]);
    const both: SpellLineData = { level: 1, damage: { rolls: [{ type: 'force', atSlotLevel: { 1: '1d4 + 1', 2: '2d4 + 2', 3: '3d4 + 3' } }] } };
    expect(slotGrowth(both, context())).toEqual([{ kind: 'damage', dice: '1d4', flat: 1, type: null, every: 1 }]);
  });

  it('merges repeated values into a step every two slot levels', () => {
    expect(slotGrowth(SPIRITUAL_WEAPON, context())).toEqual([{ kind: 'damage', dice: '1d8', flat: 0, type: null, every: 2 }]);
    const flameBlade: SpellLineData = { level: 2, attack: 'melee', damage: { rolls: [{ type: 'fire', atSlotLevel: { 2: '3d6', 4: '4d6', 6: '5d6', 8: '6d6' } }] } };
    expect(slotGrowth(flameBlade, context())).toEqual([{ kind: 'damage', dice: '1d6', flat: 0, type: null, every: 2 }]);
  });

  it('names the type of each growing roll of a spell with two, and leaves out the one that stays', () => {
    expect(slotGrowth(ICE_STORM, context())).toEqual([{ kind: 'damage', dice: '1d8', flat: 0, type: 'bludgeoning', every: 1 }]);
  });

  it('gives one step for two rolls that grow alike, and keeps steps that differ apart', () => {
    expect(slotGrowth(ARC_SHOT, context())).toEqual([{ kind: 'damage', dice: '1d6', flat: 0, type: 'lightning', every: 1 }]);
    const twoTypes: SpellLineData = {
      level: 3,
      damage: {
        rolls: [
          { type: 'lightning', atSlotLevel: BY_SLOT(3, (level) => `${String(level)}d8`) },
          { type: 'thunder', atSlotLevel: BY_SLOT(3, (level) => `${String(level)}d8`) },
        ],
      },
    };
    expect(slotGrowth(twoTypes, context())).toEqual([
      { kind: 'damage', dice: '1d8', flat: 0, type: 'lightning', every: 1 },
      { kind: 'damage', dice: '1d8', flat: 0, type: 'thunder', every: 1 },
    ]);
  });

  it('counts the beams, darts or rays a higher slot adds', () => {
    expect(slotGrowth(MAGIC_MISSILE, context())).toEqual([{ kind: 'count', noun: 'dart', amount: 1, every: 1 }]);
  });

  it('reads healing the same way', () => {
    expect(slotGrowth({ level: 1, heal: { kind: 'hitPoints', atSlotLevel: BY_SLOT(1, (level) => `${String(level)}d8`), plusModifier: true } }, context())).toEqual([
      { kind: 'heal', dice: '1d8', flat: 0, every: 1 },
    ]);
    expect(slotGrowth({ level: 1, heal: { kind: 'temporary', atSlotLevel: BY_SLOT(1, (level) => `1d4 + ${String(level * 5 - 1)}`) } }, context())).toEqual([
      { kind: 'heal', dice: null, flat: 5, every: 1 },
    ]);
  });

  it("adds Disciple of Life's spell level to each slot level of hit points restored, and Supreme Healing's highest dice (SRD 5.1, Life Domain)", () => {
    expect(slotGrowth(CURE_WOUNDS, context(DISCIPLE_OF_LIFE))).toEqual([{ kind: 'heal', dice: '1d8', flat: 1, every: 1 }]);
    expect(slotGrowth(CURE_WOUNDS, context({ ...DISCIPLE_OF_LIFE, maxHealDice: true }))).toEqual([{ kind: 'heal', dice: null, flat: 9, every: 1 }]);
    expect(slotGrowth(CURE_WOUNDS, context({ maxHealDice: true }))).toEqual([{ kind: 'heal', dice: null, flat: 8, every: 1 }]);
    const heal: SpellLineData = { level: 6, heal: { kind: 'hitPoints', atSlotLevel: { 6: '70', 7: '80', 8: '90', 9: '100' } } };
    expect(slotGrowth(heal, context(DISCIPLE_OF_LIFE))).toEqual([{ kind: 'heal', dice: null, flat: 11, every: 1 }]);
    const regenerate: SpellLineData = { level: 7, heal: { kind: 'hitPoints', atSlotLevel: { 7: '4d8 + 15' } } };
    expect(slotGrowth(regenerate, context())).toEqual([]);
    expect(slotGrowth(regenerate, context(DISCIPLE_OF_LIFE))).toEqual([{ kind: 'heal', dice: null, flat: 1, every: 1 }]);
  });

  it('leaves temporary hit points and the maximum without the healing bonuses', () => {
    expect(slotGrowth(FALSE_LIFE, context({ ...DISCIPLE_OF_LIFE, maxHealDice: true }))).toEqual([{ kind: 'heal', dice: null, flat: 5, every: 1 }]);
    const aid: SpellLineData = { level: 2, heal: { kind: 'maximum', atSlotLevel: BY_SLOT(2, (level) => String((level - 1) * 5)) } };
    expect(slotGrowth(aid, context(DISCIPLE_OF_LIFE))).toEqual([{ kind: 'heal', dice: null, flat: 5, every: 1 }]);
  });

  it('gives no healing growth where Disciple of Life breaks a step every two slot levels', () => {
    const everyTwo: SpellLineData = { level: 1, heal: { kind: 'hitPoints', atSlotLevel: { 1: '1d8', 3: '2d8', 5: '3d8', 7: '4d8', 9: '5d8' } } };
    expect(slotGrowth(everyTwo, context())).toEqual([{ kind: 'heal', dice: '1d8', flat: 0, every: 2 }]);
    expect(slotGrowth(everyTwo, context(DISCIPLE_OF_LIFE))).toEqual([]);
  });

  it('gives none for a cantrip, a single level, an uneven step or a gap of three', () => {
    expect(slotGrowth(FIRE_BOLT, context())).toEqual([]);
    expect(slotGrowth(ELDRITCH_BLAST, context())).toEqual([]);
    expect(slotGrowth({ level: 9, damage: { rolls: [{ type: 'fire', atSlotLevel: { 9: '20d6' } }] } }, context())).toEqual([]);
    expect(slotGrowth({ level: 1, damage: { rolls: [{ type: 'fire', atSlotLevel: { 1: '1d6', 2: '2d6', 3: '4d6' } }] } }, context())).toEqual([]);
    expect(slotGrowth({ level: 1, damage: { rolls: [{ type: 'fire', atSlotLevel: { 1: '1d6', 4: '2d6', 7: '3d6' } }] } }, context())).toEqual([]);
  });
});

describe('spellLineAt', () => {
  it("gives a cantrip the dice of the character's level and a spell those of the level it is cast at", () => {
    expect(spellLineAt(FIRE_BOLT, context({ characterLevel: 11 }), 1).hitDamage).toEqual([{ dice: '3d10', modifier: 0, type: 'fire' }]);
    expect(spellLineAt(FIREBALL, context(), 5).saveDamage).toEqual([{ dice: '10d6', modifier: 0, type: 'fire' }]);
  });

  it.each([
    [1, null],
    [5, 2],
    [11, 3],
    [17, 4],
  ])('counts the beams of eldritch blast at character level %i, Agonizing Blast on each', (characterLevel, beams) => {
    const line = spellLineAt(ELDRITCH_BLAST, context({ characterLevel, bonus: { each: 4, once: 0 } }), 0);
    expect(line.count).toEqual(beams === null ? null : { noun: 'beam', amount: beams });
    expect(line.hitDamage).toEqual([{ dice: '1d10', modifier: 4, type: 'force' }]);
    expect(line.bonusToOne).toBe(0);
  });

  it("counts magic missile's darts by slot level and keeps a one-roll bonus apart from them", () => {
    expect(spellLineAt(MAGIC_MISSILE, context(), 1)).toMatchObject({ count: { noun: 'dart', amount: 3 }, hitDamage: [{ dice: '1d4', modifier: 1, type: 'force' }] });
    expect(spellLineAt(MAGIC_MISSILE, context(), 3).count).toEqual({ noun: 'dart', amount: 5 });
    const empowered = spellLineAt(MAGIC_MISSILE, context({ bonus: { each: 0, once: 4 } }), 1);
    expect([empowered.hitDamage, empowered.bonusToOne]).toEqual([[{ dice: '1d4', modifier: 1, type: 'force' }], 4]);
  });

  it('puts a bonus on the first damage roll of a spell without a count', () => {
    expect(spellLineAt(ICE_STORM, context({ bonus: { each: 0, once: 3 } }), 4).saveDamage).toEqual([
      { dice: '2d8', modifier: 3, type: 'bludgeoning' },
      { dice: '4d6', modifier: 0, type: 'cold' },
    ]);
    expect(spellLineAt(SPIRITUAL_WEAPON, context(), 4).hitDamage).toEqual([{ dice: '2d8', modifier: 4, type: 'force' }]);
  });

  it('skips a cantrip roll below its first level, and keeps a roll on a second creature apart without the bonus', () => {
    // A made-up cantrip: the target takes 1d6 cold on a hit from 5th level, a second creature the modifier, and
    // 1d6 + the modifier from 5th.
    const frostEdge: SpellLineData = {
      level: 0,
      attack: 'weapon',
      damage: {
        rolls: [
          { type: 'cold', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } },
          { type: 'cold', atCharacterLevel: { 1: '0', 5: '1d6', 11: '2d6', 17: '3d6' }, plusModifier: true, another: true },
        ],
      },
    };
    expect(spellLineAt(frostEdge, context({ characterLevel: 1, bonus: { each: 1, once: 2 } }), 0)).toMatchObject({
      hitDamage: [],
      anotherDamage: [{ dice: null, modifier: 4, type: 'cold' }],
    });
    expect(spellLineAt(frostEdge, context({ characterLevel: 5, bonus: { each: 0, once: 2 } }), 0)).toMatchObject({
      hitDamage: [{ dice: '1d6', modifier: 2, type: 'cold' }],
      anotherDamage: [{ dice: '1d6', modifier: 4, type: 'cold' }],
    });
  });

  it('puts the bonus on the hit roll when a roll on a second creature comes first', () => {
    const anotherFirst: SpellLineData = {
      level: 0,
      attack: 'weapon',
      damage: {
        rolls: [
          { type: 'fire', atCharacterLevel: { 5: '1d8' }, plusModifier: true, another: true },
          { type: 'fire', atCharacterLevel: { 5: '1d8' } },
        ],
      },
    };
    const line = spellLineAt(anotherFirst, context({ bonus: { each: 0, once: 2 } }), 0);
    expect(line.hitDamage).toEqual([{ dice: '1d8', modifier: 2, type: 'fire' }]);
    expect(line.anotherDamage).toEqual([{ dice: '1d8', modifier: 4, type: 'fire' }]);
  });

  it("deals a roll in place of the weapon's damage apart from the save's, with the bonus", () => {
    expect(spellLineAt(ARC_SHOT, context({ bonus: { each: 0, once: 2 } }), 4)).toMatchObject({
      attack: { kind: 'weapon' },
      insteadDamage: [{ dice: '5d6', modifier: 2, type: 'lightning' }],
      hitDamage: [],
      anotherDamage: [],
      saveDamage: [{ dice: '3d6', modifier: 0, type: 'lightning' }],
    });
  });

  it('leaves a weapon-rider cantrip with no roll yet at the weapon hit alone', () => {
    // A made-up cantrip: 1d6 thunder on the target on a hit from 5th level.
    const thunderTap: SpellLineData = { level: 0, attack: 'weapon', damage: { rolls: [{ type: 'thunder', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } }] } };
    const early = spellLineAt(thunderTap, context({ characterLevel: 4, bonus: { each: 0, once: 3 } }), 0);
    expect(early).toMatchObject({ attack: { kind: 'weapon' }, count: null, hitDamage: [], saveDamage: [], ignoresResistance: null });
    expect(isEmptyLine(early)).toBe(false);
    expect(spellLineAt(thunderTap, context({ characterLevel: 5 }), 0).hitDamage).toEqual([{ dice: '1d6', modifier: 0, type: 'thunder' }]);
  });

  it('shows only what the data gives: a spell attack without a DC, a save without damage', () => {
    const guidingBolt: SpellLineData = { level: 1, attack: 'ranged', damage: { rolls: [{ type: 'radiant', atSlotLevel: { 1: '4d6' } }] } };
    expect(spellLineAt(guidingBolt, context(), 1)).toMatchObject({ attack: { kind: 'spell', toHit: 7 }, save: null, saveDamage: [] });
    const holdPerson: SpellLineData = { level: 2, save: { ability: 'wis', success: 'none' }, conditions: ['paralyzed'] };
    expect(spellLineAt(holdPerson, context(), 2)).toMatchObject({ attack: null, save: { dc: 15, ability: 'wis', half: false }, hitDamage: [], saveDamage: [], conditions: ['paralyzed'] });
  });

  it("sorts an attack's rolls from the save's, and gives a weapon rider no spell attack", () => {
    const both: SpellLineData = {
      level: 1,
      attack: 'ranged',
      save: { ability: 'con', success: 'half' },
      damage: { rolls: [{ type: 'piercing', atSlotLevel: { 1: '2d8' } }, { type: 'poison', atSlotLevel: { 1: '1d8' }, save: true }] },
    };
    expect(spellLineAt(both, context(), 1)).toMatchObject({ hitDamage: [{ type: 'piercing' }], saveDamage: [{ type: 'poison' }] });
    const smite: SpellLineData = { level: 1, attack: 'weapon', save: { ability: 'wis' }, damage: { rolls: [{ type: 'psychic', atSlotLevel: { 1: '1d6' } }] }, conditions: ['frightened'] };
    expect(spellLineAt(smite, context({ dc: 13 }), 1)).toMatchObject({ attack: { kind: 'weapon' }, hitDamage: [{ type: 'psychic' }], saveDamage: [], save: { dc: 13, ability: 'wis', half: false } });
    const rider: SpellLineData = { level: 1, attack: 'weapon', damage: { rolls: [{ type: 'radiant', atSlotLevel: { 1: '2d8' } }] } };
    expect(spellLineAt(rider, context(), 1).hitDamage).toEqual([{ dice: '2d8', modifier: 0, type: 'radiant' }]);
  });

  it('casts at the fixed level of a free cast (Infernal Legacy)', () => {
    expect(spellLineAt(HELLISH_REBUKE, context(), baseCastLevel(1, { kind: 'slotless', castLevel: 2 })).saveDamage).toEqual([
      { dice: '3d10', modifier: 0, type: 'fire' },
    ]);
  });

  it("marks the damage types Spellpiercer's spells ignore resistance to, all of them or some", () => {
    expect(spellLineAt(FIREBALL, context({ adeptTypes: ['Fire'] }), 3).ignoresResistance).toEqual({ kind: 'all' });
    expect(spellLineAt(ICE_STORM, context({ adeptTypes: ['cold', 'fire'] }), 4).ignoresResistance).toEqual({ kind: 'some', types: ['cold'] });
    expect(spellLineAt(ICE_STORM, context({ adeptTypes: ['fire'] }), 4).ignoresResistance).toBeNull();
  });

  it('heals hit points, temporary hit points or the maximum, with the modifier where the spell says', () => {
    const cureWounds: SpellLineData = { level: 1, heal: { kind: 'hitPoints', atSlotLevel: BY_SLOT(1, (level) => `${String(level)}d8`), plusModifier: true } };
    expect(spellLineAt(cureWounds, context(), 2).heal).toEqual({ kind: 'hitPoints', dice: '2d8', modifier: 4 });
    const falseLife: SpellLineData = { level: 1, heal: { kind: 'temporary', atSlotLevel: { 1: '1d4 + 4', 2: '1d4 + 9' } } };
    expect(spellLineAt(falseLife, context(), 1).heal).toEqual({ kind: 'temporary', dice: '1d4', modifier: 4 });
    const aid: SpellLineData = { level: 2, heal: { kind: 'maximum', atSlotLevel: { 2: '5', 3: '10' } } };
    expect(spellLineAt(aid, context(), 3).heal).toEqual({ kind: 'maximum', dice: null, modifier: 10 });
  });

  it('adds Disciple of Life at the level cast, and Supreme Healing counts the dice at their highest (SRD 5.1, Life Domain)', () => {
    const disciple = context({ modifier: 3, ...DISCIPLE_OF_LIFE });
    expect(spellLineAt(CURE_WOUNDS, disciple, 1).heal).toEqual({ kind: 'hitPoints', dice: '1d8', modifier: 6 });
    expect(spellLineAt(CURE_WOUNDS, disciple, 2).heal).toEqual({ kind: 'hitPoints', dice: '2d8', modifier: 7 });
    expect(spellLineAt(CURE_WOUNDS, { ...disciple, maxHealDice: true }, 1).heal).toEqual({ kind: 'hitPoints', dice: null, modifier: 14 });
    expect(spellLineAt(CURE_WOUNDS, { ...disciple, maxHealDice: true }, 2).heal).toEqual({ kind: 'hitPoints', dice: null, modifier: 23 });
  });

  it('leaves temporary hit points and the maximum without the healing bonuses', () => {
    const both = context({ ...DISCIPLE_OF_LIFE, maxHealDice: true });
    expect(spellLineAt(FALSE_LIFE, both, 1).heal).toEqual({ kind: 'temporary', dice: '1d4', modifier: 4 });
    const aid: SpellLineData = { level: 2, heal: { kind: 'maximum', atSlotLevel: { 2: '5', 3: '10' } } };
    expect(spellLineAt(aid, both, 3).heal).toEqual({ kind: 'maximum', dice: null, modifier: 10 });
  });
});

describe('isEmptyLine', () => {
  it('holds for a spell whose data gives nothing (mass heal, bless)', () => {
    expect(isEmptyLine(spellLineAt({ level: 9 }, context(), 9))).toBe(true);
    expect(isEmptyLine(spellLineAt({ level: 2, conditions: ['invisible'] }, context(), 2))).toBe(false);
  });
});
