import { describe, expect, it } from 'vitest';
import { coreRules } from '@/levelup/testRules';
import { choiceIdsFor, creatureReferencesIn, formReferencesIn, namedHolder, namedOf, referableOf, referencedName, referenceHolderTypes, sharedPoolsOf } from './choiceIds';
import type { Effect } from './effects';
import { slugOf } from './library';
import type { EntryType, LibraryEntry } from './pack';

const recovery = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } as const;
const resource = (id: string, name: string, sharedAs?: string): Effect => ({
  kind: 'resource',
  id,
  name,
  max: { kind: 'fixed', value: 1 },
  recovery,
  ...(sharedAs === undefined ? {} : { sharedAs }),
});
const state = (id: string, name: string): Effect => ({ kind: 'state', id, name });

const core = coreRules();

// A library entry of this type, its slug and effects replaced.
function entry(type: 'feature' | 'item' | 'magic-item', slug: string, effects: Effect[], packId = 'book'): LibraryEntry {
  const template = core.entries.find((each) => each.type === type);
  if (template === undefined) {
    throw new Error(`The core rules have no ${type}.`);
  }
  return { ...template, id: `${packId}:${type}:${slug}`, packId, entry: { ...template.entry, name: slug, effects } } as LibraryEntry;
}

const rage = entry('feature', 'rage', [resource('rage', 'Rage'), state('raging', 'Raging')]);
const ring = entry('magic-item', 'ring', [resource('charges', 'Ring charges'), state('glowing', 'Glowing')]);
const drum = entry('item', 'drum', [resource('beats', 'Drum beats', 'beats'), state('loud', 'Loud')]);
const homebrewRage = entry('feature', 'rage', [resource('fury', 'Fury')], 'homebrew-mine');

describe('the entries a reference can name', () => {
  it("leave items out for a state, and offer only an item's shared resources", () => {
    const holders = (kind: 'resource' | 'state') => referenceHolderTypes(kind).filter((type: EntryType) => type === 'item' || type === 'magic-item');
    expect(holders('state')).toEqual([]);
    expect(holders('resource')).toEqual(['item', 'magic-item']);
    expect(referableOf(ring, 'resource')).toEqual([]);
    expect(referableOf(ring, 'state')).toEqual([]);
    expect(referableOf(drum, 'resource')).toEqual([{ id: 'beats', name: 'Drum beats' }]);
    expect(referableOf(drum, 'state')).toEqual([]);
    expect(referableOf(rage, 'state')).toEqual([{ id: 'raging', name: 'Raging' }]);
  });

  it('find the first entry by a slug that declares one, as a reference resolves', () => {
    expect(namedHolder([rage, homebrewRage], 'rage', 'resource')).toEqual({ entry: rage, named: [{ id: 'rage', name: 'Rage' }] });
    expect(namedHolder([homebrewRage, rage], 'rage', 'state')).toEqual({ entry: rage, named: [{ id: 'raging', name: 'Raging' }] });
    expect(namedHolder([ring], 'ring', 'resource')).toBeNull();
    expect(namedHolder([rage], 'gone', 'state')).toBeNull();
  });

  it("name what a reference names: this entry's by its id, another's by its slug, or nothing", () => {
    const own = [{ id: 'song', name: 'Steel Dance' }];
    expect(referencedName('#song', 'state', own, [rage])).toBe('Steel Dance');
    expect(referencedName('rage#raging', 'state', own, [rage])).toBe('Raging');
    expect(referencedName('rage#rage', 'resource', own, [rage])).toBe('Rage');
    expect(referencedName('#gone', 'state', own, [rage])).toBeNull();
    expect(referencedName('ring#glowing', 'state', own, [ring])).toBeNull();
  });

  it('collect the shared pools with the names in each', () => {
    const cleric = entry('feature', 'cleric-cd', [resource('channel-divinity', 'Channel Divinity', 'channel-divinity')]);
    const paladin = entry('feature', 'paladin-cd', [resource('channel-divinity', 'Channel Divinity', 'channel-divinity')]);
    expect([...sharedPoolsOf([cleric, paladin, drum, rage])]).toEqual([
      ['channel-divinity', ['Channel Divinity']],
      ['beats', ['Drum beats']],
    ]);
  });
});

