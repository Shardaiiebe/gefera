import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EffectRule, FieldIssue } from './characterInput';
import { choiceIdsFor, idFromName } from './choiceIds';
import {
  blankCostForm,
  blankEffectForm,
  blankRecoveryStep,
  blankValueForm,
  effectFormFields,
  effectFormFrom,
  effectMoreFields,
  moreFilled,
  parseEffectForm,
  SHARED_NEW,
  type CostForm,
  type EffectForm,
  type EffectFormIssues,
  type FormOf,
  type ReferenceForm,
  type RegainForm,
} from './effectForm';
import { effectListsOf, type EffectKind } from './effects';
import { libraryEntriesOf } from './pack';
import { effectSchema, parsePack } from './packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

const PLAY_KINDS = new Set<EffectKind>(['action', 'resource', 'state', 'naturalWeapon', 'bonus', 'advantage', 'disadvantage']);

function form<K extends 'resource' | 'state' | 'action' | 'naturalWeapon' | 'bonus' | 'advantage' | 'disadvantage'>(
  kind: K,
  patch: Partial<FormOf<K>>,
): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const own = (id: string): ReferenceForm => ({ of: 'own', owner: null, id });
const other = (owner: string | null, id: string | null): ReferenceForm => ({ of: 'other', owner, id });
const fixed = (value: string) => ({ ...blankValueForm(), fixed: value });
const cost = (resource: ReferenceForm, amount = ''): CostForm => ({ resource, amount });

function regain(patch: Partial<RegainForm>): FormOf<'action'>['regain'] {
  const blank = blankEffectForm('action') as FormOf<'action'>;
  return { ...blank.regain, ...patch };
}

describe('the book effects of the play forms', () => {
  it.each([
    ['srd-5.1', 100],
    [TEST_EXTRAS_PACK_ID, 30],
  ])('round trip in %s, every field as it was', (id, least) => {
    const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
    if (!parsed.ok) {
      throw new Error(`The ${id} pack is ${parsed.reason}.`);
    }
    const effects = libraryEntriesOf(parsed.pack)
      .flatMap((entry) => ('effects' in entry.entry ? effectListsOf(entry.entry) : []))
      .flat()
      .filter((effect) => PLAY_KINDS.has(effect.kind));
    expect(effects.length).toBeGreaterThan(least);
    for (const effect of effects) {
      expect(parseEffectForm(effectFormFrom(effect)), JSON.stringify(effect)).toStrictEqual({ ok: true, effect });
    }
  });
});

