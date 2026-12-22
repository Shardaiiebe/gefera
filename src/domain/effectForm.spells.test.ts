import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  blankEffectForm,
  blankGrantForm,
  blankValueForm,
  effectFormFields,
  effectFormFrom,
  grantPrefix,
  isSpellBonusTarget,
  parseEffectForm,
  recoveryIssuesUnder,
  SPELL_BONUS,
  spellBonusTargets,
  type EffectForm,
  type EffectFormIssues,
  type FormOf,
  type SpellGrantForm,
} from './effectForm';
import { effectListsOf, type Effect } from './effects';
import { libraryEntriesOf } from './pack';
import { parsePack } from './packSchema';
import { blankRecoveryForm } from './resourceInput';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

function spells(ability: FormOf<'spells'>['ability'], ...grants: SpellGrantForm[]): EffectForm {
  return { ...blankEffectForm('spells'), ability, grants } as EffectForm;
}

function grant(spell: string, patch: Partial<SpellGrantForm> = {}): SpellGrantForm {
  return { ...blankGrantForm(spell, 'spellcasting'), ...patch };
}

function spellList(patch: Partial<FormOf<'spellList'>>): EffectForm {
  return { ...blankEffectForm('spellList'), ...patch } as EffectForm;
}

function spellBonus(patch: Partial<FormOf<'bonus'>>): EffectForm {
  return { ...blankEffectForm(SPELL_BONUS), ...patch } as EffectForm;
}

const fixed = (value: string) => ({ ...blankValueForm(), fixed: value });

describe('the spells form', () => {
  it('starts a row always prepared with the class ability, known with a named one', () => {
    expect(blankGrantForm('bless', 'spellcasting').prepared).toBe('always');
    expect(blankGrantForm('fire-bolt', 'int').prepared).toBe('known');
  });

  it('leaves out an empty level, and casts at its level freely with free casts, else at will', () => {
    expect(
      parseEffectForm(
        spells(
          'cha',
          grant('thaumaturgy', { prepared: 'known', castLevel: '' }),
          grant('false-life', { prepared: 'known', castLevel: '1' }),
          grant('hellish-rebuke', { prepared: 'known', from: '3', freeCasts: true, castLevel: '2' }),
        ),
      ),
    ).toEqual({
      ok: true,
      effect: {
        kind: 'spells',
        ability: 'cha',
        spells: [
          { spell: 'thaumaturgy', prepared: 'known' },
          { spell: 'false-life', prepared: 'known', castLevel: 1 },
          {
            spell: 'hellish-rebuke',
            from: 3,
            prepared: 'known',
            freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, castLevel: 2 },
          },
        ],
      },
    });
  });

  it('drops the free casts of a row once they are turned off', () => {
    const turnedOff = grant('misty-step', { freeCasts: false, casts: fixed(''), recovery: { ...blankRecoveryForm(), amountKind: 'fixed', amount: '' } });
    expect(parseEffectForm(spells('spellcasting', turnedOff))).toEqual({
      ok: true,
      effect: { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'misty-step', prepared: 'always' }] },
    });
  });

  it('lists the fields row by row, then Add spell', () => {
    expect(effectFormFields(spells('int', grant('bless'), grant('shield', { freeCasts: true })))).toEqual([
      'spells.0.from',
      'spells.0.castLevel',
      'spells.1.from',
      'spells.1.casts.fixed',
      'spells.1.casts.steps',
      'spells.1.casts.steps.0.level',
      'spells.1.casts.steps.0.value',
      'spells.1.casts.plus',
      'spells.1.casts.times',
      'spells.1.casts.divide',
      'spells.1.casts.min',
      'spells.1.amount',
      'spells.1.shortRestAmount',
      'spells.1.castLevel',
      'spells',
      'from',
    ]);
  });

  it("hands a row's recovery issues to the recovery fields by their own names", () => {
    const issues: EffectFormIssues = { 'spells.1.amount': { kind: 'range', min: 1, max: 999 }, 'spells.0.amount': { kind: 'empty' } };
    expect(recoveryIssuesUnder(issues, grantPrefix(1))).toEqual({ amount: { kind: 'range', min: 1, max: 999 } });
    expect(recoveryIssuesUnder(issues, grantPrefix(2))).toEqual({});
  });
});

describe('the spell list form', () => {
  it('writes only the parts it has', () => {
    expect(parseEffectForm(spellList({ spells: ['sleep'] }))).toEqual({ ok: true, effect: { kind: 'spellList', spells: ['sleep'] } });
    expect(parseEffectForm(spellList({ lists: ['cleric'] }))).toEqual({ ok: true, effect: { kind: 'spellList', lists: ['cleric'] } });
  });
});

