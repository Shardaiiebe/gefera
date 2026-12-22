import { describe, expect, it } from 'vitest';
import type { Holder, Item } from '@/domain/inventory';
import type { GearOwner } from './gearView';
import { coinDestinations, moveDestinations, type MoveDestination, type MoveTargetLists } from './moveDestinations';

const onVeylan: Holder = { kind: 'character', id: 'veylan' };
const atInn: Holder = { kind: 'place', id: 'inn' };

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

const veylanOwner: GearOwner = { kind: 'character', id: 'veylan', name: 'Veylan', attunementLimit: 3 };
const innOwner: GearOwner = { kind: 'place', id: 'inn', name: 'Inn' };
const veylan = { id: 'veylan', campaignId: 'k1', name: 'Veylan', archived: false };
const hesk = { id: 'hesk', campaignId: 'k1', name: 'Hesk', archived: false };
const inn = { id: 'inn', campaignId: 'k1', name: 'Inn' };
const ship = { id: 'ship', campaignId: 'k1', name: 'Ship' };

const backpack = item('backpack', onVeylan, { name: 'Backpack', isContainer: true });
const sack = item('sack', onVeylan, { name: 'Sack', isContainer: true });
const rope = item('rope', onVeylan);
const torch = item('torch', { kind: 'container', id: 'backpack' });
const gear = [backpack, sack, rope, torch];

const chest = item('chest', atInn, { name: 'Chest', isContainer: true });
const barrel = item('barrel', { kind: 'place', id: 'ship' }, { name: 'Barrel', isContainer: true });
const quiver = item('quiver', { kind: 'character', id: 'hesk' }, { name: 'Quiver', isContainer: true });
const lantern = item('lantern', atInn);
const gold = item('gold', { kind: 'container', id: 'chest' });
const innItems = [chest, lantern, gold];

const targets: MoveTargetLists = {
  characters: [veylan, hesk],
  places: [inn, ship],
  containers: [backpack, sack, chest, barrel, quiver],
};

function labels(destinations: readonly MoveDestination[]): string[] {
  return destinations.map(({ kind, name, heldBy }) => [kind, name, heldBy?.name].filter((part) => part !== undefined).join(' '));
}

describe('moveDestinations from a character', () => {
  it('offers its containers, each other character and each place with their containers', () => {
    expect(labels(moveDestinations(rope, veylanOwner, gear, targets))).toEqual([
      'container Backpack',
      'container Sack',
      'character Hesk',
      'container Quiver Hesk',
      'place Inn',
      'container Chest Inn',
      'place Ship',
      'container Barrel Ship',
    ]);
  });

  it('gives each destination its holder', () => {
    const destinations = moveDestinations(rope, veylanOwner, gear, targets);
    expect(destinations.find((destination) => destination.name === 'Chest')).toEqual({
      kind: 'container',
      holder: { kind: 'container', id: 'chest' },
      name: 'Chest',
      heldBy: { kind: 'place', name: 'Inn' },
    });
    expect(destinations.find((destination) => destination.name === 'Inn')?.holder).toEqual(atInn);
    expect(destinations.find((destination) => destination.name === 'Quiver')).toEqual({
      kind: 'container',
      holder: { kind: 'container', id: 'quiver' },
      name: 'Quiver',
      heldBy: { kind: 'character', name: 'Hesk' },
    });
  });

  it('offers the character itself for an item in a container', () => {
    expect(moveDestinations(torch, veylanOwner, gear, targets)[0]).toEqual({
      kind: 'self',
      holder: onVeylan,
      name: 'Veylan',
      heldBy: null,
    });
    expect(labels(moveDestinations(torch, veylanOwner, gear, targets)).slice(0, 3)).toEqual([
      'self Veylan',
      'container Sack',
      'character Hesk',
    ]);
  });

  it('never puts a container into a container', () => {
    expect(labels(moveDestinations(backpack, veylanOwner, gear, targets))).toEqual([
      'character Hesk',
      'place Inn',
      'place Ship',
    ]);
  });

  it('leaves out archived characters', () => {
    const withArchived = { ...targets, characters: [veylan, { ...hesk, archived: true }] };
    const offered = labels(moveDestinations(rope, veylanOwner, gear, withArchived));
    expect(offered).not.toContain('character Hesk');
    expect(offered).not.toContain('container Quiver Hesk');
  });

  it('offers its own containers before the targets have loaded', () => {
    expect(labels(moveDestinations(rope, veylanOwner, gear, { characters: [], places: [], containers: [] }))).toEqual(
      ['container Backpack', 'container Sack'],
    );
  });
});

describe('moveDestinations from a place', () => {
  it('offers its containers, each character and each other place with their containers', () => {
    expect(labels(moveDestinations(lantern, innOwner, innItems, targets))).toEqual([
      'container Chest',
      'character Veylan',
      'container Backpack Veylan',
      'container Sack Veylan',
      'character Hesk',
      'container Quiver Hesk',
      'place Ship',
      'container Barrel Ship',
    ]);
  });

  it('offers the place itself for an item in one of its containers', () => {
    expect(labels(moveDestinations(gold, innOwner, innItems, targets))).toEqual([
      'self Inn',
      'character Veylan',
      'container Backpack Veylan',
      'container Sack Veylan',
      'character Hesk',
      'container Quiver Hesk',
      'place Ship',
      'container Barrel Ship',
    ]);
  });
});

describe('coinDestinations', () => {
  it('offers the other characters and the places from a character', () => {
    expect(coinDestinations(veylanOwner, targets)).toEqual([
      { holder: { kind: 'character', id: 'hesk' }, name: 'Hesk' },
      { holder: { kind: 'place', id: 'inn' }, name: 'Inn' },
      { holder: { kind: 'place', id: 'ship' }, name: 'Ship' },
    ]);
  });

  it('offers the characters and the other places from a place', () => {
    expect(coinDestinations(innOwner, targets).map((destination) => destination.name)).toEqual([
      'Veylan',
      'Hesk',
      'Ship',
    ]);
  });

  it('leaves out archived characters', () => {
    const withArchived = { ...targets, characters: [veylan, { ...hesk, archived: true }] };
    expect(coinDestinations(innOwner, withArchived).map((destination) => destination.name)).toEqual([
      'Veylan',
      'Ship',
    ]);
  });
});
