import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { emptyPlayFields, type Resource } from '@/domain/play';
import {
  gainFromSlot,
  needsPick,
  regainBlocker,
  slotsToConvert,
  slotsToRegain,
  applyRegain,
  type FromSlotRegain,
  type LineRegain,
  type RegainPick,
  type SlotsRegain,
} from './regain';
import { testName } from './testLibrary';

function resource(id: string, max: number, used: number): Resource {
  return { id, name: id, max, used, pool: max > 9, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, source: null };
}

// Per level from the 1st: [max, used].
function slots(levels: readonly [number, number][]) {
  return emptyPlayFields().spellSlots.map((slot, index) => {
    const [max, used] = levels[index] ?? [slot.max, slot.used];
    return { max, used };
  });
}

function character(fields: Partial<Character>): Character {
  return { ...newCharacter({ id: 'c1', campaignId: 'k1', name: testName('Veylan'), now: 1 }), ...fields };
}

const noExtra = [0, 0, 0, 0, 0, 0, 0, 0, 0];

function slotsRegain(fields: Partial<SlotsRegain>): SlotsRegain {
  return {
    kind: 'slots',
    of: 'spell',
    all: false,
    count: null,
    levels: null,
    maxLevel: 9,
    rolled: null,
    price: null,
    optional: false,
    afterShortRest: false,
    ...fields,
  };
}

const pick = (picked: Partial<Record<number, number>>, roll: number | null = null): RegainPick => ({ kind: 'slots', slots: picked, roll });

const font = { resource: 'points', perLevel: [2, 3, 5, 6, 7] };
const creating = slotsRegain({ count: 1, maxLevel: 5, price: font });
const converting: FromSlotRegain = { kind: 'fromSlot', of: 'spell', resource: 'points', perLevel: null, afterShortRest: false };

// A 4th-level wizard: two slot levels back after a short rest, none above 5th.
const arcane = slotsRegain({ levels: 2, maxLevel: 5, afterShortRest: true });
const wizard = character({ spellSlots: slots([[4, 3], [3, 1]]), resources: [resource('arcane', 1, 0)] });
const arcaneCost = [{ resource: 'arcane', amount: 1 }];

// A cleric: one 1st-level slot for one of two hearth embers.
const prayer = slotsRegain({ count: 1, maxLevel: 1 });
const cleric = character({ spellSlots: slots([[4, 2], [3, 2], [3, 3]]), resources: [resource('embers', 2, 0)] });
const embers = [{ resource: 'embers', amount: 1 }];

// A 5th-level sorcerer with every slot left and 2 of 5 sorcery points spent.
const sorcerer = character({ spellSlots: slots([[4, 0], [3, 0], [2, 0]]), resources: [resource('points', 5, 2)] });

const gamble = slotsRegain({ count: 1, maxLevel: 4, rolled: 4, optional: true });
const gambleCost = [{ resource: 'gamble', amount: 1 }];

describe('needsPick', () => {
  it('asks for a pick for slots, unless all come back, and for a conversion', () => {
    expect(needsPick(arcane)).toBe(true);
    expect(needsPick(gamble)).toBe(true);
    expect(needsPick(converting)).toBe(true);
    expect(needsPick(slotsRegain({ of: 'pact', all: true }))).toBe(false);
    expect(needsPick({ kind: 'resource', resource: 'dice', amount: 1, afterShortRest: false, onInitiative: false })).toBe(false);
  });
});

describe('gainFromSlot', () => {
  it('gives the slot level, or its entry in the table, and nothing past the table', () => {
    expect(gainFromSlot(converting, 3)).toBe(3);
    expect(gainFromSlot({ ...converting, perLevel: [1, 1, 2] }, 3)).toBe(2);
    expect(gainFromSlot({ ...converting, perLevel: [1, 1, 2] }, 4)).toBe(0);
  });
});