describe('the play forms', () => {
  it('give a new resource or state an id from its name, free among the entry ids, and keep an id once given', () => {
    const rage = form('resource', { name: 'Rage', uses: fixed('2') });
    expect(parseEffectForm(rage)).toMatchObject({ ok: true, effect: { kind: 'resource', id: 'rage', name: 'Rage' } });
    const ids = choiceIdsFor([[{ kind: 'resource', id: 'rage', name: 'Rage', max: { kind: 'fixed', value: 1 }, recovery: { on: 'manual' } }]], [], 'entry');
    expect(parseEffectForm(rage, ids)).toMatchObject({ ok: true, effect: { id: 'rage-2' } });
    expect(parseEffectForm(form('resource', { id: 'fury', name: 'Rage', uses: fixed('2') }), ids)).toMatchObject({ ok: true, effect: { id: 'fury' } });
    expect(parseEffectForm(form('state', { name: 'Raging' }), ids)).toMatchObject({ ok: true, effect: { kind: 'state', id: 'raging' } });
    expect(idFromName('Ki Points: Élan!', 'resource')).toBe('ki-points-elan');
    expect(idFromName('???', 'state')).toBe('state');
  });

  it('writes one cost as uses, two or more as costs, and none when nothing is spent', () => {
    expect(parseEffectForm(form('action', { type: 'bonus', costs: [cost(own('rage'))], starts: own('raging') }))).toStrictEqual({
      ok: true,
      effect: { kind: 'action', type: 'bonus', uses: '#rage', starts: '#raging' },
    });
    expect(parseEffectForm(form('action', { costs: [cost(own('own')), cost(other('channel-divinity', 'channel-divinity'), '5')] }))).toStrictEqual({
      ok: true,
      effect: { kind: 'action', type: 'action', costs: [{ resource: '#own' }, { resource: 'channel-divinity#channel-divinity', amount: 5 }] },
    });
    expect(parseEffectForm(form('action', { name: ' Steer the current ' }))).toStrictEqual({
      ok: true,
      effect: { kind: 'action', type: 'action', name: 'Steer the current' },
    });
  });

  it('writes a new shared pool under a key no pool of the library has, and drops unlessMadeFor when the state needs no armour rule', () => {
    const blessing = form('resource', { name: 'Blessing', uses: fixed('1'), sharedAs: SHARED_NEW });
    expect(parseEffectForm(blessing)).toMatchObject({ ok: true, effect: { id: 'blessing', sharedAs: 'blessing' } });
    const divinity = form('resource', { name: 'Channel Divinity', uses: fixed('1'), sharedAs: SHARED_NEW });
    const pools = { ...choiceIdsFor([], [], 'entry'), sharedKeys: ['channel-divinity', 'channel-divinity-2'] };
    expect(parseEffectForm(divinity, pools)).toMatchObject({ ok: true, effect: { id: 'channel-divinity', sharedAs: 'channel-divinity-3' } });
    expect(parseEffectForm(form('resource', { name: 'Channel Divinity', uses: fixed('1'), sharedAs: 'channel-divinity' }), pools)).toMatchObject({
      ok: true,
      effect: { sharedAs: 'channel-divinity' },
    });
    expect(parseEffectForm(form('state', { name: 'Wings', unlessMadeFor: true, when: 'shield' }))).toStrictEqual({
      ok: true,
      effect: { kind: 'state', id: 'wings', name: 'Wings', when: 'shield' },
    });
  });

  it('writes a weapon, skill or ability only where its target reads it', () => {
    expect(parseEffectForm(form('bonus', { to: 'initiative', amount: fixed('2'), weapon: 'melee', checks: 'skill' }))).toStrictEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'initiative', value: { kind: 'fixed', value: 2 } },
    });
    expect(parseEffectForm(form('bonus', { to: 'skill', amount: fixed('1'), checks: 'ability', ability: 'con' }))).toStrictEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'skill', value: { kind: 'fixed', value: 1 }, ability: 'con' },
    });
    expect(parseEffectForm(form('advantage', { on: 'save', ability: 'wis', weapon: 'melee', against: 'against being charmed' }))).toStrictEqual({
      ok: true,
      effect: { kind: 'advantage', on: 'save', ability: 'wis', against: 'against being charmed' },
    });
  });

  it('opens More at first for the rare fields it holds, and lists them', () => {
    expect(moreFilled(blankEffectForm('resource'))).toBe(false);
    expect(moreFilled(effectFormFrom({ kind: 'action', type: 'free', regain: { kind: 'slots', of: 'pact', all: true } }))).toBe(true);
    expect(moreFilled(effectFormFrom({ kind: 'naturalWeapon', name: 'Tail', damage: { dice: '1d8', type: 'bludgeoning' }, reach: 10 }))).toBe(true);
    expect(effectMoreFields(blankEffectForm('naturalWeapon'))).toEqual(['reach', 'magicalLevel', 'from']);
    expect(effectFormFields(form('action', { costs: [blankCostForm()] })).slice(0, 5)).toEqual(['name', 'costs.0.entry', 'costs.0', 'costs.0.amount', 'costs']);
  });
});

