import { describe, expect, it } from 'vitest';
import { newCharacter, type Character } from '@/domain/character';
import type { Resource } from '@/domain/play';
import type { ActionLine } from './derive';
import type { LineRegain } from './regain';
import { applyInitiativeMoments, initiativeMoments } from './rollMoments';
import { testName } from './testLibrary';

function resource(id: string, name: string, max: number, used: number): Resource {
  return { id, name, max, used, pool: max > 9, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, source: null };
}

function character(resources: Resource[]): Character {
  return { ...newCharacter({ id: 'c1', campaignId: 'k1', name: testName('Veylan'), now: 1 }), resources };
}

function onInitiative(resourceId: string, amount: number | 'all'): LineRegain {
  return { kind: 'resource', resource: resourceId, amount, afterShortRest: false, onInitiative: true };
}

function line(name: string, regain: LineRegain | null, fields: Partial<ActionLine> = {}): ActionLine {
  return {
    type: 'free',
    name,
    source: { id: 'class-1', name: 'Class', level: 20 },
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
  };
}

const superior = line('Superior Inspiration', onInitiative('bardic', 1));
const perfect = line('Perfect Self', onInitiative('ki', 4));

describe('initiativeMoments', () => {
  it('keeps the held lines that give back on initiative with their when met', () => {
    const lines = [
      superior,
      line('Steady Breath', { kind: 'resource', resource: 'dice', amount: 1, afterShortRest: false, onInitiative: false }),
      line('Attack', null),
      line('Unheld Self', onInitiative('ki', 4), { unheld: true }),
      line('Armoured Self', onInitiative('ki', 4), { needs: 'noArmor' }),
      perfect,
    ];
    expect(initiativeMoments(lines).map((moment) => moment.name)).toEqual(['Superior Inspiration', 'Perfect Self']);
  });
});

describe('applyInitiativeMoments', () => {
  it('gives a use back when none is left', () => {
    const before = character([resource('bardic', 'Bardic Inspiration', 5, 5)]);
    const { character: after, applied } = applyInitiativeMoments(before, initiativeMoments([superior]));
    expect(after.resources).toEqual([resource('bardic', 'Bardic Inspiration', 5, 4)]);
    expect(applied).toEqual([{ name: 'Superior Inspiration', resource: 'Bardic Inspiration', amount: 1 }]);
  });

  it('does nothing while some are left', () => {
    const before = character([resource('bardic', 'Bardic Inspiration', 5, 4)]);
    expect(applyInitiativeMoments(before, initiativeMoments([superior]))).toEqual({ character: before, applied: [] });
  });

  it('skips a resource that is not held or has no uses at all', () => {
    expect(applyInitiativeMoments(character([]), initiativeMoments([superior])).applied).toEqual([]);
    const none = character([resource('bardic', 'Bardic Inspiration', 0, 0)]);
    expect(applyInitiativeMoments(none, initiativeMoments([superior]))).toEqual({ character: none, applied: [] });
  });

  it('skips an unheld line', () => {
    const before = character([resource('ki', 'Ki', 20, 20)]);
    expect(applyInitiativeMoments(before, initiativeMoments([line('Perfect Self', onInitiative('ki', 4), { unheld: true })])).applied).toEqual(
      [],
    );
  });

  it('gives back no more than the maximum', () => {
    const { character: after, applied } = applyInitiativeMoments(character([resource('ki', 'Ki', 3, 3)]), initiativeMoments([perfect]));
    expect(after.resources).toEqual([resource('ki', 'Ki', 3, 0)]);
    expect(applied).toEqual([{ name: 'Perfect Self', resource: 'Ki', amount: 3 }]);
  });

  it('gives every use back for an amount of all', () => {
    const before = character([resource('ki', 'Ki', 20, 20)]);
    const { character: after, applied } = applyInitiativeMoments(before, initiativeMoments([line('Whole Self', onInitiative('ki', 'all'))]));
    expect(after.resources).toEqual([resource('ki', 'Ki', 20, 0)]);
    expect(applied).toEqual([{ name: 'Whole Self', resource: 'Ki', amount: 20 }]);
  });

  it('applies several moments, each against its own resource', () => {
    const before = character([resource('bardic', 'Bardic Inspiration', 5, 5), resource('ki', 'Ki', 20, 20), resource('dice', 'Grit dice', 6, 6)]);
    const resolve = line('Grim Resolve', onInitiative('dice', 2));
    const { character: after, applied } = applyInitiativeMoments(before, initiativeMoments([superior, perfect, resolve]));
    expect(after.resources.map(({ id, used }) => [id, used])).toEqual([
      ['bardic', 4],
      ['ki', 16],
      ['dice', 4],
    ]);
    expect(applied).toEqual([
      { name: 'Superior Inspiration', resource: 'Bardic Inspiration', amount: 1 },
      { name: 'Perfect Self', resource: 'Ki', amount: 4 },
      { name: 'Grim Resolve', resource: 'Grit dice', amount: 2 },
    ]);
  });

  it('gives a resource back once when two moments share it', () => {
    const before = character([resource('ki', 'Ki', 20, 20)]);
    const { applied } = applyInitiativeMoments(before, initiativeMoments([perfect, line('Second Self', onInitiative('ki', 2))]));
    expect(applied).toEqual([{ name: 'Perfect Self', resource: 'Ki', amount: 4 }]);
  });
});
