import { describe, expect, it } from 'vitest';
import {
  isAdvantageEffect,
  markerOf,
  rollMarkers,
  sameMarker,
  saveMarkers,
  skillMarkers,
  SPELL_ATTACK_TARGET,
  withoutRepeatedMarkers,
  type AdvantageMarker,
} from './advantages';

const marker = (patch: Partial<AdvantageMarker>): AdvantageMarker => ({
  kind: 'advantage',
  on: 'save',
  ability: null,
  skill: null,
  weapon: null,
  against: null,
  ...patch,
});

describe('markerOf', () => {
  it('fills the parts an effect leaves out with null', () => {
    const effect = { kind: 'disadvantage', on: 'attack', against: 'in sunlight', state: '#x' } as const;
    expect(isAdvantageEffect(effect)).toBe(true);
    expect(markerOf(effect)).toEqual(marker({ kind: 'disadvantage', on: 'attack', against: 'in sunlight' }));
    expect(isAdvantageEffect({ kind: 'resistance', damage: 'fire' })).toBe(false);
  });
});

describe('sameMarker and withoutRepeatedMarkers', () => {
  it('match on kind, roll, part and condition, the condition in any case', () => {
    expect(sameMarker(marker({ against: 'Against Poison ' }), marker({ against: 'against poison' }))).toBe(true);
    expect(sameMarker(marker({}), marker({ kind: 'disadvantage' }))).toBe(false);
    expect(sameMarker(marker({ ability: 'str' }), marker({ ability: 'dex' }))).toBe(false);
    expect(sameMarker(marker({ against: 'against poison' }), marker({}))).toBe(false);
  });

  it('keeps the first of each, with its source', () => {
    const first = { ...marker({ against: 'against poison' }), source: { id: 'Dwarven Resilience' } };
    const second = { ...marker({ against: 'against poison' }), source: { id: 'Belt of Dwarvenkind' } };
    const other = { ...marker({ on: 'initiative' }), source: { id: 'Feral Instinct' } };
    expect(withoutRepeatedMarkers([first, other, second])).toEqual([first, other]);
  });

  it('keeps a weapon marker of each copy of the item, and one per item', () => {
    const own = (id: string) => ({ ...marker({ on: 'attack', weapon: 'thisItem' }), source: { id } });
    const first = own('oathbow-1');
    const copy = own('oathbow-2');
    expect(sameMarker(first, copy)).toBe(false);
    expect(sameMarker(first, own('oathbow-1'))).toBe(true);
    expect(withoutRepeatedMarkers([first, copy, own('oathbow-1')])).toEqual([first, copy]);
    const ranged = (id: string) => ({ ...marker({ on: 'attack', weapon: 'ranged' }), source: { id } });
    expect(sameMarker(ranged('archery'), ranged('far-sight'))).toBe(true);
  });
});

describe('skillMarkers and saveMarkers', () => {
  const markers = [
    marker({ on: 'check', ability: 'str' }),
    marker({ on: 'check' }),
    marker({ on: 'skill', skill: 'acrobatics' }),
    marker({ on: 'skill', skill: 'stealth', against: 'to hide' }),
    marker({ on: 'save', ability: 'str' }),
    marker({ on: 'save' }),
    marker({ on: 'save', against: 'against magic' }),
  ];

  it("take the skill's own, its ability's checks and every check, only when they always hold", () => {
    expect(skillMarkers(markers, 'athletics')).toEqual([markers[0], markers[1]]);
    expect(skillMarkers(markers, 'acrobatics')).toEqual([markers[1], markers[2]]);
    expect(skillMarkers(markers, 'stealth')).toEqual([markers[1]]);
  });

  it("take the ability's saves and every save, only when they always hold", () => {
    expect(saveMarkers(markers, 'str')).toEqual([markers[4], markers[5]]);
    expect(saveMarkers(markers, 'dex')).toEqual([markers[5]]);
  });
});