describe('slotsToRegain', () => {
  it('lists the spent levels up to the highest level', () => {
    const spent = character({ spellSlots: slots([[4, 1], [3, 0], [3, 2], [3, 0], [2, 0], [1, 1]]) });
    expect(slotsToRegain(spent, { ...arcane, levels: 9 })).toEqual([{ level: 1, spent: 1, price: null }, { level: 3, spent: 2, price: null }]);
    expect(slotsToRegain(spent, { ...arcane, levels: 9, maxLevel: 2 })).toEqual([{ level: 1, spent: 1, price: null }]);
  });

  it('leaves out levels above the budget of slot levels', () => {
    // A wizard 2 and cleric 3: Arcane Recovery gives one slot level, but only a 2nd-level slot is spent.
    const multiclass = character({ spellSlots: slots([[4, 0], [3, 1]]), resources: [resource('arcane', 1, 0)] });
    const small = { ...arcane, levels: 1 };
    expect(slotsToRegain(multiclass, small)).toEqual([]);
    expect(regainBlocker(multiclass, arcaneCost, small)).toBe('nothingToRegain');
    expect(slotsToRegain(multiclass, arcane)).toEqual([{ level: 2, spent: 1, price: null }]);
    const spent = character({ spellSlots: slots([[4, 1], [3, 1], [3, 1]]) });
    expect(slotsToRegain(spent, arcane).map((option) => option.level)).toEqual([1, 2]);
    expect(slotsToRegain(character({ pactSlots: { count: 2, level: 3, used: 1 } }), slotsRegain({ of: 'pact', levels: 2 }))).toEqual([]);
  });

  it('lists the pact level when a pact slot is spent and not too high', () => {
    const warlock = character({ pactSlots: { count: 2, level: 3, used: 1 } });
    expect(slotsToRegain(warlock, slotsRegain({ of: 'pact', count: 1 }))).toEqual([{ level: 3, spent: 1, price: null }]);
    expect(slotsToRegain(warlock, slotsRegain({ of: 'pact', count: 1, maxLevel: 2 }))).toEqual([]);
    expect(slotsToRegain({ ...warlock, pactSlots: { count: 2, level: 3, used: 0 } }, slotsRegain({ of: 'pact', count: 1 }))).toEqual([]);
  });

  it('lists every level a bought slot can be afforded at, spent or not', () => {
    expect(slotsToRegain(sorcerer, creating)).toEqual([
      { level: 1, spent: 0, price: 2 },
      { level: 2, spent: 0, price: 3 },
    ]);
    const rich = { ...sorcerer, resources: [resource('points', 20, 0)] };
    expect(slotsToRegain(rich, creating).map((option) => option.level)).toEqual([1, 2, 3, 4, 5]);
    const full = { ...rich, extraSlots: [9, 0, 0, 0, 0, 0, 0, 0, 0] };
    expect(slotsToRegain(full, creating).map((option) => option.level)).toEqual([2, 3, 4, 5]);
    expect(slotsToRegain({ ...full, spellSlots: slots([[4, 1]]) }, creating).map((option) => option.level)).toEqual([1, 2, 3, 4, 5]);
  });

  it('lists nothing when every slot comes back', () => {
    expect(slotsToRegain(cleric, slotsRegain({ all: true }))).toEqual([]);
  });
});

describe('slotsToConvert', () => {
  it('lists the levels with a slot left, extra slots included, with what fits', () => {
    const spent = { ...sorcerer, spellSlots: slots([[4, 4], [3, 1], [2, 0]]), extraSlots: [1, 0, 0, 0, 0, 0, 0, 0, 0] };
    expect(slotsToConvert(spent, converting)).toEqual([
      { level: 1, left: 1, gain: 1, fits: 1 },
      { level: 2, left: 2, gain: 2, fits: 2 },
      { level: 3, left: 2, gain: 3, fits: 2 },
    ]);
    expect(slotsToConvert({ ...spent, resources: [resource('points', 5, 1)] }, converting)[2]).toEqual({ level: 3, left: 2, gain: 3, fits: 1 });
  });

  it('leaves out levels past the table and converts a pact slot at its level', () => {
    expect(slotsToConvert(sorcerer, { ...converting, perLevel: [1, 1] }).map((option) => option.level)).toEqual([1, 2]);
    const warlock = { ...sorcerer, pactSlots: { count: 2, level: 3, used: 1 } };
    expect(slotsToConvert(warlock, { ...converting, of: 'pact' })).toEqual([{ level: 3, left: 1, gain: 3, fits: 2 }]);
    expect(slotsToConvert({ ...warlock, pactSlots: { count: 2, level: 3, used: 2 } }, { ...converting, of: 'pact' })).toEqual([]);
  });
});

