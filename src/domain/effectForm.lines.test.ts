import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EffectRule, FieldIssue } from './characterInput';
import { choiceIdsFor } from './choiceIds';
import { creatureFilterFormFrom } from './creatureFilterForm';
import {
  blankEffectForm,
  blankValueForm,
  effectFormFrom,
  effectMoreFields,
  featurePickFrom,
  moreFilled,
  parseEffectForm,
  type EffectForm,
  type FormOf,
  type HealForm,
  type ReferenceForm,
  type RegainForm,
} from './effectForm';
import { effectListsOf, type Effect } from './effects';
import { libraryEntriesOf } from './pack';
import { effectSchema, parsePack } from './packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

function bookEffect(id: string, entryName: string, matches: (effect: Effect) => boolean): Effect {
  const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!parsed.ok) {
    throw new Error(`The ${id} pack is ${parsed.reason}.`);
  }
  const found = libraryEntriesOf(parsed.pack)
    .filter((entry) => entry.entry.name === entryName)
    .flatMap((entry) => effectListsOf(entry.entry).flat())
    .find(matches);
  if (found === undefined) {
    throw new Error(`${entryName} in ${id} has no such effect.`);
  }
  return found;
}

function form<K extends 'state' | 'action'>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const own = (id: string): ReferenceForm => ({ of: 'own', owner: null, id });
const other = (owner: string, id: string): ReferenceForm => ({ of: 'other', owner, id });
const rule = (which: EffectRule): FieldIssue => ({ kind: 'effectRule', rule: which });
const WILD_SHAPE = 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed';

function heal(patch: Partial<HealForm>): HealForm {
  return { dice: '', plus: false, amount: blankValueForm(), perSlotLevel: false, ...patch };
}

function regain(patch: Partial<RegainForm>): RegainForm {
  const blank = blankEffectForm('action') as FormOf<'action'>;
  return { ...blank.regain, ...patch };
}

const line = (patch: Partial<FormOf<'action'>>) => form('action', patch);

