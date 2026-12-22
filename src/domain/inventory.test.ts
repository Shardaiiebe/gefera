import { describe, expect, it } from 'vitest';
import { noCoins } from './coins';
import {
  applyItemChange,
  applyItemChanges,
  attunedCount,
  canAttune,
  canBecomeContainer,
  carriedWeight,
  checkMove,
  followsItemRules,
  heldBy,
  liftContents,
  newItem,
  oldestFirst,
  planMove,
  rootHolder,
  splitStack,
  type Holder,
  type InventoryWorld,
  type Item,
  type ItemChange,
} from './inventory';
import { parseName } from './name';

const onHero = (id = 'h1'): Holder => ({ kind: 'character', id });
const inBox = (id = 'box'): Holder => ({ kind: 'container', id });
const atInn = (id = 'inn'): Holder => ({ kind: 'place', id });

function item(id: string, holder: Holder, patch: Partial<Item> = {}): Item {
  return {
    id,
    campaignId: 'k1',
    holder,
    name: id,
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: false,
    attuned: false,
    equipped: false,
    gear: null,
    chargesUsed: 0,
    usesKept: {},
    madeFor: [],
    isContainer: false,
    contentsWeightless: false,
    libraryRef: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

const box = (holder: Holder = onHero(), patch: Partial<Item> = {}) =>
  item('box', holder, { isContainer: true, weightHundredths: 500, ...patch });
const ring = (id: string, holder: Holder, patch: Partial<Item> = {}) =>
  item(id, holder, { needsAttunement: true, ...patch });

function worldOf(items: readonly Item[]): InventoryWorld {
  return {
    itemsById: new Map(items.map((entry) => [entry.id, entry])),
    characters: new Map(
      [
        { id: 'h1', campaignId: 'k1', archived: false },
        { id: 'h2', campaignId: 'k1', archived: false },
        { id: 'retired', campaignId: 'k1', archived: true },
        { id: 'stranger', campaignId: 'k2', archived: false },
      ].map((character) => [character.id, character]),
    ),
    places: new Map(
      [
        { id: 'inn', campaignId: 'k1' },
        { id: 'far', campaignId: 'k2' },
      ].map((place) => [place.id, place]),
    ),
  };
}

describe('newItem', () => {
  it('starts unattuned with both times set to now', () => {
    const name = parseName('Rope');
    if (!name.ok) {
      throw new Error('Invalid test name');
    }
    const holder = onHero();
    const created = newItem({
      id: 'i1',
      campaignId: 'k1',
      holder,
      fields: {
        name: name.name,
        quantity: 1,
        weightHundredths: 1_000,
        value: { amount: 1, coin: 'gp' },
        notes: '50 feet',
        needsAttunement: false,
        isContainer: false,
        contentsWeightless: false,
      },
      libraryRef: null,
      now: 7,
    });

    expect(created).toEqual({
      ...item('i1', onHero(), { name: 'Rope', weightHundredths: 1_000, value: { amount: 1, coin: 'gp' } }),
      notes: '50 feet',
      createdAt: 7,
      updatedAt: 7,
    });
    expect(created.holder).not.toBe(holder);
  });

  it('keeps only the item fields of a wider object', () => {
    const name = parseName('Rope');
    if (!name.ok) {
      throw new Error('Invalid test name');
    }
    const wider = {
      name: name.name,
      quantity: 1,
      weightHundredths: 0,
      value: { amount: 0, coin: 'gp' as const, extra: true },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
      extra: 'not an item field',
    };

    expect(newItem({ id: 'i1', campaignId: 'k1', holder: onHero(), fields: wider, libraryRef: null, now: 7 })).toEqual({
      ...item('i1', onHero(), { name: 'Rope' }),
      createdAt: 7,
      updatedAt: 7,
    });
  });

  it('keeps a copy of the library link', () => {
    const name = parseName('Rope');
    if (!name.ok) {
      throw new Error('Invalid test name');
    }
    const libraryRef = { packId: 'srd-5.1', entryId: 'srd-5.1:item:rope-hempen-50-feet' };
    const fields = {
      name: name.name,
      quantity: 1,
      weightHundredths: 1_000,
      value: { amount: 1, coin: 'gp' as const },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    };
    const created = newItem({ id: 'i1', campaignId: 'k1', holder: onHero(), fields, libraryRef, now: 7 });

    expect(created.libraryRef).toEqual(libraryRef);
    expect(created.libraryRef).not.toBe(libraryRef);
  });
});

describe('followsItemRules', () => {
  it.each<[string, Item, boolean]>([
    ['a plain item', item('a', onHero(), { quantity: 5 }), true],
    ['a container', box(), true],
    ['a weightless container', box(onHero(), { contentsWeightless: true }), true],
    ['an attuned ring', ring('r', onHero(), { attuned: true }), true],
    ['weightless without being a container', item('a', onHero(), { contentsWeightless: true }), false],
    ['a container of 2', box(onHero(), { quantity: 2 }), false],
    ['attuned without needing it', item('a', onHero(), { attuned: true }), false],
    ['attuned with quantity 2', ring('r', onHero(), { attuned: true, quantity: 2 }), false],
    ['a container in a container', box(inBox('other')), false],
    ['an item held by itself', item('a', inBox('a')), false],
  ])('%s: %s', (_label, entry, expected) => {
    expect(followsItemRules(entry)).toBe(expected);
  });
});

describe('rootHolder', () => {
  const items = [box(), item('a', inBox()), item('lost', inBox('missing'))];
  const byId = new Map(items.map((entry) => [entry.id, entry]));

  it('gives the holder of a loose item and the container holder of its contents', () => {
    expect(rootHolder(box(), byId)).toEqual(onHero());
    expect(rootHolder(item('a', inBox()), byId)).toEqual(onHero());
  });

  it('gives nothing for an item in a missing container', () => {
    expect(rootHolder(item('lost', inBox('missing')), byId)).toBeUndefined();
  });
});

describe('carriedWeight', () => {
  it.each<[string, Item[], number]>([
    ['nothing', [], 0],
    ['loose items', [item('a', onHero(), { quantity: 2, weightHundredths: 150 })], 300],
    ['a container with contents', [box(), item('a', inBox(), { quantity: 3, weightHundredths: 5 })], 515],
    [
      'a weightless container',
      [box(onHero(), { contentsWeightless: true }), item('a', inBox(), { weightHundredths: 1_000 })],
      500,
    ],
    [
      'items elsewhere',
      [
        item('inn', atInn(), { weightHundredths: 100 }),
        item('other', onHero('h2'), { weightHundredths: 100 }),
        box(atInn()),
        item('in inn box', inBox(), { weightHundredths: 100 }),
      ],
      0,
    ],
    ['3 items of 0.05 lb', [item('a', onHero(), { quantity: 3, weightHundredths: 5 })], 15],
  ])('weighs %s', (_label, items, hundredths) => {
    expect(carriedWeight('h1', items, noCoins())).toBe(hundredths);
  });

  it('adds coins at 50 per pound', () => {
    expect(carriedWeight('h1', [], { ...noCoins(), gp: 60, sp: 40 })).toBe(200);
    expect(carriedWeight('h1', [item('a', onHero(), { weightHundredths: 100 })], { ...noCoins(), cp: 1 })).toBe(102);
  });
});

describe('attunement', () => {
  const attuned = [
    ring('r1', onHero(), { attuned: true }),
    ring('r2', onHero(), { attuned: true }),
    box(),
    ring('r3', inBox(), { attuned: true }),
  ];

  it('counts attuned items on the character and in its containers', () => {
    expect(attunedCount('h1', attuned)).toBe(3);
    expect(attunedCount('h1', attuned.slice(0, 2))).toBe(2);
    expect(attunedCount('h2', attuned)).toBe(0);
  });

  it('allows the 3rd and refuses the 4th', () => {
    const two = [...attuned.slice(0, 2), box(), ring('r3', inBox())];
    expect(canAttune(ring('r3', inBox()), 'h1', two, 3)).toEqual({ ok: true });
    const fourth = ring('r4', onHero());
    expect(canAttune(fourth, 'h1', [...attuned, fourth], 3)).toEqual({ ok: false, reason: 'limit' });
  });

  it('allows the 4th once the limit is 4', () => {
    const fourth = ring('r4', onHero());
    expect(canAttune(fourth, 'h1', [...attuned, fourth], 4)).toEqual({ ok: true });
  });

  it('accepts an item that is already attuned at the limit', () => {
    expect(canAttune(attuned[0] as Item, 'h1', attuned, 3)).toEqual({ ok: true });
  });

  it('refuses an item at a place or on someone else', () => {
    expect(canAttune(ring('r', atInn()), 'h1', [ring('r', atInn())], 3)).toEqual({ ok: false, reason: 'notCarried' });
    expect(canAttune(ring('r', onHero('h2')), 'h1', [], 3)).toEqual({ ok: false, reason: 'notCarried' });
  });

  it.each([
    ['without needing attunement', item('a', onHero())],
    ['with quantity 2', ring('r', onHero(), { quantity: 2 })],
  ])('refuses an item %s', (_label, entry) => {
    expect(canAttune(entry, 'h1', [entry], 3)).toEqual({ ok: false, reason: 'notAttunable' });
  });
});

describe('checkMove', () => {
  const otherBox = item('otherBox', atInn(), { isContainer: true });
  const strangerBox = item('strangerBox', onHero('stranger'), { campaignId: 'k2', isContainer: true });
  const retiredBox = item('retiredBox', onHero('retired'), { isContainer: true });
  const plain = item('plain', onHero());
  const items = [box(), otherBox, strangerBox, retiredBox, plain];
  const world = worldOf(items);

  it.each<[string, Item, Holder, string]>([
    ['to a missing character', plain, onHero('nobody'), 'missing'],
    ['to a missing place', plain, atInn('nowhere'), 'missing'],
    ['into a missing container', plain, inBox('nothing'), 'missing'],
    ['to a character of another campaign', plain, onHero('stranger'), 'otherCampaign'],
    ['to a place of another campaign', plain, atInn('far'), 'otherCampaign'],
    ['into a container of another campaign', plain, inBox('strangerBox'), 'otherCampaign'],
    ['to an archived character', plain, onHero('retired'), 'archived'],
    ['into a container of an archived character', plain, inBox('retiredBox'), 'archived'],
    ['to where it already is', plain, onHero(), 'sameHolder'],
    ['into itself', box(), inBox(), 'self'],
    ['into an item that is not a container', item('a', onHero()), inBox('plain'), 'notAContainer'],
    ['a container into a container', box(), inBox('otherBox'), 'containerIntoContainer'],
  ])('refuses a move %s', (_label, entry, to, reason) => {
    expect(checkMove(entry, to, world)).toEqual({ ok: false, reason });
  });

  it.each<[string, Holder]>([
    ['to another character', onHero('h2')],
    ['to a place', atInn()],
    ['into its own container', inBox()],
    ['into a container held elsewhere', inBox('otherBox')],
  ])('allows a move %s', (_label, to) => {
    expect(checkMove(plain, to, world)).toEqual({ ok: true });
  });
});

describe('splitStack', () => {
  const stack = item('arrows', onHero(), { quantity: 10, notes: 'Silvered', createdAt: 2 });

  it('splits 3 of 10 into a new stack with the same details', () => {
    expect(splitStack(stack, 3, 'new', 9)).toEqual({
      ok: true,
      kept: { ...stack, quantity: 7, updatedAt: 9 },
      part: { ...stack, id: 'new', quantity: 3, createdAt: 9, updatedAt: 9 },
    });
  });

  it('keeps the library link on both stacks', () => {
    const libraryRef = { packId: 'srd-5.1', entryId: 'srd-5.1:item:arrow' };
    const split = splitStack({ ...stack, libraryRef }, 3, 'new', 9);
    if (!split.ok) {
      throw new Error('The split should work.');
    }

    expect(split.kept.libraryRef).toEqual(libraryRef);
    expect(split.part.libraryRef).toEqual(libraryRef);
    expect(split.part.libraryRef).not.toBe(libraryRef);
  });

  it('leaves the kept uses with the part that stays, and the part that leaves starts fresh', () => {
    const spent = { ...stack, chargesUsed: 2, usesKept: { daily: 1 } };
    const split = splitStack(spent, 3, 'new', 9);
    expect(split.ok && [split.kept, split.part]).toMatchObject([
      { chargesUsed: 2, usesKept: { daily: 1 } },
      { chargesUsed: 0, usesKept: {} },
    ]);
    const taken = planMove({ ...spent, equipped: true }, 3, atInn(), worldOf([spent]), 'new', 9);
    expect(taken.ok && taken.put).toMatchObject([
      { equipped: true, chargesUsed: 2, usesKept: { daily: 1 } },
      { id: 'new', equipped: false, chargesUsed: 0, usesKept: {} },
    ]);
  });

  it.each([0, 10, 11, 1.5])('refuses a count of %d', (count) => {
    expect(splitStack(stack, count, 'new', 9)).toEqual({ ok: false, reason: 'count' });
  });

  it('refuses a container', () => {
    expect(splitStack(box(), 1, 'new', 9)).toEqual({ ok: false, reason: 'container' });
  });
});

describe('planMove', () => {
  it('moves a whole stack and stamps it', () => {
    const arrows = item('arrows', onHero(), { quantity: 10 });
    expect(planMove(arrows, 10, atInn(), worldOf([arrows]), 'new', 9)).toEqual({
      ok: true,
      put: [{ ...arrows, holder: atInn(), updatedAt: 9 }],
    });
  });

  it('moves part of a stack as a new stack', () => {
    const arrows = item('arrows', onHero(), { quantity: 10 });
    expect(planMove(arrows, 4, atInn(), worldOf([arrows]), 'new', 9)).toEqual({
      ok: true,
      put: [
        { ...arrows, quantity: 6, updatedAt: 9 },
        { ...arrows, id: 'new', holder: atInn(), quantity: 4, createdAt: 9, updatedAt: 9 },
      ],
    });
  });

  it('refuses a count outside the stack and a refused holder', () => {
    const arrows = item('arrows', onHero(), { quantity: 10 });
    expect(planMove(arrows, 0, atInn(), worldOf([arrows]), 'new', 9)).toEqual({ ok: false, reason: 'count' });
    expect(planMove(arrows, 11, atInn(), worldOf([arrows]), 'new', 9)).toEqual({ ok: false, reason: 'count' });
    expect(planMove(arrows, 10, atInn('far'), worldOf([arrows]), 'new', 9)).toEqual({
      ok: false,
      reason: 'otherCampaign',
    });
  });

  it('keeps attunement within the character', () => {
    const attuned = ring('r', onHero(), { attuned: true });
    const result = planMove(attuned, 1, inBox(), worldOf([box(), attuned]), 'new', 9);
    expect(result).toEqual({ ok: true, put: [{ ...attuned, holder: inBox(), updatedAt: 9 }] });
  });

  it('clears attunement when the item leaves the character', () => {
    const attuned = ring('r', inBox(), { attuned: true });
    const world = worldOf([box(), attuned]);
    expect(planMove(attuned, 1, onHero('h2'), world, 'new', 9)).toEqual({
      ok: true,
      put: [{ ...attuned, holder: onHero('h2'), attuned: false, updatedAt: 9 }],
    });
    expect(planMove(attuned, 1, atInn(), world, 'new', 9)).toMatchObject({ put: [{ attuned: false }] });
  });

  it('moves a container with its contents and clears their attunement when it leaves', () => {
    const attuned = ring('r', inBox(), { attuned: true });
    const loose = item('rope', inBox());
    const result = planMove(box(), 1, atInn(), worldOf([box(), attuned, loose]), 'new', 9);
    expect(result).toEqual({
      ok: true,
      put: [
        { ...box(), holder: atInn(), updatedAt: 9 },
        { ...attuned, attuned: false, updatedAt: 9 },
      ],
    });
  });

  it('keeps the contents untouched when a container moves within the character', () => {
    const container = box(atInn());
    const attuned = ring('r', inBox());
    expect(planMove(container, 1, onHero(), worldOf([container, attuned]), 'new', 9)).toEqual({
      ok: true,
      put: [{ ...container, holder: onHero(), updatedAt: 9 }],
    });
  });
});

describe('liftContents', () => {
  it('gives the contents the container holder', () => {
    const container = box(atInn());
    const contents = [item('a', inBox()), item('b', inBox())];
    expect(liftContents(container, [container, ...contents, item('c', atInn())], 9)).toEqual(
      contents.map((entry) => ({ ...entry, holder: atInn(), updatedAt: 9 })),
    );
  });
});

describe('canBecomeContainer', () => {
  it.each<[string, Item, boolean]>([
    ['a single loose item', item('a', onHero()), true],
    ['an item at a place', item('a', atInn()), true],
    ['a stack of 2', item('a', onHero(), { quantity: 2 }), false],
    ['an item in a container', item('a', inBox()), false],
  ])('%s: %s', (_label, entry, expected) => {
    expect(canBecomeContainer(entry)).toBe(expected);
  });
});

describe('heldBy', () => {
  it('gives the direct items and the contents of its containers', () => {
    const items = [
      box(),
      item('a', inBox()),
      item('b', onHero()),
      item('c', onHero('h2')),
      item('otherBox', atInn(), { isContainer: true }),
      item('d', inBox('otherBox')),
    ];
    expect(heldBy(onHero(), items).map((entry) => entry.id)).toEqual(['box', 'b', 'a']);
    expect(heldBy(atInn(), items).map((entry) => entry.id)).toEqual(['otherBox', 'd']);
  });
});

describe('applyItemChange', () => {
  const name = parseName('Lantern');
  if (!name.ok) {
    throw new Error('Invalid test name');
  }

  it.each<[string, Item, ItemChange, Partial<Item>]>([
    ['name', item('a', onHero()), { field: 'name', value: name.name }, { name: 'Lantern' }],
    ['quantity', item('a', onHero()), { field: 'quantity', value: 4 }, { quantity: 4 }],
    ['weight', item('a', onHero()), { field: 'weightHundredths', value: 250 }, { weightHundredths: 250 }],
    ['value', item('a', onHero()), { field: 'value', value: { amount: 5, coin: 'sp' } }, { value: { amount: 5, coin: 'sp' } }],
    ['notes', item('a', onHero()), { field: 'notes', value: 'Hooded' }, { notes: 'Hooded' }],
    ['needs attunement', item('a', onHero()), { field: 'needsAttunement', value: true }, { needsAttunement: true }],
    [
      'needs attunement off, which ends attunement',
      ring('r', onHero(), { attuned: true }),
      { field: 'needsAttunement', value: false },
      { needsAttunement: false, attuned: false },
    ],
    [
      'quantity above 1, which ends attunement',
      ring('r', onHero(), { attuned: true }),
      { field: 'quantity', value: 2 },
      { quantity: 2, attuned: false },
    ],
    ['container on', item('a', onHero()), { field: 'isContainer', value: true }, { isContainer: true }],
    ['contents weightless', box(), { field: 'contentsWeightless', value: true }, { contentsWeightless: true }],
    ['contents weightless off', item('a', onHero()), { field: 'contentsWeightless', value: false }, {}],
  ])('changes %s', (_label, entry, change, patch) => {
    expect(applyItemChange(entry, change, [], 9)).toEqual({ ok: true, put: [{ ...entry, ...patch, updatedAt: 9 }] });
  });

  it('turns a container off, clears weightless and lifts its contents', () => {
    const container = box(atInn(), { contentsWeightless: true });
    const contents = item('a', inBox());
    expect(applyItemChange(container, { field: 'isContainer', value: false }, [contents], 9)).toEqual({
      ok: true,
      put: [
        { ...container, isContainer: false, contentsWeightless: false, updatedAt: 9 },
        { ...contents, holder: atInn(), updatedAt: 9 },
      ],
    });
  });

  it.each<[string, Item, ItemChange, string]>([
    ['a container quantity of 2', box(), { field: 'quantity', value: 2 }, 'containerQuantity'],
    ['a container in a container', item('a', inBox()), { field: 'isContainer', value: true }, 'cannotBeContainer'],
    ['a container of a stack', item('a', onHero(), { quantity: 3 }), { field: 'isContainer', value: true }, 'cannotBeContainer'],
    ['weightless contents without a container', item('a', onHero()), { field: 'contentsWeightless', value: true }, 'notAContainer'],
  ])('refuses %s', (_label, entry, change, reason) => {
    expect(applyItemChange(entry, change, [], 9)).toEqual({ ok: false, reason });
  });
});

describe('applyItemChanges', () => {
  it('puts nothing for no changes', () => {
    expect(applyItemChanges(item('a', onHero()), [], [], 9)).toEqual({ ok: true, put: [] });
  });

  it('applies each change to the result of the one before', () => {
    const stack = item('a', onHero(), { quantity: 3 });
    const changes: ItemChange[] = [
      { field: 'quantity', value: 1 },
      { field: 'isContainer', value: true },
      { field: 'contentsWeightless', value: true },
    ];
    expect(applyItemChanges(stack, changes, [], 9)).toEqual({
      ok: true,
      put: [{ ...stack, quantity: 1, isContainer: true, contentsWeightless: true, updatedAt: 9 }],
    });
  });

  it('keeps the contents a step lifted out', () => {
    const container = box(atInn(), { contentsWeightless: true });
    const contents = item('a', inBox());
    const changes: ItemChange[] = [
      { field: 'isContainer', value: false },
      { field: 'quantity', value: 4 },
    ];
    expect(applyItemChanges(container, changes, [contents], 9)).toEqual({
      ok: true,
      put: [
        { ...container, isContainer: false, contentsWeightless: false, quantity: 4, updatedAt: 9 },
        { ...contents, holder: atInn(), updatedAt: 9 },
      ],
    });
  });

  it('refuses the whole list when one step is refused', () => {
    const changes: ItemChange[] = [
      { field: 'notes', value: 'Leather' },
      { field: 'quantity', value: 2 },
    ];
    expect(applyItemChanges(box(), changes, [], 9)).toEqual({ ok: false, reason: 'containerQuantity' });
  });
});

describe('oldestFirst', () => {
  it('sorts by creation time, then id', () => {
    const items = [item('b', onHero(), { createdAt: 2 }), item('c', onHero(), { createdAt: 1 }), item('a', onHero(), { createdAt: 2 })];
    expect(items.sort(oldestFirst).map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
  });
});