const hound: Effect = { kind: 'companion', id: 'hound', name: 'Hound', role: 'companion', creatures: { types: ['beast'] } };
const shape: Effect = { kind: 'state', id: 'shape', name: 'Shape', pick: { id: 'beast', of: { type: 'creature', creatures: { types: ['beast'] } } } };

describe('the companions and forms a creature rule can name', () => {
  it("are an entry's companions and states that pick a creature, and a spell's summons by the spell's name, never an item's", () => {
    const keeper = entry('feature', 'keeper', [state('raging', 'Raging'), hound, shape]);
    const collar = entry('magic-item', 'collar', [hound]);
    const both = [
      { id: 'hound', name: 'Hound' },
      { id: 'shape', name: 'Shape' },
    ];
    expect(namedOf([[state('raging', 'Raging'), hound], [shape]], 'creature')).toEqual(both);
    expect(referableOf(keeper, 'creature')).toEqual(both);
    expect(referableOf(keeper, 'state')).toEqual([
      { id: 'raging', name: 'Raging' },
      { id: 'shape', name: 'Shape' },
    ]);
    expect(referableOf(collar, 'creature')).toEqual([]);
    expect(referenceHolderTypes('creature')).toEqual([...referenceHolderTypes('state'), 'spell']);

    const familiar = core.entries.find((each) => each.type === 'spell' && each.entry.summons !== undefined);
    const summons = familiar?.type === 'spell' ? familiar.entry.summons?.id : undefined;
    if (familiar === undefined || summons === undefined) {
      throw new Error('The core rules have a spell with a summons.');
    }
    const reference = `${slugOf(familiar)}#${summons}`;
    expect(referableOf(familiar, 'creature')).toEqual([{ id: summons, name: familiar.entry.name }]);
    expect(referencedName(reference, 'creature', [], [familiar])).toBe(familiar.entry.name);
    expect(creatureReferencesIn([keeper, familiar, collar])).toEqual(['keeper#hound', 'keeper#shape', reference]);
    expect(formReferencesIn([keeper, familiar, collar, entry('magic-item', 'mask', [shape])])).toEqual(['keeper#shape']);
  });
});

describe('the companions a line can bring up', () => {
  it("are an entry's companions without a state and a spell's summons, no form, never an item's", () => {
    const shadow: Effect = { kind: 'companion', id: 'shadow', name: 'Shadow', role: 'summon', creatures: { types: ['undead'] }, state: '#raging' };
    const keeper = entry('feature', 'keeper', [state('raging', 'Raging'), hound, shadow, shape]);
    expect(namedOf([[hound, shadow], [shape]], 'companion')).toEqual([{ id: 'hound', name: 'Hound' }]);
    expect(referableOf(keeper, 'companion')).toEqual([{ id: 'hound', name: 'Hound' }]);
    expect(referableOf(entry('magic-item', 'collar', [hound]), 'companion')).toEqual([]);
    expect(referenceHolderTypes('companion')).toEqual(referenceHolderTypes('creature'));
    const familiar = core.entries.find((each) => each.type === 'spell' && each.entry.summons !== undefined);
    if (familiar?.type !== 'spell' || familiar.entry.summons === undefined) {
      throw new Error('The core rules have a spell with a summons.');
    }
    expect(referableOf(familiar, 'companion')).toEqual([{ id: familiar.entry.summons.id, name: familiar.entry.name }]);
  });
});

describe('choiceIdsFor', () => {
  it("gives the entry's own companions and forms as the ones a creature rule may name", () => {
    expect(choiceIdsFor([[state('raging', 'Raging'), hound], [shape]], [], 'entry').creatures).toEqual(['#hound', '#shape']);
  });

  it("gives the entry's own forms alone as the ones a line's own creatures go with", () => {
    expect(choiceIdsFor([[state('raging', 'Raging'), hound], [shape]], [], 'entry').forms).toEqual(['#shape']);
  });

  it('keeps a new state off the ids of the states and the companions the lists hold', () => {
    const lists: Effect[][] = [
      [
        { kind: 'state', id: 'raging', name: 'Raging' },
        { kind: 'companion', id: 'familiar', name: 'Familiar', role: 'familiar', creatures: { slugs: ['owl'] } },
      ],
    ];
    expect(choiceIdsFor(lists, [], 'entry').states).toEqual(['raging', 'familiar']);
  });
});