describe('the bonus to spells form', () => {
  it('writes a spell or a school only on spell damage, and the spell level only on healing', () => {
    const wisdom = { ...blankValueForm(), kind: 'abilityModifier' as const, ability: 'wis' as const };
    expect(parseEffectForm(spellBonus({ to: 'cantripDamage', amount: wisdom, spell: 'fire-bolt', plusSpellLevel: true }))).toEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'cantripDamage', value: { kind: 'abilityModifier', ability: 'wis' } },
    });
    expect(parseEffectForm(spellBonus({ to: 'spellDamage', amount: fixed('2'), damageOf: 'school', school: 'evocation', spell: 'fire-bolt' }))).toEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'spellDamage', value: { kind: 'fixed', value: 2 }, school: 'evocation' },
    });
    expect(parseEffectForm(spellBonus({ to: 'spellDamage', amount: fixed('2'), damageOf: 'spell', spell: 'eldritch-blast', plusSpellLevel: true }))).toEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'spellDamage', value: { kind: 'fixed', value: 2 }, spell: 'eldritch-blast' },
    });
    expect(parseEffectForm(spellBonus({ to: 'spellHealing', amount: fixed('2'), plusSpellLevel: true, when: 'armor' }))).toEqual({
      ok: true,
      effect: { kind: 'bonus', to: 'spellHealing', value: { kind: 'fixed', value: 2 }, plusSpellLevel: true, when: 'armor' },
    });
  });

  it('leaves spell healing out while the bonus holds in a state', () => {
    expect(spellBonusTargets(blankEffectForm(SPELL_BONUS) as FormOf<'bonus'>)).toEqual(['cantripDamage', 'spellDamage', 'spellHealing']);
    expect(spellBonusTargets({ to: 'cantripDamage', state: { of: 'own', owner: null, id: 'raging' } })).toEqual(['cantripDamage', 'spellDamage']);
  });

  it('keeps spell healing offered while a bonus to it holds in a state', () => {
    expect(spellBonusTargets({ to: 'spellHealing', state: { of: 'own', owner: null, id: 'raging' } })).toEqual(['cantripDamage', 'spellDamage', 'spellHealing']);
  });

  it('refuses healing that holds only in a state on the state field', () => {
    expect(parseEffectForm(spellBonus({ to: 'spellHealing', amount: fixed('2'), state: { of: 'own', owner: null, id: 'raging' } }))).toEqual({
      ok: false,
      issues: { state: { kind: 'effectRule', rule: 'healingInState' } },
      refused: false,
    });
  });
});

// Each row would break a refinement or range of the effect schema if it reached Save.
describe('the spell forms refuse on a field', () => {
  it.each<[string, EffectForm, EffectFormIssues]>([
    ['spells without a spell', spells('spellcasting'), { spells: { kind: 'notPicked' } }],
    ['a spell from level 21', spells('int', grant('bless', { from: '21' })), { 'spells.0.from': { kind: 'range', min: 1, max: 20 } }],
    ['a cast at level 10', spells('int', grant('bless', { castLevel: '10' })), { 'spells.0.castLevel': { kind: 'range', min: 1, max: 9 } }],
    ['a free cast at level 0', spells('int', grant('bless', { freeCasts: true, castLevel: '0' })), { 'spells.0.castLevel': { kind: 'range', min: 1, max: 9 } }],
    [
      'free casts without a number',
      spells('int', grant('bless'), grant('shield', { freeCasts: true, casts: fixed('') })),
      { 'spells.1.casts.fixed': { kind: 'range', min: 0, max: 999 } },
    ],
    [
      'free casts coming back by a number left empty',
      spells('int', grant('shield', { freeCasts: true, recovery: { ...blankRecoveryForm(), on: 'shortRest', amountKind: 'fixed', amount: '' } })),
      { 'spells.0.amount': { kind: 'range', min: 1, max: 999 } },
    ],
    ['a spell list without spells or lists', spellList({}), { spells: { kind: 'notPicked' } }],
    ['spell damage of no spell', spellBonus({ to: 'spellDamage', damageOf: 'spell', amount: fixed('1') }), { spell: { kind: 'notPicked' } }],
    ['a spell bonus without a number', spellBonus({ to: 'cantripDamage' }), { 'amount.fixed': { kind: 'range', min: 0, max: 999 } }],
  ])('refuses %s', (_label, refusedForm, issues) => {
    expect(parseEffectForm(refusedForm)).toEqual({ ok: false, issues, refused: false });
  });
});

describe('the book effects of the spell forms', () => {
  const isSpellForm = (effect: Effect) =>
    effect.kind === 'spells' || effect.kind === 'spellList' || (effect.kind === 'bonus' && isSpellBonusTarget(effect.to));

  it.each(['srd-5.1', TEST_EXTRAS_PACK_ID])('round trip in %s', (id) => {
    const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
    if (!parsed.ok) {
      throw new Error(`The ${id} pack is ${parsed.reason}.`);
    }
    const effects = libraryEntriesOf(parsed.pack)
      .flatMap((entry) => ('effects' in entry.entry ? effectListsOf(entry.entry) : []))
      .flat()
      .filter(isSpellForm);
    expect(new Set(effects.map((effect) => effect.kind))).toEqual(new Set(['spells', 'spellList', 'bonus']));
    for (const effect of effects) {
      expect(parseEffectForm(effectFormFrom(effect)), JSON.stringify(effect)).toEqual({ ok: true, effect });
    }
  });
});