describe('rollMarkers', () => {
  const markers = [
    marker({ on: 'check', ability: 'str' }),
    marker({ on: 'check', kind: 'disadvantage' }),
    marker({ on: 'check', ability: 'int', against: 'to recall information' }),
    marker({ on: 'skill', skill: 'stealth', kind: 'disadvantage' }),
    marker({ on: 'skill', skill: 'perception', against: 'that rely on sight' }),
    marker({ on: 'save', ability: 'dex' }),
    marker({ on: 'save', against: 'against poison' }),
    marker({ on: 'initiative' }),
    marker({ on: 'attack' }),
    marker({ on: 'deathSave' }),
  ];

  it("splits a check's markers into always and conditional, by its ability or none", () => {
    expect(rollMarkers(markers, { on: 'check', ability: 'str' })).toEqual({ always: [markers[0], markers[1]], conditional: [] });
    expect(rollMarkers(markers, { on: 'check', ability: 'int' })).toEqual({ always: [markers[1]], conditional: [markers[2]] });
    expect(rollMarkers(markers, { on: 'check', ability: null })).toEqual({ always: [markers[1]], conditional: [] });
  });

  it("gives a skill its own markers and those of its ability's checks, never another skill's", () => {
    expect(rollMarkers(markers, { on: 'skill', skill: 'stealth' })).toEqual({ always: [markers[1], markers[3]], conditional: [] });
    expect(rollMarkers(markers, { on: 'skill', skill: 'perception' })).toEqual({ always: [markers[1]], conditional: [markers[4]] });
    expect(rollMarkers(markers, { on: 'skill', skill: 'athletics' })).toEqual({ always: [markers[0], markers[1]], conditional: [] });
    expect(rollMarkers(markers, { on: 'skill', skill: 'arcana' })).toEqual({ always: [markers[1]], conditional: [markers[2]] });
  });

  it('gives a save the markers on its ability or on every save', () => {
    expect(rollMarkers(markers, { on: 'save', ability: 'dex' })).toEqual({ always: [markers[5]], conditional: [markers[6]] });
    expect(rollMarkers(markers, { on: 'save', ability: 'con' })).toEqual({ always: [], conditional: [markers[6]] });
  });

  it("gives a death save its own markers and those on every save, never one ability's saves", () => {
    const everySave = marker({ on: 'save' });
    expect(rollMarkers([...markers, everySave], { on: 'deathSave' })).toEqual({ always: [markers[9], everySave], conditional: [markers[6]] });
  });

  it('gives initiative its own markers and, as a Dexterity check, those on Dexterity checks or on every check', () => {
    const dexterity = marker({ on: 'check', ability: 'dex', against: 'in the dark' });
    expect(rollMarkers([...markers, dexterity], { on: 'initiative' })).toEqual({ always: [markers[1], markers[7]], conditional: [dexterity] });
  });

  it('gives a weapon attack the markers on any attack, on a scope it matched and of its own item', () => {
    const reckless = { ...marker({ on: 'attack', weapon: 'strengthMelee' }), source: { id: 'reckless' } };
    const ranged = { ...marker({ on: 'attack', weapon: 'ranged' }), source: { id: 'far-sight' } };
    const oathbow = { ...marker({ on: 'attack', weapon: 'thisItem', against: 'against your sworn enemy' }), source: { id: 'bow' } };
    const sunlight = { ...marker({ on: 'attack', kind: 'disadvantage', against: 'in sunlight' }), source: { id: 'hollow-elf' } };
    const all = [reckless, ranged, oathbow, sunlight, { ...marker({ on: 'save' }), source: { id: 'other' } }];
    expect(rollMarkers(all, { on: 'attack', weapon: { scopes: ['melee', 'strengthMelee'], itemId: 'axe' } })).toEqual({
      always: [reckless],
      conditional: [sunlight],
    });
    expect(rollMarkers(all, { on: 'attack', weapon: { scopes: ['ranged'], itemId: 'bow' } })).toEqual({
      always: [ranged],
      conditional: [oathbow, sunlight],
    });
    expect(rollMarkers(all, { on: 'attack', weapon: { scopes: ['melee'], itemId: null } }).conditional).toEqual([sunlight]);
  });

  it('gives a spell attack only the markers on any attack', () => {
    expect(rollMarkers(markers, { on: 'attack', weapon: null })).toEqual({ always: [markers[8]], conditional: [] });
    expect(rollMarkers([marker({ on: 'attack', weapon: 'melee' })], { on: 'attack', weapon: null }).always).toEqual([]);
  });

  it('takes the markers on attacks without a weapon for a spell attack, those with a condition apart', () => {
    const always = marker({ on: 'attack' });
    const conditional = marker({ kind: 'disadvantage', on: 'attack', against: 'a target you can see' });
    const markers = [always, conditional, marker({ on: 'attack', weapon: 'melee' }), marker({ on: 'save' }), marker({ on: 'attack', weapon: 'thisItem' })];
    expect(rollMarkers(markers, SPELL_ATTACK_TARGET)).toEqual({ always: [always], conditional: [conditional] });
  });
});