describe('regainBlocker', () => {
  it('is null when the line can be used', () => {
    expect(regainBlocker(wizard, arcaneCost, arcane)).toBeNull();
    expect(regainBlocker(cleric, embers, prayer)).toBeNull();
    expect(regainBlocker(sorcerer, [], creating)).toBeNull();
    expect(regainBlocker(sorcerer, [], converting)).toBeNull();
  });

  it('wants enough of every cost', () => {
    expect(regainBlocker({ ...wizard, resources: [resource('arcane', 1, 1)] }, arcaneCost, arcane)).toBe('notEnough');
    expect(regainBlocker(wizard, [{ resource: 'gone', amount: 1 }], arcane)).toBe('notEnough');
  });

  it('wants a spent slot within the highest level', () => {
    const rested = { ...cleric, spellSlots: slots([[4, 0], [3, 0], [3, 3]]) };
    expect(regainBlocker(rested, embers, prayer)).toBe('nothingToRegain');
    expect(regainBlocker(rested, embers, slotsRegain({ all: true }))).toBeNull();
    expect(regainBlocker({ ...rested, spellSlots: slots([]) }, embers, slotsRegain({ all: true }))).toBe('nothingToRegain');
    expect(regainBlocker(character({ pactSlots: { count: 2, level: 5, used: 0 } }), [], slotsRegain({ of: 'pact', all: true }))).toBe(
      'nothingToRegain',
    );
  });

  it('lets an optional regain be used with nothing spent, for nothing back', () => {
    const rested = { ...cleric, spellSlots: slots([[4, 0]]), resources: [resource('gamble', 3, 0)] };
    expect(regainBlocker(rested, gambleCost, gamble)).toBeNull();
  });

  it('wants the price of a bought slot', () => {
    expect(regainBlocker({ ...sorcerer, resources: [resource('points', 5, 4)] }, [], creating)).toBe('priceShort');
    expect(regainBlocker({ ...sorcerer, resources: [] }, [], creating)).toBe('priceShort');
  });

  it('wants a used resource to give back', () => {
    const regain: LineRegain = { kind: 'resource', resource: 'dice', amount: 1, afterShortRest: false, onInitiative: false };
    expect(regainBlocker(character({ resources: [resource('dice', 4, 1)] }), [], regain)).toBeNull();
    expect(regainBlocker(character({ resources: [resource('dice', 4, 0)] }), [], regain)).toBe('nothingToRegain');
    expect(regainBlocker(character({ resources: [] }), [], regain)).toBe('nothingToRegain');
  });

  it('wants a slot left and room in the resource to convert', () => {
    expect(regainBlocker({ ...sorcerer, spellSlots: slots([[4, 4]]) }, [], converting)).toBe('noSlotLeft');
    expect(regainBlocker({ ...sorcerer, resources: [resource('points', 5, 0)] }, [], converting)).toBe('nothingToRegain');
  });
});

