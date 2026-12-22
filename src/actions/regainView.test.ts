import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import { emptyPlayFields, type Resource } from '@/domain/play';
import { regainFields } from '@/domain/regainInput';
import { i18n } from '@/i18n/i18n';
import type { ActionLine } from '@/rules/derive';
import { applyRegain, regainBlocker, slotsToConvert, slotsToRegain, type FromSlotRegain, type LineRegain, type SlotsRegain } from '@/rules/regain';
import { testName } from '@/rules/testLibrary';
import {
  afterShortRestResources,
  initiativeResources,
  nextOffers,
  convertOptionText,
  pickedText,
  regainApplied,
  regainBlockerText,
  regainFieldLabel,
  regainOptionText,
  regainParts,
  regainRefusalText,
  regainsByField,
  shortRestOffers,
} from './regainView';

const t = i18n.t;

function resource(id: string, name: string, max: number, used: number): Resource {
  return { id, name, max, used, pool: false, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, source: null };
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

function slotsRegain(fields: Partial<SlotsRegain>): SlotsRegain {
  return { kind: 'slots', of: 'spell', all: false, count: null, levels: null, maxLevel: 9, rolled: null, price: null, optional: false, afterShortRest: false, ...fields };
}

const font = { resource: 'points', perLevel: [2, 3, 5, 6, 7] };
const arcane = slotsRegain({ levels: 3, maxLevel: 5, afterShortRest: true });
const prayer = slotsRegain({ count: 1, maxLevel: 1 });
const eldritch = slotsRegain({ of: 'pact', all: true });
const creating = slotsRegain({ count: 1, maxLevel: 5, price: font });
const converting: FromSlotRegain = { kind: 'fromSlot', of: 'spell', resource: 'points', perLevel: null, afterShortRest: false };
const gambit: LineRegain = { kind: 'resource', resource: 'dice', amount: 1, afterShortRest: false, onInitiative: false };
const gamble = slotsRegain({ count: 1, maxLevel: 4, rolled: 4, optional: true });

const resources = [
  resource('arcane', 'Arcane Recovery', 1, 0),
  resource('points', 'Sorcery points', 20, 2),
  resource('dice', 'Gambit dice', 4, 1),
];

describe('regainParts', () => {
  it('words each kind of regain as its own parts', () => {
    expect(regainParts(arcane, resources, t)).toEqual(['Up to 3 slot levels', 'Level 5 at most', 'After a short rest']);
    expect(regainParts(slotsRegain({ levels: 1, maxLevel: 5 }), resources, t)).toEqual(['Up to 1 slot level', 'Level 5 at most']);
    expect(regainParts(prayer, resources, t)).toEqual(['1 spell slot', 'Level 1 at most']);
    expect(regainParts(eldritch, resources, t)).toEqual(['All pact slots']);
    expect(regainParts(slotsRegain({ all: true }), resources, t)).toEqual(['All spell slots']);
    expect(regainParts(creating, resources, t)).toEqual(['1 spell slot', 'Level 5 at most', 'Sorcery points 2 to 7']);
    expect(regainParts(converting, resources, t)).toEqual(['Spell slot to Sorcery points']);
    expect(regainParts({ ...converting, of: 'pact' }, resources, t)).toEqual(['Pact slot to Sorcery points']);
    expect(regainParts(gambit, resources, t)).toEqual(['Gambit dice +1']);
    expect(regainParts({ ...gambit, amount: 'all' }, resources, t)).toEqual(['All Gambit dice back']);
    expect(regainParts(gamble, resources, t)).toEqual(['1 spell slot', 'Level up to a d4 roll', 'Or nothing back']);
  });

  it('leaves out a level cap of 9, prices one level alone, and counts pact slots', () => {
    expect(regainParts(slotsRegain({ count: 2 }), resources, t)).toEqual(['2 spell slots']);
    expect(regainParts(slotsRegain({ count: 1, maxLevel: 1, price: font }), resources, t)).toEqual(['1 spell slot', 'Level 1 at most', 'Sorcery points 2']);
    expect(regainParts(slotsRegain({ of: 'pact', count: 1 }), resources, t)).toEqual(['1 pact slot']);
  });

  it('names a resource that is not held from its key', () => {
    expect(regainParts({ ...gambit, resource: 'tactician#gambit-dice' }, [], t)).toEqual(['Gambit Dice +1']);
    expect(regainParts({ ...gambit, resource: '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c' }, [], t)).toEqual(['A homebrew entry +1']);
  });
});

// A 6th-level wizard: three level 1 and two level 2 slots spent, two level 3 slots left.
const wizard = character({ spellSlots: slots([[4, 3], [3, 2], [3, 1]]), resources });
const fresh = character({ spellSlots: slots([[4, 0], [3, 0], [3, 0]]), resources });

describe('regainBlockerText', () => {
  const text = (who: Character, regain: LineRegain, costs: { resource: string; amount: number }[] = []) => {
    const blocker = regainBlocker(who, costs, regain);
    return blocker === null ? null : regainBlockerText(blocker, regain, who.resources, t);
  };

  it('says nothing when Use is on, or when the count already shows that none is left', () => {
    expect(text(wizard, arcane)).toBeNull();
    expect(text(wizard, arcane, [{ resource: 'arcane', amount: 2 }])).toBeNull();
  });

  it('says which slots are not spent', () => {
    expect(text(character({ spellSlots: slots([[4, 1], [3, 2]]) }), prayer)).toBeNull();
    expect(text(character({ spellSlots: slots([[4, 0], [3, 0], [3, 2]]) }), prayer)).toBe('No spent slot of level 1 or lower.');
    expect(text(character({ spellSlots: slots([[4, 0], [3, 0], [3, 2]]) }), slotsRegain({ levels: 1, maxLevel: 5 }))).toBe('No spent slot of level 1 or lower.');
    expect(text(fresh, slotsRegain({ count: 1 }))).toBe('No spell slot is spent.');
    expect(text(fresh, slotsRegain({ all: true }))).toBe('No spell slot is spent.');
    expect(text(character({ pactSlots: { count: 2, level: 3, used: 0 } }), eldritch)).toBe('No pact slot is spent.');
  });

  it('says when nothing comes back, no slot is left to convert or the price is short', () => {
    expect(text(character({ resources: [resource('dice', 'Gambit dice', 4, 0)] }), gambit)).toBe('Nothing to regain.');
    expect(text(character({ resources }), converting)).toBe('No spell slot left.');
    expect(text(character({ resources, pactSlots: { count: 2, level: 3, used: 2 } }), { ...converting, of: 'pact' })).toBe('No pact slot left.');
    expect(text(character({ resources: [resource('points', 'Sorcery points', 5, 4)] }), creating)).toBe('Not enough Sorcery points.');
  });
});

describe('regainRefusalText', () => {
  it('words every refusal', () => {
    expect(regainRefusalText('notEnough', arcane, resources, t)).toBe('Not that many left.');
    expect(regainRefusalText('invalidAmount', arcane, resources, t)).toBe('Enter a whole number.');
    expect(regainRefusalText('nothingToRegain', prayer, resources, t)).toBe('No spent slot of level 1 or lower.');
    expect(regainRefusalText('priceShort', creating, resources, t)).toBe('Not enough Sorcery points.');
    expect(regainRefusalText('noSlotLeft', converting, resources, t)).toBe('No spell slot left.');
    expect(regainRefusalText('overLevels', arcane, resources, t)).toBe('That is more than 3 slot levels.');
    expect(regainRefusalText('nothingPicked', arcane, resources, t)).toBe('Pick a slot.');
    expect(regainRefusalText('tooManySlots', creating, resources, t)).toBe('That is too many slots.');
    expect(regainRefusalText('notSpent', prayer, resources, t)).toBe('That slot is not spent.');
    expect(regainRefusalText('tooHigh', prayer, resources, t)).toBe('That slot is too high.');
  });
});

describe('the dialog texts', () => {
  it('labels a field per spent level and counts what is picked', () => {
    const fields = regainFields(slotsToRegain(wizard, arcane));
    expect(fields.map((field) => regainFieldLabel(field, arcane, t))).toEqual(['Level 1 slots, up to 3', 'Level 2 slots, up to 2', 'Level 3 slots, up to 1']);
    expect(pickedText(2, arcane, t)).toBe('2 of 3 slot levels picked.');
    expect(pickedText(1, slotsRegain({ count: 2 }), t)).toBe('1 of 2 slots picked.');
  });

  it('asks a budget or more than one slot by number fields, and one slot by a pick', () => {
    expect([arcane, slotsRegain({ count: 2 }), prayer, creating, gamble].map(regainsByField)).toEqual([true, true, false, false, false]);
  });

  it('words a slot option, with its price when it is bought, and a slot to convert', () => {
    expect(slotsToRegain(wizard, prayer).map((option) => regainOptionText(option, prayer, resources, t))).toEqual(['Level 1 slot, 3 spent']);
    const upToThird = slotsRegain({ count: 1, maxLevel: 3 });
    expect(slotsToRegain(wizard, upToThird).map((option) => regainOptionText(option, upToThird, resources, t))).toEqual([
      'Level 1 slot, 3 spent',
      'Level 2 slot, 2 spent',
      'Level 3 slot, 1 spent',
    ]);
    expect(slotsToRegain(wizard, creating).map((option) => regainOptionText(option, creating, resources, t))).toEqual([
      'Level 1 slot, 3 spent · 2 Sorcery points',
      'Level 2 slot, 2 spent · 3 Sorcery points',
      'Level 3 slot, 1 spent · 5 Sorcery points',
      'Level 4 slot, 0 spent · 6 Sorcery points',
      'Level 5 slot, 0 spent · 7 Sorcery points',
    ]);
    const pact = character({ pactSlots: { count: 2, level: 3, used: 1 } });
    const pactOne = slotsRegain({ of: 'pact', count: 1 });
    expect(slotsToRegain(pact, pactOne).map((option) => regainOptionText(option, pactOne, resources, t))).toEqual(['Pact slot, level 3, 1 spent']);
    expect(slotsToConvert(wizard, converting).map((option) => convertOptionText(option, converting, t))).toEqual([
      'Level 1 slot, 1 left',
      'Level 2 slot, 1 left',
      'Level 3 slot, 2 left',
    ]);
  });
});

describe('regainApplied', () => {
  it('reads out the slot lines that changed, then the resources', () => {
    const regained = applyRegain(wizard, [{ resource: 'arcane', amount: 1 }], arcane, { kind: 'slots', slots: { 1: 1, 2: 1 }, roll: null });
    if (!regained.ok) {
      throw new Error('Arcane Recovery has a use left.');
    }
    expect(regainApplied(wizard, regained.character, t)).toEqual(['Level 1: 2 of 4 left.', 'Level 2: 2 of 3 left.', 'Arcane Recovery 0 of 1 left.']);
  });

  it('reads out a bought extra slot, and a level whose last extra slot was spent', () => {
    const sorcerer = character({ spellSlots: slots([[4, 0], [3, 0], [2, 0]]), resources });
    const bought = applyRegain(sorcerer, [], creating, { kind: 'slots', slots: { 4: 1 }, roll: null });
    if (!bought.ok) {
      throw new Error('Six points buy a level 4 slot.');
    }
    expect(regainApplied(sorcerer, bought.character, t)).toEqual(['Level 4: 1 extra.', 'Sorcery points 12 of 20 left.']);
    const converted = applyRegain(bought.character, [], converting, { kind: 'fromSlot', level: 4 });
    if (!converted.ok) {
      throw new Error('The extra slot converts.');
    }
    expect(regainApplied(bought.character, converted.character, t)).toEqual(['Level 4: 0 extra.', 'Sorcery points 16 of 20 left.']);
  });
});

describe('after a short rest', () => {
  const line = (name: string, regain: LineRegain | null, costs: ActionLine['costs'], fields: Partial<ActionLine> = {}): ActionLine => ({
    type: 'free',
    name,
    source: { id: 'wizard', name: 'Wizard', level: 1 },
    costs,
    unlimited: false,
    unheld: false,
    starts: null,
    bringsUp: null,
    slot: null,
    heal: null,
    creatures: null,
    regain,
    needs: null,
    offIn: null,
    castingAbility: null,
    spellLine: null,
    notes: [],
    ...fields,
  });
  const recovery = line('Arcane Recovery', arcane, [{ resource: 'arcane', amount: 1 }]);
  const natural = line('Natural Recovery', { ...arcane, levels: 2 }, [{ resource: 'natural', amount: 1 }]);
  const lines = [
    recovery,
    line('Hearth Prayer', prayer, [{ resource: 'arcane', amount: 1 }]),
    line('Bless', null, [{ resource: 'arcane', amount: 1 }]),
    natural,
    line('Unheld recovery', arcane, [], { unheld: true }),
    line('Blocked recovery', arcane, [], { needs: 'noArmor' }),
  ];

  it('offers each held line used then that has a use left and something to regain', () => {
    expect(shortRestOffers(wizard, lines).map((offered) => offered.name)).toEqual(['Arcane Recovery']);
    const druidToo = { ...wizard, resources: [...resources, resource('natural', 'Natural Recovery', 1, 0)] };
    expect(shortRestOffers(druidToo, lines).map((offered) => offered.name)).toEqual(['Arcane Recovery', 'Natural Recovery']);
  });

  it('offers nothing once the use is spent or with no slot spent', () => {
    const spent = { ...wizard, resources: [resource('arcane', 'Arcane Recovery', 1, 1)] };
    expect(shortRestOffers(spent, lines)).toEqual([]);
    expect(shortRestOffers(fresh, lines)).toEqual([]);
  });

  it('checks the next offers against the character the last one left', () => {
    // Only one level 1 slot spent: Arcane Recovery takes it, so Natural Recovery has nothing left to regain.
    const both = character({ spellSlots: slots([[4, 1]]), resources: [...resources, resource('natural', 'Natural Recovery', 1, 0)] });
    const offered = shortRestOffers(both, lines);
    expect(offered.map((each) => each.name)).toEqual(['Arcane Recovery', 'Natural Recovery']);
    const used = applyRegain(both, recovery.costs, arcane, { kind: 'slots', slots: { 1: 1 }, roll: null });
    if (!used.ok) {
      throw new Error('Arcane Recovery regains the slot.');
    }
    expect(nextOffers(used.character, offered)).toEqual([]);
    expect(nextOffers(both, offered).map((each) => each.name)).toEqual(['Natural Recovery']);
    const twoSpent = { ...both, spellSlots: slots([[4, 2]]) };
    const usedOne = applyRegain(twoSpent, recovery.costs, arcane, { kind: 'slots', slots: { 1: 1 }, roll: null });
    expect(usedOne.ok ? nextOffers(usedOne.character, offered).map((each) => each.name) : null).toEqual(['Natural Recovery']);
  });

  it('marks the resources those lines spend', () => {
    expect([...afterShortRestResources(lines)]).toEqual(['arcane', 'natural']);
  });
});

describe('initiativeResources', () => {
  const line = (name: string, regain: LineRegain, fields: Partial<ActionLine> = {}): ActionLine => ({
    type: 'free',
    name,
    source: { id: 'monk', name: 'Monk', level: 20 },
    costs: [],
    unlimited: false,
    unheld: false,
    starts: null,
    bringsUp: null,
    slot: null,
    heal: null,
    creatures: null,
    regain,
    needs: null,
    offIn: null,
    castingAbility: null,
    spellLine: null,
    notes: [],
    ...fields,
  });
  const onInitiative = (resourceId: string, amount: number | 'all'): LineRegain => ({ ...gambit, resource: resourceId, amount, onInitiative: true });

  it('marks what each resource gets back on initiative, by its first held line', () => {
    const lines = [
      line('Gambit Recovery', gambit),
      line('Perfect Self', onInitiative('ki', 4)),
      line('Second Self', onInitiative('ki', 2)),
      line('Superior Inspiration', onInitiative('bardic', 'all')),
      line('Unheld Self', onInitiative('dice', 1), { unheld: true }),
    ];
    expect([...initiativeResources(lines)]).toEqual([
      ['bardic', 'all'],
      ['ki', 4],
    ]);
  });

  it('keeps the mark while the line needs something that fails now', () => {
    expect([...initiativeResources([line('Perfect Self', onInitiative('ki', 4), { needs: 'noArmor' })])]).toEqual([['ki', 4]]);
  });
});