describe('the book lines and forms made through form values', () => {
  it("make Second Wind's line", () => {
    const secondWind = bookEffect('srd-5.1', 'Second Wind', (effect) => effect.kind === 'action');
    const made = line({ type: 'bonus', costs: [{ resource: own('second-wind'), amount: '' }], heals: true, heal: heal({ dice: '1d10', plus: true, amount: { ...blankValueForm(), kind: 'level' } }) });
    expect(parseEffectForm(made)).toStrictEqual({ ok: true, effect: secondWind });
  });

  it('make Mend in beast form, its dice by the slot spent', () => {
    const beastHeal = bookEffect(TEST_EXTRAS_PACK_ID, 'Swift Shape', (effect) => effect.kind === 'action' && effect.heal !== undefined);
    const made = line({ type: 'bonus', name: 'Mend in beast form', slot: '1', heals: true, heal: heal({ dice: '1d6', perSlotLevel: true }), state: other(WILD_SHAPE, 'beast-shape') });
    expect(parseEffectForm(made)).toStrictEqual({ ok: true, effect: beastHeal });
  });

  it('make Elder Shape, a line with creatures of its own for the form it starts', () => {
    const elder = bookEffect(TEST_EXTRAS_PACK_ID, 'Elder Shape', (effect) => effect.kind === 'action');
    const made = line({
      type: 'bonus',
      costs: [{ resource: other(WILD_SHAPE, 'wild-shape'), amount: '' }],
      starts: other(WILD_SHAPE, 'beast-shape'),
      ownCreatures: true,
      creatures: creatureFilterFormFrom({ slugs: ['earth-elemental', 'fire-elemental'] }),
    });
    expect(parseEffectForm(made)).toStrictEqual({ ok: true, effect: elder });
  });

  it('make Wild Shape, a state that picks a creature, and give a new creature pick the id form', () => {
    const wildShape = bookEffect('srd-5.1', 'Wild Shape', (effect) => effect.kind === 'state');
    if (wildShape.kind !== 'state' || wildShape.pick?.of.type !== 'creature') {
      throw new Error('Wild Shape is a form.');
    }
    const state = form('state', {
      id: 'beast-shape',
      name: 'Wild Shape',
      endsOn: ['unconscious', 'zeroHitPoints'],
      pick: true,
      pickId: 'beast',
      pickKind: 'creature',
      pickCreatures: creatureFilterFormFrom(wildShape.pick.of.creatures),
    });
    expect(parseEffectForm(state)).toStrictEqual({ ok: true, effect: wildShape });
    const fresh = { name: 'Shape', pick: true, pickCreatures: creatureFilterFormFrom({ types: ['beast'] }) };
    expect(parseEffectForm(form('state', { ...fresh, pickKind: 'creature' }))).toMatchObject({
      ok: true,
      effect: { pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'] } } } },
    });
    expect(parseEffectForm(form('state', { ...fresh, pickKind: 'feature', pickFrom: 'children' }))).toMatchObject({ ok: true, effect: { pick: { id: 'option', of: { type: 'feature' } } } });
  });

  it('make a line that spends a slot to bring a companion up', () => {
    const parsed = parseEffectForm(line({ bringsUp: other('find-steed', 'steed'), slot: '2' }));
    const effect: Effect = { kind: 'action', type: 'action', bringsUp: 'find-steed#steed', slot: 2 };
    expect(parsed).toStrictEqual({ ok: true, effect });
    expect(parseEffectForm(effectFormFrom(effect))).toStrictEqual(parsed);
  });

  it('offer the children of a feature only on a feature when a pick switches to features', () => {
    expect(featurePickFrom('children', false)).toBe('childrenOf');
    expect(featurePickFrom('children', true)).toBe('children');
    expect(featurePickFrom('list', false)).toBe('list');
  });

  it("refuse a form's creature pick without a type or a creature", () => {
    expect(parseEffectForm(form('state', { name: 'Shape', pick: true, pickKind: 'creature' }))).toEqual({ ok: false, issues: { creatureTypes: rule('noCreatures') }, refused: false });
  });
});

describe('the rules a line keeps, each on its field', () => {
  const slots = regain({ kind: 'slots', all: true });
  const refusal = (field: string, which: EffectRule) => ({ ok: false, issues: { [field]: rule(which) }, refused: false });
  const cost = { costs: [{ resource: own('second-wind'), amount: '' }] };

  it('give a line creatures of its own only when it starts a form', () => {
    const creatures = creatureFilterFormFrom({ slugs: ['air-elemental'] });
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', creatures: { slugs: ['air-elemental'] } }).success).toBe(false);
    expect(parseEffectForm(line({ ownCreatures: true, creatures }))).toEqual(refusal('ownCreatures', 'creaturesNeedForm'));
    const ids = choiceIdsFor(
      [
        [
          { kind: 'state', id: 'raging', name: 'Raging' },
          { kind: 'state', id: 'shape', name: 'Shape', pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'] } } } },
        ],
      ],
      [],
      'entry',
    );
    expect(parseEffectForm(line({ starts: own('raging'), ownCreatures: true, creatures }), ids)).toEqual(refusal('ownCreatures', 'creaturesNeedForm'));
    expect(parseEffectForm(line({ starts: own('shape'), ownCreatures: true, creatures }), ids)).toMatchObject({ ok: true, effect: { starts: '#shape', creatures: { slugs: ['air-elemental'] } } });
  });

  it('refuse creatures of its own on a line that starts a companion, which is no form', () => {
    const creatures = creatureFilterFormFrom({ types: ['beast'] });
    const ids = choiceIdsFor([[{ kind: 'companion', id: 'hound', name: 'Hound', role: 'companion', creatures: { types: ['beast'] } }]], [], 'entry');
    expect(ids.creatures).toEqual(['#hound']);
    expect(parseEffectForm(line({ starts: own('hound'), ownCreatures: true, creatures }), ids)).toEqual(refusal('ownCreatures', 'creaturesNeedForm'));
    const known = { ...ids, forms: ['keeper#shape'] };
    expect(parseEffectForm(line({ starts: other('keeper', 'hound'), ownCreatures: true, creatures }), known)).toEqual(refusal('ownCreatures', 'creaturesNeedForm'));
    expect(parseEffectForm(line({ starts: other('keeper', 'shape'), ownCreatures: true, creatures }), known)).toMatchObject({ ok: true, effect: { starts: 'keeper#shape' } });
  });

  it('refuse a companion brought up by a line that starts a state or gives something back', () => {
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', starts: '#raging', bringsUp: '#hound' }).success).toBe(false);
    expect(parseEffectForm(line({ bringsUp: own('hound'), starts: own('raging') }))).toEqual(refusal('bringsUp', 'bringsUpAlone'));
    expect(parseEffectForm(line({ bringsUp: own('hound'), regain: slots }))).toEqual(refusal('bringsUp', 'bringsUpAlone'));
  });

  it('refuse a slot on a line that starts a state or gives something back', () => {
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', starts: '#raging', slot: 1 }).success).toBe(false);
    expect(parseEffectForm(line({ slot: '1', starts: own('raging') }))).toEqual(refusal('slot', 'slotAlone'));
    expect(parseEffectForm(line({ slot: '1', regain: slots }))).toEqual(refusal('slot', 'slotAlone'));
  });

  it('refuse healing by the slot level on a line that spends no slot', () => {
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', uses: '#second-wind', heal: { dice: '1d8', perSlotLevel: true } }).success).toBe(false);
    expect(parseEffectForm(line({ ...cost, heals: true, heal: heal({ dice: '1d8', perSlotLevel: true }) }))).toEqual(refusal('healPerSlotLevel', 'perSlotNeedsSlot'));
  });

  it('refuse a heal on a line that starts a state, gives something back or brings a companion up', () => {
    const heals = { heals: true, heal: heal({ dice: '1d8' }) };
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', uses: '#second-wind', starts: '#raging', heal: { dice: '1d8' } }).success).toBe(false);
    expect(parseEffectForm(line({ ...heals, starts: own('raging') }))).toEqual(refusal('heal', 'healAlone'));
    expect(parseEffectForm(line({ ...heals, regain: slots }))).toEqual(refusal('heal', 'healAlone'));
    expect(parseEffectForm(line({ ...heals, bringsUp: own('hound') }))).toEqual(refusal('heal', 'healAlone'));
  });

  it('refuse a heal on a line that spends neither a cost nor a slot, as it would have no Use', () => {
    const heals = { heals: true, heal: heal({ dice: '1d8' }) };
    expect(effectSchema.safeParse({ kind: 'action', type: 'action', heal: { dice: '1d8' } }).success).toBe(false);
    expect(parseEffectForm(line(heals))).toEqual(refusal('heal', 'healNeedsUse'));
    expect(parseEffectForm(line({ ...heals, ...cost }))).toMatchObject({ ok: true, effect: { uses: '#second-wind', heal: { dice: '1d8' } } });
    expect(parseEffectForm(line({ ...heals, slot: '1' }))).toMatchObject({ ok: true, effect: { slot: 1, heal: { dice: '1d8' } } });
  });

  it('pass every heal line of the books, each with a cost or a slot', () => {
    const lines = ['srd-5.1', TEST_EXTRAS_PACK_ID].flatMap((id) => {
      const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
      if (!parsed.ok) {
        throw new Error(`The ${id} pack is ${parsed.reason}.`);
      }
      return libraryEntriesOf(parsed.pack).flatMap((entry) =>
        effectListsOf(entry.entry)
          .flat()
          .filter((effect) => effect.kind === 'action' && effect.heal !== undefined)
          .map((effect) => ({ effect, type: entry.type })),
      );
    });
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const { effect, type } of lines) {
      expect(parseEffectForm(effectFormFrom(effect, type)), JSON.stringify(effect)).toStrictEqual({ ok: true, effect });
    }
  });

  it("refuse healing dice the pack can't read, and a plus that doesn't parse", () => {
    expect(parseEffectForm(line({ ...cost, heals: true, heal: heal({ dice: '1d10 + 2' }) }))).toEqual({ ok: false, issues: { healDice: { kind: 'dice' } }, refused: false });
    expect(parseEffectForm(line({ heals: true, heal: heal({ dice: '1d10', plus: true }) }))).toMatchObject({ ok: false, issues: { 'healPlus.fixed': { kind: 'range' } } });
  });
});

describe('the rare fields of a line', () => {
  it('sit under More, which opens for creatures of its own, a companion, a slot or a heal', () => {
    const blank = line({});
    expect(effectMoreFields(blank)).toEqual(expect.arrayContaining(['ownCreatures', 'creatureTypes', 'bringsUp.entry', 'bringsUp', 'slot', 'heal', 'healDice', 'healPlus.fixed', 'healPerSlotLevel']));
    expect(moreFilled(blank)).toBe(false);
    for (const patch of [{ ownCreatures: true }, { bringsUp: own('hound') }, { slot: '1' }, { heals: true }]) {
      expect(moreFilled(line(patch)), JSON.stringify(patch)).toBe(true);
    }
    expect(effectMoreFields(form('state', {}))).toEqual(expect.arrayContaining(['creatureTypes', 'flyFrom', 'swimFrom']));
  });
});