// Each row would break a range or a refinement of the effect schema if it reached Save.
describe('the play forms refuse on a field', () => {
  const rule = (which: EffectRule): FieldIssue => ({ kind: 'effectRule', rule: which });
  it.each<[string, EffectForm, EffectFormIssues]>([
    ['a resource without a name or uses', form('resource', {}), { name: { kind: 'noText' }, 'amount.fixed': { kind: 'range', min: 0, max: 999 } }],
    [
      'uses coming back by a number left empty',
      form('resource', { name: 'Luck', uses: fixed('3'), recovery: { on: 'shortRest', amountKind: 'fixed', amount: '', alsoShortRest: false, shortRestAmount: '' } }),
      { 'recovery.amount': { kind: 'range', min: 1, max: 999 } },
    ],
    [
      'recovery from one level twice',
      form('resource', { name: 'Luck', uses: fixed('3'), recoveryFrom: [{ ...blankRecoveryStep(), level: '5' }, { ...blankRecoveryStep(), level: '5' }] }),
      { 'recoveryFrom.1.level': { kind: 'duplicate' } },
    ],
    ['recovery from level 21', form('resource', { name: 'Luck', uses: fixed('3'), recoveryFrom: [{ ...blankRecoveryStep(), level: '21' }] }), { 'recoveryFrom.0.level': { kind: 'range', min: 1, max: 20 } }],
    ['a state without a name', form('state', {}), { name: { kind: 'noText' } }],
    ['a state lasting too long a text', form('state', { name: 'Raging', lasts: 'x'.repeat(101) }), { lasts: { kind: 'tooLong', max: 100 } }],
    ['a state inside itself', form('state', { id: 'raging', name: 'Raging', within: own('raging') }), { within: rule('withinItself') }],
    ['a state inside a state of no entry', form('state', { name: 'Form', within: other(null, null) }), { 'within.entry': { kind: 'notPicked' } }],
    ['a state inside no state of the picked entry', form('state', { name: 'Form', within: other('rage', null) }), { within: { kind: 'notPicked' } }],
    ['a pick of another feature not picked', form('state', { name: 'Form', pick: true, pickFrom: 'childrenOf' }), { pickParent: { kind: 'notPicked' } }],
    ['a pick of no features', form('state', { name: 'Form', pick: true, pickFrom: 'list' }), { pickOptions: { kind: 'noOptions' } }],
    ['a pick changing from level 0', form('state', { name: 'Form', pick: true, change: 'level', changeLevel: '0' }), { changeLevel: { kind: 'range', min: 1, max: 20 } }],
    ['a cost not picked', form('action', { costs: [blankCostForm()] }), { 'costs.0': { kind: 'notPicked' } }],
    ['one resource spent twice', form('action', { costs: [cost(own('ki')), cost(own('ki'))] }), { 'costs.1': { kind: 'duplicate' } }],
    ['a cost of 0', form('action', { costs: [cost(own('ki'), '0')] }), { 'costs.0.amount': { kind: 'range', min: 1, max: 999 } }],
    ['a name too long', form('action', { name: 'x'.repeat(101) }), { name: { kind: 'tooLong', max: 100 } }],
    ['a line starting the state it needs', form('action', { starts: own('raging'), state: own('raging') }), { starts: rule('startsOwnState') }],
    ['a line giving back and starting a state', form('action', { starts: own('raging'), regain: regain({ kind: 'slots', all: true }) }), { regain: rule('regainAndStarts') }],
    ['slots without a count or levels', form('action', { regain: regain({ kind: 'slots' }) }), { regainCount: rule('countOrLevels') }],
    ['ten slots', form('action', { regain: regain({ kind: 'slots', count: '10' }) }), { regainCount: { kind: 'range', min: 1, max: 9 } }],
    ['a d1', form('action', { regain: regain({ kind: 'slots', count: '1', maxLevel: 'rolled', die: '1' }) }), { regainDie: { kind: 'range', min: 2, max: 9 } }],
    [
      'bought pact slots',
      form('action', { regain: regain({ kind: 'slots', of: 'pact', count: '1', buy: true, price: own('points'), prices: '2, 3' }) }),
      { regainOf: rule('pactPrice') },
    ],
    [
      'a price for ten slot levels',
      form('action', { regain: regain({ kind: 'slots', count: '1', buy: true, price: own('points'), prices: '1 2 3 4 5 6 7 8 9 10' }) }),
      { prices: rule('slotTable') },
    ],
    ['a price without numbers', form('action', { regain: regain({ kind: 'slots', count: '1', buy: true, price: own('points') }) }), { prices: rule('slotTable') }],
    ['uses back of no resource', form('action', { regain: regain({ kind: 'resource', resource: blankCostForm().resource }) }), { regainResource: { kind: 'notPicked' } }],
    [
      'uses back of what the line spends',
      form('action', { costs: [cost(own('ki'))], regain: regain({ kind: 'resource', resource: own('ki') }) }),
      { regainResource: rule('givesBackSpent') },
    ],
    [
      'uses back on initiative from a line that costs',
      form('action', { type: 'free', costs: [cost(own('ki'))], regain: regain({ kind: 'resource', resource: own('focus'), onInitiative: true }) }),
      { onInitiative: rule('initiativeLine') },
    ],
    [
      'uses back on initiative from an action',
      form('action', { type: 'action', regain: regain({ kind: 'resource', resource: own('focus'), onInitiative: true }) }),
      { onInitiative: rule('initiativeLine') },
    ],
    [
      'uses back on initiative and after a short rest',
      form('action', { type: 'free', regain: regain({ kind: 'resource', resource: own('focus'), onInitiative: true, afterShortRest: true }) }),
      { afterShortRest: rule('initiativeAndRest') },
    ],
    ['uses back by no number', form('action', { regain: regain({ kind: 'resource', resource: own('ki'), amount: 'number' }) }), { regainAmount: { kind: 'range', min: 1, max: 999 } }],
    ['uses for a slot by a word', form('action', { regain: regain({ kind: 'fromSlot', resource: own('ki'), perLevel: 'two' }) }), { perLevel: rule('slotTable') }],
    ['a natural weapon without a name, dice or type', form('naturalWeapon', {}), { name: { kind: 'noText' }, dice: { kind: 'dice' }, damageType: { kind: 'noText' } }],
    ['a d7 claw', form('naturalWeapon', { name: 'Claw', dice: '1d7', damageType: 'slashing' }), { dice: { kind: 'dice' } }],
    ['a reach of 0', form('naturalWeapon', { name: 'Claw', dice: '1d6', damageType: 'slashing', reach: '0' }), { reach: { kind: 'range', min: 5, max: 1_000 } }],
    [
      'magic from level 21',
      form('naturalWeapon', { name: 'Claw', dice: '1d6', damageType: 'slashing', magical: 'level', magicalLevel: '21' }),
      { magicalLevel: { kind: 'range', min: 1, max: 20 } },
    ],
    ['a bonus without a number', form('bonus', {}), { 'amount.fixed': { kind: 'range', min: 0, max: 999 } }],
    ['a bonus in a state of no entry', form('bonus', { amount: fixed('1'), state: other(null, null) }), { 'state.entry': { kind: 'notPicked' } }],
    ['an advantage condition too long', form('advantage', { against: 'x'.repeat(201) }), { against: { kind: 'tooLong', max: 200 } }],
  ])('refuses %s', (_label, refusedForm, issues) => {
    expect(parseEffectForm(refusedForm)).toEqual({ ok: false, issues, refused: false });
  });

  it('gives only effects the schema takes', () => {
    for (const kind of PLAY_KINDS) {
      const parsed = parseEffectForm(blankEffectForm(kind));
      expect(parsed.ok ? effectSchema.safeParse(parsed.effect).success : true).toBe(true);
    }
  });
});