describe('applyRegain', () => {
  describe('with a budget of slot levels (Arcane Recovery)', () => {
    it('gives back spent slots within the budget and pays the use', () => {
      const result = applyRegain(wizard, arcaneCost, arcane, pick({ 1: 2 }));
      expect(result.ok && result.character.spellSlots.slice(0, 2)).toEqual([{ max: 4, used: 1 }, { max: 3, used: 1 }]);
      expect(result.ok && result.character.resources).toEqual([resource('arcane', 1, 1)]);
      const second = applyRegain(wizard, arcaneCost, arcane, pick({ 2: 1, 3: 0 }));
      expect(second.ok && second.character.spellSlots.slice(0, 2)).toEqual([{ max: 4, used: 3 }, { max: 3, used: 0 }]);
    });

    it('refuses more levels than the budget, an unspent slot, a level too high and an empty pick', () => {
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 1: 1, 2: 1 }))).toEqual({ ok: false, reason: 'overLevels' });
      expect(applyRegain(wizard, arcaneCost, { ...arcane, levels: 9 }, pick({ 2: 2 }))).toEqual({ ok: false, reason: 'notSpent' });
      expect(applyRegain(wizard, arcaneCost, { ...arcane, levels: 9 }, pick({ 3: 1 }))).toEqual({ ok: false, reason: 'notSpent' });
      expect(applyRegain(wizard, arcaneCost, { ...arcane, levels: 9 }, pick({ 6: 1 }))).toEqual({ ok: false, reason: 'tooHigh' });
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 1: 0 }))).toEqual({ ok: false, reason: 'nothingPicked' });
      expect(applyRegain(wizard, arcaneCost, arcane, null)).toEqual({ ok: false, reason: 'nothingPicked' });
      expect(applyRegain(wizard, arcaneCost, arcane, { kind: 'nothing' })).toEqual({ ok: false, reason: 'nothingPicked' });
    });

    it('refuses an amount that is no whole number and a level that is no slot level', () => {
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 1: 1.5 }))).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 1: -1 }))).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 10: 1 }))).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(wizard, arcaneCost, arcane, pick({ 0: 1 }))).toEqual({ ok: false, reason: 'invalidAmount' });
    });

    it('refuses when the use is spent', () => {
      expect(applyRegain({ ...wizard, resources: [resource('arcane', 1, 1)] }, arcaneCost, arcane, pick({ 1: 1 }))).toEqual({
        ok: false,
        reason: 'notEnough',
      });
    });
  });

  describe('with a count and a highest level (Hearth Prayer)', () => {
    it('gives back one slot within the cap and spends an ember', () => {
      const result = applyRegain(cleric, embers, prayer, pick({ 1: 1 }));
      expect(result.ok && result.character.spellSlots.slice(0, 3)).toEqual([{ max: 4, used: 1 }, { max: 3, used: 2 }, { max: 3, used: 3 }]);
      expect(result.ok && result.character.resources).toEqual([resource('embers', 2, 1)]);
    });

    it('refuses a slot above the cap and more slots than the count', () => {
      expect(applyRegain(cleric, embers, prayer, pick({ 2: 1 }))).toEqual({ ok: false, reason: 'tooHigh' });
      expect(applyRegain(cleric, embers, prayer, pick({ 1: 1, 2: 1 }))).toEqual({ ok: false, reason: 'tooHigh' });
      expect(applyRegain(cleric, embers, prayer, pick({ 1: 2 }))).toEqual({ ok: false, reason: 'tooManySlots' });
      expect(applyRegain(cleric, embers, prayer, pick({ 1: 3 }))).toEqual({ ok: false, reason: 'tooManySlots' });
    });
  });

  describe('with every slot (Eldritch Master)', () => {
    const master = slotsRegain({ of: 'pact', all: true });
    const warlock = character({ pactSlots: { count: 4, level: 5, used: 3 }, spellSlots: slots([[2, 2]]) });

    it('gives back every pact slot without a pick, and leaves spell slots alone', () => {
      const result = applyRegain(warlock, [], master, null);
      expect(result.ok && result.character.pactSlots).toEqual({ count: 4, level: 5, used: 0 });
      expect(result.ok && result.character.spellSlots[0]).toEqual({ max: 2, used: 2 });
    });

    it('gives back every spell slot when the regain is of spell slots', () => {
      const result = applyRegain(warlock, [], slotsRegain({ all: true }), null);
      expect(result.ok && [result.character.spellSlots[0], result.character.pactSlots.used]).toEqual([{ max: 2, used: 0 }, 3]);
    });

    it('refuses when no pact slot is spent', () => {
      expect(applyRegain({ ...warlock, pactSlots: { count: 4, level: 5, used: 0 } }, [], master, null)).toEqual({
        ok: false,
        reason: 'nothingToRegain',
      });
    });
  });

  describe('with pact slots one by one', () => {
    it('gives back a spent pact slot of the pact level only', () => {
      const warlock = character({ pactSlots: { count: 2, level: 3, used: 2 } });
      const regain = slotsRegain({ of: 'pact', count: 1 });
      const result = applyRegain(warlock, [], regain, pick({ 3: 1 }));
      expect(result.ok && result.character.pactSlots.used).toBe(1);
      expect(applyRegain(warlock, [], regain, pick({ 2: 1 }))).toEqual({ ok: false, reason: 'notSpent' });
    });
  });

  describe('with a price (Font of Magic creating)', () => {
    it('creates an extra slot past the maximum when the level is full, and pays its price', () => {
      const result = applyRegain(sorcerer, [], creating, pick({ 2: 1 }));
      expect(result.ok && result.character.extraSlots).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0]);
      expect(result.ok && result.character.spellSlots[1]).toEqual({ max: 3, used: 0 });
      expect(result.ok && result.character.resources).toEqual([resource('points', 5, 5)]);
    });

    it('creates an extra slot of a level the character has no slots of', () => {
      const rich = { ...sorcerer, resources: [resource('points', 20, 0)] };
      const result = applyRegain(rich, [], creating, pick({ 5: 1 }));
      expect(result.ok && result.character.extraSlots).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0]);
      expect(result.ok && result.character.resources).toEqual([resource('points', 20, 7)]);
    });

    it('refills a spent slot instead of adding an extra one', () => {
      const spent = { ...sorcerer, spellSlots: slots([[4, 2]]) };
      const result = applyRegain(spent, [], creating, pick({ 1: 1 }));
      expect(result.ok && [result.character.spellSlots[0], result.character.extraSlots]).toEqual([{ max: 4, used: 1 }, noExtra]);
      expect(result.ok && result.character.resources).toEqual([resource('points', 5, 4)]);
    });

    it('refuses a price that is short, a level past the table and an extra slot past the limit', () => {
      expect(applyRegain(sorcerer, [], creating, pick({ 3: 1 }))).toEqual({ ok: false, reason: 'priceShort' });
      expect(applyRegain({ ...sorcerer, resources: [] }, [], creating, pick({ 1: 1 }))).toEqual({ ok: false, reason: 'priceShort' });
      const rich = { ...sorcerer, resources: [resource('points', 99, 0)] };
      expect(applyRegain(rich, [], { ...creating, maxLevel: 9 }, pick({ 6: 1 }))).toEqual({ ok: false, reason: 'tooHigh' });
      const full = { ...rich, extraSlots: [9, 0, 0, 0, 0, 0, 0, 0, 0] };
      expect(applyRegain(full, [], creating, pick({ 1: 1 }))).toEqual({ ok: false, reason: 'tooManySlots' });
    });
  });

  describe('from a slot (Font of Magic converting)', () => {
    it('expends the slot and gives its level in sorcery points', () => {
      const spent = { ...sorcerer, resources: [resource('points', 5, 4)] };
      const result = applyRegain(spent, [], converting, { kind: 'fromSlot', level: 3 });
      expect(result.ok && result.character.spellSlots[2]).toEqual({ max: 2, used: 1 });
      expect(result.ok && result.character.resources).toEqual([resource('points', 5, 1)]);
    });

    it('lets the gain overflow, never past the maximum, and spends an extra slot first', () => {
      const extra = { ...sorcerer, extraSlots: [0, 0, 1, 0, 0, 0, 0, 0, 0], resources: [resource('points', 5, 1)] };
      const result = applyRegain(extra, [], converting, { kind: 'fromSlot', level: 3 });
      expect(result.ok && [result.character.spellSlots[2], result.character.extraSlots[2]]).toEqual([{ max: 2, used: 0 }, 0]);
      expect(result.ok && result.character.resources).toEqual([resource('points', 5, 0)]);
    });

    it('converts a pact slot when the regain is of pact slots', () => {
      const warlock = { ...sorcerer, pactSlots: { count: 2, level: 2, used: 0 } };
      const result = applyRegain(warlock, [], { ...converting, of: 'pact' }, { kind: 'fromSlot', level: 2 });
      expect(result.ok && [result.character.pactSlots.used, result.character.resources[0]?.used]).toEqual([1, 0]);
      expect(applyRegain(warlock, [], { ...converting, of: 'pact' }, { kind: 'fromSlot', level: 1 })).toEqual({ ok: false, reason: 'noSlotLeft' });
    });

    it('refuses a level without a slot left, past the table, full points and no pick', () => {
      expect(applyRegain(sorcerer, [], converting, { kind: 'fromSlot', level: 4 })).toEqual({ ok: false, reason: 'noSlotLeft' });
      expect(applyRegain(sorcerer, [], { ...converting, perLevel: [1, 2] }, { kind: 'fromSlot', level: 3 })).toEqual({ ok: false, reason: 'tooHigh' });
      expect(applyRegain({ ...sorcerer, resources: [resource('points', 5, 0)] }, [], converting, { kind: 'fromSlot', level: 1 })).toEqual({
        ok: false,
        reason: 'nothingToRegain',
      });
      expect(applyRegain(sorcerer, [], converting, { kind: 'fromSlot', level: 0 })).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(sorcerer, [], converting, pick({ 1: 1 }))).toEqual({ ok: false, reason: 'nothingPicked' });
    });
  });

  describe('of a resource (a die from a pool)', () => {
    const dieBack: LineRegain = { kind: 'resource', resource: 'dice', amount: 1, afterShortRest: false, onInitiative: false };
    const fighter = character({ resources: [resource('dice', 4, 3), resource('once', 1, 0)] });
    const once = [{ resource: 'once', amount: 1 }];

    it('gives back one die and spends the use', () => {
      const result = applyRegain(fighter, once, dieBack, null);
      expect(result.ok && result.character.resources).toEqual([resource('dice', 4, 2), resource('once', 1, 1)]);
    });

    it('gives back every use, or an amount no higher than what was used', () => {
      const all = applyRegain(fighter, once, { ...dieBack, amount: 'all' }, null);
      expect(all.ok && all.character.resources[0]).toEqual(resource('dice', 4, 0));
      const many = applyRegain(fighter, once, { ...dieBack, amount: 5 }, null);
      expect(many.ok && many.character.resources[0]).toEqual(resource('dice', 4, 0));
    });

    it('refuses with every die left or the use spent', () => {
      expect(applyRegain({ ...fighter, resources: [resource('dice', 4, 0), resource('once', 1, 0)] }, once, dieBack, null)).toEqual({
        ok: false,
        reason: 'nothingToRegain',
      });
      expect(applyRegain({ ...fighter, resources: [resource('dice', 4, 3), resource('once', 1, 1)] }, once, dieBack, null)).toEqual({
        ok: false,
        reason: 'notEnough',
      });
    });
  });

  describe('with a rolled highest level and nothing back (Spark Gamble)', () => {
    const wizardWithGamble = { ...wizard, spellSlots: slots([[4, 1], [3, 1], [3, 1]]), resources: [resource('gamble', 3, 0)] };

    it('gives back one spent slot at or below the roll', () => {
      const result = applyRegain(wizardWithGamble, gambleCost, gamble, pick({ 2: 1 }, 2));
      expect(result.ok && result.character.spellSlots.slice(0, 3)).toEqual([{ max: 4, used: 1 }, { max: 3, used: 0 }, { max: 3, used: 1 }]);
      expect(result.ok && result.character.resources).toEqual([resource('gamble', 3, 1)]);
    });

    it('refuses a slot above the roll and a roll the die cannot show', () => {
      expect(applyRegain(wizardWithGamble, gambleCost, gamble, pick({ 3: 1 }, 2))).toEqual({ ok: false, reason: 'tooHigh' });
      expect(applyRegain(wizardWithGamble, gambleCost, gamble, pick({ 1: 1 }, 5))).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(wizardWithGamble, gambleCost, gamble, pick({ 1: 1 }, 0))).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(applyRegain(wizardWithGamble, gambleCost, gamble, pick({ 1: 1 }))).toEqual({ ok: false, reason: 'invalidAmount' });
    });

    it('gives nothing back when used on someone else, and still spends the use', () => {
      const result = applyRegain(wizardWithGamble, gambleCost, gamble, { kind: 'nothing' });
      expect(result).toEqual({ ok: true, character: { ...wizardWithGamble, resources: [resource('gamble', 3, 1)] } });
    });
  });
});
